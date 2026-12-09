import { useEffect, useRef, useState } from 'react'
import type { VoiceNavigation } from '../../../packages/shared/farmer-assistant.js'
import type { FormEvent, ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { agreementAmount, decimal, managedTerms, scaled } from '../../../packages/shared/agreement-fulfillment.js'
import type { FulfillmentAction, ManagedTerms } from '../../../packages/shared/agreement-fulfillment.js'
import { optionLabels, partyLabels, provisions, termRows, pkr, totalAgreementAmount } from '../../../packages/shared/agreement-display.js'
import type { Bilingual } from '../../../packages/shared/agreement-display.js'
import { Rate, ReportIssue } from './Feedback'
import { compressPhoto } from './photo'

type Translate = (...label: Bilingual) => string
type Post = (path:string, input:unknown) => Promise<boolean>
type PartyRecord = { cnic?:string; phone?:string; address?:string }
type Version = { version:number; hash:string; terms:ManagedTerms; issued_at:string|null; pdf_ready:boolean; pdf_failed_at?:string|null;
  signatures:{role:'buyer'|'farmer'; accepted_at:string; method:string}[] }
type Entry = { id:string; role:'buyer'|'farmer'; mine:boolean; version:number; detail:FulfillmentAction; created_at:string }
export type ManagedItem = {
  id:string; reference:string; created_at:string; status:string; is_buyer:boolean; is_farmer:boolean
  document:{ farmer:string; buyer:string; crop:string; variety:string; quantity:string; unit:string; unitPrice:string; total:string;
    bidId:string; listingReference:string; category:string; inspection?:string; inspectionDate?:string; inspectionType?:'ai'|'inspector';
    farmerRecord?:PartyRecord; buyerRecord?:PartyRecord }
  versions:Version[]; active_version:number|null; ledger:Entry[]; order_id:string|null; order_status:string|null; order_reference:string|null
  disputes:{ id:string; status:string; description:string }[]
}
const crops:Record<string,Bilingual>={ wheat:['Wheat','گندم'], rice:['Rice','چاول'], maize:['Maize','مکئی'] }
const date=(value:string)=>new Date(value).toLocaleString()
const text=(form:FormData,name:string)=>String(form.get(name)??'').trim()
const dateTime=(form:FormData)=>new Date(text(form,'at')).toISOString()
const statusLabels:Record<string,Bilingual> = {
  awaiting_buyer:['Awaiting acceptance','منظوری کا انتظار'], active:['Active','فعال'], cancelled:['Cancelled','منسوخ'],
  completed:['Completed','مکمل'], disputed:['Disputed','متنازع'], open:['Open','کھلا'], closed:['Closed','بند'],
  resolved:['Resolved','حل ہو گیا'], under_review:['Under review','زیر جائزہ'], awaiting_response:['Awaiting response','جواب کا انتظار'],
}
const entryLabels: Record<FulfillmentAction['kind'],Bilingual> = {
  shipment:['Shipment','کھیپ'], receipt:['Receipt','وصولی'], outcome:['Delivery outcome','ترسیل کا نتیجہ'],
  payment:['Payment recorded','ادائیگی درج ہوئی'], payment_review:['Payment reviewed','ادائیگی کا جائزہ'],
  remark:['Remark','تبصرہ'], cancellation:['Cancellation proposal','منسوخی کی تجویز'],
  dispute_resolution:['Dispute resolution','تنازع کا حل'],
}
const paymentPurposes: Record<string,Bilingual> = {
  advance:['Advance','پیشگی ادائیگی'], installment:['Installment','قسط'], balance:['Balance','بقایا رقم'],
}
const amountPattern='[0-9]+(\\.[0-9]{1,2})?'
const quantityPattern='[0-9]+(\\.[0-9]{1,3})?'

export function termsValidationMessage(field:string,t:Translate) {
  const labels:Record<string,Bilingual> = {
    address:['a delivery or pickup address','ترسیل یا وصولی کا پتہ'],
    expectedDate:['an expected delivery or pickup date','ترسیل یا وصولی کی متوقع تاریخ'],
    quality:['an agreed grade or quality of at least two characters','کم از کم دو حروف میں طے شدہ معیار'],
    paymentMethod:['an off-platform payment method','براہ راست ادائیگی کا طریقہ'],
    paymentDeadline:['a payment deadline','ادائیگی کی آخری تاریخ'],
    transport:['valid transport charges in PKR','روپے میں درست ٹرانسپورٹ اخراجات'],
    advance:['a valid advance in PKR','روپے میں درست پیشگی رقم'],
    paymentReference:['a payment reference of 160 characters or fewer','زیادہ سے زیادہ 160 حروف پر مشتمل ادائیگی کا حوالہ'],
    arranger:['who will arrange transportation','ٹرانسپورٹ کے انتظام کی ذمہ داری'],
    payer:['who will pay the transport charges','ٹرانسپورٹ کے اخراجات کی ذمہ داری'],
    charges:['a description, amount and recipient for every additional charge','ہر اضافی خرچ کی تفصیل، رقم اور وصول کنندہ'],
  }
  if (field==='farmerShare' || field==='buyerShare') return t(
    'Enter both transport shares in PKR. Together they must equal the total transport charge.',
    'ٹرانسپورٹ کے دونوں حصے روپے میں درج کریں۔ ان کا مجموعہ کل ٹرانسپورٹ خرچ کے برابر ہونا چاہیے۔')
  const label=labels[field]
  return label ? t('Check '+label[0]+'.','درست کریں: '+label[1]+'۔') :
    t('Check the required agreement terms and PKR amounts.','معاہدے کی ضروری شرائط اور روپے میں درج رقوم چیک کریں۔')
}

function Input({name,label,type='text',value,pattern,required=true,autoComplete}:{
  name:string; label:string; type?:string; value?:string; pattern?:string; required?:boolean; autoComplete?:string
}) {
  return <label>{label}<input name={name} type={type} defaultValue={value} pattern={pattern} required={required}
    autoComplete={autoComplete} inputMode={pattern?'decimal':undefined} maxLength={600}/></label>
}

function TermsForm({ item,t,post,pending,version }:{
  item:ManagedItem; t:Translate; post:Post; pending:boolean; version?:Version
}) {
  const existing=version?.terms
  const [option,setOption]=useState<ManagedTerms['option']>(existing?.option??'farm_pickup')
  const [payer,setPayer]=useState<ManagedTerms['payer']>(existing?.payer??'buyer')
  const [charges,setCharges]=useState<string[]>(()=>existing?.charges.map(()=>crypto.randomUUID())??[])
  const [error,setError]=useState('')
  return <form onSubmit={async event=>{
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const fields=['address','expectedDate','quality','arranger','transport','paymentMethod','paymentDeadline','advance','paymentReference']
    const terms={...Object.fromEntries(fields.map(name=>[name,text(form,name)])),option,payer,
      ...(payer==='shared'?{farmerShare:text(form,'farmerShare'),buyerShare:text(form,'buyerShare')}:{}),
      charges:charges.map(key=>({label:text(form,key+'-label'),amount:text(form,key+'-amount'),recipient:text(form,key+'-recipient')}))}
    const parsed=managedTerms.safeParse(terms)
    if(!parsed.success) {
      const field=String(parsed.error.issues[0]?.path[0]??'')
      setError(termsValidationMessage(field,t))
      const target=event.currentTarget.elements.namedItem(field)
      if(target instanceof HTMLElement) target.focus()
      return
    }
    if(scaled(parsed.data.advance,2)>agreementAmount(item.document.total,parsed.data)) {
      setError(t('The advance cannot exceed the amount due to the farmer.','پیشگی رقم کسان کی واجب الادا رقم سے زیادہ نہیں ہو سکتی۔'))
      return
    }
    setError('')
    await post('/agreements/'+item.id+'/versions',{baseVersion:version?.version??0,terms:parsed.data})
  }}>
    <label>{t('Delivery option','ترسیل کا طریقہ')}<select value={option} onChange={e=>setOption(e.target.value as ManagedTerms['option'])}>
      {Object.entries(optionLabels).map(([value,label])=><option key={value} value={value}>{t(...label)}</option>)}
    </select></label>
    <Input key={option} name="address" label={option==='farm_pickup'?t('Farm pickup address','کھیت کا پتہ'):t('Buyer delivery address','خریدار کی ترسیل کا پتہ')}
      value={existing?.address??(option==='farm_pickup'?item.document.farmerRecord?.address:item.document.buyerRecord?.address)} />
    <Input name="expectedDate" label={t('Expected date','متوقع تاریخ')} type="date" value={existing?.expectedDate}/>
    <Input name="quality" label={t('Agreed grade or quality','طے شدہ معیار')} value={existing?.quality}/>
    <label>{t('Who will arrange transportation?','ٹرانسپورٹ کا انتظام کون کرے گا؟')}
      <select name="arranger" defaultValue={existing?.arranger??'buyer'}>{Object.entries(partyLabels).map(([key,label])=>
        <option key={key} value={key}>{t(...label)}</option>)}</select></label>
    <label>{t('Who will pay transport charges?','ٹرانسپورٹ کی ادائیگی کون کرے گا؟')}
      <select value={payer} onChange={e=>setPayer(e.target.value as ManagedTerms['payer'])}>
        {['buyer','farmer','shared'].map(role=><option key={role} value={role}>{t(...partyLabels[role])}</option>)}</select></label>
    <Input name="transport" label={t('Transport charges (PKR)','ٹرانسپورٹ اخراجات (روپے)')} value={existing?.transport??'0'} pattern={amountPattern}/>
    {payer==='shared'&&<>
      <Input name="farmerShare" label={t('Farmer share (PKR)','کسان کا حصہ (روپے)')} value={existing?.farmerShare} pattern={amountPattern}/>
      <Input name="buyerShare" label={t('Buyer share (PKR)','خریدار کا حصہ (روپے)')} value={existing?.buyerShare} pattern={amountPattern}/>
    </>}
    <Input name="paymentMethod" label={t('Off-platform payment method','براہ راست ادائیگی کا طریقہ')} value={existing?.paymentMethod}/>
    <Input name="paymentDeadline" label={t('Payment deadline','ادائیگی کی آخری تاریخ')} value={existing?.paymentDeadline} type="date"/>
    <Input name="advance" label={t('Agreed advance (PKR)','طے شدہ پیشگی رقم (روپے)')} value={existing?.advance??'0'} pattern={amountPattern}/>
    <Input name="paymentReference" label={t('Payment reference','ادائیگی کا حوالہ')} value={existing?.paymentReference} required={false}/>
    {charges.map((key,index)=><fieldset className="panel" key={key}>
      <Input name={key+'-label'} label={t('Charge description','اخراجات کی تفصیل')} value={existing?.charges[index]?.label}/>
      <Input name={key+'-amount'} label={t('Charge (PKR)','اخراجات (روپے)')} value={existing?.charges[index]?.amount} pattern={amountPattern}/>
      <label>{t('Charge recipient','رقم وصول کرنے والا')}<select name={key+'-recipient'} defaultValue={existing?.charges[index]?.recipient}>
        <option value="farmer">{t('Farmer','کسان')}</option><option value="transporter">{t('Transporter','ٹرانسپورٹر')}</option>
      </select></label>
      <button type="button" className="secondary" onClick={()=>setCharges(charges.filter(id=>id!==key))}>{t('Remove charge','اخراجات ہٹائیں')}</button>
    </fieldset>)}
    {charges.length<10&&<button className="secondary" type="button" onClick={()=>setCharges([...charges,crypto.randomUUID()])}>{t('Add charge','اخراجات شامل کریں')}</button>}
    {error&&<p role="alert">{error}</p>}
    <button disabled={pending}>{t('Save terms for review','جائزے کے لیے شرائط محفوظ کریں')}</button>
  </form>
}

function ActionForm({id,version,kind,t,post,pending,title,children,build,evidence=false,prepared}:{
  id:string; version:number; kind:FulfillmentAction['kind']; t:Translate; post:Post; pending:boolean;
  title:string; children:ReactNode; build:(form:FormData)=>Record<string,unknown>; evidence?:boolean;prepared?:VoiceNavigation['shipment']
}) {
  const details=useRef<HTMLDetailsElement>(null)
  const formNode=useRef<HTMLFormElement>(null)
  useEffect(()=>{
    if(!prepared||!details.current||!formNode.current) return
    details.current.open=true
    for(const [name,value] of Object.entries(prepared)) {
      const field=formNode.current.elements.namedItem(name)
      if(field instanceof HTMLInputElement&&value!==undefined) {
        field.value=value
        field.dataset.assistantField='true'
      }
    }
  },[prepared])
  const last=useRef<{key:string; payload:string}|null>(null)
  const [uploadMessage,setUploadMessage]=useState('')
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element=event.currentTarget
    const form=new FormData(element)
    const action={kind,...build(form)}
    const payload=JSON.stringify(action)
    const key=last.current?.payload===payload?last.current.key:crypto.randomUUID()
    last.current={key,payload}
    if (!await post('/agreements/'+id+'/actions',{key,version,action})) return
    last.current=null
    const file=form.get('evidence')
    if(file instanceof File && file.size) {
      try {
        const response=await fetch('/api/agreement-actions/'+key+'/evidence',{method:'POST',headers:{'Content-Type':'image/jpeg'},body:await compressPhoto(file)})
        if(!response.ok) throw Error()
      } catch { setUploadMessage(t('Record saved. Upload the evidence again from its entry.','ریکارڈ محفوظ ہے۔ اسی اندراج سے ثبوت دوبارہ اپ لوڈ کریں۔')) }
    }
    element.reset()
  }
  return <details ref={details}><summary>{title}</summary>
    <form ref={formNode} onSubmit={submit}>{children}
      {evidence&&<label>{t('Photo evidence (optional)','تصویری ثبوت (اختیاری)')}<input type="file" name="evidence" accept="image/jpeg,image/png"/></label>}
      <button disabled={pending}>{title}</button>
    </form>
    {uploadMessage&&<p role="status">{uploadMessage}</p>}
  </details>
}

