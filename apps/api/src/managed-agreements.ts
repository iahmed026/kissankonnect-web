import { createHash, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import express from 'express'
import type { Request, Router } from 'express'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { cnic, existingPassword } from '../../../packages/shared/accounts.js'
import { agreementAmount, decimal, fulfillmentAction, managedAgreementTemplate, managedTerms, scaled } from '../../../packages/shared/agreement-fulfillment.js'
import type { FulfillmentAction, ManagedTerms } from '../../../packages/shared/agreement-fulfillment.js'
import { database, HttpError, transaction } from './database.js'
import { decodeImage, privatePhotos } from './photos.js'

type Actor = { id: string; name: string; role: string }
type Party = 'farmer' | 'buyer'
type Entry = { id: string; actor_id: string; version: number; detail: FulfillmentAction }
type Agreement = {
  id: string; reference: string; offer_id: string; status: string; farmer_id: string; buyer_id: string
  active_version: number | null; document_version: number; order_id: string | null; order_status: string | null
  document: { total: string; crop: string; quantity: string; unit: string }
}
const query = `select g.id,g.reference::text,g.offer_id,g.status,g.active_version,g.document_version,g.document,
  l.farmer_id,o.buyer_id,r.id as order_id,r.status as order_status
  from kissan.purchase_agreements g join kissan.offers o on o.id=g.offer_id
  join kissan.crop_listings l on l.id=o.listing_id left join kissan.orders r on r.agreement_id=g.id
  where g.id=$1 and g.document->>'templateVersion'='${managedAgreementTemplate}'`
const conflict = (code: string) => new HttpError(409, code)
const audit = (client: PoolClient, id: string, action: string) =>
  client.query('insert into kissan.audit_logs(actor_id,action) values($1,$2)', [id, action])
function notifyAcceptance(client: PoolClient,row: Agreement,ids: string[],ready: boolean) {
  const reference='AG-'+row.reference
  return client.query(`insert into kissan.notifications(user_id,category,body,href)
    select id,$2,case when language='ur' then $3 else $4 end,'/'||role||'#agreements'
    from kissan.users where id=any($1::uuid[])`,[ids,ready?'agreement_activated':'agreement_approval_needed',
    ready?`دونوں فریقوں نے ${reference} منظور کر لیا ہے۔ معاہدوں سے پی ڈی ایف ڈاؤن لوڈ کریں۔`:
      `${reference} منظوری کے لیے تیار ہے۔ شرائط دیکھیں اور اپنے اکاؤنٹ سے تصدیق کریں۔`,
    ready?`Both parties approved ${reference}. Download the PDF from Agreements.`:
      `${reference} is ready for your approval. Review the terms and confirm with your account details.`])
}
const consent = z.object({ name:z.string().trim().min(2).max(160), cnic, password:existingPassword,
  accepted:z.literal(true), version:z.number().int().positive(), hash:z.string().regex(/^[a-f0-9]{64}$/) })

async function lockAgreement(client: PoolClient, id: string, user: Actor) {
  const offer = await client.query(`select o.id from kissan.offers o join kissan.purchase_agreements g on g.offer_id=o.id
    join kissan.crop_listings l on l.id=o.listing_id where g.id=$1 and (l.farmer_id=$2 or o.buyer_id=$2) for update of o`, [id,user.id])
  if (!offer.rowCount) throw new HttpError(404,'not_found')
  const {rows:[row]} = await client.query<Agreement>(query + ' for update of g', [id])
  if (!row) throw new HttpError(404,'not_found')
  const party: Party = user.id === row.farmer_id ? 'farmer' : 'buyer'
  if (party !== user.role) throw new HttpError(403,'forbidden')
  if (row.order_id) {
    const {rows:[order]} = await client.query('select status from kissan.orders where id=$1 for update', [row.order_id])
    row.order_status=order.status
  }
  return {row,party}
}

async function entries(client: PoolClient, orderId: string) {
  return (await client.query<Entry>('select id,actor_id,version,detail from kissan.agreement_actions where order_id=$1 order by created_at,id',[orderId])).rows
}
const sumReceived = (records: Entry[]) => records.reduce((total, entry) =>
  total + (entry.detail.kind === 'receipt' ? scaled(entry.detail.quantity, 3) : 0n), 0n)

function latestPair(records: Entry[], version: number, kind: 'outcome' | 'cancellation', row: Agreement) {
  const after = kind === 'outcome' ? records.reduce((index,entry,i)=>['shipment','receipt'].includes(entry.detail.kind)?i:index,-1) : -1
  const relevant = records.slice(after+1).filter(entry => entry.version === version && entry.detail.kind === kind).reverse()
  const farmer = relevant.find(entry => entry.actor_id === row.farmer_id)?.detail
  const buyer = relevant.find(entry => entry.actor_id === row.buyer_id)?.detail
  return farmer && buyer && isDeepStrictEqual(farmer,buyer) ? farmer : undefined
}

async function reconcileStock(client:PoolClient,row:Agreement,records:Entry[],cancelled:boolean) {
  const handedOver=records.reduce((sum,entry)=>sum+
    (entry.detail.kind==='shipment'?scaled(entry.detail.quantity,3):0n),0n)
  const quantity=cancelled?handedOver:sumReceived(records)
  const agreed=scaled(row.document.quantity,3)
  const consumed=quantity>agreed?agreed:quantity
  const updated=await client.query(`update kissan.stock_reservations set status=$2,
    quantity=case when $3::numeric>0 then $3::numeric else quantity end where offer_id=$1 and status='held'`,
    [row.offer_id,consumed>0n?'sold':'released',decimal(consumed,3)])
  if(!updated.rowCount) throw conflict('reservation_unavailable')
}

async function evaluateCompletion(client: PoolClient, row: Agreement, terms: ManagedTerms, records: Entry[], actor: string) {
  if (row.status !== 'active' || !row.active_version || !row.order_id) return
  const outcome = latestPair(records, row.active_version, 'outcome', row)
  if (outcome?.kind !== 'outcome' || !outcome.obligationsResolved) return
  const shipments = records.filter(entry => entry.detail.kind === 'shipment')
  const receipts = records.flatMap(entry => entry.detail.kind === 'receipt' ? [entry.detail] : [])
  if (!shipments.length || shipments.some(entry => !receipts.some(receipt => receipt.shipmentId === entry.id))) return
  if (scaled(outcome.quantity,3) !== sumReceived(records)) return
  const amount = agreementAmount(row.document.total,terms)
  const adjustment = scaled(outcome.adjustment ?? '0',2)
  const paid = records.reduce((total,entry) =>
    total + (entry.detail.kind === 'payment_review' ? scaled(entry.detail.received,2) : 0n),0n)
  if (adjustment > amount || paid < amount-adjustment) return
  const disputes = await client.query("select 1 from kissan.disputes where order_id=$1 and status not in ('resolved','closed') limit 1",[row.order_id])
  if (disputes.rowCount) return
  await reconcileStock(client,row,records,false)
  await client.query("update kissan.orders set status='completed',completed_at=now() where id=$1",[row.order_id])
  await client.query(`insert into kissan.payment_receipts(order_id,receipt) select id,
    jsonb_build_object('order',reference::text,'agreement',$2::text,'total',$3::text,'basis','participant_confirmed_external_payment')
    from kissan.orders where id=$1 on conflict do nothing`,[row.order_id,row.reference,decimal(paid,2)])
  await audit(client,actor,'managed_agreement_completed')
}

export async function recheckManagedOrder(client: PoolClient, orderId: string, actor: string) {
  const {rows:[order]} = await client.query('select agreement_id,status from kissan.orders where id=$1',[orderId])
  if (!order || order.status === 'completed') return
  const {rows:[row]} = await client.query<Agreement>(query,[order.agreement_id])
  if (!row?.active_version) return
  const {rows:[version]} = await client.query('select terms from kissan.agreement_versions where agreement_id=$1 and version=$2',[row.id,row.active_version])
  await evaluateCompletion(client,row,version.terms,await entries(client,orderId),actor)
}

async function notifyReceipt(client: PoolClient, row: Agreement, receiptId:string, receipt: Extract<FulfillmentAction,{kind:'receipt'}>, records: Entry[]) {
  const {rows:users} = await client.query('select id,language from kissan.users where id=any($1::uuid[])',[[row.buyer_id,row.farmer_id]])
  const remaining = scaled(row.document.quantity,3)-sumReceived(records)
  const urCrop: Record<string,string> = { wheat:'گندم', rice:'چاول', maize:'مکئی' }
  for (const user of users) {
    const farmer = user.id === row.farmer_id
    const urdu = user.language === 'ur'
    const unit = urdu ? row.document.unit === 'maund' ? 'من' : 'کلوگرام' : row.document.unit
    const crop = urdu ? urCrop[row.document.crop] ?? row.document.crop : row.document.crop
    const summary = `${receipt.quantity} ${unit} ${crop}`
    let body = urdu
      ? (farmer ? `خریدار نے معاہدے AG-${row.reference} کے لیے ${summary} کی وصولی کی تصدیق کی۔ مقدار اور حالت دیکھنے کے لیے میرے معاہدے کھولیں۔`
        : `آپ نے معاہدے AG-${row.reference} کے لیے ${summary} کی وصولی کی تصدیق کی۔ ترسیل کا ریکارڈ دیکھنے کے لیے خریداری کے معاہدے کھولیں۔`)
      : (farmer ? `The buyer confirmed receipt of ${receipt.quantity} ${unit} of ${crop} for agreement AG-${row.reference}. Open My Agreements to review the quantity and condition.`
        : `You confirmed receipt of ${receipt.quantity} ${unit} of ${crop} for agreement AG-${row.reference}. Open Purchase Agreements to review your delivery record.`)
    if (remaining > 0n) body += urdu ? ` باقی مقدار: ${decimal(remaining,3)} ${unit}۔` : ` Remaining: ${decimal(remaining,3)} ${unit}.`
    if (receipt.discrepancy) body += (urdu ? ' وصولی میں فرق: ' : ' Discrepancy: ') + receipt.discrepancy.slice(0,160)
    const shipment = records.find(entry=>entry.id===receipt.shipmentId)?.detail
    if (shipment?.kind === 'shipment' && scaled(shipment.quantity,3) !== scaled(receipt.quantity,3)) {
      const difference = scaled(receipt.quantity,3) - scaled(shipment.quantity,3)
      body += urdu ? ` ${difference < 0n ? 'کمی' : 'زائد مقدار'}: ${decimal(difference < 0n ? -difference : difference,3)} ${unit}۔`
        : ` ${difference < 0n ? 'Shortage' : 'Excess'}: ${decimal(difference < 0n ? -difference : difference,3)} ${unit}.`
    }
    await client.query(`insert into kissan.notifications(user_id,category,body,href,receipt_action_id)
      values($1,'shipment_received',$2,$3,$4) on conflict (receipt_action_id,user_id)
      where receipt_action_id is not null do nothing`,
      [user.id, body, '/' + (farmer ? 'farmer' : 'buyer') + '#agreements',receiptId])
  }
}

export function addManagedAgreements(router: Router, session: (req: Request) => Promise<Actor>,
  reauthenticate: (actor: Actor, input: z.infer<typeof consent>) => Promise<void>) {
  router.get('/agreement-verification/:token', async (req,res) => {
    const token = z.uuid().parse(req.params.token)
    const {rows:[record]} = await database().query(`select g.reference::text,v.version,v.issued_at,
      case when r.status='completed' and g.status='active' then 'completed' else g.status end status,
      v.version<g.active_version as superseded
      from kissan.agreement_versions v join kissan.purchase_agreements g on g.id=v.agreement_id
      left join kissan.orders r on r.agreement_id=g.id where v.verification_id=$1 and v.issued_at is not null`,[token])
    if (!record) throw new HttpError(404,'not_found')
    res.set('Cache-Control','no-store').json(record)
  })
  const evidenceAccess = `from kissan.agreement_actions a join kissan.orders r on r.id=a.order_id
    join kissan.purchase_agreements g on g.id=r.agreement_id join kissan.offers o on o.id=g.offer_id
    join kissan.crop_listings l on l.id=o.listing_id`
  router.get('/agreement-actions/:id/evidence',async(req,res)=>{
    const user=await session(req)
    const id=z.uuid().parse(req.params.id)
    const {rows}=await database().query(`select e.id ${evidenceAccess} join kissan.agreement_evidence e on e.action_id=a.id
      where a.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2) order by e.created_at`,[id,user.id])
    res.set('Cache-Control','no-store').json(rows)
  })
  router.get('/agreement-evidence/:id',async(req,res)=>{
    const user=await session(req)
    const id=z.uuid().parse(req.params.id)
    const {rows:[file]}=await database().query(`select e.object_path ${evidenceAccess} join kissan.agreement_evidence e on e.action_id=a.id
      where e.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2)`,[id,user.id])
    if(!file) throw new HttpError(404,'not_found')
    const image=await privatePhotos().fetch(file.object_path)
    if(!image.ok) throw new HttpError(503,'storage_unavailable')
    res.set('Cache-Control','no-store').type('jpeg').send(Buffer.from(await image.arrayBuffer()))
  })
  router.post('/agreement-actions/:id/evidence',express.raw({type:['image/jpeg','image/png'],limit:'3mb'}),async(req,res)=>{
    const user=await session(req)
    const id=z.uuid().parse(req.params.id)
    const access=`select a.id ${evidenceAccess} where a.id=$1 and a.actor_id=$2 and (o.buyer_id=$2 or l.farmer_id=$2)
      and a.kind in ('shipment','receipt','payment','remark')`
    if(!(await database().query(access,[id,user.id])).rowCount) throw new HttpError(404,'not_found')
    const body=await decodeImage(req.body,req.get('Content-Type'))
    const path=user.id+'/agreements/'+id+'/'+randomUUID()+'.jpg'
    const storage=privatePhotos()
    const uploaded=await storage.fetch(path,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:new Uint8Array(body)})
    if(!uploaded.ok) throw new HttpError(503,'storage_unavailable')
    try {
      await transaction(async client=>{
        if(!(await client.query(access+' for update of a',[id,user.id])).rowCount) throw new HttpError(404,'not_found')
        const {rows:[row]}=await client.query('select count(*)::int as count from kissan.agreement_evidence where action_id=$1',[id])
        if(row.count>=8) throw conflict('evidence_limit')
        await client.query('insert into kissan.agreement_evidence(action_id,object_path) values($1,$2)',[id,path])
        await audit(client,user.id,'managed_agreement_evidence_uploaded')
      })
    } catch(error) {
      await storage.fetch(path,{method:'DELETE'}).catch(()=>undefined)
      throw error
    }
    res.status(201).json({ok:true})
  })
  router.post('/agreements/:id/versions', async (req,res) => {
    const user = await session(req)
    const id = z.uuid().parse(req.params.id)
    const input = z.object({ baseVersion:z.number().int().nonnegative(), terms:managedTerms }).parse(req.body)
    const version = await transaction(async client => {
      const {row,party} = await lockAgreement(client,id,user)
      if (row.status === 'cancelled' || row.order_status === 'completed' || !row.active_version && party !== 'buyer') throw conflict('agreement_changed')
      const {rows:[pending]} = await client.query('select version,document_hash from kissan.agreement_versions where agreement_id=$1 order by version desc limit 1',[id])
      const hash = createHash('sha256').update(JSON.stringify([id,row.document,input.terms])).digest('hex')
      if (pending?.document_hash === hash) return pending.version
      if ((pending?.version ?? 0) !== input.baseVersion) throw conflict('agreement_changed')
      if (scaled(input.terms.advance,2)>agreementAmount(row.document.total,input.terms)) throw conflict('invalid_advance')
      const next = (pending?.version ?? 0)+1
      await client.query('insert into kissan.agreement_versions(agreement_id,version,terms,document_hash) values($1,$2,$3,$4)',
        [id,next,input.terms,hash])
      await client.query('update kissan.purchase_agreements set document_version=$2 where id=$1',[id,next])
      await audit(client,user.id,'managed_agreement_terms_proposed')
      await notifyAcceptance(client,row,[party==='buyer'?row.farmer_id:row.buyer_id],false)
      return next
    })
    res.status(201).json({version})
  })
  router.post('/agreements/:id/consent', async (req,res) => {
    const user = await session(req)
    const id = z.uuid().parse(req.params.id)
    const input = consent.parse(req.body)
    const {rows:[authorized]} = await database().query<Agreement>(query+' and (l.farmer_id=$2 or o.buyer_id=$2)',[id,user.id])
    if (!authorized) throw new HttpError(404,'not_found')
    if (authorized.document_version!==input.version || authorized.status==='cancelled') throw conflict('agreement_changed')
    const existing=await database().query(`select 1 from kissan.agreement_signatures
      where agreement_id=$1 and user_id=$2 and document_version=$3 and document_hash=$4`,[id,user.id,input.version,input.hash])
    if(existing.rowCount) { res.status(204).end(); return }
    await reauthenticate(user,input)
    const issued = await transaction(async client => {
      const {row,party} = await lockAgreement(client,id,user)
      if (row.status==='cancelled' || row.order_status==='completed' || row.document_version!==input.version) throw conflict('agreement_changed')
      const {rows:[version]} = await client.query('select document_hash,terms from kissan.agreement_versions where agreement_id=$1 and version=$2',[id,input.version])
      if (!version || version.document_hash!==input.hash) throw conflict('agreement_changed')
      const reservation = await client.query("select offer_id from kissan.stock_reservations where offer_id=$1 and status='held' and expires_at>now() for update",[row.offer_id])
      if (!reservation.rowCount) throw conflict('reservation_expired')
      const signed = await client.query(`insert into kissan.agreement_signatures(agreement_id,user_id,document_version,document_hash,consent,party_role)
        values($1,$2,$3,$4,true,$5) on conflict do nothing`,[id,user.id,input.version,input.hash,party])
      if (!signed.rowCount) return null
      await audit(client,user.id,'managed_agreement_accepted')
      const {rows:[count]} = await client.query('select count(*)::int as total from kissan.agreement_signatures where agreement_id=$1 and document_version=$2',[id,input.version])
      if (count.total!==2) return null
      await client.query("update kissan.purchase_agreements set status='active',active_version=$2,document_hash=$3 where id=$1",[id,input.version,input.hash])
      await client.query('update kissan.agreement_versions set issued_at=now() where agreement_id=$1 and version=$2',[id,input.version])
      await client.query("update kissan.stock_reservations set expires_at='infinity' where offer_id=$1",[row.offer_id])
      await client.query('insert into kissan.orders(agreement_id) values($1) on conflict do nothing',[id])
      await audit(client,user.id,'managed_agreement_activated')
      await notifyAcceptance(client,row,[row.farmer_id,row.buyer_id],true)
      return input.version
    })
    res.status(issued ? 200 : 204)
    if (issued) res.json({issued})
    else res.end()
  })
  router.post('/agreements/:id/actions', async (req,res) => {
    const user = await session(req)
    const id = z.uuid().parse(req.params.id)
    const {key,version,action} = z.object({key:z.uuid(),version:z.number().int().positive(),action:fulfillmentAction}).parse(req.body)
    await transaction(async client => {
      const {row,party} = await lockAgreement(client,id,user)
      const previous = await client.query('select 1 from kissan.agreement_actions where id=$1 and order_id=$2 and actor_id=$3 and version=$4 and detail=$5',
        [key,row.order_id,user.id,version,action])
      if (previous.rowCount) return
      if (!row.order_id || row.status!=='active' || row.active_version!==version || row.order_status==='completed') throw conflict('agreement_changed')
      const {rows:[signed]} = await client.query('select terms from kissan.agreement_versions where agreement_id=$1 and version=$2',[id,version])
      const records = await entries(client,row.order_id)
      if ((['shipment','payment_review'].includes(action.kind) && party!=='farmer') ||
          (['receipt','payment'].includes(action.kind) && party!=='buyer')) throw new HttpError(403,'forbidden')
      if (action.kind==='receipt') {
        const shipment = records.find(entry=>entry.id===action.shipmentId)?.detail
        if (shipment?.kind!=='shipment' || Date.parse(action.at)<Date.parse(shipment.at)) throw conflict('shipment_unavailable')
        if (records.some(entry=>entry.detail.kind==='receipt' && entry.detail.shipmentId===action.shipmentId)) throw conflict('receipt_already_recorded')
        if ((!action.matches || scaled(action.quantity,3)!==scaled(shipment.quantity,3)) && !action.discrepancy) throw conflict('discrepancy_required')
      }
      if (action.kind==='payment_review') {
        const payment = records.find(entry=>entry.id===action.paymentId)?.detail
        if (payment?.kind!=='payment' || records.some(entry=>entry.detail.kind==='payment_review' && entry.detail.paymentId===action.paymentId))
          throw conflict('payment_unavailable')
        if (!action.mismatch && scaled(action.received,2)!==scaled(payment.amount,2)) throw conflict('payment_mismatch')
        if (action.mismatch && !action.notes) throw conflict('discrepancy_required')
      }
      if (action.kind==='outcome') {
        const expected = scaled(row.document.quantity,3)
        const received = sumReceived(records)
        if (scaled(action.adjustment??'0',2)>agreementAmount(row.document.total,signed.terms)) throw conflict('invalid_adjustment')
        if (!records.some(entry=>entry.detail.kind==='receipt') || scaled(action.quantity,3)!==received) throw conflict('delivery_incomplete')
        if ((received!==expected || records.some(entry=>entry.detail.kind==='receipt' && (!entry.detail.matches || entry.detail.discrepancy)) ||
          scaled(action.adjustment??'0',2)>0n) && !action.resolution) throw conflict('discrepancy_required')
      }
      if(action.kind==='dispute_resolution') {
        const dispute=await client.query("select id from kissan.disputes where id=$1 and order_id=$2 and status not in ('resolved','closed') for update",
          [action.disputeId,row.order_id])
        if(!dispute.rowCount) throw conflict('dispute_unavailable')
      }
      const inserted = await client.query(`insert into kissan.agreement_actions(id,order_id,version,actor_id,kind,detail)
        values($1,$2,$3,$4,$5,$6) on conflict (id) do nothing`,[key,row.order_id,version,user.id,action.kind,action])
      if (!inserted.rowCount) throw conflict('request_key_reused')
      records.push({id:key,version,actor_id:user.id,detail:action})
      if (action.kind==='receipt') await notifyReceipt(client,row,key,action,records)
      if (action.kind==='dispute_resolution') {
        const other=records.slice().reverse().find(entry=>entry.actor_id!==user.id && entry.version===version &&
          entry.detail.kind==='dispute_resolution' && entry.detail.disputeId===action.disputeId)
        if(other && isDeepStrictEqual(other.detail,action)) {
          await client.query("update kissan.disputes set status='resolved' where id=$1",[action.disputeId])
          await audit(client,user.id,'managed_dispute_resolved')
        }
      }
      await audit(client,user.id,'managed_agreement_'+action.kind)
      if (action.kind==='cancellation' && latestPair(records,version,'cancellation',row)) {
        await reconcileStock(client,row,records,true)
        await client.query("update kissan.offers set status='cancelled',revision=revision+1 where id=$1",[row.offer_id])
        await client.query("update kissan.purchase_agreements set status='cancelled' where id=$1",[id])
        await audit(client,user.id,'managed_agreement_cancelled')
      } else await evaluateCompletion(client,row,signed.terms,records,user.id)
    })
    res.status(204).end()
  })
}
