import { useState } from 'react'
import { compressPhoto } from './photo'
import { useQuery, useQueryClient } from '@tanstack/react-query'

type T = (english: string, urdu: string) => string
const labels: Record<string, [string,string]> = {
  incorrect_inspection: ['Incorrect inspection report','غلط معائنہ رپورٹ'],
  inspector_misconduct: ['Inspector misconduct','افسر کا نامناسب رویہ'],
  payment_not_received: ['Payment not received','ادائیگی نہیں ملی'],
  incorrect_quality: ['Incorrect crop quality','فصل کا غلط معیار'],
  incorrect_quantity: ['Incorrect quantity','غلط مقدار'],
  delivery_problem: ['Delivery problem','ترسیل کا مسئلہ'],
  agreement_disagreement: ['Agreement disagreement','معاہدے پر اختلاف'],
  other: ['Other issue','دیگر مسئلہ'],
  open: ['Open','کھلا'], under_review: ['Under review','زیر جائزہ'],
  awaiting_response: ['Awaiting response','جواب کا انتظار'], resolved: ['Resolved','حل شدہ'], closed: ['Closed','بند'],
  communication:['Communication','رابطہ'], overall:['Overall satisfaction','مجموعی اطمینان'],
  quality:['Product quality','فصل کا معیار'], accuracy:['Listing accuracy','فہرست کی درستگی'], delivery:['Delivery','ترسیل'],
  professionalism:['Professional behavior','پیشہ ورانہ رویہ'], punctuality:['Punctuality','وقت کی پابندی'], process:['Inspection process','معائنے کا طریقہ'],
}
const states = ['under_review','awaiting_response','resolved','closed']
const reasons = ['incorrect_inspection','inspector_misconduct','payment_not_received','incorrect_quality','incorrect_quantity','delivery_problem','agreement_disagreement','other']

async function save(path: string, value: unknown) {
  const response = await fetch('/api/' + path, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(value),
  })
  if (!response.ok) throw new Error()
}
function display(t:T, key:string) {
  return labels[key] ? t(...labels[key]) : key
}

export function ReportIssue({ kind, id, t }: { kind:'order'|'inspection'; id:string; t:T }) {
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const cache = useQueryClient()
  return <details><summary>{t('Report an issue','مسئلہ رپورٹ کریں')}</summary>
    <form onSubmit={async event => {
      event.preventDefault()
      const form = event.currentTarget
      const data = new FormData(form)
      setBusy(true)
      try {
        await save('disputes', {kind,referenceId:id,category:data.get('category'),description:data.get('description')})
        form.reset()
        setMessage(t('Issue submitted.','مسئلہ جمع ہو گیا۔'))
        await cache.invalidateQueries({queryKey:['disputes']})
      } catch {setMessage(t('Could not submit the issue.','مسئلہ جمع نہیں ہو سکا۔'))}
      finally {setBusy(false)}
    }}>
      <label>{t('Issue category','مسئلے کی قسم')}<select name="category">
        {reasons.map(reason => <option key={reason} value={reason}>{display(t,reason)}</option>)}
      </select></label>
      <label>{t('Describe the issue','مسئلے کی وضاحت')}<textarea name="description" required minLength={5} maxLength={3000} /></label>
      <button disabled={busy}>{t('Submit issue','مسئلہ جمع کریں')}</button>
      {message && <p role="status">{message}</p>}
    </form>
  </details>
}

export function Rate({ kind,id,t }: { kind:'order'|'inspection'; id:string; t:T }) {
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const [submitted,setSubmitted] = useState(false)
  const keys = [...(kind === 'order' ? ['quality','accuracy','delivery'] : ['professionalism','punctuality','process']),
    'communication','overall']
  return <details><summary>{t('Leave a rating','درجہ بندی دیں')}</summary>
    {submitted ? <p role="status">{message}</p> : <form onSubmit={async event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      setBusy(true)
      try {
        await save('reviews/' + kind + '/' + id, {scores:Object.fromEntries(keys.map(key => [key,Number(data.get(key))])),feedback:data.get('feedback')})
        setSubmitted(true)
        setMessage(t('Rating saved.','درجہ بندی محفوظ ہو گئی۔'))
      } catch {setMessage(t('Rating unavailable. You may have already rated this transaction.','درجہ بندی دستیاب نہیں۔ شاید آپ پہلے درج کر چکے ہیں۔'))}
      finally {setBusy(false)}
    }}>
      {keys.map(key => <label key={key}>{display(t,key)}<select required name={key} defaultValue="">
        <option value="" disabled>{t('Choose 1 to 5 stars','۱ سے ۵ ستارے چنیں')}</option>
        {[1,2,3,4,5].map(value => <option key={value} value={value}>{value}</option>)}
      </select></label>)}
      <label>{t('Written feedback','تحریری رائے')}<textarea name="feedback" maxLength={2000} /></label>
      <button disabled={busy}>{t('Submit rating','درجہ بندی جمع کریں')}</button>
      {message && <p role="status">{message}</p>}
    </form>}
  </details>
}

