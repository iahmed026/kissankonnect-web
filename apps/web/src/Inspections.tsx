import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Evidence } from './Evidence'
import { compressPhoto } from './photo'
import { Rate, ReportIssue } from './Feedback'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { FormEvent } from 'react'

const LocationMap = lazy(() => import('./LocationMap'))

type T = (en: string, ur: string) => string
type Coordinates = { latitude: number; longitude: number }
type Job = {
  id: string; reference: string; listing_reference: string; variety: string; status: string; visit_at: string | null
  latitude: number | null; longitude: number | null; assignment_status: string | null
  quoted_amount_pkr: number; report: Record<string, string | null> | null
  visit_address: string | null; visit_notes: string | null
  inspection_quantity: string | null; inspection_unit: 'kg' | 'maund' | null; has_payment_receipt: boolean
  payment_review_status: 'legacy' | 'pending' | 'approved' | 'rejected'
}

const reportFields = [
  ['sampling', 'Sampling method', 'نمونہ لینے کا طریقہ'],
  ['sampleSize', 'Sample size', 'نمونے کا حجم'],
  ['appearance', 'Grain appearance', 'اناج کی ظاہری حالت'],
  ['moisture', 'Moisture (%)', 'نمی (فیصد)'],
  ['moistureMethod', 'Moisture measurement method', 'نمی کی پیمائش کا طریقہ'],
  ['damaged', 'Broken or damaged grain (%)', 'ٹوٹا یا خراب اناج (فیصد)'],
  ['foreignMatter', 'Foreign matter (%)', 'غیر متعلقہ مواد (فیصد)'],
  ['insects', 'Insect infestation', 'کیڑوں کی موجودگی'],
  ['discoloration', 'Discoloration', 'رنگت کی تبدیلی'],
  ['odor', 'Odor', 'بو'],
  ['storage', 'Storage condition', 'ذخیرے کی حالت'],
  ['packaging', 'Packaging condition', 'پیکنگ کی حالت'],
  ['observations', 'Overall observations', 'مجموعی مشاہدات'],
  ['grade', 'Recommended grade', 'تجویز کردہ درجہ'],
  ['comments', 'Comments', 'تبصرے'],
]
const optional = ['moisture','moistureMethod','damaged','foreignMatter','comments']
const states: Record<string, [string, string]> = {
  requested: ['Requested', 'درخواست دی گئی'], offered: ['Offered', 'پیشکش کی گئی'],
  accepted: ['Accepted', 'قبول ہوئی'], scheduled: ['Scheduled', 'وقت طے ہوا'],
  on_site: ['On site', 'موقع پر'], completed: ['Completed', 'مکمل'], cancelled: ['Cancelled', 'منسوخ'],
}

async function send(path: string, payload: unknown) {
  const response = await fetch('/api/inspections' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error ?? 'inspection_failed')
  }
}
function gps() {
  return new Promise<Coordinates>((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error()); return }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      resolve({ latitude: coords.latitude, longitude: coords.longitude })
    }, reject, { timeout: 10000, enableHighAccuracy: true })
  })
}

function LocationFields({ t }: { t: T }) {
  const [showMap, setShowMap] = useState(false)
  const [coordinates, locate] = useState({ latitude: '', longitude: '' })
  const [message, feedback] = useState('')
  return <>
    <button type="button" className="secondary" onClick={async () => {
      feedback('')
      try {
        const position = await gps()
        locate({ latitude: String(position.latitude), longitude: String(position.longitude) })
      } catch { feedback(t('Location unavailable. Enter the coordinates below.', 'مقام دستیاب نہیں۔ نیچے مختصات درج کریں۔')) }
    }}>{t('Use my location', 'میرا مقام استعمال کریں')}</button>
    <label>{t('Latitude', 'عرض بلد')}<input required type="number" name="latitude" min={-90} max={90} step="any"
      value={coordinates.latitude} onChange={event => locate({ ...coordinates, latitude: event.target.value })} /></label>
    <label>{t('Longitude', 'طول بلد')}<input required type="number" name="longitude" min={-180} max={180} step="any"
      value={coordinates.longitude} onChange={event => locate({ ...coordinates, longitude: event.target.value })} /></label>
    <button type="button" className="secondary" aria-expanded={showMap} onClick={()=>setShowMap(!showMap)}>{t('Choose a map pin','نقشے پر مقام چنیں')}</button>
    {showMap && <Suspense fallback={<p>{t('Loading map…','نقشہ لوڈ ہو رہا ہے…')}</p>}>
      <LocationMap {...coordinates} label={t('Inspection location map','معائنے کے مقام کا نقشہ')} onPick={(latitude,longitude)=>locate({latitude,longitude})}/>
    </Suspense>}
    {message && <p role="status">{message}</p>}
  </>
}

