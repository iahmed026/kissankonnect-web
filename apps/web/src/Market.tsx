import { useEffect, useRef, useState } from 'react'
import { listingPatch } from '../../../packages/shared/farmer-assistant'
import type { ListingPatch } from '../../../packages/shared/farmer-assistant'
import type { VoiceNavigation } from '../../../packages/shared/farmer-assistant'
import { compressPhoto } from './photo'
import { useMarketplaceSettings } from './Settings'
import { MakeOffer } from './Offers'
import { BuyerReport, RequestInspection } from './Inspections'
import { useQuery } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { cropDraft } from '../../../packages/shared/crops'

type AiInspectionPhoto = { photoId: string; stage: number; observations: string | null }
type Crop = {
  id: string; reference: string; crop: string; variety: string; district: string; description: string
  photos: string[]; ai_inspection?: AiInspectionPhoto[]; farmer_name: string; contact_phone: string | null; has_seller_photo: boolean; saved: boolean;
  ai_visual_grade?: 'A' | 'B' | 'C' | null
  average_rating: string | null; rating_count: number; inspected: boolean;
  quantity: string; available: string; sold: string; reserved: string; unit: string; unit_price: string; passed: number; status: string; partial_allowed: boolean
}

const grains = [['wheat', 'Wheat', 'گندم'], ['rice', 'Rice', 'چاول'], ['maize', 'Maize', 'مکئی']]
const fields = [
  ['variety', 'Variety', 'قسم'], ['harvestDate', 'Harvest date', 'کٹائی کی تاریخ'],
  ['quantity', 'Quantity', 'مقدار'], ['unitPrice', 'Price per unit (PKR)', 'فی اکائی قیمت (روپے)'],
  ['storage', 'Storage conditions', 'ذخیرے کی حالت'],
  ['packaging', 'Packaging', 'پیکنگ'], ['description', 'Description', 'تفصیل'],
]
const stages = [
  ['Take a close-up of the grains.', 'اناج کی قریب سے تصویر لیں۔'],
  ['Photograph the complete spread sample.', 'پھیلائے ہوئے پورے نمونے کی تصویر لیں۔'],
  ['Photograph the lot, open sack or container.', 'ذخیرے، کھلی بوری یا برتن کی تصویر لیں۔'],
]

function AiInspection({ crop, t, open }: {
  crop: Crop; t: (en: string, ur: string) => string; open?: boolean
}) {
  const photos = crop.ai_inspection
  if (!photos?.length) return null
  return <details className="crop-ai-inspection" open={open}>
    <summary><span className="crop-ai-tag">{crop.passed === 3
      ? t('AI inspection passed', 'اے آئی معائنہ کامیاب')
      : t('AI inspection in progress', 'اے آئی معائنہ جاری ہے')}</span>
      {crop.passed === 3 && crop.ai_visual_grade &&
        <> · {t('AI visual grade', 'اے آئی تصویری گریڈ')} <bdi>{crop.ai_visual_grade}</bdi></>}
    </summary>
    <div className="crop-ai-photos evidence-grid">
      {photos.map(photo => <figure key={photo.photoId}>
        <img loading="lazy" src={'/api/crops/photos/' + photo.photoId}
          alt={t('Crop inspection photo', 'فصل کے معائنے کی تصویر') + ' ' + photo.stage} />
        <figcaption>
          <strong>{t('AI observations', 'اے آئی کے مشاہدات')} · {photo.stage}/3</strong>
          {photo.observations && <p dir="auto">{photo.observations}</p>}
        </figcaption>
      </figure>)}
    </div>
  </details>
}

