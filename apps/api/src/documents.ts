import { readFile } from 'node:fs/promises'
import express from 'express'
import { chromium } from 'playwright'
import QRCode from 'qrcode'
import { z } from 'zod'
import { database, HttpError, transaction } from './database.js'
import { privatePhotos } from './photos.js'
import { agreementPlatformTerms, agreementTemplateVersion, agreementTermLabels } from '../../../packages/shared/agreement-terms.js'
import { provisions, termRows } from '../../../packages/shared/agreement-display.js'
import { revealCnic } from './security.js'

type Fields = [string, unknown][]
type Actor = {id:string;role:string}
type Document = {reference:string;object_path:string|null;title:string;fields:Fields}
const font = () => readFile(new URL(import.meta.resolve('@fontsource/noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-400-normal.woff2')))
const escape = (value:unknown) => String(value ?? '—').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char] ?? ''))
const date = (value:Date|string) => new Intl.DateTimeFormat('ur-PK',{
  dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Karachi',
}).format(new Date(value))
const deliveryLabels: Record<string,string> = {
  destination:'ترسیل کا مقام', deadline:'ترسیل کی آخری تاریخ', responsibility:'ترسیل کی ذمہ داریاں',
  method:'ادائیگی کا طریقہ', quality:'معیار کی شرائط', cancellation:'منسوخی کی شرائط', resolution:'تنازع حل کرنے کی شرائط',
}
const reportLabels: Record<string,string> = {
  sampling:'نمونہ لینے کا طریقہ', sampleSize:'نمونے کا حجم', appearance:'ظاہری حالت', moisture:'نمی (فیصد)',
  moistureMethod:'نمی کی پیمائش کا طریقہ', damaged:'خراب اناج (فیصد)', foreignMatter:'غیر متعلقہ مواد (فیصد)',
  insects:'کیڑوں کی موجودگی', discoloration:'رنگت', odor:'بو', storage:'ذخیرے کی حالت', packaging:'پیکنگ',
  observations:'مشاہدات', grade:'تجویز کردہ درجہ', comments:'تبصرے',
}
const crops:Record<string,string> = {wheat:'گندم',rice:'چاول',maize:'مکئی'}
let renderBrowserBusy=false

