import { z } from 'zod'
import { database } from './database.js'
import { decimalInput, normalizeRate } from '../../../packages/shared/farmer-assistant.js'
import type { Topic } from '../../../packages/shared/farmer-assistant.js'
import { cropKind } from '../../../packages/shared/crops.js'
import { decimal, scaled } from '../../../packages/shared/agreement-fulfillment.js'

const safeLink=z.url({protocol:/^https$/})
const rate=z.object({crop:cropKind,market:z.string().max(100),date:z.iso.date(),source:z.string().max(100),
  url:safeLink.optional(),unit:z.enum(['kg','maund']),price:decimalInput})
const support=z.object({title:z.string().max(140),district:z.string().max(160).optional(),date:z.iso.date(),
  deadline:z.iso.date().optional(),eligibility:z.string().max(350),url:safeLink,source:z.string().max(100)})
const forecast=z.object({timezone:z.string(),daily:z.object({time:z.array(z.iso.date()),temperature_2m_max:z.array(z.number().nullable()),
  precipitation_probability_max:z.array(z.number().nullable()),wind_speed_10m_max:z.array(z.number().nullable())})})

export type Source = { kind:string; available:boolean; label:string; asOf?:string; url?:string; rows?:Record<string,unknown>[] }
const nowDate=()=>new Date().toISOString().slice(0,10)
const districtAliases:Record<string,string[]>={
  Faisalabad:['فیصل آباد','فیصلاباد'], Lahore:['لاہور'], Multan:['ملتان'], Sahiwal:['ساہیوال'],
  Gujranwala:['گوجرانوالہ'], Sargodha:['سرگودھا'], Bahawalpur:['بہاولپور','بہاول پور'],
  Sheikhupura:['شیخوپورہ'], Hafizabad:['حافظ آباد'], Okara:['اوکاڑہ'], Jhang:['جھنگ'], Kasur:['قصور'],
  Rawalpindi:['راولپنڈی','راول پنڈی'], Islamabad:['اسلام آباد'], Sialkot:['سیالکوٹ','سیال کوٹ'],
  Karachi:['کراچی'], Hyderabad:['حیدرآباد','حیدر آباد'], Sukkur:['سکھر'], Larkana:['لاڑکانہ'],
  Peshawar:['پشاور'], Mardan:['مردان'], Swat:['سوات'], Quetta:['کوئٹہ'],
}
const locationText=(text:string)=>(' '+text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ')
export function groundedLocation(message:string,suggestion?:string) {
  const input=locationText(message)
  const districts=Object.entries(districtAliases).filter(([name,aliases])=>
    [name,...aliases].some(alias=>input.includes(locationText(alias))))
  if(districts.length===1) return districts[0][0]
  if(districts.length>1) return undefined
  return suggestion&&input.includes(locationText(suggestion))?suggestion:undefined
}

export function chooseTopic(text:string,previous?:string|null):Topic {
  const input=text.toLowerCase()
  if (/weather|forecast|barish|baarish|mausam|mosam|موسم|بارش|پیشگوئی/.test(input)) return 'weather'
  if (/mandi|market rate|market price|live price|منڈی|بازار.*قیمت/.test(input)) return 'market'
  if (/expense|break.even|profit|revenue|kharcha|kharche|munafa|خرچ|منافع|لاگت|آمدنی/.test(input)) return 'expenses'
  if (/agreement|delivery|dispatch|handover|payment|dispute|receipt|adaigi|معاہد|ترسیل|روانگی|ادائیگی|تنازع|وصولی|خریدار.*(مل|موصول)|رقم.*باقی/.test(input) || /\bag-\d+/i.test(input)) return 'agreements'
  if (/bid|counteroffer|offers|peshkash|پیشکش|بولی|بولیاں/.test(input)) return 'bids'
  if (/training|scheme|extension|government|تربیت|اسکیم|زرعی دفتر/.test(input)) return 'support'
  if (/listing|sell crop|list crop|bech|فروخت|درج|لسٹنگ|kilos?|maunds?|mond|\bmann?\b|من\s|basmati|باسمتی|مقدار.*کر|quantity.*change|change.*quantity|quantity\s+\d|miqda{1,2}r\s+\d/.test(input)) return 'listing'
  if(previous==='listing'&&/قیمت|کٹائی|پیکنگ|ذخیر|قسم|مقدار|تفصیل|price|harvest|packaging|variety/.test(input)) return 'listing'
  if (/^(what about|and |what if|how about|aur |phir |اور |پھر )/.test(input) &&
      ['listing','bids','agreements','expenses','market','weather','support'].includes(previous??'')) return previous as Topic
  return 'guidance'
}

async function jsonFeed(url:string|undefined) {
  if(!url) return null
  try {
    const address=new URL(url)
    if(address.protocol!=='https:'||address.username||address.password) return null
    const response=await fetch(address,{signal:AbortSignal.timeout(4500),redirect:'error',headers:{Accept:'application/json'}})
    if(!response.ok||!response.body) return null
    const reader=response.body.getReader()
    const decoder=new TextDecoder()
    let bytes=0, text=''
    try {
      for(;;) {
        const {done,value}=await reader.read()
        if(done) break
        bytes+=value.length
        if(bytes>256_000) return null
        text+=decoder.decode(value,{stream:true})
      }
      return JSON.parse(text+decoder.decode()) as unknown
    } finally { await reader.cancel().catch(()=>undefined) }
  } catch {return null}
}
export async function farmerSources(userId:string,topic:Topic,options:{crop?:string;district?:string;reference?:string;season?:string},role:'farmer'|'buyer'='farmer'):Promise<Source[]> {
  if(topic==='listing') {
    const {rows}=await database().query(`select reference::text,crop,variety,quantity::text,unit,unit_price::text,district,status
      from kissan.crop_listings where farmer_id=$1 and ($2::text is null or reference::text=$2)
      order by reference desc limit 8`,[userId,options.reference??null])
    return [{kind:'listings',available:true,label:'KissanKonnect listings',rows}]
  }
  if(topic==='bids') {
    const {rows}=await database().query(`select l.reference::text as listing,l.crop,o.quantity::text,l.unit,
      o.unit_price::text as price,round(o.unit_price/case when l.unit='maund' then 40 else 1 end, 2)::text as price_per_kg,
      o.status,o.updated_at from kissan.offers o join kissan.crop_listings l on l.id=o.listing_id
      where (case when $4='buyer' then o.buyer_id else l.farmer_id end)=$1
        and ($2::text is null or l.reference::text=$2) and ($3::text is null or l.crop=$3)
      order by o.updated_at desc limit 8`,[userId,options.reference??null,options.reference?null:options.crop??null,role])
    return [{kind:'bids',available:true,label:'KissanKonnect bids',rows}]
  }
  if(topic==='agreements') {
    const {rows}=await database().query(`select g.reference::text,g.status,g.active_version,r.status as order_status,
      g.document->>'crop' as crop,g.document->>'quantity' as quantity,g.document->>'unit' as unit,
      g.document->>'unitPrice' as unit_price,g.document->>'total' as subtotal,
      coalesce(v.terms->>'expectedDate',g.document->'delivery'->>'deadline') as delivery_date,
      v.terms->>'option' as delivery_option,v.terms->>'arranger' as transport_arranger,v.terms->>'payer' as transport_payer,
      v.terms->>'transport' as transport_cost,v.terms->>'farmerShare' as farmer_transport_share,
      v.terms->>'buyerShare' as buyer_transport_share,v.terms->>'advance' as agreed_advance,
      v.terms->>'paymentDeadline' as payment_deadline,v.terms->>'paymentMethod' as payment_method,
      (coalesce((g.document->>'total')::numeric,0) + coalesce((select sum((c->>'amount')::numeric)
        from jsonb_array_elements(coalesce(v.terms->'charges','[]'::jsonb)) c where c->>'recipient'='farmer'),0))::text as amount_due_before_adjustments,
      coalesce((select sum((a.detail->>'quantity')::numeric)::text from kissan.agreement_actions a where a.order_id=r.id and a.kind='shipment'),'0') as shipped,
      coalesce((select sum((a.detail->>'quantity')::numeric)::text from kissan.agreement_actions a where a.order_id=r.id and a.kind='receipt'),'0') as received,
      exists(select 1 from kissan.agreement_actions a where a.order_id=r.id and a.kind='receipt'
        and (a.detail->>'matches'='false' or a.detail->>'discrepancy'<>'')) as receipt_discrepancy,
      coalesce((select sum((a.detail->>'received')::numeric)::text from kissan.agreement_actions a where a.order_id=r.id and a.kind='payment_review'),
        (select p.receipt->>'total' from kissan.payment_receipts p where p.order_id=r.id),'0') as farmer_confirmed_paid,
      exists(select 1 from kissan.agreement_actions a where a.order_id=r.id and a.kind='payment_review' and a.detail->>'mismatch'='true') as payment_mismatch,
      case when farmer_outcome.detail=buyer_outcome.detail then farmer_outcome.detail->>'adjustment' end as agreed_adjustment,
      (select count(*)::int from kissan.disputes d where d.order_id=r.id and d.status not in ('resolved','closed')) as open_disputes
      from kissan.purchase_agreements g join kissan.offers o on o.id=g.offer_id join kissan.crop_listings l on l.id=o.listing_id
      left join kissan.orders r on r.agreement_id=g.id left join kissan.agreement_versions v on v.agreement_id=g.id and v.version=g.active_version
      left join lateral (select max(created_at) as at from kissan.agreement_actions where order_id=r.id and kind in ('shipment','receipt')) transfer on true
      left join lateral (select a.detail from kissan.agreement_actions a where a.order_id=r.id and a.version=g.active_version
        and a.kind='outcome' and a.actor_id=l.farmer_id and a.created_at>transfer.at order by a.created_at desc,a.id desc limit 1) farmer_outcome on true
      left join lateral (select a.detail from kissan.agreement_actions a where a.order_id=r.id and a.version=g.active_version
        and a.kind='outcome' and a.actor_id=o.buyer_id and a.created_at>transfer.at order by a.created_at desc,a.id desc limit 1) buyer_outcome on true
      where (case when $3='buyer' then o.buyer_id else l.farmer_id end)=$1
        and ($2::text is null or g.reference::text=$2) order by g.reference desc limit 6`,[userId,options.reference??null,role])
    return [{kind:'agreements',available:true,label:'KissanKonnect agreements',rows:rows.map(row=>{
      const balance=scaled(row.amount_due_before_adjustments,2)-scaled(row.agreed_adjustment??'0',2)-scaled(row.farmer_confirmed_paid,2)
      return {...row,outstanding:decimal(balance>0n?balance:0n,2)}
    })}]
  }
  if(topic==='expenses') {
    const {rows}=await database().query(`select crop,season,count(*)::int as records,sum(amount)::text as total,max(spent_on)::text as last_expense
      from kissan.farm_expenses where farmer_id=$1 and ($2::text is null or crop=$2)
      and ($3::text is null or lower(season)=lower($3)) group by crop,season order by max(spent_on) desc limit 10`,
    [userId,options.crop??null,options.season??null])
    return [{kind:'expenses',available:true,label:'KissanKonnect farm expenses',rows}]
  }
  if(topic==='market') {
    const data=z.array(rate).max(250).safeParse(await jsonFeed(process.env.FARMER_MARKET_RATES_URL))
    const rows=data.success?data.data.filter(row=>row.date<=nowDate()&&(!options.crop||row.crop===options.crop))
      .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8).map(row=>({...row,price_per_kg:normalizeRate(row.price,row.unit,'kg')})):[]
    return [{kind:'market',available:rows.length>0,label:'Configured market rates',asOf:rows[0]?.date,rows}]
  }
  if(topic==='support') {
    const data=z.array(support).max(250).safeParse(await jsonFeed(process.env.FARMER_SUPPORT_URL))
    const district=options.district?.toLowerCase()
    const rows=data.success?data.data.filter(row=>row.date<=nowDate()&&(!row.deadline||row.deadline>=nowDate())&&
      (!row.district||row.district.toLowerCase()===district)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8):[]
    return [{kind:'support',available:rows.length>0,label:'Configured agricultural services',asOf:rows[0]?.date,rows}]
  }
  if(topic==='weather') {
    const missing={kind:'weather',available:false,label:'Open-Meteo',url:'https://open-meteo.com/'}
    if(process.env.FARMER_OPEN_METEO!=='true') return [missing]
    const {rows:[location]}=await database().query(`select round(latitude::numeric,1)::text as latitude,round(longitude::numeric,1)::text as longitude
      from kissan.crop_listings where farmer_id=$1 and latitude is not null and ($2::text is null or reference::text=$2)
      order by reference desc limit 1`,[userId,options.reference??null])
    // Use a district supplied for this forecast in preference to previous listing coordinates.
    const district=options.district
    let position=location
    if(district) {
      const params=new URLSearchParams({name:district,countryCode:'PK',count:'1',language:'en',format:'json'})
      const places=z.object({results:z.array(z.object({latitude:z.number(),longitude:z.number()})).optional()})
        .safeParse(await jsonFeed('https://geocoding-api.open-meteo.com/v1/search?'+params))
      const place=places.success?places.data.results?.[0]:undefined
      position=place?{latitude:place.latitude.toFixed(1),longitude:place.longitude.toFixed(1)}:undefined
    }
    if(!position) return [missing]
    const params=new URLSearchParams({...position,timezone:'Asia/Karachi',forecast_days:'3',
      daily:'temperature_2m_max,precipitation_probability_max,wind_speed_10m_max'})
    const data=forecast.safeParse(await jsonFeed('https://api.open-meteo.com/v1/forecast?'+params))
    if(!data.success) return [missing]
    const {daily}=data.data
    const rows=daily.time.slice(0,3).map((date,i)=>({date,temperature_C:daily.temperature_2m_max[i],
      rain_probability_pct:daily.precipitation_probability_max[i],max_wind_kmh:daily.wind_speed_10m_max[i]}))
    return [{...missing,available:rows.length>0,asOf:new Date().toISOString(),rows}]
  }
  return []
}