export function Market({ farmer, admin = false, userId, t, prepared, view, onEdit, onDraft, openVoice, reviewListing, assistantFilters, assistantOffer, inspectionReference, reportReference }: {
  farmer:boolean; admin?:boolean; userId:string; t:(en:string,ur:string)=>string; prepared:ListingPatch|null;
  view:string; onEdit:()=>void; onDraft:(draft:ListingPatch)=>void; openVoice:()=>void;reviewListing?:{reference?:string};
  assistantFilters?:VoiceNavigation['filters'];
  assistantOffer?:VoiceNavigation['offer'];
  inspectionReference?:string;
  reportReference?:string;
}) {
  const [crop, choose] = useState('wheat')
  const [editing,setEditing] = useState('')
  const [estimated,setEstimated] = useState('')
  const [spokenCrop,setSpokenCrop]=useState('')
  const draftKey='kk-crop-form:'+userId
  const settings = useMarketplaceSettings()
  const draftForm = useRef<HTMLFormElement>(null)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  useEffect(() => {
    if (!prepared || !draftForm.current) return
    const nextCrop=prepared.crop??crop
    if (prepared.crop) {choose(prepared.crop);setSpokenCrop(prepared.crop)}
    const form = draftForm.current
    for (const [name, value] of Object.entries(prepared)) {
      const control = form.elements.namedItem(name)
      if (value && (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) && control.value!==value) {
        control.value = value
        control.dataset.assistantField='true'
      }
    }
    remember(form,nextCrop)
  }, [prepared])
  function recover(form:HTMLFormElement,data:Record<string,unknown>){
    if(typeof data.crop==='string'&&grains.some(([value])=>value===data.crop))choose(data.crop)
    for(const [name,value] of Object.entries(data)){
      const field=form.elements.namedItem(name==='partialAllowed'?'partial':name)
      if(field instanceof HTMLInputElement&&field.type==='checkbox')field.checked=Boolean(value)
      else if(typeof value==='string'&&(field instanceof HTMLInputElement||field instanceof HTMLSelectElement))field.value=value
      else if(value===null && field instanceof HTMLInputElement && ['latitude', 'longitude'].includes(name)) field.value=''
    }
    sendDraft(form,typeof data.crop==='string'?data.crop:crop)
  }
  useEffect(()=>{
    if(!farmer||!draftForm.current)return
    try{
      const saved=sessionStorage.getItem(draftKey)
      if(saved)recover(draftForm.current,JSON.parse(saved))
    }catch{/* Server drafts remain available. */}
  },[draftKey,farmer])

  function sendDraft(form:HTMLFormElement,chosenCrop:string) {
    const values=new FormData(form)
    const draft:Record<string,unknown>={crop:chosenCrop}
    for (const [key,schema] of Object.entries(listingPatch.shape)) {
      const field=values.get(key)
      if(typeof field!=='string'||!field.trim()) continue
      const parsed=schema.safeParse(field)
      if(parsed.success) draft[key]=parsed.data
    }
    onDraft(listingPatch.parse(draft))
  }
  function remember(form:HTMLFormElement,chosenCrop=crop){
    sendDraft(form,chosenCrop)
    const values=new FormData(form)
    const scaled=(value:FormDataEntryValue|null,digits:number)=>{
      if(typeof value!=='string'||!/^\d{1,10}(?:\.\d{1,3})?$/.test(value))return null
      const [whole,fraction='']=value.split('.')
      if(fraction.length>digits)return null
      return BigInt(whole+fraction.padEnd(digits,'0'))
    }
    const quantity=scaled(values.get('quantity'),3)
    const price=scaled(values.get('unitPrice'),2)
    if(quantity&&price){
      const paisa=(quantity*price+500n)/1000n
      setEstimated(String(paisa/100n)+'.'+String(paisa%100n).padStart(2,'0'))
    }else setEstimated('')
    if(!editing){
      try{sessionStorage.setItem(draftKey,JSON.stringify({...Object.fromEntries(values),crop:chosenCrop,partialAllowed:values.has('partial')}))}
      catch{/* Storage may be unavailable. */}
    }
  }
  const [filter, setFilter] = useState('')
  const [selected, select] = useState('')
  const [notice, report] = useState('')
  const [photoNotice, reportPhoto] = useState('')
  const [checkingPhoto, setCheckingPhoto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [photoUrl, preview] = useState('')
  const [offset, setOffset] = useState(0)
  const [criteria, setCriteria] = useState<Record<string,string>>({})
  const [offerReference,setOfferReference]=useState<string>()
  useEffect(()=>{
    if(farmer||admin||!assistantOffer) return
    setOfferReference(assistantOffer.reference)
    setOffset(0)
  },[admin,assistantOffer,farmer])
  useEffect(()=>{
    if(farmer||admin||!assistantFilters) return
    const {crop,...filters}=assistantFilters
    setFilter(crop??'')
    setCriteria(filters)
    setOfferReference(undefined)
    setOffset(0)
  },[admin,assistantFilters,farmer])
  useEffect(() => setOffset(0), [view])
  const listingFilter: Record<string, string> = view === 'saved' ? { saved: 'true' } : view === 'reports' ? { inspected: 'true' } : {}
  const targetReference=farmer&&view==='my-crops'?inspectionReference:view==='crops'?offerReference:
    !farmer&&!admin&&view==='reports'?reportReference:undefined
  const rows = useQuery({
    queryKey: ['crops', userId, filter, offset, criteria, view, targetReference],
    queryFn: async () => {
      const query = new URLSearchParams(targetReference
        ? {...listingFilter,reference:targetReference,offset:'0'}
        : {...criteria,...listingFilter,...(filter?{crop:filter}:{}),offset:String(offset)})

      const response = await fetch('/api/crops?' + query)
      if (!response.ok) throw new Error()
      return await response.json() as Crop[]
    },
  })
  const listing = rows.data?.find(item => item.id === selected)
  useEffect(()=>{
    if(!farmer||!reviewListing||view==='my-crops') return
    const target=rows.data?.find(item=>item.reference===reviewListing.reference&&item.status==='draft')
    if(target&&target.id!==selected) {select(target.id);return}
    const frame=requestAnimationFrame(()=>{
      const destination=document.getElementById('crop-listing-review')??draftForm.current
      destination?.scrollIntoView({block:'start'})
    })
    return ()=>cancelAnimationFrame(frame)
  },[farmer,reviewListing,rows.data,selected,view])
  const stage = (listing?.passed || 0) + 1
  const grain = (id: string) => grains.find(value => value[0] === id) || grains[0]

  function useCurrentLocation(form: HTMLFormElement) {
    const latitude = form.elements.namedItem('latitude')
    const longitude = form.elements.namedItem('longitude')
    if (!(latitude instanceof HTMLInputElement) || !(longitude instanceof HTMLInputElement)) return
    setLocationError('')
    if (!navigator.geolocation) {
      setLocationError(t('GPS is unavailable. You can enter coordinates manually.', 'جی پی ایس دستیاب نہیں۔ آپ مقام کے نقاط خود درج کر سکتے ہیں۔'))
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      latitude.value = coords.latitude.toFixed(6)
      longitude.value = coords.longitude.toFixed(6)
      remember(form)
      setLocating(false)
    }, () => {
      setLocationError(t('Could not get your location. Check browser permissions or enter coordinates manually.', 'مقام حاصل نہیں ہو سکا۔ براؤزر کی اجازت دیکھیں یا مقام کے نقاط خود درج کریں۔'))
      setLocating(false)
    }, { enableHighAccuracy: true, timeout: 10000 })
  }

  async function submit(path: string, body: BodyInit, type: string) {
    setBusy(true)
    report('')
    try {
      const response = await fetch('/api/crops' + path, { method: 'POST', body, headers: { 'Content-Type': type } })
      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        report(error.error?.endsWith('_configuration_required') ?
          t('Gemini or storage configuration is required. Your draft is saved.',
            'جیمنی یا اسٹوریج کی ترتیب درکار ہے۔ آپ کا مسودہ محفوظ ہے۔') :
          t('Request failed. Refresh the listing and try again.', 'درخواست ناکام رہی۔ فہرست تازہ کر کے دوبارہ کوشش کریں۔'))
        return
      }
      if (response.status !== 204) {
        const data = await response.json()
        if (data.id) {
          setOffset(0)
          select(data.id)
          setEditing('')
          draftForm.current?.reset()
          onDraft({})
          setEstimated('')
          setLocationError('')
          try{sessionStorage.removeItem(draftKey)}catch{/* Storage may be unavailable. */}
        }
      }
      await rows.refetch()
    } catch { report(t('Connection lost. Try again.', 'کنکشن منقطع ہے۔ دوبارہ کوشش کریں۔')) }
    finally { setBusy(false) }
  }

  async function checkPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!listing || busy || checkingPhoto) return
    const file = new FormData(event.currentTarget).get('image')
    if (!(file instanceof File) || !file.size) return
    reportPhoto('')
    setCheckingPhoto(true)
    try {
      const image = await compressPhoto(file).catch(() => null)
      if (!image) {
        reportPhoto(t('Choose a clear JPEG or PNG at least 480 × 360 pixels and no larger than 16 MB.',
          'کم از کم ۴۸۰ × ۳۶۰ پکسل اور زیادہ سے زیادہ ۱۶ ایم بی کی واضح تصویر منتخب کریں۔'))
        return
      }
      const response = await fetch('/api/crops/' + listing.id + '/photos/' + stage, {
        method: 'POST', body: image, headers: { 'Content-Type': image.type }, signal: AbortSignal.timeout(75000),
      })
      const data = await response.json()
      if (!response.ok) {
        if (data.error === 'invalid_photo_stage') {
          await rows.refetch()
          reportPhoto(t('The photo step may have changed, or this photo was already used. Check the current step and choose a different photo.',
            'تصویر کا مرحلہ بدل گیا ہو گا یا یہ تصویر پہلے استعمال ہو چکی ہے۔ موجودہ مرحلہ دیکھیں اور دوسری تصویر منتخب کریں۔'))
        } else if (data.error === 'invalid_photo') {
          reportPhoto(t('This photo could not be read. Choose a different JPEG or PNG.',
            'یہ تصویر پڑھی نہیں جا سکی۔ دوسری تصویر منتخب کریں۔'))
        } else {
          reportPhoto(t('The photo check is unavailable. Your draft is saved. Try again shortly.',
            'تصویر کی جانچ فی الحال دستیاب نہیں۔ آپ کا مسودہ محفوظ ہے۔ کچھ دیر بعد دوبارہ کوشش کریں۔'))
        }
        return
      }
      if (data.passed !== true) {
        reportPhoto([data.observations, data.retake].filter(Boolean).join(' ') ||
          t('Take a new photo for this step and try again.', 'اس مرحلے کے لیے نئی تصویر لے کر دوبارہ کوشش کریں۔'))
        return
      }
      await rows.refetch({ throwOnError: true })
      if (photoUrl) URL.revokeObjectURL(photoUrl)
      preview('')
      report(data.observations || '')
      requestAnimationFrame(() => document.getElementById('crop-listing-review')?.scrollIntoView({ block: 'start' }))
    } catch {
      reportPhoto(t('Could not confirm the photo check. Try again.', 'تصویر کی جانچ کی تصدیق نہیں ہو سکی۔ دوبارہ کوشش کریں۔'))
    } finally {
      setCheckingPhoto(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locating || busy) return
    const values = new FormData(event.currentTarget)
    const latitude = String(values.get('latitude') ?? '').trim()
    const longitude = String(values.get('longitude') ?? '').trim()
    const location = latitude || longitude ? {
      latitude: latitude === '' ? undefined : Number(latitude),
      longitude: longitude === '' ? undefined : Number(longitude),
    } : null
    const locationLabel=String(values.get('locationLabel')??'').trim()||undefined
    const parsed = cropDraft.safeParse({ ...Object.fromEntries(values), crop, location, locationLabel, partialAllowed: values.has('partial') })
    if (!parsed.success && parsed.error.issues.some(issue => issue.path[0] === 'location')) {
      setLocationError(t('Enter both valid coordinates or leave both blank.', 'دونوں درست نقاط درج کریں یا دونوں خالی چھوڑ دیں۔'))
      return
    }
    setLocationError('')
    if (!parsed.success) { report(t('Check the crop details and numeric fields.', 'فصل اور اعداد کی تفصیلات چیک کریں۔')); return }
    if(editing&& !window.confirm(t('Save changes and restart the three required visual checks?',
      'تبدیلیاں محفوظ کر کے تینوں تصویری جانچ دوبارہ شروع کریں؟')))return
    void submit(editing?'/'+editing+'/draft':'', JSON.stringify(parsed.data), 'application/json')
  }

  async function edit(id:string){
    if (locating) return
    try{
      const response=await fetch('/api/crops/'+id+'/draft')
      if(!response.ok)throw new Error()
      const data=await response.json()
      if(draftForm.current){
        recover(draftForm.current,data)
        setEditing(id)
        setLocationError('')
        onEdit()
      }
    }catch{report(t('Could not open this draft.','یہ مسودہ نہیں کھل سکا۔'))}
  }

  return <>
    {farmer && <section className="panel" id="crops" hidden={view === 'my-crops'}>
      <h2>{editing?t('Edit crop draft','فصل کا مسودہ تبدیل کریں'):t('Sell a crop', 'فصل فروخت کریں')}</h2>
      <button type="button" className="secondary" lang="ur" onClick={openVoice}>بول کر فارم بھریں</button>
      <form ref={draftForm} onInput={event=>{
        if(event.target instanceof HTMLElement) delete event.target.dataset.assistantField
        remember(event.currentTarget)
      }} onSubmit={save}>
        <div className="grain-grid">{grains.filter(([id])=>settings.data?.supported_crops.includes(id) ?? true).map(([id, en, ur]) => <button key={id} type="button"
          className={crop === id ? 'grain' : 'grain secondary'} data-assistant-field={spokenCrop===id?'true':undefined} aria-pressed={crop === id} onClick={() => {
            choose(id)
            setSpokenCrop('')
            if(draftForm.current) remember(draftForm.current,id)
          }}>
          <img alt="" src={'/art/' + id + '.webp'} />{t(en, ur)}
        </button>)}</div>
        {fields.map(([key, en, ur]) => <label key={key}>{t(en, ur)}<input required name={key}
          type={key === 'harvestDate' ? 'date' : 'text'} inputMode={['quantity','unitPrice'].includes(key) ? 'decimal' : undefined} /></label>)}
        <fieldset className="crop-location">
          <legend>{t('Crop location (optional)', 'فصل کا مقام (اختیاری)')}</legend>
          <label>{t('Location name','مقام کا نام')}<input name="locationLabel" maxLength={160}/></label>
          <button type="button" className="secondary" disabled={locating || busy} onClick={event => {
            if (event.currentTarget.form) useCurrentLocation(event.currentTarget.form)
          }}>{locating ? t('Getting location…', 'مقام حاصل ہو رہا ہے…') : t('Use my current location', 'میرا موجودہ مقام استعمال کریں')}</button>
          <div className="crop-location-coordinates">
            <label>{t('Latitude', 'عرض بلد')}<input name="latitude" type="number" step="any" min="-90" max="90" readOnly={locating} dir="ltr" /></label>
            <label>{t('Longitude', 'طول بلد')}<input name="longitude" type="number" step="any" min="-180" max="180" readOnly={locating} dir="ltr" /></label>
          </div>
          {locationError && <p role="status">{locationError}</p>}
        </fieldset>
        <label>{t('Unit', 'اکائی')}<select name="unit"><option value="maund">{t('Maund (40 kg)', 'من (۴۰ کلو)')}</option>
          <option value="kg">{t('Kilogram', 'کلوگرام')}</option></select></label>
        <label className="terms"><input type="checkbox" name="partial" defaultChecked />{t('Allow partial purchases', 'جزوی خریداری کی اجازت')}</label>
        {estimated && <p>{t('Expected total', 'متوقع کل رقم')} · PKR {estimated}</p>}
        <button disabled={busy || locating}>{t('Save draft', 'مسودہ محفوظ کریں')}</button>
        {editing && <button type="button" className="secondary" disabled={locating} onClick={()=>{
          setLocationError('')
          setEditing('');setEstimated('');draftForm.current?.reset()
          if(draftForm.current){
            try{const saved=sessionStorage.getItem(draftKey);if(saved)recover(draftForm.current,JSON.parse(saved))}
            catch{/* Storage may be unavailable. */}
          }
        }}>{t('Cancel edit','ترمیم منسوخ کریں')}</button>}
      </form>
    </section>}
    {notice && <p role="status">{notice}</p>}
    {view !== 'my-crops' && listing?.status === 'draft' && <section className="panel" id="crop-listing-review">
      <h2>{t('Crop photo check', 'فصل کی تصاویر کی جانچ')} · KK-{listing.reference}</h2>
      <p>{t('AI visual screening checks visible grain quality. An officer can measure grain quality in person.',
        'تصویری جانچ اناج کی ظاہری حالت دیکھتی ہے۔ افسر موقع پر اناج کے معیار کی پیمائش کر سکتا ہے۔')}</p>
      <AiInspection crop={listing} t={t} open />
      {stage <= 3 ? <form key={listing.id + ':' + stage} onSubmit={checkPhoto}>
        <strong>{stage}/3 · {t(stages[stage - 1][0], stages[stage - 1][1])}</strong>
        {'speechSynthesis' in window && <button type="button" className="secondary" onClick={() => {
          const speech = new SpeechSynthesisUtterance(stages[stage - 1][1])
          speech.lang = 'ur-PK'
          window.speechSynthesis.cancel()
          window.speechSynthesis.speak(speech)
        }}>{t('Listen in Urdu', 'اردو میں سنیں')}</button>}
        <img className="stage-photo" src={'/art/' + listing.crop + '-' + stage + '.webp'} alt={t('Reference photograph', 'نمونے کی تصویر')} loading="lazy" />
        <label>{t('Capture or retake photo', 'تصویر لیں یا دوبارہ لیں')}<input name="image" required type="file" accept="image/jpeg,image/png" disabled={checkingPhoto}
          capture="environment" onChange={event => {
            reportPhoto('')
            if (photoUrl) URL.revokeObjectURL(photoUrl)
            const file = event.target.files?.[0]
            preview(file ? URL.createObjectURL(file) : '')
          }} /></label>
        {photoUrl && <img className="stage-photo" src={photoUrl} alt={t('Photo preview', 'تصویر کا پیش منظر')} />}
        <button disabled={busy || checkingPhoto}>{checkingPhoto ?
          t('Checking photo…', 'تصویر کی جانچ جاری ہے…') : t('Check photo', 'تصویر چیک کریں')}</button>
        <div role="status">{photoNotice}</div>
      </form> : <button disabled={busy} onClick={() => {
        if (window.confirm(t('Publish this crop in the marketplace?', 'کیا فصل بازار میں شائع کریں؟'))) {
          void submit('/' + listing.id + '/publish', '{}', 'application/json')
        }
      }}>{t('Publish listing', 'فصل شائع کریں')}</button>}
    </section>}
    <section className="panel" hidden={farmer && view === 'crops'}>
      <h2 id={farmer ? undefined : "crops"}>{farmer ? t('My crops', 'میری فصلیں') : admin ? t('Grain listing oversight', 'اناج کی فہرستوں کی نگرانی') : view === 'saved' ? t('Saved grains', 'محفوظ اناج') : view === 'reports' ? t('Inspection reports', 'معائنہ رپورٹس') : t('Grain marketplace', 'اناج منڈی')}</h2>
      {!farmer && <label>{t('Filter by grain', 'اناج کے لحاظ سے دیکھیں')}<select value={filter} onChange={event => {
        setOffset(0); setOfferReference(undefined); setFilter(event.target.value)
      }}><option value="">{t('All grains', 'تمام اناج')}</option>
        {grains.map(([id, en, ur]) => <option key={id} value={id}>{t(en, ur)}</option>)}</select></label>}
      {!farmer && <details><summary>{t('Search and filters', 'تلاش اور فلٹر')}</summary>
        <form onSubmit={event=>{
          event.preventDefault()
          setOfferReference(undefined)
          const data=new FormData(event.currentTarget)
          setCriteria(Object.fromEntries([...data].filter(([,value])=>typeof value==='string'&&value.trim()).map(([key,value])=>[key,String(value).trim()])))
          setOffset(0)
        }}>
          <label>{t('Search listings', 'فصل تلاش کریں')}<input name="search" maxLength={100}/></label>
          <label>{t('District', 'ضلع')}<input name="district" maxLength={100}/></label>
          <label>{t('Minimum available kilograms', 'کم از کم دستیاب کلوگرام')}<input name="minimumKg" inputMode="decimal" pattern="[0-9]{1,10}(\.[0-9]{1,3})?"/></label>
          <label>{t('Maximum price per kilogram (PKR)', 'فی کلو زیادہ سے زیادہ قیمت (روپے)')}<input name="maximumPriceKg" inputMode="decimal" pattern="[0-9]{1,10}(\.[0-9]{1,2})?"/></label>
          <label className="terms"><input type="checkbox" name="inspected" value="true"/>{t('Officer inspected', 'افسر کا معائنہ شدہ')}</label>
          <label className="terms"><input type="checkbox" name="aiVerified" value="true"/>{t('AI photo inspection passed', 'اے آئی تصویری معائنہ کامیاب')}</label>
          {!admin && <label className="terms"><input type="checkbox" name="saved" value="true"/>{t('Saved listings only', 'صرف محفوظ فہرستیں')}</label>}
          <label>{t('Sort by', 'ترتیب')}<select name="sort">
            <option value="newest">{t('Newest', 'نئی فصلیں')}</option>
            <option value="lowest_price">{t('Lowest price per kilogram', 'فی کلو کم ترین قیمت')}</option>
            <option value="highest_quantity">{t('Most available kilograms', 'زیادہ دستیاب کلوگرام')}</option>
          </select></label>
          <div className="actions">
            <button>{t('Apply filters', 'فلٹر لگائیں')}</button>
            <button className="secondary" type="reset" onClick={()=>{setCriteria({});setOffset(0);setFilter('');setOfferReference(undefined)}}>{t('Clear filters','فلٹر ہٹائیں')}</button>
          </div>
        </form>
      </details>}
      {rows.isPending && <p role="status">{t('Loading crops…', 'فصلیں لوڈ ہو رہی ہیں…')}</p>}
      {rows.isError && <button onClick={() => void rows.refetch()}>{t('Retry loading crops', 'دوبارہ لوڈ کریں')}</button>}
      {rows.data?.length === 0 && <p>{t('No listings to show.', 'دکھانے کے لیے کوئی فصل موجود نہیں۔')}</p>}
      {rows.data?.map(item => {
        const [, en, ur] = grain(item.crop)
        const hasSamplePhoto = item.description.startsWith('Sample listing:')
        return <article key={item.id}>
          {hasSamplePhoto && <img className="stage-photo" src={'/art/' + item.crop + '-1.webp'} alt={t('Reference photograph', 'نمونے کی تصویر')} loading="lazy" />}
          <div><strong>KK-{item.reference} · {t(en, ur)} · {item.variety}</strong>
            <p>{item.district && <>{item.district} · </>}{item.quantity} {item.unit === 'maund' ? t('maund', 'من') : t('kg', 'کلو')}</p>
            <p>PKR {item.unit_price} · {item.description}</p>
            {item.status === 'published' && <p>{t('Available', 'دستیاب')} {item.available}
              {farmer && <> · {t('Reserved', 'محفوظ')} {item.reserved} · {t('Sold', 'فروخت شدہ')} {item.sold}</>}</p>}
          </div>
          <details>
            <summary>{t('Listing details and photos', 'فصل کی تفصیلات اور تصاویر')}</summary>
            {!farmer && <div>
              {item.has_seller_photo && <img className="profile-photo" src={'/api/crops/'+item.id+'/seller-photo'} loading="lazy" alt={t('Farmer photograph','کسان کی تصویر')}/>}
              <p>{item.farmer_name}{item.rating_count>0 && <> · {item.average_rating}/5 ({item.rating_count})</>}</p>
            </div>}
            <p>{item.passed===3 ? t('AI visual screening passed','اے آئی تصویری جانچ مکمل') : t('Photo screening incomplete','تصویری جانچ نامکمل')}</p>
            <p>{item.inspected ? t('Officer inspection complete','افسر کا معائنہ مکمل') : t('No completed officer inspection','افسر کا مکمل معائنہ موجود نہیں')}</p>
            <p>{item.partial_allowed ? t('Partial purchase allowed','جزوی خریداری کی اجازت') : t('Full lot only','صرف پوری فصل')}</p>
            <div className="grain-grid evidence-grid">{(item.photos??[]).map(photo=><img key={photo} loading="lazy" src={'/api/crops/photos/'+photo}
              alt={t('Farmer crop photograph','کسان کی فصل کی تصویر')}/>)}</div>
          </details>
          {!farmer && !admin && <div className="actions">
            <button className="secondary" disabled={busy} onClick={()=>void submit('/'+item.id+'/save',JSON.stringify({saved:!item.saved}),'application/json')}>
              {item.saved ? t('Unsave listing','محفوظ فہرست سے ہٹائیں') : t('Save listing','فہرست محفوظ کریں')}</button>
            {item.contact_phone && <a className="document-link" href={'https://wa.me/'+item.contact_phone.replace(/^\+?92|^0/,'92')+
              '?text='+encodeURIComponent('السلام علیکم، مجھے فصل KK-'+item.reference+' ('+ur+' '+item.variety+') کے بارے میں معلومات درکار ہیں۔')}
              target="_blank" rel="noreferrer">WhatsApp</a>}
          </div>}
          {(farmer||admin) && <div className="actions">
            {farmer&&['draft','paused'].includes(item.status) && <button className="secondary" disabled={busy} onClick={()=>void edit(item.id)}>
              {t('Edit details','تفصیلات تبدیل کریں')}</button>}
            {farmer && ['published','paused'].includes(item.status) && <button className="secondary" disabled={busy} onClick={()=>void submit('/'+item.id+'/visibility',
              JSON.stringify({action:item.status==='paused'?'resume':'pause'}),'application/json')}>
              {item.status==='paused'?t('Resume listing','فہرست دوبارہ دکھائیں'):t('Pause listing','فہرست روکیں')}</button>}
            <button className="secondary" disabled={busy} onClick={()=>{
              if(window.confirm(t('Remove this listing?','کیا یہ فصل ہٹا دیں؟')))
                void submit('/'+item.id+'/visibility',JSON.stringify({action:'remove'}),'application/json')
            }}>{t('Remove listing','فہرست ہٹائیں')}</button>
          </div>}
          {!farmer && !admin && <>{Number(item.available) > 0 && <MakeOffer listingId={item.id} reference={item.reference} unit={item.unit} t={t}
            prepared={offerReference===item.reference?assistantOffer:undefined} />}<BuyerReport listingId={item.id} t={t}
              openForAssistant={view==='reports'&&targetReference===item.reference} /></>}
          {farmer && item.status === 'published' && <RequestInspection listingId={item.id} t={t}
            openForAssistant={targetReference===item.reference} />}
          {item.status === 'draft' && <button className="secondary" onClick={() => {
            if (photoUrl) URL.revokeObjectURL(photoUrl)
            preview(''); select(item.id); onEdit()
          }}>{t('Resume draft', 'مسودہ جاری رکھیں')}</button>}
        </article>
      })}
      <div className="actions">
        {offset > 0 && <button className="secondary" onClick={() => setOffset(Math.max(0,offset-20))}>{t('Previous listings', 'پچھلی فصلیں')}</button>}
        {rows.data?.length === 20 && <button className="secondary" onClick={() => setOffset(offset+20)}>
          {t('Older listings', 'پرانی فصلیں')}</button>}
      </div>
    </section>
  </>
}