export async function renderDocument(title:string,reference:string,fields:Fields, photos:{bytes:Buffer;caption:string}[] = [], verificationUrl?:string) {
  const onRender=process.platform==='linux' && process.env.RENDER==='true'
  if (onRender && renderBrowserBusy) throw new HttpError(503,'documents_busy')
  if (onRender) renderBrowserBusy=true
  let browser
  try {
    const bytes = await font()
    const qr = verificationUrl && await QRCode.toDataURL(verificationUrl,{width:250,errorCorrectionLevel:'M'})
    const channel=process.env.KK_BROWSER_CHANNEL
    if (onRender && !channel && !process.env.PLAYWRIGHT_BROWSERS_PATH) {
      const {default: runtime}=await import('@sparticuz/chromium')
      browser=await chromium.launch({headless:true,executablePath:await runtime.executablePath(),args:runtime.args})
    } else {
      browser=await chromium.launch({headless:true,channel})
    }
    const context = await browser.newContext({javaScriptEnabled:false})
    await context.route('**/*', request => request.abort())
    const page = await context.newPage()
    await page.setContent(`<!doctype html><html lang="ur" dir="rtl"><meta charset="utf-8"><title>${escape(title)}</title>
    <style>
    @font-face {font-family:KK Urdu;src:url(data:font/woff2;base64,${bytes.toString('base64')}) format('woff2')}
    body{margin:0;font-family:"KK Urdu","Arial",sans-serif;color:#173729;font-size:13px;line-height:2.35}
    header{padding:8px 18px;border-bottom:2px solid #225b3c;background:#edf5ea}
    h1{font-size:21px;font-weight:normal;margin:0}header div{font-family:Arial,sans-serif;font-size:11px}
    dl{margin:16px 0}.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:10px;padding:4px 10px;border-bottom:1px solid #c5d6c5;break-inside:avoid}
    dt,dd{margin:0;overflow-wrap:anywhere;text-align:right}dt{color:#225b3c}
    figure{break-inside:avoid;text-align:center;margin:14px 0}figure img{max-width:100%;max-height:68mm;object-fit:contain}
    </style><header><div dir="ltr">KissanKonnect · ${escape(reference)}</div><h1>${escape(title)}</h1></header>
    <dl>${fields.map(([label,value])=>`<div class="row"><dt>${escape(label)}</dt><dd dir="auto">${escape(value)}</dd></div>`).join('')}</dl>
    ${photos.map(photo=>`<figure><img alt="" src="data:image/jpeg;base64,${photo.bytes.toString('base64')}"><figcaption>${escape(photo.caption)}</figcaption></figure>`).join('')}
    ${qr?`<figure><img style="width:34mm" alt="Verification QR code" src="${qr}"><figcaption dir="ltr">${escape(verificationUrl)}</figcaption></figure>`:''}</html>`,
    {waitUntil:'load',timeout:15000})
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    return await page.pdf({
      format:'A4',printBackground:true,displayHeaderFooter:true,
      headerTemplate:'<span></span>',
      footerTemplate:'<div style="width:100%;text-align:center;color:#4a6558;font-family:Arial;font-size:9px"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      margin:{top:'15mm',right:'14mm',bottom:'16mm',left:'14mm'},
    })
  } finally {
    try { await browser?.close() }
    finally { if (onRender) renderBrowserBusy=false }
  }
}

const config = {
  agreement: {
    sql:`select g.reference::text,g.document,g.created_at,g.document_hash,d.object_path,
       (select max(accepted_at) from kissan.agreement_signatures where agreement_id=g.id and user_id=l.farmer_id) farmer_accepted,
       (select max(accepted_at) from kissan.agreement_signatures where agreement_id=g.id and user_id=o.buyer_id) buyer_accepted
       from kissan.purchase_agreements g join kissan.offers o on o.id=g.offer_id
       join kissan.crop_listings l on l.id=o.listing_id left join kissan.agreement_documents d on d.agreement_id=g.id
       where g.id=$1 and g.status='active' and g.active_version is null and (o.buyer_id=$2 or l.farmer_id=$2 or $3='admin')`,
    record:'insert into kissan.agreement_documents(agreement_id,object_path) values($1,$2) on conflict (agreement_id) do nothing',
  },
  receipt: {
    sql:`select r.receipt,r.created_at,r.object_path,ord.reference::text
       from kissan.payment_receipts r join kissan.orders ord on ord.id=r.order_id
       join kissan.purchase_agreements g on g.id=ord.agreement_id join kissan.offers o on o.id=g.offer_id
       join kissan.crop_listings l on l.id=o.listing_id
       where ord.id=$1 and (o.buyer_id=$2 or l.farmer_id=$2 or $3='admin')`,
    record:'update kissan.payment_receipts set object_path=$2 where order_id=$1 and object_path is null',
  },
  inspection: {
    sql:`select i.reference::text,r.details,r.created_at,r.object_path,l.crop,l.variety,l.reference::text as listing_reference,u.name as inspector
       from kissan.inspection_reports r join kissan.inspection_requests i on i.id=r.request_id
       join kissan.crop_listings l on l.id=i.listing_id
       join kissan.users u on u.id=r.inspector_id
       where i.id=$1 and (i.farmer_id=$2 or r.inspector_id=$2 or $3='admin' or ($3='buyer' and l.status='published'))`,
    record:'update kissan.inspection_reports set object_path=$2 where request_id=$1 and object_path is null',
  },
}
type Kind = keyof typeof config

