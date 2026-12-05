import express from 'express'
import pg from 'pg'
import {HttpError} from './database.js'

type Actor={id:string}
type Stream={refresh:()=>void;close:()=>void}

export function notificationStream(account:(token:unknown)=>Promise<Actor>,cookie:string) {
  const router=express.Router()
  const subscribers=new Map<string,Set<Stream>>()
  let connection:Promise<void>|undefined
  let total=0
  async function listen(){
    const client=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000})
    client.on('notification',notice=>{
      if(notice.channel!=='kissan_notifications'||!notice.payload)return
      subscribers.get(notice.payload)?.forEach(stream=>stream.refresh())
    })
    client.on('error',()=>{
      connection=undefined
      for(const streams of subscribers.values())streams.forEach(stream=>stream.close())
      void client.end().catch(()=>undefined)
    })
    try {
      await client.connect()
      await client.query('listen kissan_notifications')
    }catch{
      await client.end().catch(()=>undefined)
      throw new HttpError(503,'notification_stream_unavailable')
    }
  }

  router.get('/notifications/events',async(req,res)=>{
    const token=req.cookies[cookie]
    const user=await account(token)
    if(total>=512||(subscribers.get(user.id)?.size??0)>=4)throw new HttpError(429,'notification_stream_limit')
    connection??=listen().catch(error=>{connection=undefined;throw error})
    await connection
    if(res.destroyed)return
    let streams=subscribers.get(user.id)
    if(!streams){streams=new Set();subscribers.set(user.id,streams)}
    if(total>=512||streams.size>=4)throw new HttpError(429,'notification_stream_limit')
    res.set({
      'Content-Type':'text/event-stream','Cache-Control':'no-store','X-Accel-Buffering':'no',
    }).flushHeaders()
    res.write(': connected\n\n')
    let open=true
    let verifying=false
    let lastPush=0
    async function authorize(){
      try{ await account(token);return open }
      catch{res.end();return false}
    }
    const stream:Stream={
      refresh:()=>{
        if(verifying||Date.now()-lastPush<400||res.writableNeedDrain)return
        verifying=true
        void authorize().then(valid=>{
          if(valid){lastPush=Date.now();res.write('event: changed\ndata: {}\n\n')}
        }).finally(()=>{verifying=false})
      },
      close:()=>res.end(),
    }
    streams.add(stream)
    total++
    const heartbeat=setInterval(()=>void authorize().then(valid=>{
      if(valid&&!res.writableNeedDrain)res.write(': heartbeat\n\n')
    }),25000)
    res.once('close',()=>{
      open=false
      clearInterval(heartbeat)
      streams.delete(stream)
      total--
      if(!streams.size)subscribers.delete(user.id)
    })
  })
  return router
}

