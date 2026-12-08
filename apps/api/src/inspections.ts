import express from 'express'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { database, HttpError, transaction } from './database.js'
import { decodeImage } from './photos.js'

type Actor = { id: string; role: string }
const point = z.object({
  latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
})
const note = z.string().trim().min(2).max(700)
const percent = z.string().regex(/^(?:[0-9]{1,2}(?:\.[0-9]{1,2})?|100(?:\.0{1,2})?)$/).nullable()
const report = z.object({
  sampling: note, sampleSize: note, appearance: note, moisture: percent,
  moistureMethod: note.nullable(), damaged: percent, foreignMatter: percent, insects: note,
  discoloration: note, odor: note, storage: note, packaging: note, observations: note,
  grade: note, comments: z.string().trim().max(1200),
}).refine(input => input.moisture === null || input.moistureMethod !== null)

async function assign(client: PoolClient, inspectionId: string, farmerId: string, latitude: number, longitude: number) {
  // One offer per officer prevents simultaneous dispatch to the same officer.
  const { rows } = await client.query(
    `select p.user_id, 6371 * acos(least(1.0,greatest(-1.0,
       sin(radians($2::float8))*sin(radians(p.latitude)) +
       cos(radians($2::float8))*cos(radians(p.latitude))*cos(radians(p.longitude-$3::float8))
     ))) as km, p.service_radius_km from kissan.inspector_profiles p
     join kissan.users u on u.id=p.user_id
     where u.status='active' and p.available and p.latitude is not null and p.longitude is not null
     and not exists(select 1 from kissan.inspection_assignments a where a.inspector_id=p.user_id
       and (a.request_id=$1 or a.status in ('offered','accepted')))
     order by km,p.user_id for update of p skip locked`, [inspectionId, latitude, longitude])
  const officer = rows.find(row => row.km <= row.service_radius_km)
  if (!officer) {
    await client.query("update kissan.inspection_requests set status='requested' where id=$1", [inspectionId])
    return
  }
  const offered = await client.query(
    `insert into kissan.inspection_assignments(request_id,inspector_id,status,expires_at)
     values($1,$2,'offered',now()+make_interval(mins=>(select assignment_minutes from kissan.marketplace_settings))) on conflict do nothing`, [inspectionId, officer.user_id])
  if (!offered.rowCount) return
  await client.query("update kissan.inspection_requests set status='offered' where id=$1", [inspectionId])
  await client.query(
    "insert into kissan.notifications(user_id,category) values($1,'inspection_offered'),($2,'inspection_assigned')",
    [officer.user_id, farmerId])
}

