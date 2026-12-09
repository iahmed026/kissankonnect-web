import express from 'express'
import { createAgreement } from './agreements.js'
import { z } from 'zod'
import { HttpError, database, transaction } from './database.js'

type Participant = { id: string; name: string; role: string }
const terms = z.object({
  quantity: z.string().regex(/^\d{1,9}(?:\.\d{1,3})?$/).refine(value => Number(value) > 0),
  unitPrice: z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/).refine(value => Number(value) > 0),
})
const revision = z.number().int().positive()
const action = z.discriminatedUnion('action', [
  terms.extend({ action: z.literal('counter'), revision }),
  z.object({ action: z.enum(['accept', 'reject', 'cancel']), revision }),
])

export function offers(account: (token: unknown) => Promise<Participant>, cookie: string) {
  const router = express.Router()
  router.get('/offers', async (req, res) => {
    const user = await account(req.cookies[cookie])
    if (!['buyer', 'farmer'].includes(user.role)) throw new HttpError(403, 'forbidden')
    const before = z.string().regex(/^\d{1,18}$/).optional().parse(req.query.before) ?? '9223372036854775807'
    const listingReference=z.string().regex(/^\d{1,18}$/).optional().parse(req.query.listing)
    const offerReference=z.string().regex(/^\d{1,18}$/).optional().parse(req.query.offer)
    const { rows } = await database().query(
      `select o.id,o.reference::text,o.listing_id,l.reference::text as listing_reference,l.crop,l.unit,o.quantity,
       o.unit_price,o.revision,o.proposed_by,
       g.status as agreement_status, case when o.status='accepted' and s.expires_at<=now() and s.status='held' then 'expired' else o.status end as status,
       s.expires_at
       from kissan.offers o join kissan.crop_listings l on l.id=o.listing_id
       left join kissan.stock_reservations s on s.offer_id=o.id left join kissan.purchase_agreements g on g.offer_id=o.id
       where (o.buyer_id=$1 or l.farmer_id=$1) and o.reference<$2
       and ($3::text is null or l.reference::text=$3)
       and ($4::text is null or o.reference::text=$4) order by o.reference desc limit 20`,
      [user.id,before,listingReference??null,offerReference??null])
    res.json(rows)
  })
  router.post('/offers', async (req, res) => {
    const user = await account(req.cookies[cookie])
    if (user.role !== 'buyer') throw new HttpError(403, 'forbidden')
    const data = terms.extend({ listingId: z.uuid() }).parse(req.body)
    const id = await transaction(async client => {
      const { rows: [listing] } = await client.query(
        `select l.farmer_id,
         $2::numeric <= l.quantity - coalesce((select sum(s.quantity) from kissan.stock_reservations s
         where s.listing_id=l.id and (s.status='sold' or (s.status='held' and s.expires_at>now()))),0)
         and (l.partial_allowed or $2::numeric=l.quantity) as allowed
         from kissan.crop_listings l join kissan.users seller on seller.id=l.farmer_id where l.id=$1 and l.status='published' and seller.status='active' for share of l`, [data.listingId, data.quantity])
      if (!listing) throw new HttpError(404, 'not_found')
      if (!listing.allowed) throw new HttpError(409, 'quantity_unavailable')
      const { rows: [offer] } = await client.query(
        `insert into kissan.offers(listing_id,buyer_id,proposed_by,quantity,unit_price)
         values($1,$2,$2,$3,$4) on conflict (listing_id,buyer_id) where status='open' do nothing returning id`,
        [data.listingId, user.id, data.quantity, data.unitPrice])
      if (!offer) throw new HttpError(409, 'offer_already_open')
      await client.query("insert into kissan.notifications(user_id,category) values($1,'offer_received')", [listing.farmer_id])
      await client.query("insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,'offer_created')", [user.id, listing.farmer_id])
      return offer.id
    })
    res.status(201).json({ id })
  })
  router.post('/offers/:id', async (req, res) => {
    const user = await account(req.cookies[cookie])
    const id = z.uuid().parse(req.params.id)
    const data = action.parse(req.body)
    await transaction(async client => {
      const { rows: [offer] } = await client.query(
        `select o.*,l.farmer_id,l.status as listing_status from kissan.offers o
         join kissan.crop_listings l on l.id=o.listing_id
         where o.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2) for update of o`, [id, user.id])
      if (!offer) throw new HttpError(404, 'not_found')
      if (data.action==='accept' && offer.status==='accepted' && offer.proposed_by!==user.id &&
          offer.revision===data.revision+1) return
      if (offer.revision !== data.revision) throw new HttpError(409, 'offer_changed')
      const otherParty = user.id === offer.buyer_id ? offer.farmer_id : offer.buyer_id
      const proposer = offer.proposed_by === user.id
      const category = await (async () => {
        if (data.action === 'cancel' && offer.status === 'accepted') {
          const released = await client.query(
            "update kissan.stock_reservations set status='released' where offer_id=$1 and status='held' and expires_at>now() and expires_at<>'infinity'", [id])
          if (!released.rowCount) throw new HttpError(409, 'reservation_expired')
          await client.query("update kissan.offers set status='cancelled',revision=revision+1,updated_at=now() where id=$1", [id])
          await client.query("update kissan.purchase_agreements set status='cancelled' where offer_id=$1", [id])
          return 'reservation_cancelled'
        }
        if (offer.status !== 'open' || (data.action === 'cancel' ? !proposer : proposer)) {
          throw new HttpError(409, 'offer_changed')
        }
        if (data.action === 'reject' || data.action === 'cancel') {
          const status = data.action === 'reject' ? 'rejected' : 'cancelled'
          await client.query('update kissan.offers set status=$2,revision=revision+1,updated_at=now() where id=$1', [id, status])
          return 'offer_' + status
        }
        const locked = await client.query("select id from kissan.crop_listings where id=$1 and status='published' for update", [offer.listing_id])
        if (!locked.rowCount) throw new HttpError(409, 'quantity_unavailable')
        const quantity = data.action === 'counter' ? data.quantity : offer.quantity
        const { rows: [stock] } = await client.query(
          `select $2::numeric <= l.quantity - coalesce((select sum(s.quantity) from kissan.stock_reservations s
           where s.listing_id=l.id and (s.status='sold' or (s.status='held' and s.expires_at>now()))),0)
           and (l.partial_allowed or $2::numeric=l.quantity) as allowed
           from kissan.crop_listings l where l.id=$1`, [offer.listing_id, quantity])
        if (!stock.allowed) throw new HttpError(409, 'quantity_unavailable')
        if (data.action === 'counter') {
          await client.query(
            'update kissan.offers set quantity=$2,unit_price=$3,proposed_by=$4,revision=revision+1,updated_at=now() where id=$1',
            [id, data.quantity, data.unitPrice, user.id])
          return 'offer_countered'
        }
        await client.query(
          "insert into kissan.stock_reservations(offer_id,listing_id,quantity,expires_at) values($1,$2,$3,now()+make_interval(mins=>(select reservation_minutes from kissan.marketplace_settings)))",
          [id, offer.listing_id, quantity])
        await client.query("update kissan.offers set status='accepted',revision=revision+1,updated_at=now() where id=$1", [id])
        await createAgreement(client, id)
        await client.query("insert into kissan.notifications(user_id,category) values($1,'agreement_created')", [offer.buyer_id])
        return 'offer_accepted'
      })()
      await client.query('insert into kissan.notifications(user_id,category) values($1,$2)', [otherParty, category])
      await client.query('insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,$3)', [user.id, otherParty, category])
    })
    res.status(204).end()
  })
  return router
}


export function expireReservations() {
  return transaction(async client => {
    const { rows: expired } = await client.query(
      `select o.id,o.buyer_id,l.farmer_id from kissan.offers o
       join kissan.stock_reservations s on s.offer_id=o.id
       join kissan.crop_listings l on l.id=o.listing_id
       where o.status='accepted' and s.status='held' and s.expires_at<=now()
       order by s.expires_at limit 50 for update of o skip locked`)
    for (const offer of expired) {
      await client.query("update kissan.stock_reservations set status='released' where offer_id=$1", [offer.id])
      await client.query("update kissan.purchase_agreements set status='cancelled' where offer_id=$1", [offer.id])
      await client.query("update kissan.offers set status='expired', revision=revision+1, updated_at=now() where id=$1", [offer.id])
      await client.query(
        "insert into kissan.notifications(user_id,category) values($1,'reservation_expired'),($2,'reservation_expired')",
        [offer.buyer_id, offer.farmer_id])
      await client.query("insert into kissan.audit_logs(subject_id,action) values($1,'reservation_expired')", [offer.buyer_id])
    }
  })
}