function position(form: HTMLFormElement) {
  const data = new FormData(form)
  return { latitude: Number(data.get('latitude')), longitude: Number(data.get('longitude')) }
}

export function RequestInspection({ listingId, t, openForAssistant }: { listingId: string; t: T; openForAssistant?:boolean }) {
  const [message, feedback] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [payment, setPayment] = useState<(Coordinates & {
    address: string; quantity: string; unit: string; notes: string; feeAccepted: number
  }) | null>(null)
  const cache = useQueryClient()
  const qr = '/art/inspection-jazzcash-qr.jpeg'
  return <details open={openForAssistant||undefined}><summary>{t('Request officer inspection', 'افسر سے معائنہ کروائیں')}</summary>
    {!submitted && <form hidden={payment !== null} onSubmit={async event => {
      event.preventDefault()
      if (busy) return
      const coordinates = position(event.currentTarget)
      const form = new FormData(event.currentTarget)
      setBusy(true)
      feedback('')
      try {
        const response = await fetch('/api/inspections/quote/' + listingId)
        if (response.status === 409) {
          feedback(t('This listing is unavailable for a new inspection. Check your existing requests.', 'اس فہرست کے لیے نئی درخواست دستیاب نہیں۔ اپنی موجودہ درخواستیں دیکھیں۔'))
          return
        }
        if (!response.ok) throw new Error()
        const quote = await response.json()
        setPayment({ ...coordinates, feeAccepted: quote.first_inspection_fee_pkr,
          address: String(form.get('address')).trim(), quantity: String(form.get('quantity')),
          unit: String(form.get('unit')), notes: String(form.get('notes')).trim() })
      } catch { feedback(t('Could not load the inspection fee. Try again.', 'معائنے کی فیس لوڈ نہیں ہو سکی۔ دوبارہ کوشش کریں۔')) }
      finally { setBusy(false) }
    }}>
      <label>{t('Inspection address or landmark', 'معائنے کا پتہ یا قریبی نشانی')}
        <input name="address" required minLength={2} maxLength={300} pattern={'.*\\S.*\\S.*'} />
      </label>
      <p>{t('The assigned officer receives the location after accepting.', 'قبول کرنے کے بعد مقررہ افسر کو مقام ملے گا۔')}</p>
      <LocationFields t={t} />
      <label>{t('Quantity to inspect', 'معائنے کے لیے مقدار')}
        <input name="quantity" required inputMode="decimal" pattern={'[0-9]{1,9}(\\.[0-9]{1,3})?'} maxLength={13}
          onChange={event => event.currentTarget.setCustomValidity(Number(event.currentTarget.value) > 0 ? '' : t('Enter a quantity greater than zero.', 'صفر سے زیادہ مقدار درج کریں۔'))} />
      </label>
      <label>{t('Unit', 'اکائی')}<select name="unit"><option value="kg">{t('Kilograms', 'کلوگرام')}</option><option value="maund">{t('Maunds', 'من')}</option></select></label>
      <label>{t('Visit notes (optional)', 'دورے کی تفصیل (اختیاری)')}<textarea name="notes" maxLength={700} /></label>
      <button disabled={busy}>{t('Continue to payment', 'ادائیگی کی طرف جائیں')}</button>
    </form>}
    {payment && !submitted && <form onSubmit={async event => {
      event.preventDefault()
      const file = new FormData(event.currentTarget).get('receipt')
      if (!(file instanceof File) || !file.size || busy) return
      setBusy(true)
      feedback('')
      try {
        const image = await compressPhoto(file, { width: 240, height: 240 }).catch(() => { throw new Error('invalid_photo') })
        const receipt = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result).split(',')[1])
          reader.onerror = () => reject(new Error('invalid_photo'))
          reader.readAsDataURL(image)
        })
        await send('', { ...payment, listingId, receipt, receiptType: image.type })
        setSubmitted(true)
        feedback(t('Payment screenshot sent to admin for review.', 'ادائیگی کا اسکرین شاٹ تصدیق کے لیے منتظم کو بھیج دیا گیا ہے۔'))
        await cache.invalidateQueries({ queryKey: ['inspections'] })
      } catch (error) {
        const code = error instanceof Error ? error.message : ''
        feedback(code === 'invalid_photo'
          ? t('Upload a clear JPEG or PNG payment screenshot at least 240 × 240 pixels.', 'ادائیگی کا واضح JPEG یا PNG اسکرین شاٹ اپ لوڈ کریں جس کا حجم کم از کم ۲۴۰ × ۲۴۰ پکسل ہو۔')
          : code === 'fee_changed' || code === 'inspection_unavailable'
            ? t('The fee or request status changed. Keep your receipt and check your inspections before paying again.', 'فیس یا درخواست کی حالت بدل گئی ہے۔ رسید محفوظ رکھیں اور دوبارہ ادائیگی سے پہلے اپنی درخواستیں دیکھیں۔')
            : t('Could not submit the request. Keep your receipt and try sending it again.', 'درخواست نہیں بھیجی جا سکی۔ رسید محفوظ رکھیں اور دوبارہ بھیجیں۔'))
      } finally { setBusy(false) }
    }}>
      <h3>{t('Pay with JazzCash', 'JazzCash سے ادائیگی کریں')}</h3>
      <p>{t('Inspection fee', 'معائنے کی فیس')} · PKR {payment.feeAccepted}</p>
      <p>{t('Scan the QR code and upload a screenshot of the completed payment.', 'کیو آر کوڈ اسکین کریں اور مکمل ادائیگی کا اسکرین شاٹ اپ لوڈ کریں۔')}</p>
      <img src={qr} width={300} height={495} style={{ maxWidth: '100%', height: 'auto' }} alt={t('JazzCash inspection payment QR code', 'معائنے کی ادائیگی کا JazzCash کیو آر کوڈ')} />
      <a href={qr} download>{t('Download payment QR code', 'ادائیگی کا کیو آر کوڈ ڈاؤن لوڈ کریں')}</a>
      <label>{t('Payment screenshot', 'ادائیگی کا اسکرین شاٹ')}
        <input name="receipt" type="file" accept="image/jpeg,image/png" required disabled={busy} />
      </label>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} onClick={() => { setPayment(null); feedback('') }}>{t('Back to details', 'تفصیلات پر واپس جائیں')}</button>
        <button disabled={busy}>{busy ? t('Sending request…', 'درخواست بھیجی جا رہی ہے…') : t('Submit for payment review', 'ادائیگی کی تصدیق کے لیے بھیجیں')}</button>
      </div>
    </form>}
    {message && <p role="status">{message}</p>}
  </details>
}