type Dispute = { id:string;category:string;status:string;description:string;order_reference:string|null;inspection_reference:string|null;response:string|null }
type Review = { id:string;kind:string;scores:Record<string,number>;feedback:string;average:string;count:number;moderated_at:string|null;moderation_reason:string|null }
async function read<T>(path: string): Promise<T> {
  const response = await fetch('/api/' + path)
  if (!response.ok) throw new Error()
  return response.json()
}
function CaseEvidence({id,t,canUpload}:{id:string;t:T;canUpload:boolean}) {
  const [open,setOpen]=useState(false)
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const path='disputes/'+id+'/evidence'
  const gallery=useQuery({queryKey:['dispute-evidence',id],enabled:open,queryFn:()=>read<{id:string}[]>(path)})
  return <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>{t('Photographs and supporting scans','تصاویر اور دستاویزات کے اسکین')}</summary>
    <div className="grain-grid evidence-grid">
      {gallery.data?.map(item=><a key={item.id} href={'/api/dispute-evidence/'+item.id} target="_blank" rel="noreferrer">
        <img src={'/api/dispute-evidence/'+item.id} loading="lazy" alt={t('Dispute evidence photograph','شکایت کے ثبوت کی تصویر')}/>
      </a>)}
    </div>
    {gallery.isError&&<button onClick={()=>void gallery.refetch()}>{t('Retry loading evidence','ثبوت دوبارہ لوڈ کریں')}</button>}
    {canUpload&&<form onSubmit={async event=>{
      event.preventDefault()
      const form=event.currentTarget
      const file=new FormData(form).get('image')
      if(!(file instanceof File))return
      setBusy(true)
      try{
        const blob=await compressPhoto(file)
        const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':blob.type},body:blob})
        if(!response.ok)throw new Error()
        form.reset()
        await gallery.refetch()
        setMessage(t('Evidence saved.','ثبوت محفوظ ہو گیا۔'))
      }catch{setMessage(t('Could not upload evidence. Check the image and try again.','ثبوت اپ لوڈ نہیں ہو سکا۔ تصویر چیک کر کے دوبارہ کوشش کریں۔'))}
      finally{setBusy(false)}
    }}>
      <label>{t('Photograph or document scan','تصویر یا دستاویز کا اسکین')}<input required type="file" name="image" accept="image/jpeg,image/png"/></label>
      <button disabled={busy}>{busy?t('Uploading…','اپ لوڈ ہو رہا ہے…'):t('Upload evidence','ثبوت اپ لوڈ کریں')}</button>
    </form>}
    {message&&<p role="status">{message}</p>}
  </details>
}
export function Feedback({ userId,admin,t }: { userId:string;admin:boolean;t:T }) {
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const disputes = useQuery({queryKey:['disputes',userId],queryFn:()=>read<Dispute[]>('disputes'),refetchInterval:8000})
  const reviews = useQuery({queryKey:['reviews',userId],queryFn:()=>read<Review[]>('reviews')})
  return <section className="panel" id="feedback">
    <h2>{t('Disputes and feedback','شکایات اور رائے')}</h2>
    {message && <p role="status">{message}</p>}
    {disputes.isError && <button onClick={() => void disputes.refetch()}>{t('Retry loading disputes','شکایات دوبارہ لوڈ کریں')}</button>}
    {disputes.data?.length === 0 && <p>{t('No disputes recorded.','کوئی شکایت درج نہیں۔')}</p>}
    {disputes.data?.map(item => <article key={item.id}>
      <div>
        <strong>{item.order_reference ? 'OR-' + item.order_reference : 'IN-' + item.inspection_reference} · {display(t,item.category)} · {display(t,item.status)}</strong>
        <p>{item.description}</p>
        <CaseEvidence id={item.id} t={t} canUpload={!admin&&item.status!=='closed'} />
        {item.response && <p>{t('Administrator response','منتظم کا جواب')} · {item.response}</p>}
      </div>
      {admin && item.status !== 'closed' && <form onSubmit={async event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        setBusy(true)
        try {
          await save('disputes/' + item.id,Object.fromEntries(data))
          await disputes.refetch()
          setMessage(t('Dispute updated.','شکایت اپ ڈیٹ ہو گئی۔'))
        } catch {setMessage(t('Could not update the dispute.','شکایت اپ ڈیٹ نہیں ہو سکی۔'))}
        finally {setBusy(false)}
      }}>
        <label>{t('Status','حالت')}<select name="status" defaultValue={item.status === 'open' ? 'under_review' : item.status}>
          {states.map(state => <option key={state} value={state}>{display(t,state)}</option>)}
        </select></label>
        <label>{t('Decision or response','فیصلہ یا جواب')}<textarea name="response" minLength={5} required /></label>
        <button disabled={busy}>{t('Save decision','فیصلہ محفوظ کریں')}</button>
      </form>}
    </article>)}
    {!!reviews.data?.length && <>
      <h3>{t('Recent ratings','حالیہ درجہ بندیاں')}</h3>
      {!admin && <p>{t('Average rating','اوسط درجہ بندی')} · {reviews.data[0].average}/5 ({reviews.data[0].count})</p>}
      {reviews.data.map(item => <article key={item.kind + item.id}><div>
        <strong>{item.scores.overall}/5</strong><p>{item.feedback}</p>
        <p>{Object.entries(item.scores).map(([key,value]) => <span key={key}>{display(t,key)} {value}/5 · </span>)}</p>
              {admin && item.moderated_at && <p>{t('Moderation reason','اعتدال کی وجہ')} · {item.moderation_reason}</p>}
        {admin && !item.moderated_at && <details><summary>{t('Moderate review','رائے کا جائزہ لیں')}</summary>
          <form onSubmit={async event=>{
            event.preventDefault()
            const data=new FormData(event.currentTarget)
            setBusy(true)
            try{
              await save('admin/reviews/'+item.kind+'/'+item.id,{reason:data.get('reason')})
              await reviews.refetch()
              setMessage(t('Review hidden.','رائے چھپا دی گئی۔'))
            }catch{setMessage(t('Could not update the review.','رائے تبدیل نہیں ہو سکی۔'))}
            finally{setBusy(false)}
          }}>
            <label>{t('Reason for hiding review','رائے چھپانے کی وجہ')}<textarea required minLength={5} name="reason"/></label>
            <button disabled={busy}>{t('Hide review','رائے چھپائیں')}</button>
          </form>
        </details>}
      </div></article>)}
    </>}
  </section>
}

