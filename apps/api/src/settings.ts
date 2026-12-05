import express from 'express'
import {z} from 'zod'
import {cropKind} from '../../../packages/shared/crops.js'
import {database,HttpError,transaction} from './database.js'

type Actor={id:string;role:string}
type Settings={first_inspection_fee_pkr:number;reservation_minutes:number;assignment_minutes:number;supported_crops:string[]}
export function settings(account:(token:unknown)=>Promise<Actor>,cookie:string){
  const router=express.Router()
  router.get('/marketplace/settings',async(req,res)=>{
    await account(req.cookies[cookie])
    const {rows:[data]}=await database().query<Settings>(
      'select first_inspection_fee_pkr,reservation_minutes,assignment_minutes,supported_crops from kissan.marketplace_settings')
    res.json(data)
  })
  router.post('/marketplace/settings',async(req,res)=>{
    const user=await account(req.cookies[cookie])
    if(user.role!=='admin')throw new HttpError(403,'forbidden')
    const data=z.object({
      fee:z.number().int().min(0).max(100000),reservation:z.number().int().min(10).max(10080),
      assignment:z.number().int().min(5).max(240),
      crops:z.array(cropKind).min(1).max(3).refine(values=>new Set(values).size===values.length),
    }).parse(req.body)
    await transaction(async client=>{
      await client.query(
        `update kissan.marketplace_settings set first_inspection_fee_pkr=$1,reservation_minutes=$2,
         assignment_minutes=$3,supported_crops=$4,updated_at=now(),updated_by=$5`,
        [data.fee,data.reservation,data.assignment,data.crops,user.id])
      await client.query("insert into kissan.audit_logs(actor_id,action) values($1,'settings_updated')",[user.id])
    })
    res.status(204).end()
  })
  return router
}