const versionQuery = `select v.*,g.document,g.document_hash as active_hash,g.reference::text,g.created_at,
  o.buyer_id,l.farmer_id,r.reference::text as order_reference,
  (select accepted_at from kissan.agreement_signatures where agreement_id=g.id and document_version=v.version and user_id=l.farmer_id) farmer_accepted,
  (select accepted_at from kissan.agreement_signatures where agreement_id=g.id and document_version=v.version and user_id=o.buyer_id) buyer_accepted
  from kissan.agreement_versions v join kissan.purchase_agreements g on g.id=v.agreement_id
  join kissan.offers o on o.id=g.offer_id join kissan.crop_listings l on l.id=o.listing_id
  left join kissan.orders r on r.agreement_id=g.id
  where g.id=$1 and v.version=$2 and v.issued_at is not null`

async function versionPdf(id:string,version:number,participant?:string) {
  return transaction(async client=>{
    const {rows:[row]}=await client.query(versionQuery+(participant?' and (o.buyer_id=$3 or l.farmer_id=$3)':'')+' for update of v',
      participant?[id,version,participant]:[id,version])
    if(!row) throw new HttpError(404,'not_found')
    const {SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:key,WEB_ORIGIN:origin}=process.env
    if(!url||!key||!origin) throw new HttpError(503,'storage_configuration_required')
    const endpoint=url.replace(/\/$/,'')+'/storage/v1/object/'
    const headers={Authorization:'Bearer '+key,apikey:key}
    const path=row.object_path??'agreement-versions/'+id+'/'+version+'.pdf'
    const reference='AG-'+row.reference+'-v'+version
    if(row.object_path) {
      if(!participant) return {reference}
      const cached=await fetch(endpoint+'authenticated/kissan-documents/'+path,{headers,signal:AbortSignal.timeout(15000)})
      if(!cached.ok) throw new HttpError(503,'storage_unavailable')
      return {reference,pdf:Buffer.from(await cached.arrayBuffer())}
    }
    const doc=row.document
    const fields:Fields=[
      ['Agreement / معاہدہ',reference],['Transaction / لین دین','OR-'+row.order_reference],
      ['Bid ID / بولی کا نمبر',doc.bidId],['Created / تاریخ',date(row.created_at)],['Issued / اجرا',date(row.issued_at)],
    ]
    for (const [party,label] of [['farmer','Farmer / کسان'],['buyer','Buyer / خریدار']]) {
      const record=doc[party+'Record']
      fields.push([label,doc[party]],['CNIC / شناختی کارڈ',record?.cnic?revealCnic(record.cnic):'Not provided / فراہم نہیں کیا گیا'],
        ['Mobile / موبائل',record?.phone??'Not provided / فراہم نہیں کیا گیا'],['Address / پتہ',record?.address??'Not provided / فراہم نہیں کیا گیا'])
    }
    fields.push(['Crop / فصل',doc.crop+' / '+crops[doc.crop]],['Variety and category / قسم',doc.variety+' · Grain / اناج'],
      ['Quantity / مقدار',doc.quantity+' '+doc.unit],['Unit price / فی اکائی قیمت','PKR '+doc.unitPrice],
      ['Inspection / معائنہ',doc.inspection?(doc.inspectionType==='ai'?'AI Verified / مصنوعی ذہانت سے تصدیق شدہ':'Inspector Verified / افسر سے تصدیق شدہ')+' · '+doc.inspection+' · '+date(doc.inspectionDate):
        'No inspection recorded / کوئی معائنہ درج نہیں'],
      ...termRows(row.terms,doc.total,(en,ur)=>en+' / '+ur),
      ['Farmer acceptance / کسان کی منظوری',doc.farmer+' · Account password / اکاؤنٹ پاس ورڈ · '+date(row.farmer_accepted)],
      ['Buyer acceptance / خریدار کی منظوری',doc.buyer+' · Account password / اکاؤنٹ پاس ورڈ · '+date(row.buyer_accepted)],
      ['Document hash / دستاویز کی شناخت',row.document_hash],
      ...provisions.map(([en,ur]):[string,string]=>['Provision / شرط',en+' '+ur]))
    const verification=new URL('/verify-agreement/'+row.verification_id,origin).href
    const pdf=await renderDocument('Purchase Agreement / خریداری کا معاہدہ',reference,fields,[],verification)
    const response=await fetch(endpoint+'kissan-documents/'+path,{method:'POST',
      headers:{...headers,'Content-Type':'application/pdf'},body:new Uint8Array(pdf),signal:AbortSignal.timeout(15000)})
    if(!response.ok) {
      if(response.status!==409 && response.status!==400) throw new HttpError(503,'storage_unavailable')
      const stored=await fetch(endpoint+'authenticated/kissan-documents/'+path,{headers,signal:AbortSignal.timeout(15000)})
      if(!stored.ok) throw new HttpError(503,'storage_unavailable')
      await client.query('update kissan.agreement_versions set object_path=$3,pdf_failed_at=null where agreement_id=$1 and version=$2',[id,version,path])
      return {reference,pdf:Buffer.from(await stored.arrayBuffer())}
    }
    await client.query('update kissan.agreement_versions set object_path=$3,pdf_failed_at=null where agreement_id=$1 and version=$2',[id,version,path])
    return {reference,pdf}
  })
}

