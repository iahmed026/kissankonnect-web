import { maximumPasswordLength } from '../../../packages/shared/accounts.js'
import { agreementPlatformTerms, agreementTemplateVersion, agreementTermLabels } from '../../../packages/shared/agreement-terms.js'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Rate, ReportIssue } from './Feedback'
import { ManagedAgreement, termsValidationMessage } from './AgreementFulfillment'
import type { ManagedItem } from './AgreementFulfillment'
import { managedAgreementTemplate } from '../../../packages/shared/agreement-fulfillment.js'
import type { VoiceNavigation } from '../../../packages/shared/farmer-assistant.js'
import type { FormEvent } from 'react'

type Translate = (english: string, urdu: string) => string
type Agreement = {
  id: string; reference: string; created_at: string; status: string; is_buyer: boolean; is_farmer: boolean
  document_hash: string | null; order_status: string | null; order_id: string | null; order_reference: string | null
  document: {
    farmer: string; buyer: string; crop: string; variety: string; quantity: string; unit: string
    unitPrice: string; total: string; inspection: string | null; delivery?: Record<string,string>; templateVersion?: string
  }
  receipt: { order: string; total: string } | null;
}

const requiredTerms = new Set(['destination', 'deadline', 'responsibility', 'method', 'quality', 'cancellation', 'resolution'])
const statuses: Record<string, [string, string]> = {
  awaiting_buyer: ['Awaiting buyer acceptance', 'خریدار کی منظوری کا انتظار'],
  awaiting_farmer: ['Awaiting farmer acceptance', 'کسان کی منظوری کا انتظار'],
  active: ['Active', 'فعال'], cancelled: ['Cancelled', 'منسوخ'],
  delivery_arranged: ['Delivery arranged', 'ترسیل طے ہو گئی'],
  buyer_confirmed: ['Awaiting farmer payment confirmation', 'کسان سے ادائیگی کی تصدیق کا انتظار'],
  completed: ['Completed', 'مکمل'], disputed: ['Disputed', 'متنازع'],
}
const crops: Record<string, [string, string]> = {
  wheat: ['Wheat', 'گندم'], rice: ['Rice', 'چاول'], maize: ['Maize', 'مکئی'],
}

function Sign({ item, t, pending, post }: {
  item: Agreement; t: Translate; pending: boolean; post: (path: string, input: unknown) => Promise<boolean>
}) {
  const buyer = item.is_buyer && item.status === 'awaiting_buyer'
  if (!(buyer || (item.is_farmer && item.status === 'awaiting_farmer'))) return null
  const fields = agreementTermLabels.filter(([key]) => item.document.templateVersion === agreementTemplateVersion || requiredTerms.has(key))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (!window.confirm(t('Record your acceptance of this agreement?', 'اس معاہدے کی منظوری درج کریں؟'))) return
    const data = new FormData(form)
    const saved = await post('/agreements/' + item.id + '/accept', {
      name: data.get('name'), cnic: data.get('cnic'), password: data.get('password'),
      accepted: data.has('accepted'), hash: item.document_hash || undefined,
      delivery: buyer ? Object.fromEntries(fields.map(([key]) => [key, String(data.get(key) ?? '').trim()]).filter(([, value]) => value)) : undefined,
    })
    if (saved) form.reset()
  }
  return <form onSubmit={submit}>
    {buyer && fields.map(([key,en,ur]) => <label key={key}>{t(en,ur)}
      <input name={key} required={requiredTerms.has(key)} maxLength={600} type={key === 'deadline' ? 'date' : 'text'} />
    </label>)}
    <label>{t('Registered name', 'رجسٹرڈ نام')}<input required name="name" autoComplete="name" /></label>
    <label>{t('Registered CNIC', 'رجسٹرڈ شناختی کارڈ')}<input required dir="ltr" inputMode="numeric" name="cnic" /></label>
    <label>{t('Eight-digit password', 'آٹھ ہندسوں کا پاس ورڈ')}<input required type="password" dir="ltr" name="password"
      autoComplete="current-password" maxLength={maximumPasswordLength} /></label>
    <label className="terms"><input type="checkbox" name="accepted" required />{
      t('I accept the agreement and the listed conditions.', 'میں معاہدے اور درج شرائط کو قبول کرتا ہوں۔')}</label>
    <button disabled={pending}>{t('Accept agreement', 'معاہدہ قبول کریں')}</button>
  </form>
}