function Evidence({ entry,t }: { entry:Entry; t:Translate }) {
  const path='/api/agreement-actions/'+entry.id+'/evidence'
  const [error,setError]=useState(false)
  const urls=useQuery({queryKey:[path],queryFn:async()=>{
    const response=await fetch(path)
    if(!response.ok) throw Error()
    return await response.json() as {id:string}[]
  }})
  return <div>
    {urls.data?.map(file=><a className="document-link" key={file.id} href={'/api/agreement-evidence/'+file.id} target="_blank" rel="noreferrer">{t('View evidence','ثبوت دیکھیں')}</a>)}
    {entry.mine&&<form onSubmit={async e=>{
      e.preventDefault()
      const form=e.currentTarget
      const file=new FormData(form).get('file')
      if(!(file instanceof File)||!file.size) return
      setError(false)
      try {
        const response=await fetch(path,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:await compressPhoto(file)})
        if(!response.ok) throw Error()
        form.reset()
        await urls.refetch()
      } catch { setError(true) }
    }}><label>{t('Add image evidence','تصویری ثبوت شامل کریں')}<input type="file" name="file" accept="image/jpeg,image/png" required/></label>
      <button className="secondary">{t('Upload evidence','ثبوت اپ لوڈ کریں')}</button>
    </form>}
    {error&&<p role="status">{t('Evidence upload failed. Try again.','ثبوت اپ لوڈ نہیں ہوا۔ دوبارہ کوشش کریں۔')}</p>}
  </div>
}