export async function retryAgreementPdf() {
  const {rows:[pending]}=await database().query(`update kissan.agreement_versions
    set pdf_retry_at=now()+interval '2 minutes'
    where (agreement_id,version)=(select agreement_id,version from kissan.agreement_versions
      where object_path is null and issued_at is not null and pdf_retry_at<=now()
      order by pdf_retry_at,issued_at limit 1 for update skip locked)
    returning agreement_id,version`)
  if(!pending) return
  try {
    await versionPdf(pending.agreement_id,pending.version)
  } catch(error) {
    await database().query('update kissan.agreement_versions set pdf_failed_at=now() where agreement_id=$1 and version=$2 and object_path is null',
      [pending.agreement_id,pending.version])
    throw error
  }
}

function agreementDocument(row:Record<string,unknown>):Document {
  const document = row.document as Record<string,unknown>
  const delivery = (document.delivery ?? {}) as Record<string,unknown>
  const v4 = document.templateVersion === agreementTemplateVersion
  const terms: Fields = v4
    ? agreementTermLabels.filter(([key]) => delivery[key] !== undefined).map(([key,,label]) => [label, delivery[key]])
    : Object.entries(deliveryLabels).map(([key,label]) => [label, delivery[key]])
  return {
    reference:'AG-'+row.reference, object_path:row.object_path as string|null, title:'اناج کی خریداری کا معاہدہ',
    fields:[
      ['تاریخ',date(row.created_at as Date)], ['کسان',document.farmer],['خریدار',document.buyer],
      ...(v4 ? [['معاہدے کا نسخہ', document.templateVersion] satisfies [string, unknown]] : []),
      ['فصل',crops[String(document.crop)]],['قسم',document.variety],
      ['مقدار',String(document.quantity)+' '+(document.unit==='maund'?'من':'کلوگرام')],
      ['فی اکائی قیمت',String(document.unitPrice)+' PKR'],['کل رقم',String(document.total)+' PKR'],
      ['معائنہ رپورٹ',document.inspection?'IN-'+String(document.inspection):'—'],
      ...terms,
      ...(v4 ? [['پلیٹ فارم کا کردار', agreementPlatformTerms[1]] satisfies [string, unknown]] : []),
      ['خریدار کی منظوری',date(row.buyer_accepted as Date)],['کسان کی منظوری',date(row.farmer_accepted as Date)],
      ['دستاویز کی شناخت',row.document_hash],
    ],
  }
}

