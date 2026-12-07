import {randomUUID} from 'node:crypto'
import express from 'express'
import {z} from 'zod'
import {database,HttpError,transaction} from './database.js'
import {decodeImage,privatePhotos} from './photos.js'
type Actor={id:string;role:string}
const orderParties=`left join kissan.orders ord on ord.id=d.order_id
  left join kissan.purchase_agreements g on g.id=ord.agreement_id left join kissan.offers o on o.id=g.offer_id
  left join kissan.crop_listings l on l.id=o.listing_id`

export function disputeEvidence(account:(token:unknown)=>Promise<Actor>,cookie:string){
  const router=express.Router()
  router.get('/disputes/:id/evidence',async(req,res)=>{
    const user=await account(req.cookies[cookie])
    const id=z.uuid().parse(req.params.id)
    const {rows}=await database().query(
      `select e.id,e.created_at from kissan.dispute_evidence e join kissan.disputes d on d.id=e.dispute_id
       ${orderParties} where d.id=$1 and (d.reporter_id=$2 or $3='admin' or o.buyer_id=$2 or l.farmer_id=$2)
       order by e.created_at,e.id`,[id,user.id,user.role])
    res.json(rows)
  })
  router.get('/dispute-evidence/:id',async(req,res)=>{
    const user=await account(req.cookies[cookie])
    const id=z.uuid().parse(req.params.id)
    const {rows:[evidence]}=await database().query(
      `select e.object_path from kissan.dispute_evidence e join kissan.disputes d on d.id=e.dispute_id
       ${orderParties} where e.id=$1 and (d.reporter_id=$2 or $3='admin' or o.buyer_id=$2 or l.farmer_id=$2)`,[id,user.id,user.role])
    if(!evidence)throw new HttpError(404,'not_found')
    const file=await privatePhotos().fetch(evidence.object_path)
    if(!file.ok)throw new HttpError(503,'storage_unavailable')
    res.type('jpeg').send(Buffer.from(await file.arrayBuffer()))
  })
  router.post('/disputes/:id/evidence',express.raw({type:['image/jpeg','image/png'],limit:'3mb'}),async(req,res)=>{
    const user=await account(req.cookies[cookie])
    const id=z.uuid().parse(req.params.id)
    const owned=await database().query("select id from kissan.disputes where id=$1 and reporter_id=$2 and status<>'closed'",[id,user.id])
    if(!owned.rowCount)throw new HttpError(404,'not_found')
    const body=await decodeImage(req.body,req.get('Content-Type'))
    const path=user.id+'/disputes/'+id+'/'+randomUUID()+'.jpg'
    const storage=privatePhotos()
    const uploaded=await storage.fetch(path,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:new Uint8Array(body)})
    if(!uploaded.ok)throw new HttpError(503,'storage_unavailable')
    try{
      await transaction(async client=>{
        const access=await client.query("select id from kissan.disputes where id=$1 and reporter_id=$2 and status<>'closed' for update",[id,user.id])
        if(!access.rowCount)throw new HttpError(409,'dispute_unavailable')
        const {rows:[result]}=await client.query('select count(*)::int as count from kissan.dispute_evidence where dispute_id=$1',[id])
        if(result.count>=8)throw new HttpError(409,'evidence_limit')
        await client.query('insert into kissan.dispute_evidence(dispute_id,uploader_id,object_path) values($1,$2,$3)',[id,user.id,path])
        await client.query("insert into kissan.audit_logs(actor_id,action) values($1,'dispute_evidence_uploaded')",[user.id])
      })
    }catch(error){await storage.fetch(path,{method:'DELETE'}).catch(()=>undefined);throw error}
    res.status(201).json({ok:true})
  })
  return router
}

