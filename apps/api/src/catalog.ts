import express from 'express'
import { z } from 'zod'
import { database, HttpError, transaction } from './database.js'
import { privatePhotos } from './photos.js'

type Actor={id:string;role:string}
export function catalog(account:(token:unknown)=>Promise<Actor>,cookie:string){
  const router=express.Router()
  const current=(req:express.Request)=>account(req.cookies[cookie])
  const sendImage=async(path:string|undefined,res:express.Response)=>{
    if(!path)throw new HttpError(404,'not_found')
    const image=await privatePhotos().fetch(path)
    if(!image.ok)throw new HttpError(503,'storage_unavailable')
    res.type('jpeg').send(Buffer.from(await image.arrayBuffer()))
  }
  router.get('/crops/photos/:id',async(req,res)=>{
    const user=await current(req)
    const photo=z.uuid().parse(req.params.id)
    const {rows:[item]}=await database().query(
      `select p.object_path from kissan.ai_inspection_photos p join kissan.ai_inspections a on a.id=p.inspection_id
       join kissan.crop_listings l on l.id=a.listing_id
       where p.inspection_id=$1 and a.passed and a.revision=l.inspection_revision and (l.farmer_id=$2 or $3='admin' or ($3='buyer' and l.status='published'))`,[photo,user.id,user.role])
    await sendImage(item?.object_path,res)
  })
  router.get('/crops/:id/seller-photo',async(req,res)=>{
    const user=await current(req)
    if(user.role!=='buyer' && user.role!=='admin')throw new HttpError(403,'forbidden')
    const id=z.uuid().parse(req.params.id)
    const {rows:[item]}=await database().query(
      `select u.profile_photo_path from kissan.users u join kissan.crop_listings l on l.farmer_id=u.id
       where l.id=$1 and l.status='published' and u.status='active' and u.share_marketplace_profile`,[id])
    await sendImage(item?.profile_photo_path,res)
  })
  router.post('/crops/:id/save',async(req,res)=>{
    const user=await current(req)
    if(user.role!=='buyer')throw new HttpError(403,'forbidden')
    const id=z.uuid().parse(req.params.id)
    const {saved}=z.object({saved:z.boolean()}).parse(req.body)
    if(saved){
      const exists=await database().query("select 1 from kissan.crop_listings where id=$1 and status='published'",[id])
      if(!exists.rowCount)throw new HttpError(404,'not_found')
      await database().query('insert into kissan.saved_listings(buyer_id,listing_id) values($1,$2) on conflict do nothing',[user.id,id])
    }else await database().query('delete from kissan.saved_listings where buyer_id=$1 and listing_id=$2',[user.id,id])
    res.status(204).end()
  })
  router.post('/crops/:id/visibility',async(req,res)=>{
    const user=await current(req)
    if(!['farmer','admin'].includes(user.role))throw new HttpError(403,'forbidden')
    const id=z.uuid().parse(req.params.id)
    const {action}=z.object({action:z.enum(['pause','resume','remove'])}).parse(req.body)
    if(user.role==='admin'&&action!=='remove')throw new HttpError(403,'forbidden')
    await transaction(async client=>{
      const {rows:[listing]}=await client.query(
        "select status,farmer_id from kissan.crop_listings where id=$1 and (farmer_id=$2 or $3='admin') for update",[id,user.id,user.role])
      if(!listing)throw new HttpError(404,'not_found')
      const state=action==='pause'&&listing.status==='published'?'paused':
        action==='resume'&&listing.status==='paused'?'published':null
      if(action!=='remove'&&!state)throw new HttpError(409,'listing_changed')
      if(action==='remove'){
        const {rows:[protectedStock]}=await client.query(
          `select 1 from kissan.stock_reservations where listing_id=$1 and
           (status='sold' or (status='held' and expires_at>now())) limit 1`,[id])
        if(protectedStock||listing.status==='removed')throw new HttpError(409,'listing_protected')
      }
      await client.query('update kissan.crop_listings set status=$2 where id=$1',[id,state||'removed'])
      await client.query('insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,$3)',
        [user.id,listing.farmer_id,'listing_'+action])
    })
    res.status(204).end()
  })
  router.post('/profile/marketplace-privacy',async(req,res)=>{
    const user=await current(req)
    if(user.role!=='farmer'&&user.role!=='buyer')throw new HttpError(403,'forbidden')
    const input=z.object({photo:z.boolean(),whatsapp:z.boolean()}).parse(req.body)
    await database().query(
      "update kissan.users set share_marketplace_profile=case when role='farmer' then $2 else share_marketplace_profile end,share_whatsapp=$3 where id=$1",[user.id,input.photo,input.whatsapp])
    res.status(204).end()
  })
  return router
}
