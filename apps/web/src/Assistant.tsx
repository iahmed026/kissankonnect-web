import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRealtimeFarmerVoice } from './useRealtimeFarmerVoice'
import { estimateInput, estimateProfit, expenseDraft, listingPatch, listingRequired } from '../../../packages/shared/farmer-assistant'
import type { ListingPatch, Topic, VoiceNavigation } from '../../../packages/shared/farmer-assistant'

type T = (english:string,urdu:string)=>string
type Labels = Record<string,[string,string]>
export type Prepared = ListingPatch
type Source = {kind:string;available:boolean;label:string;asOf?:string;url?:string;rows?:Record<string,unknown>[]}
type Answer = {text:string;destination:string|null;navigation?:VoiceNavigation;confirmation?:{token:string;summary:string};patch:ListingPatch;missing:string[];expense:Record<string,string>;
  estimate:ReturnType<typeof estimateProfit>|null;note:string|null;sources:Source[];topic:Topic}
type Turn = {id:string;message:string;reply:string;language?:string}
const fields:Labels={
  crop:['Crop','فصل'],variety:['Variety','قسم'],harvestDate:['Harvest date','کٹائی کی تاریخ'],quantity:['Quantity','مقدار'],
  unit:['Unit','اکائی'],unitPrice:['Price per unit (PKR)','فی اکائی قیمت (روپے)'],locationLabel:['Location','مقام'],
  storage:['Storage conditions','ذخیرے کی حالت'],packaging:['Packaging','پیکنگ'],description:['Description','تفصیل'],
}
const cropLabels:Labels={wheat:['Wheat','گندم'],rice:['Rice','چاول'],maize:['Maize','مکئی'],maund:['Maund','من'],kg:['kg','کلوگرام']}
const routes:Labels={crops:['Open crop form','فصل کا فارم کھولیں'],'my-crops':['Open My Crops','میری فصلیں کھولیں'],
  offers:['Open bids','بولیاں کھولیں'],agreements:['Open agreements','معاہدے کھولیں'],inspections:['Open inspections','معائنے کھولیں']}