function Report({ data, t }: { data: Record<string, string | null>; t: T }) {
  return <dl>{reportFields.map(([key, en, ur]) => <div key={key}>
    <dt><strong>{t(en, ur)}</strong></dt><dd>{data[key] || t('Not measured or recorded', 'پیمائش یا اندراج نہیں ہوا')}</dd>
  </div>)}</dl>
}

export function BuyerReport({ listingId, t, openForAssistant }: { listingId: string; t: T; openForAssistant?:boolean }) {
  const [open, toggle] = useState(false)
  const disclosure=useRef<HTMLDetailsElement>(null)
  useEffect(()=>{
    if(openForAssistant&&disclosure.current) disclosure.current.open=true
  },[openForAssistant])
  const query = useQuery({
    queryKey: ['report', listingId], enabled: open,
    queryFn: async () => {
      const response = await fetch('/api/crops/' + listingId + '/report')
      if (!response.ok) throw new Error()
      return await response.json() as { id: string; reference: string; details: Record<string, string | null> } | null
    },
  })
  return <details ref={disclosure} onToggle={event => toggle(event.currentTarget.open)}><summary>{t('Officer report', 'افسر کی رپورٹ')}</summary>
    {query.isFetching && <p>{t('Loading report…', 'رپورٹ لوڈ ہو رہی ہے…')}</p>}
    {query.isError && <button onClick={() => void query.refetch()}>{t('Retry loading report', 'رپورٹ دوبارہ لوڈ کریں')}</button>}
    {query.data === null && <p>{t('No completed officer report.', 'افسر کی مکمل رپورٹ موجود نہیں۔')}</p>}
    {query.data && <><strong>IN-{query.data.reference}</strong><Report data={query.data.details} t={t} /><Evidence id={query.data.id} editable={false} t={t} />
      <a className="document-link" href={'/api/documents/inspection/' + query.data.id} download>{t('Download report PDF', 'رپورٹ کی پی ڈی ایف ڈاؤن لوڈ کریں')}</a></>}
  </details>
}