export function documents(account:(token:unknown)=>Promise<Actor>,cookie:string) {
  const router=express.Router()
  let rendering=0
  router.get('/agreement-versions/:id/:version/pdf',async(req,res)=>{
    const user=await account(req.cookies[cookie])
    const id=z.uuid().parse(req.params.id)
    const version=z.coerce.number().int().positive().parse(req.params.version)
    const output=await versionPdf(id,version,user.id)
    res.set('Cache-Control','no-store').type('pdf').attachment(output.reference+'.pdf').send(output.pdf)
  })
  router.get('/documents/:kind/:id',async(req,res)=>{
    const user=await account(req.cookies[cookie])
    const id=z.uuid().parse(req.params.id)
    const kind=z.enum(['agreement','receipt','inspection']).parse(req.params.kind) as Kind
    const {rows:[row]}=await database().query(config[kind].sql,[id,user.id,user.role])
    if (!row) throw new HttpError(404,'not_found')
    let doc:Document
    if (kind==='agreement') {
      doc=agreementDocument(row)
    } else if (kind==='receipt') {
      doc={reference:'OR-'+row.reference,object_path:row.object_path,title:'ادائیگی کی رسید',fields:[
        ['معاہدہ','AG-'+row.receipt.agreement],['تاریخ',date(row.created_at)],['کل رقم',row.receipt.total+' PKR'],
        ['ادائیگی کی بنیاد','فریقین نے براہ راست بیرونی ادائیگی کی تصدیق کی۔'],
      ]}
    } else {
      doc={reference:'IN-'+row.reference,object_path:row.object_path,title:'اناج کے معیار کی معائنہ رپورٹ',fields:[
        ['تاریخ',date(row.created_at)],['فہرست','KK-'+row.listing_reference],['معائنہ افسر',row.inspector],['فصل',crops[row.crop]],['قسم',row.variety],
        ...Object.entries(reportLabels).map(([key,label]):[string,unknown]=>[label,row.details[key] ?? 'اندراج موجود نہیں']),
      ]}
    }
    const {SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:key}=process.env
    if (!url || !key) throw new HttpError(503,'storage_configuration_required')
    const endpoint=url.replace(/\/$/,'')+'/storage/v1/object/'
    const path=doc.object_path ?? kind+'/'+id+'.pdf'
    const auth={Authorization:'Bearer '+key,apikey:key}
    if (doc.object_path) {
      const cached=await fetch(endpoint+'authenticated/kissan-documents/'+path,{headers:auth,signal:AbortSignal.timeout(15000)})
      if (cached.ok) {
        res.type('pdf').attachment(doc.reference+'.pdf').send(Buffer.from(await cached.arrayBuffer()))
        return
      }
    }
    if (rendering>=2) throw new HttpError(503,'documents_busy')
    rendering++
    try {
      const evidence = kind==='inspection' ? await database().query(
        'select object_path,captured_at from kissan.inspection_report_photos where request_id=$1 order by created_at,id',[id]) : {rows:[]}
      const photos = await Promise.all(evidence.rows.map(async photo=>{
        const image=await privatePhotos().fetch(photo.object_path)
        if(!image.ok)throw new HttpError(503,'storage_unavailable')
        return{bytes:Buffer.from(await image.arrayBuffer()),caption:date(photo.captured_at)}
      }))
      const pdf=await renderDocument(doc.title,doc.reference,doc.fields,photos)
      const stored=await fetch(endpoint+'kissan-documents/'+path,{
        method:'POST',headers:{...auth,'Content-Type':'application/pdf','x-upsert':'true'},
        body:new Uint8Array(pdf),signal:AbortSignal.timeout(15000),
      })
      if (!stored.ok) throw new HttpError(503,'storage_unavailable')
      await database().query(config[kind].record,[id,path])
      res.type('pdf').attachment(doc.reference+'.pdf').send(pdf)
    } finally {rendering--}
  })
  return router
}

