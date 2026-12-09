import express from 'express'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { cnic, existingPassword } from '../../../packages/shared/accounts.js'
import { database, HttpError, transaction } from './database.js'
import { cnicLookup, revealCnic, verifyPassword } from './security.js'
import { managedAgreementTemplate } from '../../../packages/shared/agreement-fulfillment.js'
import { addManagedAgreements } from './managed-agreements.js'

type Actor = { id: string; name: string; role: string }
const detail = z.string().trim().min(3).max(600)
const delivery = z.object({
  destination: detail, deadline: z.iso.date(), responsibility: detail, method: detail,
  quality: detail, cancellation: detail, resolution: detail,
  quantityTolerance: detail.optional(), packaging: detail.optional(), inspection: detail.optional(),
  transportCosts: detail.optional(), deliveryExceptions: detail.optional(), paymentSchedule: detail.optional(),
  additionalConditions: detail.optional(),
})
const consent = z.object({
  name: z.string().trim().min(2).max(160), cnic, password: existingPassword,
  accepted: z.literal(true), delivery: delivery.optional(), hash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
})

export async function createAgreement(client: PoolClient, offerId: string) {
  await client.query(
    `insert into kissan.purchase_agreements(offer_id,document)
     select o.id,jsonb_build_object(
       'templateVersion',$2::text,
       'farmer', f.name, 'buyer', b.name, 'crop',l.crop, 'variety',l.variety,'quantity',o.quantity::text,
       'unit',l.unit,'unitPrice',o.unit_price::text,'total',round(o.unit_price*o.quantity,2)::text,
       'bidId',o.id,'listingReference',l.reference::text,'category','grain',
       'farmerRecord',jsonb_build_object('cnic',fc.cnic_encrypted,'phone',f.phone,'address',f.address),
       'buyerRecord',jsonb_build_object('cnic',bc.cnic_encrypted,'phone',b.phone,'address',b.address),
       'inspection',coalesce(report.reference,ai.id),'inspectionDate',coalesce(report.created_at,ai.created_at),
       'inspectionType',case when report.reference is not null then 'inspector' when ai.id is not null then 'ai' end)
     from kissan.offers o join kissan.crop_listings l on l.id=o.listing_id
     join kissan.users f on f.id=l.farmer_id join kissan.users b on b.id=o.buyer_id
     left join kissan.user_credentials fc on fc.user_id=f.id left join kissan.user_credentials bc on bc.user_id=b.id
     left join lateral (select 'IN-'||i.reference::text as reference,r.created_at from kissan.inspection_requests i
       join kissan.inspection_reports r on r.request_id=i.id where i.listing_id=l.id order by i.reference desc limit 1) report on true
     left join lateral (select a.id::text,a.created_at from kissan.ai_inspections a
       where a.listing_id=l.id and a.revision=l.inspection_revision and a.stage=3 and a.passed
       order by a.created_at desc limit 1) ai on true
     where o.id=$1 on conflict (offer_id) do nothing`, [offerId, managedAgreementTemplate])
}

async function reauthenticate(user: Actor, input: Pick<z.infer<typeof consent>, 'name' | 'cnic' | 'password'>) {
  const matchesName = user.name.normalize('NFKC').toLocaleLowerCase() === input.name.normalize('NFKC').toLocaleLowerCase()
  const { rows: [credential] } = await database().query(
    'select cnic_lookup,password_hash from kissan.user_credentials where user_id=$1', [user.id])
  const throttleKey = 'agreement:' + user.id
  const attempt = await database().query(
    `insert into kissan.login_limits(scope,failures,next_attempt) values($1,1,now()+interval '2 seconds')
     on conflict(scope) do update set failures=least(kissan.login_limits.failures+1,20),
     next_attempt=now()+make_interval(secs=>case when kissan.login_limits.failures>=4 then 900 else 2 end)
     where kissan.login_limits.next_attempt<=now() returning scope`, [throttleKey])
  if (!attempt.rowCount) throw new HttpError(429, 'rate_limited')
  if (!matchesName || credential?.cnic_lookup !== cnicLookup(input.cnic) ||
    !await verifyPassword(credential.password_hash, input.password)) throw new HttpError(403, 'identity_mismatch')
  await database().query('delete from kissan.login_limits where scope=$1', [throttleKey])
}