export function Inspections({ userId, role, t, locale, view }: { userId: string; role: string; view: string; t: T; locale: string }) {
  const [message, feedback] = useState('')
  const [busy, setBusy] = useState(false)
  const query = useQuery({ queryKey: ['inspections', userId], refetchInterval: 8000, queryFn: async () => {
    const response = await fetch('/api/inspections')
    if (!response.ok) throw new Error()
    return await response.json() as Job[]
  } })
  async function perform(path: string, input: unknown) {
    setBusy(true)
    try {
      await send(path, input)
      feedback(t('Inspection updated.', 'معائنہ اپ ڈیٹ ہو گیا۔'))
      await query.refetch()
    } catch { feedback(t('Could not update the inspection. Check the details and try again.', 'معائنہ اپ ڈیٹ نہیں ہو سکا۔ تفصیلات چیک کر کے دوبارہ کوشش کریں۔')) }
    finally { setBusy(false) }
  }
  function submitReport(event: FormEvent<HTMLFormElement>, job: Job) {
    event.preventDefault()
    if (!window.confirm(t('Submit the final officer report?', 'کیا افسر کی حتمی رپورٹ جمع کریں؟'))) return
    const data = new FormData(event.currentTarget)
    const report = Object.fromEntries(reportFields.map(([key]) => [key, data.get(key) || (key === 'comments' ? '' : null)]))
    void perform('/' + job.id + '/action', { action: 'submit', report })
  }
  const jobs = query.data?.filter(job => view === 'reports' ? job.status === 'completed' : view === 'schedule' ? Boolean(job.visit_at) : true)
  return <section className="panel" id="inspections">
    <h2>{t('Professional inspections', 'پیشہ ورانہ معائنے')}</h2>
    {role === 'inspector' && <details open={view === 'dispatch'}><summary>{t('Availability', 'دستیابی')}</summary>
      <form onSubmit={event => {
        event.preventDefault()
        void perform('/availability', { available: true, ...position(event.currentTarget) })
      }}>
        <LocationFields t={t} />
        <div className="actions">
          <button disabled={busy}>{t('Become available here', 'اس مقام پر دستیاب ہوں')}</button>
          <button disabled={busy} type="button" className="secondary" onClick={() => void perform('/availability', { available: false })}>
            {t('Go unavailable', 'دستیابی بند کریں')}
          </button>
        </div>
      </form>
    </details>}
    {message && <p role="status">{message}</p>}
    {query.isPending && <p>{t('Loading inspections…', 'معائنے لوڈ ہو رہے ہیں…')}</p>}
    {query.isError && <button onClick={() => void query.refetch()}>{t('Retry loading inspections', 'معائنے دوبارہ لوڈ کریں')}</button>}
    {jobs?.length === 0 && <p>{t('No inspections to show.', 'کوئی معائنہ موجود نہیں۔')}</p>}
    {jobs?.map(job => <article key={job.id}>
      <div>
        <strong>IN-{job.reference} · KK-{job.listing_reference} · {job.payment_review_status === 'pending'
          ? t('Awaiting payment review', 'ادائیگی کی تصدیق کا انتظار')
          : job.payment_review_status === 'rejected'
            ? t('Payment proof rejected', 'ادائیگی کا ثبوت مسترد')
            : t(...states[job.status])}</strong>
        <p>{job.variety} · PKR {job.quoted_amount_pkr}</p>
        {job.inspection_quantity && <p>{t('Quantity to inspect', 'معائنے کے لیے مقدار')} · {job.inspection_quantity} {job.inspection_unit === 'kg' ? t('kg', 'کلوگرام') : t('maund', 'من')}</p>}
        {job.visit_address && <p>{job.visit_address}</p>}
        {job.visit_notes && <p>{job.visit_notes}</p>}
        {job.has_payment_receipt && <a href={'/api/inspections/' + job.id + '/payment-receipt'} target="_blank" rel="noreferrer">{t('View payment screenshot', 'ادائیگی کا اسکرین شاٹ دیکھیں')}</a>}
        {role === 'admin' && job.payment_review_status === 'pending' && <div className="actions">
          <button disabled={busy} onClick={() => void perform('/' + job.id + '/payment-review', { decision: 'approved' })}>{t('Approve payment', 'ادائیگی منظور کریں')}</button>
          <button disabled={busy} className="secondary" onClick={() => void perform('/' + job.id + '/payment-review', { decision: 'rejected' })}>{t('Reject payment proof', 'ادائیگی کا ثبوت مسترد کریں')}</button>
        </div>}
        {job.visit_at && <time>{new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi',
        }).format(new Date(job.visit_at))}</time>}
        {job.latitude !== null && job.longitude !== null && <p>
          <a href={`https://www.openstreetmap.org/?mlat=${job.latitude}&mlon=${job.longitude}#map=16/${job.latitude}/${job.longitude}`}
            target="_blank" rel="noreferrer">{t('Open location map', 'مقام کا نقشہ کھولیں')}</a>
        </p>}
        {role === 'farmer' && <ReportIssue kind='inspection' id={job.id} t={t} />}
        {role === 'farmer' && job.status === 'completed' && <Rate kind='inspection' id={job.id} t={t} />}
        {job.report && <details><summary>{t('Read report', 'رپورٹ پڑھیں')}</summary><Report data={job.report} t={t} /><Evidence id={job.id} editable={false} t={t} />
          <a className="document-link" href={'/api/documents/inspection/' + job.id} download>{t('Download report PDF', 'رپورٹ کی پی ڈی ایف ڈاؤن لوڈ کریں')}</a></details>}
      </div>
      {job.assignment_status === 'offered' && <div className="actions">
        <button disabled={busy} onClick={() => void perform('/' + job.id + '/action', { action: 'accept' })}>{t('Accept visit', 'دورہ قبول کریں')}</button>
        <button disabled={busy} className="secondary" onClick={() => void perform('/' + job.id + '/action', { action: 'reject' })}>{t('Reject visit', 'دورہ مسترد کریں')}</button>
      </div>}
      {job.assignment_status === 'accepted' && ['accepted','scheduled'].includes(job.status) && <div>
        <form onSubmit={event => {
          event.preventDefault()
          const visit = new FormData(event.currentTarget).get('visit')
          void perform('/' + job.id + '/action', { action: 'schedule', visit: new Date(String(visit) + '+05:00').toISOString() })
        }}>
          <label>{t('Visit time (Pakistan Standard Time)', 'دورے کا وقت (پاکستانی وقت)')}<input required type="datetime-local" name="visit" /></label>
          <button disabled={busy}>{t('Schedule visit', 'دورے کا وقت محفوظ کریں')}</button>
        </form>
        <button disabled={busy} onClick={() => void perform('/' + job.id + '/action', { action: 'arrive' })}>{t('Confirm arrival', 'آمد کی تصدیق')}</button>
      </div>}
      {job.assignment_status === 'accepted' && job.status === 'on_site' && <details>
        <summary>{t('Quality report', 'معیار کی رپورٹ')}</summary>
        <Evidence id={job.id} editable={true} t={t} />
        <form onSubmit={event => submitReport(event, job)}>
          <p>{t('Leave a measurement blank when you cannot measure it. Buyers can read the final report.',
            'پیمائش ممکن نہ ہو تو خانہ خالی چھوڑیں۔ خریدار حتمی رپورٹ پڑھ سکتے ہیں۔')}</p>
          {reportFields.map(([key, en, ur]) => <label key={key}>{t(en, ur)}<input required={!optional.includes(key)} name={key}
            inputMode={['moisture','damaged','foreignMatter'].includes(key) ? 'decimal' : 'text'} /></label>)}
          <button disabled={busy}>{t('Submit report', 'رپورٹ جمع کریں')}</button>
        </form>
      </details>}
    </article>)}
  </section>
}