function AgreementPdf({item,version,t}:{item:ManagedItem;version:Version;t:Translate}) {
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState(false)
  async function download() {
    setBusy(true)
    setFailed(false)
    try {
      const response=await fetch('/api/agreement-versions/'+item.id+'/'+version.version+'/pdf')
      if(!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw Error()
      const url=URL.createObjectURL(await response.blob())
      const link=document.createElement('a')
      link.href=url
      link.download='AG-'+item.reference+'-v'+version.version+'.pdf'
      link.click()
      window.setTimeout(()=>URL.revokeObjectURL(url),1000)
    } catch { setFailed(true) }
    finally { setBusy(false) }
  }
  return <div>
    <button type="button" disabled={busy} onClick={()=>void download()}>
      {busy?t('Preparing PDF…','پی ڈی ایف تیار ہو رہی ہے…'):t('Download agreement PDF','معاہدے کی پی ڈی ایف ڈاؤن لوڈ کریں')}
    </button>
    {failed&&<p role="alert">{t('The PDF could not be downloaded. Try again in a moment.','پی ڈی ایف ڈاؤن لوڈ نہیں ہو سکی۔ کچھ دیر بعد دوبارہ کوشش کریں۔')}</p>}
  </div>
}

export function ManagedAgreement({item,t,post,pending,voiceTarget}:{item:ManagedItem;t:Translate;post:Post;pending:boolean;voiceTarget?:VoiceNavigation}) {
  const detailNode=useRef<HTMLDetailsElement>(null)
  useEffect(()=>{if(voiceTarget&&detailNode.current) detailNode.current.open=true},[voiceTarget])
  const acceptanceForm=useRef<HTMLFormElement>(null)
  const doc=item.document
  const version=item.versions[0]
  const active=item.versions.find(v=>v.version===item.active_version)
  const deliveryTerms=(active??version)?.terms
  const role=item.is_farmer?'farmer':'buyer'
  const participant=item.is_buyer||item.is_farmer
  const completed=item.order_status==='completed'
  const awaiting=participant && version && !version.issued_at && item.status!=='cancelled' && !completed
  const canAccept=awaiting && !version.signatures.some(signature=>signature.role===role)
  const live=item.status==='active'&&!!active&&participant&&!completed
  const quantity=(kind:'receipt'|'shipment')=>item.ledger.reduce((sum,e)=>sum+(e.detail.kind===kind?scaled(e.detail.quantity,3):0n),0n)
  const received=quantity('receipt')
  const remaining=scaled(doc.quantity,3)-received
  const paid=item.ledger.reduce((sum,e)=>sum+(e.detail.kind==='payment_review'?scaled(e.detail.received,2):0n),0n)
  const due=active?agreementAmount(doc.total,active.terms):0n
  const lastTransfer=item.ledger.reduce((index,entry,i)=>['shipment','receipt'].includes(entry.detail.kind)?i:index,-1)
  const outcomes=item.ledger.slice(lastTransfer+1).filter(entry=>entry.version===active?.version&&entry.detail.kind==='outcome').reverse()
  const farmerOutcome=outcomes.find(entry=>entry.role==='farmer')?.detail
  const buyerOutcome=outcomes.find(entry=>entry.role==='buyer')?.detail
  const confirmedOutcome=farmerOutcome?.kind==='outcome'&&JSON.stringify(farmerOutcome)===JSON.stringify(buyerOutcome)?farmerOutcome:null
  const adjustment=confirmedOutcome?.adjustment?scaled(confirmedOutcome.adjustment,2):0n
  const outstanding=due-paid-adjustment
  const shipmentOptions=item.ledger.filter(e=>e.detail.kind==='shipment'&&!item.ledger.some(r=>r.detail.kind==='receipt'&&r.detail.shipmentId===e.id))
  const paymentOptions=item.ledger.filter(e=>e.detail.kind==='payment'&&!item.ledger.some(r=>r.detail.kind==='payment_review'&&r.detail.paymentId===e.id))
  const unit=doc.unit==='maund'?t('maund','من'):t('kg','کلوگرام')
  const crop=t(...(crops[doc.crop]??[doc.crop,doc.crop]))
  const notProvided=t('Not provided','فراہم نہیں کیا گیا')
  const notes=<Input name="notes" label={t('Remarks','تبصرے')} required={false}/>
  const time=<Input name="at" label={t('Date and time','تاریخ اور وقت')} type="datetime-local"/>
  const qty=<Input name="quantity" label={t('Quantity','مقدار')+' ('+unit+')'} pattern={quantityPattern}/>
  const actionProps={id:item.id,version:active?.version??0,t,post,pending}
  return <article className="managed-agreement">
    <details ref={detailNode}>
      <summary>AG-{item.reference} · {crop} · {doc.quantity} {unit} · {pkr(deliveryTerms?decimal(totalAgreementAmount(doc.total,deliveryTerms),2):doc.total)} · {item.is_farmer?doc.buyer:doc.farmer} · {t(...(statusLabels[completed?'completed':item.status]??statusLabels.awaiting_buyer))}
        {deliveryTerms&&<small>{t(...optionLabels[deliveryTerms.option])} · {deliveryTerms.expectedDate}</small>}
      </summary>
      {awaiting&&<div className="panel">
        <p>{canAccept
          ? t('Your approval is required. Review the terms, then confirm this version with your account details.','آپ کی منظوری درکار ہے۔ شرائط دیکھیں اور اپنے اکاؤنٹ کی تفصیلات سے اس نسخے کی تصدیق کریں۔')
          : t('Your approval is recorded. The other party still needs to accept this version.','آپ کی منظوری درج ہے۔ دوسرے فریق کی منظوری باقی ہے۔')}</p>
        <p>{t('Both parties can download the PDF after both approvals.','دونوں منظوریوں کے بعد فریقین پی ڈی ایف ڈاؤن لوڈ کر سکتے ہیں۔')}</p>
        {canAccept&&<button type="button" onClick={()=>{
          acceptanceForm.current?.scrollIntoView({block:'center'})
          acceptanceForm.current?.focus({preventScroll:true})
        }}>{t('Go to my approval','اپنی منظوری پر جائیں')}</button>}
      </div>}
      <h3>{t('Agreement details','معاہدے کی تفصیلات')}</h3>
      <p>AG-{item.reference} · {item.order_reference?'OR-'+item.order_reference:notProvided} · {date(item.created_at)}</p>
      <p>{t('Bid ID','بولی کا شناختی نمبر')}: {doc.bidId}</p>
      {(['farmer','buyer'] as const).map(party=>{
        const info=party==='farmer'?doc.farmerRecord:doc.buyerRecord
        return <section key={party}><h3>{t(...partyLabels[party])} · {doc[party]}</h3>
          <p>{t('CNIC','شناختی کارڈ')}: {info?.cnic??notProvided} · {t('Mobile','موبائل')}: {info?.phone??notProvided}</p>
          <p>{t('Address','پتہ')}: {info?.address??notProvided}</p>
        </section>
      })}
      <p>{t('Crop','فصل')}: {crop} · {doc.variety} · {t('Grain','اناج')} · {doc.quantity} {unit} · {pkr(doc.unitPrice)} / {unit}</p>
      <p>{doc.inspection?(doc.inspectionType==='ai'?t('AI Verified','مصنوعی ذہانت سے تصدیق شدہ'):t('Inspector Verified','افسر سے تصدیق شدہ'))+' · '+doc.inspection+' · '+(doc.inspectionDate?date(doc.inspectionDate):notProvided):
        t('No inspection recorded','کوئی معائنہ درج نہیں')}</p>
      <h3>{t('Agreement provisions','معاہدے کی شرائط')}</h3>
      <ul>{provisions.map(label=><li key={label[0]}>{t(...label)}</li>)}</ul>
      {item.versions.map(v=><section key={v.version} className="panel">
        <h3>{t('Version','نسخہ')} {v.version} · {active?.version===v.version?t('In effect','نافذ'):v.issued_at?t('Superseded','بدلا گیا'):t('Pending acceptance','منظوری کے انتظار میں')}</h3>
        <dl>{termRows(v.terms,doc.total,t).map(([label,value],index)=><div key={index}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {(['farmer','buyer'] as const).map(party=>{
          const signature=v.signatures.find(entry=>entry.role===party)
          return <p key={party}>{party==='farmer'?t('Farmer acceptance','کسان کی منظوری'):t('Buyer acceptance','خریدار کی منظوری')}
            {' · '}{doc[party]} · {signature?t('Account password','اکاؤنٹ پاس ورڈ')+' · '+date(signature.accepted_at):t('Pending','زیر التوا')}</p>
        })}
        {participant&&v.issued_at&&<AgreementPdf item={item} version={v} t={t}/>}
      </section>)}
      {participant&&!completed&&item.status!=='cancelled'&&(item.is_buyer||active)&&
        <details><summary>{version?t('Propose amended terms','ترمیم شدہ شرائط تجویز کریں'):t('Enter agreement terms','معاہدے کی شرائط درج کریں')}</summary>
          <TermsForm key={version?.version??0} item={item} version={version} t={t} post={post} pending={pending}/>
        </details>}
      {canAccept&&
        <form ref={acceptanceForm} tabIndex={-1} onSubmit={async event=>{
          event.preventDefault()
          const element=event.currentTarget
          const data=new FormData(element)
          if(await post('/agreements/'+item.id+'/consent',{version:version.version,hash:version.hash,
            name:text(data,'name'),cnic:text(data,'cnic'),password:data.get('password'),accepted:data.has('accepted')})) element.reset()
        }}>
          <Input name="name" label={t('Registered name','رجسٹرڈ نام')} value={doc[role]}/>
          <Input name="cnic" label={t('Registered CNIC','رجسٹرڈ شناختی کارڈ')} value={(role==='buyer'?doc.buyerRecord:doc.farmerRecord)?.cnic} autoComplete="off"/>
          <label>{t('Account password','اکاؤنٹ پاس ورڈ')}<input name="password" type="password" autoComplete="current-password" required/></label>
          <label className="terms"><input name="accepted" type="checkbox" required/>{t('I accept this version','میں اس نسخے کو قبول کرتا ہوں')}</label>
          <button disabled={pending}>{t('Authenticate and accept','شناخت کی تصدیق اور منظوری')}</button>
        </form>}
    </details>
    {active&&<section>
      <p>{t('Shipped or handed over','روانہ یا حوالے شدہ')}: {decimal(quantity('shipment'),3)} {unit} · {t('Received','موصول')}: {decimal(received,3)} {unit} ·
        {' '}{remaining<0n?t('Excess','زائد مقدار'):t('Remaining','باقی مقدار')}: {decimal(remaining<0n?-remaining:remaining,3)} {unit}</p>
      <p>{t('Confirmed payment','تصدیق شدہ ادائیگی')}: {pkr(decimal(paid,2))} · {t('Outstanding','بقایا')}: {pkr(decimal(outstanding>0n?outstanding:0n,2))}</p>
      {item.disputes.map(d=><p key={d.id}>{t('Dispute','تنازع')}: {t(...(statusLabels[d.status]??statusLabels.open))} · {d.description}</p>)}
      {item.ledger.map(entry=>{
        const d=entry.detail
        const shipment=d.kind==='receipt'?item.ledger.find(record=>record.id===d.shipmentId)?.detail:undefined
        const difference=d.kind==='receipt'&&shipment?.kind==='shipment'?scaled(d.quantity,3)-scaled(shipment.quantity,3):0n
        const deliveryOption=item.versions.find(v=>v.version===entry.version)?.terms.option
        const actionLabel=d.kind==='shipment'
          ? deliveryOption==='farm_pickup'?t('Handover','حوالگی'):t('Dispatch','روانگی')
          : t(...entryLabels[d.kind])
        return <details key={entry.id}><summary>{actionLabel} · {t(...partyLabels[entry.role])} · {date(entry.created_at)}
          {'quantity' in d?' · '+d.quantity+' '+unit:''}{'amount' in d?' · '+pkr(d.amount):''}</summary>
          {'at' in d&&<p>{date(d.at)}</p>}
          {'condition' in d&&<p>{t('Condition','حالت')}: {d.condition}</p>}
          {d.kind==='receipt'&&<p>{d.matches?t('Matches agreement','معاہدے کے مطابق'):t('Discrepancy','فرق')} · {d.discrepancy}</p>}
          {difference!==0n&&<p>{difference<0n?t('Shipment shortage','کھیپ میں کمی'):t('Shipment excess','کھیپ میں زائد مقدار')}: {decimal(difference<0n?-difference:difference,3)} {unit}</p>}
          {d.kind==='payment'&&<p>{t(...(paymentPurposes[d.purpose]??paymentPurposes.installment))} · {d.method} · {d.reference||notProvided}</p>}
          {d.kind==='payment_review'&&<p>{pkr(d.received)} · {d.mismatch?t('Mismatch','فرق'):t('Confirmed','تصدیق شدہ')}</p>}
          {d.kind==='outcome'&&<p>{d.resolution} · {t('Adjustment','ردوبدل')}: {pkr(d.adjustment??'0')} · {d.obligationsResolved?t('Other obligations resolved','باقی ذمہ داریاں حل ہو گئیں'):t('Other obligations outstanding','دیگر ذمہ داریاں باقی ہیں')}</p>}
          {d.kind==='cancellation'&&<p>{d.obligations}</p>}
          {d.kind==='dispute_resolution'&&<p>{d.resolution}</p>}
          {live&&active.version===entry.version&&!entry.mine&&(
            d.kind==='outcome'||d.kind==='cancellation'||d.kind==='dispute_resolution'&&item.disputes.some(dispute=>dispute.id===d.disputeId&&!['resolved','closed'].includes(dispute.status))
          )&&<button type="button" disabled={pending} onClick={()=>void post('/agreements/'+item.id+'/actions',{
            key:crypto.randomUUID(),version:active.version,action:d,
          })}>{t('Confirm this proposal','اس تجویز کی تصدیق کریں')}</button>}
          {'notes' in d&&d.notes&&<p>{d.notes}</p>}
          {['shipment','receipt','payment','remark'].includes(d.kind)&&<Evidence entry={entry} t={t}/>}
        </details>
      })}
      {live&&<>
        {item.is_farmer&&<ActionForm {...actionProps} kind="shipment" evidence prepared={voiceTarget?.shipment} title={active.terms.option==='farm_pickup'?t('Confirm handover','حوالگی کی تصدیق'):t('Confirm dispatch','روانگی کی تصدیق')}
          build={f=>({at:dateTime(f),quantity:text(f,'quantity'),notes:text(f,'notes')})}>{time}{qty}{notes}</ActionForm>}
        {item.is_buyer&&shipmentOptions.length>0&&<ActionForm {...actionProps} kind="receipt" evidence title={t('Confirm receipt','وصولی کی تصدیق')}
          build={f=>({shipmentId:text(f,'shipmentId'),at:dateTime(f),quantity:text(f,'quantity'),condition:text(f,'condition'),matches:f.has('matches'),discrepancy:text(f,'discrepancy'),notes:text(f,'notes')})}>
          <label>{t('Shipment','کھیپ')}<select name="shipmentId">{shipmentOptions.map(entry=><option key={entry.id} value={entry.id}>
            {'quantity' in entry.detail?entry.detail.quantity:''} {unit} · {date(entry.created_at)}</option>)}</select></label>
          {time}{qty}<Input name="condition" label={t('Crop condition','فصل کی حالت')}/>
          <label className="terms"><input type="checkbox" name="matches" defaultChecked/>{t('Matches agreement','معاہدے کے مطابق')}</label>
          <Input name="discrepancy" label={t('Shortage, excess, damage or quality issue','کمی، زیادتی، نقصان یا معیار کا مسئلہ')} required={false}/>{notes}
        </ActionForm>}
        {item.is_buyer&&<ActionForm {...actionProps} kind="payment" evidence title={t('Record off-platform payment','براہ راست ادائیگی درج کریں')}
          build={f=>({at:dateTime(f),purpose:text(f,'purpose'),amount:text(f,'amount'),method:text(f,'method'),reference:text(f,'reference'),notes:text(f,'notes')})}>
          <label>{t('Payment purpose','ادائیگی کا مقصد')}<select name="purpose" defaultValue="installment">{Object.entries(paymentPurposes).map(([value,label])=>
            <option key={value} value={value}>{t(...label)}</option>)}</select></label>
          <Input name="amount" label={t('Amount (PKR)','رقم (روپے)')} pattern={amountPattern}/><Input name="method" label={t('Method','طریقہ')}/>
          {time}<Input name="reference" label={t('Reference','حوالہ')} required={false}/>{notes}
        </ActionForm>}
        {item.is_farmer&&paymentOptions.length>0&&<ActionForm {...actionProps} kind="payment_review" title={t('Confirm payment or flag mismatch','ادائیگی کی تصدیق کریں یا فرق بتائیں')}
          build={f=>({paymentId:text(f,'paymentId'),received:text(f,'received'),mismatch:f.has('mismatch'),notes:text(f,'notes')})}>
          <label>{t('Payment','ادائیگی')}<select name="paymentId">{paymentOptions.map(entry=><option key={entry.id} value={entry.id}>
            {'amount' in entry.detail?pkr(entry.detail.amount):''} · {date(entry.created_at)}</option>)}</select></label>
          <Input name="received" label={t('Actually received (PKR)','حقیقت میں موصول رقم (روپے)')} pattern={amountPattern}/>
          <label className="terms"><input type="checkbox" name="mismatch"/>{t('Amount differs','رقم مختلف ہے')}</label>{notes}
        </ActionForm>}
        {item.ledger.some(entry=>entry.detail.kind==='receipt')&&<ActionForm {...actionProps} kind="outcome" title={t('Confirm delivery outcome','ترسیل کے نتیجے کی تصدیق')}
          build={f=>({quantity:text(f,'quantity'),condition:text(f,'condition'),resolution:text(f,'resolution'),obligationsResolved:f.has('obligationsResolved'),adjustment:text(f,'adjustment')||'0'})}>
          {qty}<Input name="condition" label={t('Accepted crop condition','قبول شدہ فصل کی حالت')}/>
          <Input name="resolution" label={t('Agreed resolution','متفقہ حل')} required={false}/>
          <Input name="adjustment" label={t('Agreed reduction (PKR)','متفقہ کمی (روپے)')} pattern={amountPattern} value="0"/>
          <label className="terms"><input type="checkbox" name="obligationsResolved"/>{t('Transport charges and other obligations have been resolved','ٹرانسپورٹ اخراجات اور باقی ذمہ داریاں حل ہو گئی ہیں')}</label>
        </ActionForm>}
        <ActionForm {...actionProps} kind="remark" evidence title={t('Add remark or report a delay','تبصرہ شامل کریں یا تاخیر بتائیں')}
          build={f=>({notes:text(f,'notes')})}><Input name="notes" label={t('Remarks','تبصرے')}/></ActionForm>
        <ActionForm {...actionProps} kind="cancellation" title={t('Propose mutual cancellation','باہمی منسوخی تجویز کریں')}
          build={f=>({obligations:text(f,'obligations')})}><Input name="obligations" label={t('Agreed obligations after cancellation','منسوخی کے بعد متفقہ ذمہ داریاں')}/></ActionForm>
        {item.disputes.filter(d=>!['resolved','closed'].includes(d.status)).map(d=>
          <ActionForm key={d.id} {...actionProps} kind="dispute_resolution" title={t('Propose a dispute resolution','تنازع کا حل تجویز کریں')+' · '+d.description}
            build={f=>({disputeId:d.id,resolution:text(f,'resolution')})}>
            <Input name="resolution" label={t('Proposed resolution','مجوزہ حل')}/>
          </ActionForm>)}
        {item.order_id&&<ReportIssue kind="order" id={item.order_id} t={t}/>}
      </>}
      {completed&&item.order_id&&<>
        <a className="document-link" href={'/api/documents/receipt/'+item.order_id} download>{t('Download payment receipt','ادائیگی کی رسید ڈاؤن لوڈ کریں')}</a>
        {item.is_buyer&&<Rate kind="order" id={item.order_id} t={t}/>}
      </>}
    </section>}
  </article>
}

export function AgreementVerification({token,t}:{token:string;t:Translate}) {
  const query=useQuery({queryKey:['agreement-verification',token],retry:false,queryFn:async()=>{
    const response=await fetch('/api/agreement-verification/'+encodeURIComponent(token))
    if(!response.ok) throw Error()
    return await response.json() as {reference:string;version:number;issued_at:string;status:string;superseded:boolean}
  }})
  const doc=query.data
  return <section className="panel"><h1>{t('Agreement verification','معاہدے کی تصدیق')}</h1>
    {query.isPending&&<p>{t('Loading…','لوڈ ہو رہا ہے…')}</p>}
    {query.isError&&<p role="status">{t('Document could not be verified.','دستاویز کی تصدیق نہیں ہو سکی۔')}</p>}
    {doc&&<dl>
      <dt>{t('Agreement','معاہدہ')}</dt><dd>AG-{doc.reference}</dd>
      <dt>{t('Version','نسخہ')}</dt><dd>{doc.version}</dd>
      <dt>{t('Issue date','اجرا کی تاریخ')}</dt><dd>{date(doc.issued_at)}</dd>
      <dt>{t('Current status','موجودہ حالت')}</dt><dd>{t(...(statusLabels[doc.status]??statusLabels.awaiting_buyer))}</dd>
      <dt>{t('Superseded','بدلا گیا')}</dt><dd>{doc.superseded?t('Yes','ہاں'):t('No','نہیں')}</dd>
    </dl>}
  </section>
}