const sourceLabels:Labels={
  listings:['Your KissanKonnect listings','کسان کنیکٹ پر آپ کی فصلیں'],bids:['Your KissanKonnect bids','کسان کنیکٹ پر آپ کی بولیاں'],
  agreements:['Your KissanKonnect agreements','کسان کنیکٹ پر آپ کے معاہدے'],expenses:['Your recorded farm expenses','آپ کے درج شدہ زرعی اخراجات'],
  weather:['Open-Meteo forecast','اوپن میٹیو پیشگوئی'],market:['Dated market rates','تاریخ وار منڈی کے نرخ'],
  support:['Agricultural services and schemes','زرعی خدمات اور اسکیمیں'],
}
const columns:Labels={
  ...fields,reference:['Reference','حوالہ'],status:['Status','حیثیت'],listing:['Listing','فصل کی فہرست'],district:['Location','مقام'],
  price:['Price (PKR)','قیمت (روپے)'],unit_price:['Price (PKR)','قیمت (روپے)'],price_per_kg:['PKR per kg','فی کلو روپے'],
  market:['Market','منڈی'],source:['Source','ذریعہ'],date:['Date','تاریخ'],shipped:['Dispatched or handed over','روانہ یا حوالے کی گئی'],
  received:['Received','موصول'],delivery_date:['Delivery date','ترسیل کی تاریخ'],delivery_option:['Delivery option','ترسیل کا طریقہ'],
  transport_arranger:['Transport arranger','ٹرانسپورٹ کا انتظام'],transport_payer:['Transport payer','ٹرانسپورٹ کی ادائیگی'],
  transport_cost:['Transport charges (PKR)','ٹرانسپورٹ اخراجات (روپے)'],farmer_transport_share:['Farmer share (PKR)','کسان کا حصہ (روپے)'],
  buyer_transport_share:['Buyer share (PKR)','خریدار کا حصہ (روپے)'],agreed_advance:['Agreed advance (PKR)','طے شدہ پیشگی رقم (روپے)'],
  farmer_confirmed_paid:['Farmer confirmed (PKR)','کسان کی تصدیق شدہ رقم (روپے)'],
  amount_due_before_adjustments:['Due before adjustments (PKR)','ردوبدل سے پہلے واجب الادا رقم (روپے)'],
  agreed_adjustment:['Agreed adjustment (PKR)','متفقہ ردوبدل (روپے)'],outstanding:['Outstanding (PKR)','بقایا (روپے)'],
  payment_deadline:['Payment deadline','ادائیگی کی آخری تاریخ'],payment_method:['Payment method','ادائیگی کا طریقہ'],
  payment_mismatch:['Payment mismatch','ادائیگی میں فرق'],receipt_discrepancy:['Receipt discrepancy','وصولی میں فرق'],
  open_disputes:['Open disputes','کھلے تنازعات'],order_status:['Order status','آرڈر کی حیثیت'],total:['Total (PKR)','کل رقم (روپے)'],
  season:['Season','موسم'],records:['Records','ریکارڈ'],last_expense:['Latest expense date','آخری اخراجات کی تاریخ'],
  deadline:['Deadline','آخری تاریخ'],eligibility:['Eligibility','اہلیت'],title:['Service','خدمت'],
  temperature_C:['Max °C','زیادہ سے زیادہ درجہ حرارت °C'],rain_probability_pct:['Rain chance %','بارش کا امکان %'],
  max_wind_kmh:['Max wind (km/h)','زیادہ سے زیادہ ہوا (کلومیٹر فی گھنٹہ)'],
}
const categoryLabels:Labels={seed:['Seed','بیج'],fertilizer:['Fertilizer','کھاد'],irrigation:['Irrigation','آب پاشی'],
  labour:['Labour','مزدوری'],transport:['Transport','ٹرانسپورٹ'],equipment:['Equipment','سامان'],other:['Other','دیگر']}
const valueLabels:Labels={...cropLabels,active:['Active','فعال'],published:['Published','شائع شدہ'],draft:['Draft','مسودہ'],
  accepted:['Accepted','قبول شدہ'],open:['Open','کھلا'],completed:['Completed','مکمل'],cancelled:['Cancelled','منسوخ'],
  farmer:['Farmer','کسان'],buyer:['Buyer','خریدار'],shared:['Shared','مشترکہ'],third_party:['Third party','تیسرا فریق'],
  farm_pickup:['Farm pickup','کھیت سے وصولی'],farmer_delivery:['Farmer delivery','کسان کی ترسیل']}
const translated=(value:unknown,t:T)=>typeof value==='boolean'?value?t('Yes','ہاں'):t('No','نہیں'):
  valueLabels[String(value)]?t(...valueLabels[String(value)]):String(value)
