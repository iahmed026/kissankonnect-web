import express from 'express'
import { z } from 'zod'
import { cropKind } from '../../../packages/shared/crops.js'
import { database, HttpError, transaction } from './database.js'

type Actor = { id: string; role: string; language: string }
const reply = z.object({
  text: z.string().trim().min(1).max(4000),
  destination: z.enum(['crops','offers','agreements','inspections']).nullable(),
  crop: cropKind.nullable(), quantity: z.string().regex(/^\d{1,9}(?:\.\d{1,3})?$/).nullable(),
  unit: z.enum(['maund','kg']).nullable(), price: z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/).nullable(),
})
const properties = Object.fromEntries([
  ['text', { type:'STRING' }],
  ['destination', { type:'STRING', nullable:true, enum:['crops','offers','agreements','inspections'] }],
  ['crop', { type:'STRING', nullable:true, enum:['wheat','rice','maize'] }],
  ['quantity', { type:'STRING', nullable:true }],
  ['unit', { type:'STRING', nullable:true, enum:['maund','kg'] }],
  ['price', { type:'STRING', nullable:true }],
])

export function communication(account: (token: unknown) => Promise<Actor>, cookie: string) {
  const router = express.Router()
  router.get('/messages/:offerId', async (req,res) => {
    const user = await account(req.cookies[cookie])
    const offerId = z.uuid().parse(req.params.offerId)
    const {rows:[thread]} = await database().query(
      `select o.id from kissan.offers o join kissan.crop_listings l on l.id=o.listing_id
       where o.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2)`, [offerId,user.id])
    if (!thread) throw new HttpError(404,'not_found')
    const {rows} = await database().query(
      'select id,sender_id,body,created_at from kissan.messages where offer_id=$1 order by created_at desc,id desc limit 50',[offerId])
    res.json(rows.reverse())
  })
  router.post('/messages/:offerId', async (req,res) => {
    const user = await account(req.cookies[cookie])
    const offerId = z.uuid().parse(req.params.offerId)
    const {body} = z.object({body:z.string().trim().min(1).max(2000)}).parse(req.body)
    await transaction(async client => {
      const {rows:[thread]} = await client.query(
        `select o.buyer_id,l.farmer_id from kissan.offers o join kissan.crop_listings l on l.id=o.listing_id
         where o.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2)`,[offerId,user.id])
      if (!thread) throw new HttpError(404,'not_found')
      await client.query('insert into kissan.messages(offer_id,sender_id,body) values($1,$2,$3)',[offerId,user.id,body])
      const other = user.id === thread.buyer_id ? thread.farmer_id : thread.buyer_id
      await client.query("insert into kissan.notifications(user_id,category) values($1,'message_received')",[other])
    })
    res.status(201).json({ok:true})
  })
  router.post('/assistant', async (req,res) => {
    const user = await account(req.cookies[cookie])
    if (!['farmer','buyer'].includes(user.role)) throw new HttpError(403,'forbidden')
    const { GEMINI_API_KEY:key, GEMINI_MODEL:model } = process.env
    if (!key || !model || !/^[\w.-]+$/.test(model)) throw new HttpError(503,'gemini_configuration_required')
    const {message} = z.object({message:z.string().trim().min(2).max(1500)}).parse(req.body)
    // Redact formatted CNIC, local mobile numbers and eight-digit password candidates regardless of context.
    const clean = message.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15))
      .replace(/(?<!\d)(?:\d{5}-\d{7}-\d|\+?92[\s-]?3\d{2}[\s-]?\d{7}|0?3\d{2}[\s-]?\d{7}|\d{13}|\d{8})(?!\d)/g,'[redacted]')
    const quota = await database().query(
      `insert into kissan.login_limits(scope,next_attempt) values($1,now()+interval '5 seconds')
       on conflict(scope) do update set next_attempt=excluded.next_attempt
       where kissan.login_limits.next_attempt<=now() returning scope`, ['assistant:'+user.id])
    if (!quota.rowCount) throw new HttpError(429,'rate_limited')
    const context = await database().query(
      'select message,reply from kissan.ai_conversations where user_id=$1 order by created_at desc limit 3',[user.id])
    const prompt = `You are the KissanKonnect help assistant for a ${user.role}. Reply in ${user.language === 'ur' ? 'Urdu' : 'English'}.
One maund is 40 kg. Crop drafts require three checks: close-up, full spread sample, bulk lot.
Explain that a farmer can request a professional inspection, a buyer can make an offer, both parties accept
an agreement, the buyer declares receipt and external payment, and the farmer confirms actual receipt of payment.
For farmer crop preparation extract crop, quantity, unit and price. Ask for missing information.
Use only a destination in the provided schema, or null. Do not claim to have read any account records, sent messages,
or taken any actions. Never ask for CNIC, passwords, phone numbers or credentials.`
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
      body:JSON.stringify({
        systemInstruction:{parts:[{text:prompt}]},
        contents:[
          ...context.rows.reverse().flatMap(turn => [{role:'user',parts:[{text:turn.message}]},{role:'model',parts:[{text:turn.reply}]}]),
          {role:'user',parts:[{text:clean}]},
        ],
        generationConfig:{responseMimeType:'application/json',responseSchema:{type:'OBJECT',properties,required:Object.keys(properties)}},
      }),signal:AbortSignal.timeout(20000),
    }).catch(() => null)
    if (!response?.ok) throw new HttpError(503,'gemini_unavailable')
    let result: z.infer<typeof reply>
    try {
      const body = await response.json()
      result = reply.parse(JSON.parse(body.candidates[0].content.parts[0].text))
    } catch { throw new HttpError(503,'gemini_unavailable') }
    await database().query('insert into kissan.ai_conversations(user_id,message,reply) values($1,$2,$3)',[user.id,clean,result.text])
    res.json(result)
  })
  return router
}

