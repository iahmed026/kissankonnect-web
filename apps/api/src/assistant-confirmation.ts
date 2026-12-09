import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { database, HttpError, transaction } from './database.js'
import { sessionHash } from './security.js'
import { cropSnapshot, publishableCrop } from './market.js'
import { decimal, scaled } from '../../../packages/shared/agreement-fulfillment.js'

const ticket = z.object({userId:z.uuid(),id:z.uuid(),snapshot:z.string().regex(/^[a-f0-9]{64}$/),expires:z.number(),
  inspectAfterPublication:z.boolean().optional()})
const signature = (body:string) => sessionHash('assistant:publish:'+body)

export async function prepareCropPublication(userId:string,reference:string,inspectAfterPublication?:boolean) {
  const {rows:[listing]}=await database().query(
    `select l.id,l.reference::text,l.crop,l.variety,l.quantity::text,l.unit,l.unit_price::text,
      ${cropSnapshot} as snapshot from kissan.crop_listings l
      where l.farmer_id=$1 and l.reference::text=$2 and ${publishableCrop}`,[userId,reference])
  if(!listing) return
  const body=Buffer.from(JSON.stringify(ticket.parse({
    userId,id:listing.id,snapshot:listing.snapshot,expires:Date.now()+120_000,inspectAfterPublication,
  }))).toString('base64url')
  const crop:Record<string,string>={wheat:'گندم',rice:'چاول',maize:'مکئی'}
  const unit=listing.unit==='maund'?'من':'کلوگرام'
  const total=decimal((scaled(listing.quantity,3)*scaled(listing.unit_price,2)+500n)/1000n,2)
  const next=inspectAfterPublication?' اشاعت کے بعد افسر کے معائنے کا فارم کھلے گا۔':''
  return {token:body+'.'+signature(body),summary:
    `حوالہ KK-${listing.reference}، ${crop[listing.crop]} ${listing.variety}، مقدار ${listing.quantity} ${unit}، قیمت ${listing.unit_price} روپے فی ${unit}، کل متوقع رقم ${total} روپے۔${next} کیا آپ یہ فصل شائع کرنا چاہتے ہیں؟`}
}

export async function confirmCropPublication(userId:string,token:string) {
  const [body,mac,extra]=token.split('.')
  if(!body||!mac||extra!==undefined) throw new HttpError(409,'confirmation_changed')
  const expected=Buffer.from(signature(body))
  const supplied=Buffer.from(mac)
  if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied)) throw new HttpError(409,'confirmation_changed')
  const data=ticket.parse(JSON.parse(Buffer.from(body,'base64url').toString('utf8')))
  if(data.userId!==userId||data.expires<=Date.now()) throw new HttpError(409,'confirmation_changed')
  return transaction(async client=>{
    const {rows:[listing]}=await client.query(
      `update kissan.crop_listings l set status='published',published_at=now()
       where l.id=$1 and l.farmer_id=$2 and ${publishableCrop} and ${cropSnapshot}=$3
       returning reference::text`,[data.id,userId,data.snapshot])
    if(!listing) throw new HttpError(409,'confirmation_changed')
    await client.query("insert into kissan.audit_logs(actor_id,action) values($1,'assistant_crop_published')",[userId])
    return {reference:listing.reference,inspectAfterPublication:data.inspectAfterPublication===true}
  })
}