export function agreements(account: (token: unknown) => Promise<Actor>, cookie: string) {
  const router = express.Router()
  addManagedAgreements(router, req => account(req.cookies[cookie]), reauthenticate)
  router.get('/agreements', async (req, res) => {
    const user = await account(req.cookies[cookie])
    const reference=z.string().regex(/^\d{1,18}$/).optional().parse(req.query.reference)
    const { rows } = await database().query(
      `select g.id,g.reference::text,g.document,g.document_hash,g.created_at,g.status,
       l.farmer_id=$1 as is_farmer,o.buyer_id=$1 as is_buyer,s.expires_at,
       ord.id as order_id,ord.reference::text as order_reference,ord.status as order_status,p.receipt,
       g.active_version,ord.completed_at,
       coalesce((select jsonb_agg(jsonb_build_object('version',v.version,'terms',v.terms,'hash',v.document_hash,
         'issued_at',v.issued_at,'pdf_ready',v.object_path is not null,'pdf_failed_at',v.pdf_failed_at,
         'signatures',coalesce((select jsonb_agg(jsonb_build_object('role',s.party_role,
         'accepted_at',s.accepted_at,'method',s.authentication_method))
         from kissan.agreement_signatures s where s.agreement_id=g.id and s.document_version=v.version),'[]'::jsonb))
         order by v.version desc) from kissan.agreement_versions v where v.agreement_id=g.id
         and (v.issued_at is not null or v.version=g.document_version)),'[]'::jsonb) as versions,
       coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'mine',a.actor_id=$1,'version',a.version,'detail',a.detail,
         'created_at',a.created_at,'role',case when a.actor_id=l.farmer_id then 'farmer' else 'buyer' end) order by a.created_at,a.id)
         from kissan.agreement_actions a where a.order_id=ord.id),'[]'::jsonb) as ledger,
       coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'status',d.status,'description',d.description))
         from kissan.disputes d where d.order_id=ord.id),'[]'::jsonb) as disputes
       from kissan.purchase_agreements g join kissan.offers o on o.id=g.offer_id
       join kissan.crop_listings l on l.id=o.listing_id join kissan.stock_reservations s on s.offer_id=o.id
       left join kissan.orders ord on ord.agreement_id=g.id left join kissan.payment_receipts p on p.order_id=ord.id
       where (o.buyer_id=$1 or l.farmer_id=$1 or ($2='admin' and coalesce(g.document->>'templateVersion','')<>$3))
       and ($4::text is null or g.reference::text=$4)
       order by g.reference desc limit 40`, [user.id, user.role, managedAgreementTemplate,reference??null])
    res.set('Cache-Control','no-store').json(rows.map(row => {
      for (const party of [row.document.farmerRecord,row.document.buyerRecord]) {
        if (party?.cnic) party.cnic = revealCnic(party.cnic)
      }
      return row
    }))
  })
  router.post('/agreements/:id/accept', async (req, res) => {
    const user = await account(req.cookies[cookie])
    const id = z.uuid().parse(req.params.id)
    const input = consent.parse(req.body)
    await reauthenticate(user, input)
    await transaction(async client => {
      // Lock in offer -> agreement -> reservation order, matching cancellation and expiry.
      const { rows: [party] } = await client.query(
        `select o.id,o.buyer_id,l.farmer_id from kissan.purchase_agreements g join kissan.offers o on o.id=g.offer_id
         join kissan.crop_listings l on l.id=o.listing_id where g.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2)
         and o.status='accepted' and coalesce(g.document->>'templateVersion','')<>$3 for update of o`, [id, user.id, managedAgreementTemplate])
      if (!party) throw new HttpError(404, 'not_found')
      const { rows: [agreement] } = await client.query(
        `select g.status,g.document_version,g.document_hash from kissan.purchase_agreements g
         join kissan.stock_reservations s on g.offer_id=s.offer_id
         where g.id=$1 and s.status='held' and s.expires_at>now() for update of g,s`, [id])
      if (!agreement) throw new HttpError(409, 'reservation_expired')
      const buyer = user.id === party.buyer_id
      let digest: string
      if (buyer && agreement.status === 'awaiting_buyer' && input.delivery) {
        const { rows: [updated] } = await client.query(
          `update kissan.purchase_agreements set document=document||jsonb_build_object('delivery',$2::jsonb), status='awaiting_farmer',
           document_hash=encode(sha256(convert_to((document||jsonb_build_object('delivery',$2::jsonb))::text,'UTF8')),'hex')
           where id=$1 returning document_hash`, [id, JSON.stringify(input.delivery)])
        digest = updated.document_hash
      } else if (!buyer && agreement.status === 'awaiting_farmer' && input.hash === agreement.document_hash) {
        await client.query("update kissan.purchase_agreements set status='active' where id=$1", [id])
        await client.query("update kissan.stock_reservations set expires_at='infinity' where offer_id=$1", [party.id])
        await client.query('insert into kissan.orders(agreement_id) values($1)', [id])
        digest = agreement.document_hash
      } else throw new HttpError(409, 'agreement_changed')
      await client.query(
        'insert into kissan.agreement_signatures(agreement_id,user_id,document_version,document_hash,consent) values($1,$2,$3,$4,true)',
        [id, user.id, agreement.document_version, digest])
      const other = buyer ? party.farmer_id : party.buyer_id
      const category = buyer ? 'agreement_buyer_accepted' : 'agreement_active'
      await client.query('insert into kissan.notifications(user_id,category) values($1,$2)', [other, category])
      await client.query('insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,$3)', [user.id, other, category])
    })
    res.status(204).end()
  })
  router.post('/orders/:id/action', async (req, res) => {
    const user = await account(req.cookies[cookie])
    const id = z.uuid().parse(req.params.id)
    const { action } = z.object({
      action: z.enum(['delivery_arranged','buyer_confirmed','payment_received','payment_missing']),
      confirmed: z.literal(true),
    }).parse(req.body)
    await transaction(async client => {
      const { rows: [order] } = await client.query(
        `select ord.status,o.id as offer_id,o.buyer_id,l.farmer_id,g.document,g.reference::text as agreement_reference,
         ord.reference::text from kissan.orders ord join kissan.purchase_agreements g on g.id=ord.agreement_id
         join kissan.offers o on o.id=g.offer_id join kissan.crop_listings l on l.id=o.listing_id
         where ord.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2) and coalesce(g.document->>'templateVersion','')<>$3 for update of ord`, [id, user.id, managedAgreementTemplate])
      if (!order) throw new HttpError(404, 'not_found')
      const buyer = order.buyer_id === user.id
      let next: string
      if (action === 'delivery_arranged' && order.status === 'active') {
        next = 'delivery_arranged'
      } else if (action === 'buyer_confirmed' && buyer && ['active','delivery_arranged'].includes(order.status)) {
        await client.query(
          "insert into kissan.payment_confirmations(order_id,user_id,kind) values($1,$2,'buyer_received_and_paid')",
          [id, user.id])
        next = 'buyer_confirmed'
      } else if (action === 'payment_received' && !buyer && order.status === 'buyer_confirmed') {
        const sold = await client.query(
          "update kissan.stock_reservations set status='sold' where offer_id=$1 and status='held' and expires_at='infinity'", [order.offer_id])
        if (!sold.rowCount) throw new HttpError(409, 'reservation_unavailable')
        await client.query(
          "insert into kissan.payment_confirmations(order_id,user_id,kind) values($1,$2,'farmer_payment_received')", [id, user.id])
        await client.query('insert into kissan.payment_receipts(order_id,receipt) values($1,$2)', [id, {
          order: order.reference, agreement: order.agreement_reference, total: order.document.total,
          basis: 'participant_confirmed_external_payment',
        }])
        next = 'completed'
      } else if (action === 'payment_missing' && !buyer && order.status === 'buyer_confirmed') {
        await client.query(
          `insert into kissan.disputes(order_id,reporter_id,category,description)
           values($1,$2,'payment_not_received','Farmer reports that payment was not received.')`, [id, user.id])
        next = 'disputed'
      } else throw new HttpError(409, 'order_changed')
      await client.query('update kissan.orders set status=$2 where id=$1', [id, next])
      await client.query('insert into kissan.delivery_events(order_id,actor_id,category) values($1,$2,$3)', [id,user.id,next])
      const other = buyer ? order.farmer_id : order.buyer_id
      await client.query('insert into kissan.notifications(user_id,category) values($1,$2)', [other,'order_' + next])
      await client.query('insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,$3)', [user.id,other,'order_' + next])
    })
    res.status(204).end()
  })
  return router
}