const read=(form:FormData,name:string)=>String(form.get(name)??'').trim()
function SourceCards({sources,t}:{sources:Source[];t:T}) {
  return sources.map(source=><details className="assistant-source" key={source.kind} open={['market','weather','support'].includes(source.kind)}>
    <summary>{t(...(sourceLabels[source.kind]??[source.label,source.label]))}</summary>
    {source.asOf&&<p>{t('As of','بتاریخ')} <bdi>{source.kind==='weather'?new Date(source.asOf).toLocaleString('en-PK',{timeZone:'Asia/Karachi'}):source.asOf}</bdi></p>}
    {!source.available&&<p>{t('Current source data is unavailable.','موجودہ معلومات دستیاب نہیں۔')}</p>}
    {source.available&&!source.rows?.length&&<p>{t('No matching records.','کوئی متعلقہ ریکارڈ نہیں۔')}</p>}
    {source.rows?.map((row,index)=><dl key={index}>
      {Object.entries(row).filter(([key,value])=>columns[key]&&value!==null&&value!==undefined&&value!=='').map(([key,value])=>
        <div key={key}><dt>{t(...columns[key])}</dt><dd><bdi>{translated(value,t)}</bdi></dd></div>)}
      {typeof row.url==='string'&&<div><dt>{t('Source link','ذریعے کا لنک')}</dt><dd><a href={row.url} target="_blank" rel="noreferrer">{t('Open source','ذریعہ کھولیں')}</a></dd></div>}
    </dl>)}
    {source.url&&<a href={source.url} target="_blank" rel="noreferrer">{t('Open source','ذریعہ کھولیں')}</a>}
  </details>)
}
function Estimate({result,t}:{result:ReturnType<typeof estimateProfit>;t:T}) {
  return <div className="assistant-source" role="status">
    <strong>{t('Estimate from your figures','آپ کے اعداد سے تخمینہ')}</strong>
    <p>{t('Cost per acre','فی ایکڑ لاگت')} <bdi>PKR {result.costPerAcre}</bdi></p>
    <p>{t('Break-even price','لاگت پوری ہونے کی قیمت')} <bdi>PKR {result.breakEven} / {t(...cropLabels[result.unit])}</bdi></p>
    {result.revenue!==null&&<p>{t('Estimated revenue','متوقع آمدنی')} <bdi>PKR {result.revenue}</bdi> · {t('Estimated profit or loss','متوقع منافع یا نقصان')} <bdi>PKR {result.net}</bdi></p>}
  </div>
}
function Calculator({t}:{t:T}) {
  const [calculation,setCalculation]=useState<ReturnType<typeof estimateProfit>|null>(null)
  const [error,setError]=useState(false)
  return <details className="assistant-source"><summary>{t('Profit and break-even calculator','منافع اور لاگت کی قیمت کا حساب')}</summary>
    <form onSubmit={e=>{
      e.preventDefault()
      const data=new FormData(e.currentTarget)
      const result=estimateInput.safeParse({...Object.fromEntries(data),price:read(data,'price')||undefined})
      setError(!result.success)
      setCalculation(result.success?estimateProfit(result.data):null)
    }}>
      <label>{t('Total cost (PKR)','کل لاگت (روپے)')}<input name="cost" inputMode="decimal" required/></label>
      <label>{t('Acres','ایکڑ')}<input name="acreage" inputMode="decimal" required/></label>
      <label>{t('Expected yield','متوقع پیداوار')}<input name="yield" inputMode="decimal" required/></label>
      <label>{t('Yield and price unit','پیداوار اور قیمت کی اکائی')}<select name="unit"><option value="maund">{t('Maund','من')}</option><option value="kg">{t('kg','کلوگرام')}</option></select></label>
      <label>{t('Estimated selling price per unit (PKR)','متوقع فی اکائی قیمت (روپے)')}<input name="price" inputMode="decimal"/></label>
      <button>{t('Calculate estimate','تخمینہ لگائیں')}</button>
    </form>
    {error&&<p role="status">{t('Enter valid figures and a positive area and yield.','درست اعداد اور صفر سے زیادہ رقبہ و پیداوار درج کریں۔')}</p>}
    {calculation&&<Estimate result={calculation} t={t}/>}
  </details>
}
function ExpenseForm({initial,t,onSaved}:{initial:Record<string,string>;t:T;onSaved:()=>void}) {
  const id=useRef(crypto.randomUUID())
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  const [saved,setSaved]=useState(false)
  return <details className="assistant-source" open={Object.keys(initial).length>0}>
    <summary>{t('Review an expense draft','اخراجات کے مسودے کا جائزہ')}</summary>
    <form onInput={()=>setSaved(false)} onSubmit={async e=>{
      e.preventDefault()
      if(busy||saved) return
      const form=e.currentTarget
      const parsed=expenseDraft.safeParse({...Object.fromEntries(new FormData(form)),id:id.current})
      if(!parsed.success) {setStatus(t('Check crop, season, amount and date.','فصل، موسم، رقم اور تاریخ چیک کریں۔'));return}
      setBusy(true)
      try {
        const response=await fetch('/api/assistant/expenses',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(parsed.data)})
        if(!response.ok) throw Error()
        setStatus(t('Expense saved.','اخراجات محفوظ ہو گئے۔'))
        setSaved(true)
        id.current=crypto.randomUUID()
        onSaved()
        form.reset()
      } catch {setStatus(t('Could not save the expense. Try again.','اخراجات محفوظ نہ ہو سکے۔ دوبارہ کوشش کریں۔'))}
      finally {setBusy(false)}
    }}>
      <label>{t('Crop','فصل')}<select name="crop" defaultValue={initial.crop??''} required><option value="">{t('Select crop','فصل منتخب کریں')}</option>
        {['wheat','rice','maize'].map(crop=><option value={crop} key={crop}>{t(...cropLabels[crop])}</option>)}</select></label>
      <label>{t('Season','موسم')}<input name="season" defaultValue={initial.season} maxLength={70} required/></label>
      <label>{t('Category','قسم')}<select name="category" defaultValue={initial.category??''} required><option value="">{t('Select category','قسم منتخب کریں')}</option>
        {Object.entries(categoryLabels).map(([key,label])=><option value={key} key={key}>{t(...label)}</option>)}</select></label>
      <label>{t('Amount (PKR)','رقم (روپے)')}<input name="amount" inputMode="decimal" defaultValue={initial.amount} required/></label>
      <label>{t('Date','تاریخ')}<input name="spentOn" type="date" defaultValue={initial.spentOn} required/></label>
      <label>{t('Notes','نوٹس')}<textarea name="notes" maxLength={300} defaultValue={initial.notes}/></label>
      <button disabled={busy||saved}>{t('Save expense','اخراجات محفوظ کریں')}</button>
    </form>
    {status&&<p role="status">{status}</p>}
  </details>
}

