import { createHash, randomBytes } from 'node:crypto'
import express from 'express'
import { privatePhotos } from './photos.js'
import { z } from 'zod'
import { cnic, digits, password, role } from '../../../packages/shared/accounts.js'
import { database, HttpError, transaction } from './database.js'
import { cnicLookup, hashPassword, ipLookup } from './security.js'

type Actor = { id:string;role:string }
const hash = (token:string) => createHash('sha256').update(token).digest('hex')
const decision = z.object({
  decision:z.enum(['approved','rejected']),
  note:z.string().trim().min(12).max(1500),
  manuallyReviewed:z.literal(true),
})

export function accounts(account:(token:unknown)=>Promise<Actor>,cookie:string) {
  const router=express.Router()
  const authenticated=(req:express.Request)=>account(req.cookies[cookie])
  const admin=async(req:express.Request)=>{
    const user=await authenticated(req)
    if(user.role!=='admin') throw new HttpError(403,'forbidden')
    return user
  }

  router.get('/profile',async(req,res)=>{
    const user=await authenticated(req)
    const {rows:[profile]}=await database().query(
      'select name,role,status,language,phone,province,district,tehsil,locality,address,created_at,share_marketplace_profile,share_whatsapp,profile_photo_path is not null as has_photo from kissan.users where id=$1',[user.id])
    res.json(profile)
  })
  async function sendPhoto(path:string|undefined,res:express.Response) {
    if(!path)throw new HttpError(404,'not_found')
    const image=await privatePhotos().fetch(path)
    if(!image.ok)throw new HttpError(503,'storage_unavailable')
    res.type('jpeg').send(Buffer.from(await image.arrayBuffer()))
  }
  router.get('/profile/photo',async(req,res)=>{
    const user=await authenticated(req)
    const {rows:[profile]}=await database().query('select profile_photo_path from kissan.users where id=$1',[user.id])
    await sendPhoto(profile?.profile_photo_path,res)
  })
  router.get('/admin/applications/:id/qualification',async(req,res)=>{
    await admin(req)
    const id=z.uuid().parse(req.params.id)
    const {rows:[profile]}=await database().query(
      'select qualification_photo_path from kissan.inspector_profiles where user_id=$1',[id])
    await sendPhoto(profile?.qualification_photo_path,res)
  })
  router.get('/admin/accounts',async(req,res)=>{
    await admin(req)
    const input=z.object({
      search:z.string().trim().max(100).optional(),role:role.optional(),
      status:z.enum(['active','pending','rejected','suspended']).optional(),
      before:z.iso.datetime().optional(),
    }).parse(req.query)
    const {rows}=await database().query(
      `select id,name,role,status,district,created_at from kissan.users
       where ($1::text is null or position(lower($1) in lower(name))>0)
       and ($2::text is null or role=$2) and ($3::text is null or status=$3)
       and ($4::timestamptz is null or created_at<$4)
       order by created_at desc,id desc limit 40`,
      [input.search??null,input.role??null,input.status??null,input.before??null])
    res.json(rows)
  })
  router.post('/admin/accounts/:id',async(req,res)=>{
    const user=await admin(req)
    const id=z.uuid().parse(req.params.id)
    const {action}=z.object({action:z.enum(['suspend','reactivate','revoke_sessions'])}).parse(req.body)
    await transaction(async client=>{
      const {rows:[target]}=await client.query("select status from kissan.users where id=$1 and role<>'admin' for update",[id])
      if(!target) throw new HttpError(404,'not_found')
      if(action==='suspend' || action==='reactivate') {
        if(target.status!==(action==='suspend'?'active':'suspended')) throw new HttpError(409,'account_changed')
        await client.query('update kissan.users set status=$2 where id=$1',[id,action==='suspend'?'suspended':'active'])
        await client.query('update kissan.inspector_profiles set available=false where user_id=$1',[id])
        await client.query('insert into kissan.notifications(user_id,category) values($1,$2)',[id,'account_'+action])
      }
      if(action!=='reactivate') await client.query('delete from kissan.sessions where user_id=$1',[id])
      await client.query('insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,$3)',[user.id,id,'account_'+action])
    })
    res.status(204).end()
  })
  router.get('/admin/audit',async(req,res)=>{
    await admin(req)
    const {rows}=await database().query(
      `select a.id, a.action,a.created_at,actor.name as actor,subject.name as subject
       from kissan.audit_logs a left join kissan.users actor on a.actor_id=actor.id
       left join kissan.users subject on a.subject_id=subject.id order by a.created_at desc limit 50`)
    res.json(rows)
  })
  router.post('/auth/recovery',async(req,res)=>{
    const {cnic:number}=z.object({cnic}).parse(req.body)
    await transaction(async client=>{
      const limit=await client.query(
        `insert into kissan.login_limits(scope,next_attempt) values($1,now()+interval '15 seconds')
         on conflict(scope) do update set next_attempt=excluded.next_attempt where kissan.login_limits.next_attempt<=now() returning scope`,
        ['recovery-ip:'+ipLookup(req.ip||'unknown')])
      if(!limit.rowCount) throw new HttpError(429,'rate_limited')
      await client.query(
        `insert into kissan.password_reset_requests(user_id)
         select c.user_id from kissan.user_credentials c join kissan.users u on u.id=c.user_id
         where c.cnic_lookup=$1 and u.status='active' and u.role<>'admin'
         on conflict (user_id) where status='pending' do nothing`,[cnicLookup(number)])
    })
    res.status(202).json({ok:true})
  })
  router.get('/admin/recovery',async(req,res)=>{
    await admin(req)
    const {rows}=await database().query(
      `select r.id,u.name,u.role,u.phone,u.district,r.created_at
       from kissan.password_reset_requests r join kissan.users u on u.id=r.user_id
       where r.status='pending' order by r.created_at limit 50`)
    res.json(rows)
  })
  router.post('/admin/recovery/:id',async(req,res)=>{
    const user=await admin(req)
    const id=z.uuid().parse(req.params.id)
    const command=decision.parse(req.body)
    const token=randomBytes(32).toString('base64url')
    await transaction(async client=>{
      const {rows:[request]}=await client.query(
        `update kissan.password_reset_requests set status=$2,decision_note=$3,reviewed_by=$4,reviewed_at=now()
         where id=$1 and status='pending' returning user_id`,[id,command.decision,command.note,user.id])
      if(!request) throw new HttpError(409,'recovery_changed')
      if(command.decision==='approved'){
        await client.query(
          `update kissan.password_reset_tokens t set used_at=now() from kissan.password_reset_requests r
           where t.request_id=r.id and r.user_id=$1 and t.used_at is null`,[request.user_id])
        await client.query(
          "insert into kissan.password_reset_tokens(request_id,token_hash,expires_at) values($1,$2,now()+interval '30 minutes')",
          [id,hash(token)])
      }
      await client.query('insert into kissan.audit_logs(actor_id,subject_id,action) values($1,$2,$3)',
        [user.id,request.user_id,'recovery_'+command.decision])
    })
    res.json({token:command.decision==='approved'?token:null})
  })
  router.post('/auth/reset',async(req,res)=>{
    const input=z.object({token:z.string().regex(/^[\w-]{43}$/),password,confirm:digits})
      .refine(fields=>fields.password===fields.confirm).parse(req.body)
    const tokenHash=hash(input.token)
    const {rows:[valid]}=await database().query(
      'select request_id from kissan.password_reset_tokens where token_hash=$1 and used_at is null and expires_at>now()',[tokenHash])
    if(!valid) throw new HttpError(409,'reset_invalid')
    const encoded=await hashPassword(input.password)
    await transaction(async client=>{
      const {rows:[consumed]}=await client.query(
        `update kissan.password_reset_tokens t set used_at=now() from kissan.password_reset_requests r,kissan.users u
         where t.token_hash=$1 and t.request_id=r.id and r.user_id=u.id and u.status='active'
         and t.used_at is null and t.expires_at>now() returning r.user_id`,[tokenHash])
      if(!consumed) throw new HttpError(409,'reset_invalid')
      await client.query('update kissan.user_credentials set password_hash=$2 where user_id=$1',[consumed.user_id,encoded])
      await client.query('delete from kissan.sessions where user_id=$1',[consumed.user_id])
      await client.query("insert into kissan.audit_logs(subject_id,action) values($1,'password_reset')",[consumed.user_id])
    })
    res.status(204).end()
  })
  return router
}

