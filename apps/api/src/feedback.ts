import express from 'express'
import { z } from 'zod'
import { database, HttpError, transaction } from './database.js'
import { recheckManagedOrder } from './managed-agreements.js'

type Actor = { id: string; role: string }
const star = z.number().int().min(1).max(5)
const feedback = z.string().trim().max(2000)
const states = z.enum(['under_review','awaiting_response','resolved','closed'])
const reasons = z.enum(['incorrect_inspection','inspector_misconduct','payment_not_received','incorrect_quality',
  'incorrect_quantity','delivery_problem','agreement_disagreement','other'])

export function feedbackRoutes(account: (token: unknown) => Promise<Actor>, cookie: string) {
  const router = express.Router()
  router.get('/disputes', async (req, res) => {
    const user = await account(req.cookies[cookie])
    const { rows } = await database().query(
      `select d.id,d.category,d.status,d.description,d.created_at,o.reference::text as order_reference,
       i.reference::text as inspection_reference, u.response
       from kissan.disputes d left join kissan.orders o on o.id=d.order_id
       left join kissan.inspection_requests i on i.id=d.inspection_id
       left join lateral (select response from kissan.dispute_updates where dispute_id=d.id order by created_at desc limit 1) u on true
       left join kissan.purchase_agreements g on g.id=o.agreement_id
       left join kissan.offers offer on offer.id=g.offer_id left join kissan.crop_listings listing on listing.id=offer.listing_id
       where d.reporter_id=$1 or $2='admin' or offer.buyer_id=$1 or listing.farmer_id=$1
       order by d.created_at desc limit 50`, [user.id,user.role])
    res.json(rows)
  })
  router.post('/disputes', async (req, res) => {
    const user = await account(req.cookies[cookie])
    const input = z.object({
      kind: z.enum(['order','inspection']), referenceId: z.uuid(), category: reasons,
      description: z.string().trim().min(5).max(3000),
    }).parse(req.body)
    await transaction(async client => {
      if (input.kind === 'order') {
        const order = await client.query("select id from kissan.orders where id=$1 and status<>'completed' for update",[input.referenceId])
        if (!order.rowCount) throw new HttpError(409,'order_changed')
      }
      const result = input.kind === 'order' ? await client.query(
        `insert into kissan.disputes(order_id,reporter_id,category,description)
         select r.id,$2,$3,$4 from kissan.orders r join kissan.purchase_agreements g on g.id=r.agreement_id
         join kissan.offers o on o.id=g.offer_id join kissan.crop_listings l on l.id=o.listing_id
         where r.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2) returning id`,
        [input.referenceId,user.id,input.category,input.description]) : await client.query(
        `insert into kissan.disputes(inspection_id,reporter_id,category,description)
         select i.id,$2,$3,$4 from kissan.inspection_requests i where i.id=$1 and i.farmer_id=$2 returning id`,
        [input.referenceId,user.id,input.category,input.description])
      if (!result.rowCount) throw new HttpError(404,'not_found')
      await client.query(
        "insert into kissan.notifications(user_id,category) select id,'dispute_opened' from kissan.users where role='admin' and status='active'")
      await client.query("insert into kissan.audit_logs(actor_id,action) values($1,'dispute_opened')",[user.id])
    })
    res.status(201).json({ ok: true })
  })
  router.post('/disputes/:id', async (req,res) => {
    const user = await account(req.cookies[cookie])
    if (user.role !== 'admin') throw new HttpError(403,'forbidden')
    const id = z.uuid().parse(req.params.id)
    const { status, response } = z.object({ status: states, response: z.string().trim().min(5).max(3000) }).parse(req.body)
    await transaction(async client => {
      await client.query('select o.id from kissan.orders o join kissan.disputes d on d.order_id=o.id where d.id=$1 for update of o',[id])
      const { rows: [item] } = await client.query(
        "update kissan.disputes set status=$2 where id=$1 and status<>'closed' returning reporter_id,order_id",[id,status])
      if (!item) throw new HttpError(409,'dispute_unavailable')
      await client.query('insert into kissan.dispute_updates(dispute_id,admin_id,status,response) values($1,$2,$3,$4)',[id,user.id,status,response])
      await client.query("insert into kissan.notifications(user_id,category) values($1,'dispute_updated')",[item.reporter_id])
      await client.query("insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,'dispute_updated')",[user.id,item.reporter_id])
      if (item.order_id) await recheckManagedOrder(client,item.order_id,user.id)
    })
    res.status(204).end()
  })
  router.post('/reviews/:kind/:id', async (req,res) => {
    const user = await account(req.cookies[cookie])
    const id = z.uuid().parse(req.params.id)
    const kind = z.enum(['order','inspection']).parse(req.params.kind)
    const schema = z.object({ communication: star, overall: star })
    const input = z.object({ scores: kind === 'order' ?
      schema.extend({ quality:star, accuracy:star, delivery:star }) :
      schema.extend({ professionalism:star, punctuality:star, process:star }), feedback }).parse(req.body)
    await transaction(async client => {
      const {rows:[review]} = kind === 'order' ? await client.query(
        `insert into kissan.farmer_reviews(order_id,buyer_id,farmer_id,scores,feedback)
         select r.id,$2,l.farmer_id,$3,$4 from kissan.orders r join kissan.purchase_agreements g on g.id=r.agreement_id
         join kissan.offers o on o.id=g.offer_id join kissan.crop_listings l on l.id=o.listing_id
         where r.id=$1 and o.buyer_id=$2 and r.status='completed' on conflict do nothing returning farmer_id as subject`,
        [id,user.id,input.scores,input.feedback]) : await client.query(
        `insert into kissan.inspector_reviews(inspection_id,farmer_id,inspector_id,scores,feedback)
         select i.id,$2,r.inspector_id,$3,$4 from kissan.inspection_requests i join kissan.inspection_reports r on i.id=r.request_id
         where i.id=$1 and i.farmer_id=$2 and i.status='completed' on conflict do nothing returning inspector_id as subject`,
        [id,user.id,input.scores,input.feedback])
      if (!review) throw new HttpError(409,'review_unavailable')
      await client.query("insert into kissan.notifications(user_id,category) values($1,'review_received')",[review.subject])
    })
    res.status(201).json({ ok: true })
  })
  router.get('/reviews', async (req,res) => {
    const user=await account(req.cookies[cookie])
    const {rows}=await database().query(
      `select result.*, round(avg((scores->>'overall')::numeric) over(partition by kind),1)::text as average,
       count(*) over(partition by kind)::int as count from (
         select order_id as id,'farmer' as kind,scores,feedback,created_at,moderated_at,moderation_reason
         from kissan.farmer_reviews where $2='admin' or (farmer_id=$1 and moderated_at is null)
         union all select inspection_id as id,'inspector' as kind,scores,feedback,created_at,moderated_at,moderation_reason
         from kissan.inspector_reviews where $2='admin' or (inspector_id=$1 and moderated_at is null)
       ) result order by created_at desc limit 50`,[user.id,user.role])
    res.json(rows)
  })
  router.post('/admin/reviews/:kind/:id',async(req,res)=>{
    const user=await account(req.cookies[cookie])
    if(user.role!=='admin')throw new HttpError(403,'forbidden')
    const kind=z.enum(['farmer','inspector']).parse(req.params.kind)
    const id=z.uuid().parse(req.params.id)
    const {reason}=z.object({reason:z.string().trim().min(5).max(800)}).parse(req.body)
    await transaction(async client=>{
      const sql=kind==='farmer'?
        'update kissan.farmer_reviews set moderated_at=now(),moderation_reason=$2 where order_id=$1 and moderated_at is null returning farmer_id as subject':
        'update kissan.inspector_reviews set moderated_at=now(),moderation_reason=$2 where inspection_id=$1 and moderated_at is null returning inspector_id as subject'
      const {rows:[review]}=await client.query(sql,[id,reason])
      if(!review)throw new HttpError(409,'review_unavailable')
      await client.query("insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,'review_moderated')",[user.id,review.subject])
    })
    res.status(204).end()
  })
  return router
}