type BrowserRecognition = {
  lang:string;start():void;stop():void;abort():void
  onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null
  onerror:(()=>void)|null;onend:(()=>void)|null
}
type SpeechWindow=Window & {
  SpeechRecognition?:new()=>BrowserRecognition
  webkitSpeechRecognition?:new()=>BrowserRecognition
}

export function Assistant({farmer,userId,page,previousAction,prepare,navigateVoice,draft,visible,setVisible,voiceRequest,voiceListing}:{
  farmer:boolean;userId:string;prepare:(value:Prepared)=>void;draft:ListingPatch;visible:boolean;
  navigateVoice:(destination:VoiceNavigation)=>void;setVisible:(visible:boolean)=>void;voiceRequest:number;voiceListing:boolean
  page:string;previousAction:VoiceNavigation|null
}) {
  const chatLanguage='ur'
  const tr:T=(_en,ur)=>ur
  const [topic,setTopic]=useState<Topic>('auto')
  const [message,setMessage]=useState('')
  const [answer,setAnswer]=useState<Answer|null>(null)
  const draftKey='kk-assistant-proposal:'+userId
  const [proposed,setProposed]=useState<ListingPatch>(()=>{
    try { return listingPatch.safeParse(JSON.parse(sessionStorage.getItem(draftKey)??'{}')).data??{} }
    catch { return {} }
  })
  const [history,setHistory]=useState<Turn[]>([])
  const [reviewNote,setReviewNote]=useState('')
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  const [dictating,setDictating]=useState(false)
  const recognition=useRef<BrowserRecognition|null>(null)
  const Speech=(window as SpeechWindow).SpeechRecognition??(window as SpeechWindow).webkitSpeechRecognition
  const [spoken,setSpoken]=useState('')
  const [compact,setCompact]=useState(false)
  const [expanded,setExpanded]=useState(false)
  const realtime=useRealtimeFarmerVoice((value,transcript)=>send(value,true,transcript),setFeedback,setSpoken)
  const conversation=realtime.state!=='idle'&&realtime.state!=='disconnected'
  const requestPending=useRef(false)
  const cache=useQueryClient()
  const [expenseRecords,setExpenseRecords]=useState<{id:string;crop:string;season:string;category:string;amount:string;spent_on:string}[]|null>(null)
  const speak=useRef<HTMLButtonElement>(null)
  const transcript=useRef<HTMLTextAreaElement>(null)
  const opener=useRef<HTMLButtonElement>(null)
  const chatEnd=useRef<HTMLDivElement>(null)
  const prior=useQuery({queryKey:['assistant-history',userId],enabled:visible&&history.length===0,retry:false,queryFn:async()=>{
    const response=await fetch('/api/assistant/history')
    if(!response.ok)throw Error()
    return await response.json() as Turn[]
  }})
  const turns=history.length?history:prior.data??[]
  useEffect(()=>{
    try { sessionStorage.setItem(draftKey,JSON.stringify(proposed)) } catch { /* The form remains editable. */ }
  },[draftKey,proposed])
  useEffect(()=>{
    if(!voiceRequest) return
    if(voiceListing) setTopic('listing')
    setCompact(false)
    void realtime.start()
    ;(speak.current??transcript.current)?.focus()
  },[voiceRequest])
  useEffect(()=>{
    if(!visible) {
      stopVoice()
    }
  },[visible])
  useEffect(()=>()=>{
    recognition.current?.abort()
    window.speechSynthesis?.cancel()
  },[])
  useEffect(()=>{if(visible&&history.length)chatEnd.current?.scrollIntoView?.({block:'end'})},[visible,history.length])
  function close() {
    stopVoice()
    setCompact(false)
    setExpanded(false)
    setVisible(false)
    opener.current?.focus()
  }
  function stopVoice() {
    recognition.current?.abort()
    realtime.stop()
    window.speechSynthesis?.cancel()
  }
  function dictate() {
    if(recognition.current) {
      recognition.current.stop()
      return
    }
    if(!Speech) return
    const input=new Speech()
    input.lang='ur-PK'
    input.onresult=event=>{
      const words=Array.from(event.results).map(result=>result[0]?.transcript??'').join(' ').trim()
      setMessage(current=>[current.trim(),words].filter(Boolean).join(' ').slice(0,1500))
      transcript.current?.focus()
    }
    const finish=()=>{recognition.current=null;setDictating(false)}
    const failed=()=>{finish();setFeedback('آواز سے لکھائی دستیاب نہیں۔ آپ سوال لکھ سکتے ہیں۔')}
    input.onerror=failed
    input.onend=finish
    recognition.current=input
    setFeedback('')
    setDictating(true)
    try { input.start() } catch { failed() }
  }
  async function confirmPublication(token:string) {
    if(requestPending.current) return
    requestPending.current=true
    setBusy(true)
    setAnswer(previous=>previous?{...previous,confirmation:undefined}:previous)
    let reply:string
    try {
      const response=await fetch('/api/assistant/confirm-publication',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token})})
      if(!response.ok) throw new Error()
      const result=await response.json() as {reference:string;inspectAfterPublication:boolean}
      reply='فصل شائع ہو گئی ہے۔ حوالہ نمبر KK-'+result.reference+' ہے۔'+
        (result.inspectAfterPublication?' افسر کے معائنے کے فارم میں مقام اور فیس دیکھیں۔':'')
      void cache.invalidateQueries({queryKey:['crops',userId]})
      navigateVoice({screen:'my-crops',reference:result.reference,inspectListing:result.inspectAfterPublication})
      setCompact(result.inspectAfterPublication)
    } catch {
      reply='اشاعت کی تصدیق نہیں ہو سکی۔ فصل کی موجودہ حالت دیکھیں۔ اگر مسودہ باقی ہے تو دوبارہ اشاعت کی درخواست کریں۔'
    } finally {
      requestPending.current=false
      setBusy(false)
    }
    setFeedback(reply)
    return reply
  }
  async function send(value:string,byVoice=false,speechTranscript?:string) {
    const sent=value.trim()
    if(requestPending.current||sent.length<2) return
    const publicationConsent=/^ہاں[،,]?\s+فصل شائع کریں[۔.!]?$/
    if(answer?.confirmation&&publicationConsent.test(sent)) {
      if(byVoice&&!publicationConsent.test(speechTranscript?.trim()??'')) {
        return 'صوتی تصدیق واضح نہیں تھی۔ دوبارہ کہیں: ہاں، فصل شائع کریں۔ آپ تصدیق کا بٹن بھی دبا سکتے ہیں۔'
      }
      setMessage('')
      return confirmPublication(answer.confirmation.token)
    }
    setAnswer(previous=>previous?{...previous,confirmation:undefined}:previous)
    requestPending.current=true
    setBusy(true)
    setFeedback('')
    try {
      const response=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        message:sent,language:chatLanguage,topic,page,draft:{...draft,...proposed},
        filters:previousAction?.filters,offer:previousAction?.offer,
      })})
      if(!response.ok) {
        setFeedback(response.status===429?tr('Wait a moment, then try again.','کچھ دیر بعد دوبارہ کوشش کریں۔'):
          tr('Could not send the question. You can edit it and try again.','سوال نہیں بھیجا جا سکا۔ اسے بدل کر دوبارہ کوشش کریں۔'))
        return
      }
      const data=await response.json() as Answer
      const turn={id:crypto.randomUUID(),message:sent,reply:data.text,language:chatLanguage}
      setHistory(previous=>[...(previous.length?previous:turns),turn].slice(-30))
      setAnswer(data)
      if(topic==='listing') setTopic('auto')
      if (Object.keys(data.patch).length) {
        prepare(data.patch)
        setProposed({})
      }
      if(data.navigation) {
        navigateVoice(data.navigation)
        setExpanded(false)
        setCompact(!data.confirmation)
      } else if(Object.keys(data.patch).length) setCompact(true)
      if(data.confirmation&&!byVoice) listen(data.confirmation.summary)
      setReviewNote(data.note??'')
      setMessage('')
      return data.text
    } catch {setFeedback(tr('Could not send the question. Check your connection.','سوال نہیں بھیجا جا سکا۔ کنکشن چیک کریں۔'))}
    finally {requestPending.current=false;setBusy(false)}
  }
  function listen(text:string) {
    if(!('speechSynthesis' in window)) return
    const voice=window.speechSynthesis.getVoices().find(candidate=>candidate.lang.toLowerCase().startsWith('ur'))
    if(!voice) return
    const reply=new SpeechSynthesisUtterance(text)
    reply.lang='ur-PK'
    reply.voice=voice
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(reply)
  }
  async function loadExpenses() {
    try {
      const response=await fetch('/api/assistant/expenses')
      if(!response.ok) throw Error()
      setExpenseRecords(await response.json())
    } catch {setFeedback(tr('Could not load your expenses.','آپ کے اخراجات لوڈ نہیں ہو سکے۔'))}
  }
  const review={...draft,...proposed}
  const hasUpdate=Object.keys(proposed).length>0
  const missing=listingRequired.filter(field=>!review[field])
  return <>
    <button ref={opener} className="workspace-assistant" type="button" aria-expanded={visible}
      onClick={()=>visible?close():setVisible(true)}>
      <img className="assistant-avatar" src="/art/assistant-robot.webp" alt="" width={32} height={32} />
      {farmer?'زرعی معاون':'اے آئی معاون'}
    </button>
    {visible&&<section className={'assistant panel'+(compact?' assistant-compact':expanded?' assistant-expanded':'')} role="region" aria-label={farmer?tr('AI Farmer Assistant','زرعی معاون'):tr('AI assistant','اے آئی معاون')}
      dir={chatLanguage==='ur'?'rtl':'ltr'} lang={chatLanguage} onKeyDown={e=>{if(e.key==='Escape')close()}}>
      <div className="assistant-header">
        <h2><img className="assistant-avatar" src="/art/assistant-robot.webp" alt="" width={48} height={48} />
          {farmer?tr('AI Farmer Assistant','زرعی معاون'):tr('AI assistant','اے آئی معاون')}</h2>
        <div className="actions">
          {!compact&&<button type="button" className="secondary" onClick={()=>setExpanded(value=>!value)}>
            {expanded?'چھوٹی ونڈو':'پوری اسکرین'}</button>}
          {(conversation||compact)&&<button type="button" className="secondary" onClick={()=>setCompact(value=>!value)}>{compact?'گفتگو دکھائیں':'گفتگو سمیٹیں'}</button>}
          {conversation&&realtime.state!=='connecting'&&<button type="button" className="secondary" onClick={realtime.mute}>
            {realtime.state==='muted'?'مائیک چلائیں':'مائیک بند کریں'}</button>}
          <button type="button" className="secondary" onClick={close}>{tr('Close chat','گفتگو ختم کریں')}</button>
        </div>
      </div>
      {compact&&answer&&<p role="status">{answer.text}</p>}
      <div hidden={compact}>
      {!turns.length&&<div className="actions" aria-label="مثالیں">
        {(farmer?['میری گندم فروخت کرنی ہے۔','میری تمام آفرز دکھائیں۔']:
          ['لاہور میں گندم تلاش کریں۔','میری پیشکشیں دکھائیں۔']).map(suggestion=>
          <button className="secondary" type="button" key={suggestion} disabled={busy||conversation}
            onClick={()=>void send(suggestion)}>{suggestion}</button>)}
      </div>}
      <div className="assistant-turns" role="log" aria-label={tr('Conversation','گفتگو')}>
        {!compact&&turns.map(turn=><div className="assistant-turn" key={turn.id}>
          <p className="assistant-question" dir="auto">{turn.message}</p>
          <p dir="auto">{turn.reply}</p>
          {!farmer&&'speechSynthesis' in window&&<button type="button" className="secondary" onClick={()=>listen(turn.reply)}>
            {tr('Listen','سنیں')}</button>}
        </div>)}
        <div ref={chatEnd}/>
      </div>
      {answer?.confirmation&&<section className="assistant-source" aria-label="اشاعت کی تصدیق">
        <p>اشاعت کے لیے بٹن دبائیں یا کہیں: ہاں، فصل شائع کریں۔</p>
        <div className="actions">
          <button type="button" disabled={busy} onClick={()=>void confirmPublication(answer.confirmation!.token)}>فصل شائع کریں</button>
          <button type="button" className="secondary" onClick={()=>setAnswer({...answer,confirmation:undefined})}>منسوخ کریں</button>
        </div>
      </section>}
      {answer&&<>
        <SourceCards sources={answer.sources} t={tr}/>
        {answer.estimate&&<Estimate result={answer.estimate} t={tr}/>}
        {answer.note&&<label>{tr('Draft note for review','جائزے کے لیے نوٹ کا مسودہ')}
          <textarea value={reviewNote} onChange={e=>setReviewNote(e.target.value)}/>
        </label>}
        {answer.destination&&routes[answer.destination]&&(!farmer||answer.destination!=='crops'||answer.topic!=='listing')&&
          <a className="document-link" href={'#'+answer.destination} onClick={close}>
          {tr(...routes[answer.destination])}</a>}
      </>}
      {farmer&&(topic==='listing'||answer?.topic==='listing'||hasUpdate)&&<section className="assistant-source">
        <h3>{tr('Review crop draft','فصل کے مسودے کا جائزہ')}</h3>
        <dl>{Object.entries(fields).map(([key,label])=><div key={key}><dt>{tr(...label)}</dt>
          <dd><bdi>{review[key as keyof ListingPatch]?translated(review[key as keyof ListingPatch],tr):tr('Not entered','درج نہیں')}</bdi></dd></div>)}</dl>
        {missing.length>0&&<p>{tr('Still needed','ابھی درکار ہے')}: {missing.map(key=>tr(...fields[key])).join(', ')}</p>}
        {hasUpdate&&<button type="button" onClick={()=>{prepare(proposed);setProposed({});close()}}>
          {tr('Fill crop form for review','جائزے کے لیے فصل کا فارم بھریں')}</button>}
        <a className="document-link" href="#crops" onClick={close}>{tr('Open crop form','فصل کا فارم کھولیں')}</a>
      </section>}
      {farmer&&(topic==='expenses'||answer?.topic==='expenses')&&<>
        <ExpenseForm key={JSON.stringify(answer?.expense??{})} initial={answer?.expense??{}} t={tr} onSaved={()=>void loadExpenses()}/>
        <Calculator t={tr}/>
        <button type="button" className="secondary" onClick={()=>void loadExpenses()}>{tr('Show saved expenses','محفوظ اخراجات دکھائیں')}</button>
        {expenseRecords&&<ul>{expenseRecords.map(record=><li key={record.id}><bdi>{translated(record.crop,tr)} · {record.season} · {tr(...categoryLabels[record.category])} · PKR {record.amount} · {record.spent_on}</bdi></li>)}
          {!expenseRecords.length&&<li>{tr('No saved expenses.','کوئی محفوظ اخراجات نہیں۔')}</li>}</ul>}
      </>}
      <form onSubmit={(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();if(!conversation&&!dictating) void send(message)}}>
        <label>{farmer?'اپنا سوال لکھیں':tr('Question or editable voice transcript','سوال یا قابل ترمیم صوتی عبارت')}
          <textarea ref={transcript} dir="auto" required value={message} maxLength={1500} onChange={e=>setMessage(e.target.value)}/>
        </label>
        <div className="actions">
          <button disabled={busy||conversation||dictating}>{busy?tr('Sending…','بھیجا جا رہا ہے…'):tr('Send','بھیجیں')}</button>
          {Speech&&<button type="button" className="secondary" disabled={busy||conversation} onClick={dictate}>
            {dictating?'آواز سے لکھائی روکیں':'آواز سے لکھیں'}
          </button>}
          <button ref={speak} type="button" className="secondary" disabled={dictating||(busy&&!conversation)} onClick={()=>{
            if(conversation) stopVoice()
            else void realtime.start()
          }}>{conversation?'صوتی گفتگو بند کریں':'صوتی گفتگو شروع کریں'}</button>
        </div>
        <p>معاون کی آواز اے آئی بناتی ہے۔</p>
      </form>
      {spoken&&<form onSubmit={async event=>{
        event.preventDefault()
        const reply=await send(spoken)
        if(reply) realtime.speakCorrection(reply)
      }}>
        <label>سنی گئی عبارت درست کریں<textarea dir="rtl" value={spoken} maxLength={1500} onChange={e=>setSpoken(e.target.value)}/></label>
        <button disabled={busy}>درست عبارت بھیجیں</button>
      </form>}
      </div>
      {realtime.state==='connecting'&&<p role="status">صوتی رابطہ قائم ہو رہا ہے۔</p>}
      {realtime.state==='speaking'&&<p role="status">معاون جواب دے رہا ہے۔ آپ درمیان میں بول سکتے ہیں۔</p>}
      {realtime.state==='waiting'&&<p role="status">معاون جواب تیار کر رہا ہے۔</p>}
      {realtime.state==='listening'&&<p role="status">معاون سن رہا ہے۔</p>}
      {realtime.state==='muted'&&<p role="status">مائیک بند ہے۔</p>}
      {realtime.state==='disconnected'&&<p role="status">رابطہ منقطع ہے۔</p>}
      {feedback&&<p role="status">{feedback}</p>}
    </section>}
  </>
}
