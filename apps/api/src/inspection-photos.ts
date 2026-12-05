import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import express from 'express'
import { database, HttpError, transaction } from './database.js'
import { decodeImage, privatePhotos } from './photos.js'

type Actor={id:string;role:string}

export function evidence(account:(token:unknown)=>Promise<Actor>,cookie:string) {
  const router=express.Router()
  const accessible = `i.farmer_id=$2 or $3='admin' or p.inspector_id=$2 or
    ($3='buyer' and l.status='published' and i.status='completed')`
  router.get('/inspections/:id/photos',async(req,res)=>{
    const user=await account(req.cookies[cookie])
    const id=z.uuid().parse(req.params.id)
    const {rows}=await database().query(
      `select p.id,p.captured_at,p.created_at from kissan.inspection_report_photos p
       join kissan.inspection_requests i on i.id=p.request_id join kissan.crop_listings l on l.id=i.listing_id
       where i.id=$1 and (${accessible}) order by p.created_at,p.id`,[id,user.id,user.role])
    res.json(rows)
  })
  router.get('/inspection-photos/:id',async(req,res)=>{
    const user=await account(req.cookies[cookie])
    const id=z.uuid().parse(req.params.id)
    const {rows:[photo]}=await database().query(
      `select p.object_path from kissan.inspection_report_photos p
       join kissan.inspection_requests i on i.id=p.request_id join kissan.crop_listings l on l.id=i.listing_id
       where p.id=$1 and (${accessible})`,[id,user.id,user.role])
    if(!photo)throw new HttpError(404,'not_found')
    const stored=await privatePhotos().fetch(photo.object_path)
    if(!stored.ok)throw new HttpError(503,'storage_unavailable')
    res.type('jpeg').send(Buffer.from(await stored.arrayBuffer()))
  })
  router.post('/inspections/:id/photos',express.raw({type:['image/jpeg','image/png'],limit:'3mb'}),async(req,res)=>{
    const user=await account(req.cookies[cookie])
    if(user.role!=='inspector')throw new HttpError(403,'forbidden')
    const id=z.uuid().parse(req.params.id)
    const capturedAt=z.iso.datetime().parse(req.get('X-Captured-At'))
    const lat=req.get('X-Latitude'),lon=req.get('X-Longitude')
    const location=lat===undefined&&lon===undefined?null:
      z.object({latitude:z.coerce.number().min(-90).max(90),longitude:z.coerce.number().min(-180).max(180)})
        .parse({latitude:lat,longitude:lon})
    const {rowCount}=await database().query(
      `select i.id from kissan.inspection_requests i join kissan.inspection_assignments a on a.request_id=i.id
       where i.id=$1 and a.inspector_id=$2 and i.status='on_site' and a.status='accepted'`,[id,user.id])
    if(!rowCount)throw new HttpError(404,'not_found')
    const photo=await decodeImage(req.body, req.get('Content-Type'))
    const storage=privatePhotos()
    const path=user.id+'/officer-inspections/'+id+'/'+randomUUID()+'.jpg'
    const stored=await storage.fetch(path,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:new Uint8Array(photo)})
    if(!stored.ok)throw new HttpError(503,'storage_unavailable')
    try{
      await transaction(async client=>{
        const locked=await client.query(
          `select i.id from kissan.inspection_requests i join kissan.inspection_assignments a on a.request_id=i.id
           where i.id=$1 and a.inspector_id=$2 and i.status='on_site' and a.status='accepted' for update of i`,[id,user.id])
        if(!locked.rowCount)throw new HttpError(409,'inspection_changed')
        const {rows:[count]}=await client.query(
          'select count(*)::int as count from kissan.inspection_report_photos where request_id=$1',[id])
        if(count.count>=8)throw new HttpError(409,'evidence_limit')
        await client.query(
          `insert into kissan.inspection_report_photos(request_id,inspector_id,object_path,captured_at,latitude,longitude)
           values($1,$2,$3,$4,$5,$6)`,[id,user.id,path,capturedAt,location?.latitude??null,location?.longitude??null])
      })
    }catch(error){await storage.fetch(path,{method:'DELETE'}).catch(()=>undefined);throw error}
    res.status(201).json({ok:true})
  })
  return router
}