export function Agreements({ t, userId, role, voiceTarget }: { t: Translate; userId: string; role: string;voiceTarget?:VoiceNavigation }) {
  const [feedback,setFeedback] = useState('')
  const [pending,setPending] = useState(false)
  const query = useQuery({ queryKey: ['agreements',userId,voiceTarget?.reference], refetchInterval: 8000,
    queryFn: async () => {
      const response = await fetch('/api/agreements'+(voiceTarget?.reference?'?reference='+encodeURIComponent(voiceTarget.reference):''))
      if (!response.ok) throw new Error()
      return await response.json() as (Agreement & ManagedItem)[]
    },
  })
  async function post(path: string, input: unknown) {
    const savesTerms=path.endsWith('/versions')
    const acceptsTerms=path.endsWith('/consent')
    setPending(true)
    setFeedback('')
    try {
      const response = await fetch('/api' + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        if (acceptsTerms && error.error === 'reservation_expired') {
          setFeedback(t('The stock reservation expired. A new accepted offer is required before signing.','فصل کی بکنگ ختم ہو گئی ہے۔ دستخط سے پہلے نئی پیشکش منظور ہونا ضروری ہے۔'))
        } else if (acceptsTerms && error.error === 'agreement_changed') {
          await query.refetch()
          setFeedback(t('The agreement has changed. Review the latest version before approving.','معاہدہ بدل گیا ہے۔ منظوری سے پہلے تازہ نسخہ دیکھیں۔'))
        } else if (acceptsTerms && error.error === 'rate_limited') {
          setFeedback(t('Too many recent attempts. Wait before trying to approve again.','متعدد کوششیں ہوئی ہیں۔ دوبارہ منظوری دینے سے پہلے انتظار کریں۔'))
        } else if (savesTerms && error.error === 'invalid_input') {
          const field=Array.isArray(error.fields)?String(error.fields[0]??'').split('.')[1]??'':''
          setFeedback(termsValidationMessage(field,t))
        } else if (savesTerms && error.error === 'invalid_advance') {
          setFeedback(t('The advance cannot exceed the amount due to the farmer.','پیشگی رقم کسان کی واجب الادا رقم سے زیادہ نہیں ہو سکتی۔'))
        } else if (savesTerms && error.error === 'agreement_changed') {
          setFeedback(t('The agreement changed while you were editing. Refresh and review the latest version before saving.','ترمیم کے دوران معاہدہ بدل گیا۔ دوبارہ محفوظ کرنے سے پہلے تازہ نسخہ دیکھیں۔'))
        } else if (savesTerms && response.status === 401) {
          setFeedback(t('Your session expired. Sign in again before saving agreement terms.','آپ کا سیشن ختم ہو گیا۔ شرائط محفوظ کرنے سے پہلے دوبارہ سائن ان کریں۔'))
        } else if (savesTerms && error.error === 'invalid_origin') {
          setFeedback(t('Open the main KissanKonnect site before saving agreement terms.','شرائط محفوظ کرنے کے لیے کسان کنیکٹ کی مرکزی ویب سائٹ کھولیں۔'))
        } else if (savesTerms && response.status >= 500) {
          setFeedback(t('The server could not save your terms. Your entries are still in the form. Try saving again in a moment.',
            'سرور شرائط محفوظ نہیں کر سکا۔ آپ کی تفصیلات فارم میں موجود ہیں۔ کچھ دیر بعد دوبارہ محفوظ کریں۔'))
        } else setFeedback(error.error === 'identity_mismatch' ?
          t('Use the name, CNIC and password registered to your account.', 'اپنے اکاؤنٹ کا رجسٹرڈ نام، شناختی کارڈ اور پاس ورڈ استعمال کریں۔') :
          t('The request failed. Review the details and try again.', 'درخواست ناکام رہی۔ تفصیلات دیکھ کر دوبارہ کوشش کریں۔'))
        return false
      }
      await query.refetch()
      if(savesTerms) setFeedback(t('Terms saved for review. Both parties can now review and accept this version.','شرائط جائزے کے لیے محفوظ ہیں۔ دونوں فریق اب اس نسخے کا جائزہ لے کر قبول کر سکتے ہیں۔'))
      if(acceptsTerms) {
        const result=await response.json().catch(()=>null)
        setFeedback(result?.issued
          ? t('Both approvals are recorded. The agreement PDF is available to download.','دونوں منظوریوں کا اندراج ہو گیا ہے۔ معاہدے کی پی ڈی ایف ڈاؤن لوڈ کریں۔')
          : t('Your approval is recorded. Check the agreement for the other party’s status.','آپ کی منظوری درج ہے۔ دوسرے فریق کی حیثیت معاہدے میں دیکھیں۔'))
      }
      return true
    } catch {
      setFeedback(t('Connection lost. Refresh the agreement before retrying.', 'کنکشن منقطع ہے۔ دوبارہ کوشش سے پہلے معاہدہ تازہ کریں۔'))
      return false
    } finally { setPending(false) }
  }
  function order(item: Agreement, action: string, label: string) {
    if (window.confirm(label + '?')) void post('/orders/' + item.order_id + '/action', { action, confirmed: true })
  }
  return <section className="panel" id="agreements">
    <h2>{role==='farmer'?t('My Agreements','میرے معاہدے'):t('Purchase Agreements','خریداری کے معاہدے')}</h2>
    {query.isPending && <p>{t('Loading agreements…', 'معاہدے لوڈ ہو رہے ہیں…')}</p>}
    {query.isError && <button onClick={() => void query.refetch()}>{t('Retry loading agreements', 'معاہدے دوبارہ لوڈ کریں')}</button>}
    {query.data?.length === 0 && <p>{t('No purchase agreements yet.', 'ابھی کوئی خریداری معاہدہ نہیں۔')}</p>}
    {feedback && <p role="status">{feedback}</p>}
    {query.data?.map(item => {
      const doc = item.document
      if (doc.templateVersion === managedAgreementTemplate) return <ManagedAgreement key={item.id} item={item} t={t} post={post} pending={pending}
        voiceTarget={voiceTarget?.reference===item.reference?voiceTarget:undefined}/>
      const canDeliver = item.is_buyer || item.is_farmer
      return <article key={item.id}>
        <details>
          <summary>AG-{item.reference} · {t(...statuses[item.status])}</summary>
          <div dir="rtl" lang="ur">
            <h3>اناج کی خریداری کا معاہدہ</h3>
            <p>کسان: {doc.farmer} · خریدار: {doc.buyer}</p>
            <p>فصل: {crops[doc.crop]?.[1]} · قسم: {doc.variety}</p>
            <p>مقدار: {doc.quantity} {doc.unit === 'maund' ? 'من' : 'کلوگرام'} · فی اکائی قیمت: {doc.unitPrice} روپے</p>
            <p>کل رقم: {doc.total} روپے</p>
            {doc.inspection && <p>معائنہ رپورٹ: IN-{doc.inspection}</p>}
            {doc.delivery && agreementTermLabels.map(([key,,ur]) => doc.delivery?.[key] && <p key={key}>{ur}: {doc.delivery[key]}</p>)}
            {doc.templateVersion === agreementTemplateVersion
              ? <p>{agreementPlatformTerms[1]}</p>
              : <p>فریقین اپنے رجسٹرڈ اکاؤنٹس کے مطابق منظوری درج کرتے ہیں۔ ادائیگی فریقین براہ راست طے کرتے ہیں۔</p>}
          </div>
          {item.status === 'active' && <a className="document-link" href={'/api/documents/agreement/' + item.id}
            download>{t('Download Urdu agreement PDF', 'اردو معاہدے کی پی ڈی ایف ڈاؤن لوڈ کریں')}</a>}
          <Sign item={item} t={t} pending={pending} post={post} />
        </details>
        {item.order_status && <div>
          <strong>OR-{item.order_reference} · {t(...statuses[item.order_status])}</strong>
          <div className="actions">
            {canDeliver && item.order_status === 'active' && <button disabled={pending} onClick={() => order(item, 'delivery_arranged', t('Record delivery arrangement', 'ترسیل کا انتظام درج کریں'))}>
              {t('Delivery arranged', 'ترسیل طے ہو گئی')}</button>}
            {item.is_buyer && ['active','delivery_arranged'].includes(item.order_status) && <button disabled={pending}
              onClick={() => order(item, 'buyer_confirmed', t('Confirm product received and payment made', 'فصل کی وصولی اور ادائیگی کی تصدیق کریں'))}>
              {t('Product received and payment made', 'فصل مل گئی اور ادائیگی کر دی')}</button>}
            {item.is_farmer && item.order_status === 'buyer_confirmed' && <>
              <button disabled={pending} onClick={() => order(item, 'payment_received', t('Confirm receipt of payment', 'ادائیگی وصول ہونے کی تصدیق کریں'))}>
                {t('Payment received. Complete sale', 'ادائیگی مل گئی۔ فروخت مکمل کریں')}</button>
              <button className="secondary" disabled={pending} onClick={() => order(item, 'payment_missing', t('Open a payment dispute', 'ادائیگی کی شکایت درج کریں'))}>
                {t('Payment not received', 'ادائیگی نہیں ملی')}</button>
            </>}
          </div>
          {canDeliver && item.order_id && <ReportIssue kind='order' id={item.order_id} t={t} />}
          {item.is_buyer && item.order_id && item.order_status === 'completed' && <Rate kind='order' id={item.order_id} t={t} />}
          {item.receipt && <p>{t('Receipt for participant-confirmed external payment', 'فریقین کی تصدیق شدہ بیرونی ادائیگی کی رسید')} · OR-{item.receipt.order} · PKR {item.receipt.total}</p>}
          {item.receipt && <a className="document-link" href={'/api/documents/receipt/' + item.order_id} download>{t('Download receipt PDF', 'رسید کی پی ڈی ایف ڈاؤن لوڈ کریں')}</a>}
        </div>}
      </article>
    })}
  </section>
}