export function inspections(account: (token: unknown) => Promise<Actor>, cookie: string) {
  const router = express.Router()
  router.get('/inspections', async (req, res) => {
    const user = await account(req.cookies[cookie])
    const { rows } = await database().query(
      `select i.id,i.reference::text,i.status,i.visit_at,l.crop,l.variety,l.reference::text as listing_reference,
       case when $2='admin' or i.farmer_id=$1 or a.status='accepted' then i.latitude end as latitude,
       case when $2='admin' or i.farmer_id=$1 or a.status='accepted' then i.longitude end as longitude,
       case when $2='admin' or i.farmer_id=$1 or a.status in ('accepted','completed') then i.visit_address end as visit_address,
       case when $2='admin' or i.farmer_id=$1 or a.status in ('accepted','completed') then i.visit_notes end as visit_notes,
       i.inspection_quantity::text,i.inspection_unit,
       f.payment_receipt is not null as has_payment_receipt,f.review_status as payment_review_status,
       a.status as assignment_status,f.quoted_amount_pkr,r.details as report
       from kissan.inspection_requests i join kissan.crop_listings l on i.listing_id=l.id
       join kissan.inspection_fee_records f on f.request_id=i.id
       left join kissan.inspection_assignments a on a.request_id=i.id and a.inspector_id=$1
       left join kissan.inspection_reports r on r.request_id=i.id
       where i.farmer_id=$1 or $2='admin' or (a.status in ('offered','accepted','completed') and $2='inspector')
       order by ($2='admin' and f.review_status='pending') desc,i.reference desc limit 40`, [user.id, user.role])
    res.json(rows)
  })
  router.get('/inspections/quote/:listingId', async (req, res) => {
    const user = await account(req.cookies[cookie])
    if (user.role !== 'farmer') throw new HttpError(403, 'forbidden')
    const listingId = z.uuid().parse(req.params.listingId)
    const { rows: [quote] } = await database().query(
      `select s.first_inspection_fee_pkr from kissan.marketplace_settings s
       where exists (select 1 from kissan.crop_listings l where l.id=$1 and l.farmer_id=$2 and l.status='published')
       and not exists (select 1 from kissan.inspection_requests i where i.listing_id=$1 and i.status <> 'cancelled')`,
      [listingId, user.id])
    if (!quote) throw new HttpError(409, 'inspection_unavailable')
    res.set('Cache-Control', 'no-store').json(quote)
  })
  router.get('/inspections/:id/payment-receipt', async (req, res) => {
    const user = await account(req.cookies[cookie])
    const id = z.uuid().parse(req.params.id)
    const { rows: [fee] } = await database().query(
      `select f.payment_receipt from kissan.inspection_fee_records f
       join kissan.inspection_requests i on i.id=f.request_id
       where i.id=$1 and f.payment_receipt is not null and (i.farmer_id=$2 or $3='admin' or
         ($3='inspector' and exists (select 1 from kissan.inspection_assignments a
           where a.request_id=i.id and a.inspector_id=$2 and a.status in ('offered','accepted','completed'))))`,
      [id, user.id, user.role])
    if (!fee) throw new HttpError(404, 'not_found')
    res.set('Cache-Control', 'private, no-store').type('jpeg').send(fee.payment_receipt)
  })
  router.get('/crops/:id/report', async (req, res) => {
    const user = await account(req.cookies[cookie])
    const id = z.uuid().parse(req.params.id)
    const { rows: [result] } = await database().query(
      `select i.id,i.reference::text,r.details,r.created_at from kissan.inspection_reports r
       join kissan.inspection_requests i on i.id=r.request_id
       join kissan.crop_listings l on l.id=i.listing_id
       where l.id=$1 and (l.farmer_id=$2 or $3='admin' or ($3='buyer' and l.status='published'))`, [id, user.id, user.role])
    res.json(result ?? null)
  })
  router.post('/inspections/availability', async (req, res) => {
    const user = await account(req.cookies[cookie])
    if (user.role !== 'inspector') throw new HttpError(403, 'forbidden')
    const input = z.discriminatedUnion('available', [
      point.extend({ available: z.literal(true) }), z.object({ available: z.literal(false) }),
    ]).parse(req.body)
    await database().query(
      'update kissan.inspector_profiles set available=$2,latitude=$3,longitude=$4 where user_id=$1',
      [user.id, input.available, input.available ? input.latitude : null, input.available ? input.longitude : null])
    res.status(204).end()
  })
  router.post('/inspections', async (req, res) => {
    const user = await account(req.cookies[cookie])
    if (user.role !== 'farmer') throw new HttpError(403, 'forbidden')
    const input = point.extend({
      listingId: z.uuid(), feeAccepted: z.number().int().min(0).max(100000),
      address: z.string().trim().min(2).max(300), notes: z.string().trim().max(700),
      quantity: z.string().regex(/^\d{1,9}(?:\.\d{1,3})?$/).refine(value => Number(value) > 0),
      unit: z.enum(['kg','maund']),
      receipt: z.string().min(4).max(4 * 1024 * 1024).regex(/^[A-Za-z0-9+/]+={0,2}$/),
      receiptType: z.enum(['image/jpeg','image/png']),
    }).parse(req.body)
    const receipt = await decodeImage(Buffer.from(input.receipt, 'base64'), input.receiptType, { width: 240, height: 240 })
    if (receipt.length > 3 * 1024 * 1024) throw new HttpError(400, 'invalid_photo')
    const id = await transaction(async client => {
      const {rows:[quote]} = await client.query('select first_inspection_fee_pkr from kissan.marketplace_settings for share')
      if (input.feeAccepted!==quote.first_inspection_fee_pkr) throw new HttpError(409,'fee_changed')
      const { rows: [inspection] } = await client.query(
        `insert into kissan.inspection_requests(listing_id,farmer_id,latitude,longitude,visit_address,visit_notes,inspection_quantity,inspection_unit)
         select id,farmer_id,$3,$4,$5,$6,$7,$8 from kissan.crop_listings where id=$1 and farmer_id=$2 and status='published'
         on conflict (listing_id) where status <> 'cancelled' do nothing returning id`,
        [input.listingId, user.id, input.latitude, input.longitude, input.address, input.notes, input.quantity, input.unit])
      if (!inspection) throw new HttpError(409, 'inspection_unavailable')
      await client.query("insert into kissan.inspection_fee_records(request_id,quoted_amount_pkr,payment_receipt,review_status) values($1,$2,$3,'pending')",
        [inspection.id,quote.first_inspection_fee_pkr,receipt])
      await client.query("insert into kissan.audit_logs(actor_id,action) values($1,'inspection_requested')", [user.id])
      return inspection.id
    })
    res.status(201).json({ id })
  })
  router.post('/inspections/:id/payment-review', async (req, res) => {
    const user = await account(req.cookies[cookie])
    if (user.role !== 'admin') throw new HttpError(403, 'forbidden')
    const id = z.uuid().parse(req.params.id)
    const { decision } = z.object({ decision: z.enum(['approved','rejected']) }).parse(req.body)
    await transaction(async client => {
      const { rows: [job] } = await client.query(
        `select i.farmer_id,i.latitude,i.longitude from kissan.inspection_requests i
         join kissan.inspection_fee_records f on f.request_id=i.id
         where i.id=$1 and i.status='requested' and f.review_status='pending' and f.payment_receipt is not null
         for update of i`, [id])
      if (!job) throw new HttpError(409, 'inspection_changed')
      const review = await client.query(
        "update kissan.inspection_fee_records set review_status=$2,reviewed_by=$3,reviewed_at=now() where request_id=$1 and review_status='pending'",
        [id, decision, user.id])
      if (!review.rowCount) throw new HttpError(409, 'inspection_changed')
      await client.query('insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,$3)',
        [user.id, job.farmer_id, 'inspection_payment_' + decision])
      await client.query('insert into kissan.notifications(user_id,category) values($1,$2)',
        [job.farmer_id, 'inspection_payment_' + decision])
      if (decision === 'approved') await assign(client, id, job.farmer_id, job.latitude, job.longitude)
      else await client.query("update kissan.inspection_requests set status='cancelled' where id=$1", [id])
    })
    res.status(204).end()
  })
  router.post('/inspections/:id/action', async (req, res) => {
    const user = await account(req.cookies[cookie])
    if (user.role !== 'inspector') throw new HttpError(403, 'forbidden')
    const id = z.uuid().parse(req.params.id)
    const input = z.discriminatedUnion('action', [
      z.object({ action: z.enum(['accept','reject','arrive']) }),
      z.object({ action: z.literal('schedule'), visit: z.iso.datetime() }),
      z.object({ action: z.literal('submit'), report }),
    ]).parse(req.body)
    await transaction(async client => {
      const { rows: [job] } = await client.query(
        `select i.*,a.status as assignment_status,a.expires_at>now() as awaiting_reply
         from kissan.inspection_requests i join kissan.inspection_assignments a on i.id=a.request_id
         where i.id=$1 and a.inspector_id=$2 for update of i,a`, [id, user.id])
      if (!job) throw new HttpError(404, 'not_found')
      let next: string
      if (input.action === 'accept' || input.action === 'reject') {
        if (job.status !== 'offered' || job.assignment_status !== 'offered' || !job.awaiting_reply) {
          throw new HttpError(409, 'inspection_changed')
        }
        next = input.action === 'accept' ? 'accepted' : 'requested'
        await client.query('update kissan.inspection_assignments set status=$3 where request_id=$1 and inspector_id=$2',
          [id, user.id, input.action === 'accept' ? 'accepted' : 'rejected'])
      } else {
        if (job.assignment_status !== 'accepted') throw new HttpError(409, 'inspection_changed')
        if (input.action === 'schedule' && ['accepted','scheduled'].includes(job.status)) {
          if (new Date(input.visit).getTime() <= Date.now()) throw new HttpError(400, 'invalid_input')
          await client.query('update kissan.inspection_requests set visit_at=$2 where id=$1', [id, input.visit])
          next = 'scheduled'
        } else if (input.action === 'arrive' && ['accepted','scheduled'].includes(job.status)) {
          next = 'on_site'
        } else if (input.action === 'submit' && job.status === 'on_site') {
          const evidence = await client.query('select 1 from kissan.inspection_report_photos where request_id=$1 limit 1',[id])
          if(!evidence.rowCount) throw new HttpError(409,'inspection_evidence_required')
          await client.query('insert into kissan.inspection_reports(request_id,inspector_id,details) values($1,$2,$3)',
            [id, user.id, input.report])
          await client.query("update kissan.inspection_assignments set status='completed' where request_id=$1 and inspector_id=$2", [id, user.id])
          next = 'completed'
        } else throw new HttpError(409, 'inspection_changed')
      }
      await client.query('update kissan.inspection_requests set status=$2 where id=$1', [id, next])
      if (input.action === 'reject') await assign(client, id, job.farmer_id, job.latitude, job.longitude)
      await client.query('insert into kissan.notifications(user_id,category) values($1,$2)', [job.farmer_id, 'inspection_' + next])
      await client.query('insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,$3)',
        [user.id, job.farmer_id, 'inspection_' + input.action])
    })
    res.status(204).end()
  })
  return router
}

export function dispatchInspections() {
  return transaction(async client => {
    const { rows: jobs } = await client.query(
      `select i.id,i.farmer_id,i.latitude,i.longitude from kissan.inspection_requests i
       join kissan.inspection_fee_records f on f.request_id=i.id
       where f.review_status in ('legacy','approved') and
       (i.status='requested' or (i.status='offered' and exists(select 1 from kissan.inspection_assignments a
       where a.request_id=i.id and a.status='offered' and a.expires_at<=now())))
       order by i.created_at limit 25 for update of i skip locked`)
    for (const job of jobs) {
      await client.query("update kissan.inspection_assignments set status='expired' where request_id=$1 and status='offered' and expires_at<=now()", [job.id])
      await assign(client, job.id, job.farmer_id, job.latitude, job.longitude)
    }
  })
}

