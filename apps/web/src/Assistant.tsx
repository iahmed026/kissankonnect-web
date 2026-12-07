import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { compressPhoto } from './photo'
import { estimateInput, estimateProfit, expenseDraft, listingPatch, listingRequired } from '../../../packages/shared/farmer-assistant'
import type { ListingPatch, Topic } from '../../../packages/shared/farmer-assistant'

type T = (english:string,urdu:string)=>string
type Labels = Record<string,[string,string]>
export type Prepared = ListingPatch
type Source = {kind:string;available:boolean;label:string;asOf?:string;url?:string;rows?:Record<string,unknown>[]}
type Answer = {text:string;destination:string|null;patch:ListingPatch;missing:string[];expense:Record<string,string>;
  estimate:ReturnType<typeof estimateProfit>|null;note:string|null;sources:Source[];topic:Topic}
type Turn = {id:string;message:string;reply:string;language?:string}
type Recognition = {
  lang:string;start():void;stop():void;abort():void
  onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null
  onerror:(()=>void)|null;onend:(()=>void)|null
}
type SpeechWindow = Window & {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition}
const topicLabels:Labels={
  auto:['Choose automatically','خود منتخب کریں'],guidance:['Crop planning and care','فصل کی منصوبہ بندی اور دیکھ بھال'],
  listing:['Crop listing','فصل کی فہرست'],bids:['Bids','بولیاں'],agreements:['Agreements, delivery and payments','معاہدے، ترسیل اور ادائیگی'],
  expenses:['Expenses and profitability','اخراجات اور منافع'],market:['Market rates','منڈی کے نرخ'],weather:['Weather','موسم'],
  support:['Agricultural services','زرعی خدمات'],
}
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

export function Assistant({farmer,userId,language,t,prepare,draft,visible,setVisible,voiceRequest}:{
  farmer:boolean;userId:string;language:string;t:T;prepare:(value:Prepared)=>void;draft:ListingPatch;visible:boolean;
  setVisible:(visible:boolean)=>void;voiceRequest:number
}) {
  const [chatLanguage,setChatLanguage]=useState(language)
  const tr:T=(en,ur)=>chatLanguage==='ur'?ur:en
  const [topic,setTopic]=useState<Topic>('auto')
  const [message,setMessage]=useState('')
  const [answer,setAnswer]=useState<Answer|null>(null)
  const draftKey='kk-assistant-proposal:'+userId
  const [proposed,setProposed]=useState<ListingPatch>(()=>{
    try { return listingPatch.safeParse(JSON.parse(sessionStorage.getItem(draftKey)??'{}')).data??{} }
    catch { return {} }
  })
  const [history,setHistory]=useState<Turn[]>([])
  const [photo,setPhoto]=useState<File|null>(null)
  const [reviewNote,setReviewNote]=useState('')
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  const [recording,setRecording]=useState(false)
  const [expenseRecords,setExpenseRecords]=useState<{id:string;crop:string;season:string;category:string;amount:string;spent_on:string}[]|null>(null)
  const recognizer=useRef<Recognition|null>(null)
  const speak=useRef<HTMLButtonElement>(null)
  const transcript=useRef<HTMLTextAreaElement>(null)
  const opener=useRef<HTMLButtonElement>(null)
  const chatEnd=useRef<HTMLDivElement>(null)
  const Speech=(window as SpeechWindow).SpeechRecognition||(window as SpeechWindow).webkitSpeechRecognition
  const prior=useQuery({queryKey:['assistant-history',userId],enabled:visible&&history.length===0,retry:false,queryFn:async()=>{
    const response=await fetch('/api/assistant/history')
    if(!response.ok)throw Error()
    return await response.json() as Turn[]
  }})
  const turns=history.length?history:prior.data??[]
  useEffect(()=>{setChatLanguage(language)},[language])
  useEffect(()=>{
    try { sessionStorage.setItem(draftKey,JSON.stringify(proposed)) } catch { /* The form remains editable. */ }
  },[draftKey,proposed])
  useEffect(()=>{
    if(!voiceRequest) return
    setTopic('listing')
    ;(speak.current??transcript.current)?.focus()
  },[voiceRequest])
  useEffect(()=>{
    if(!visible) {
      recognizer.current?.abort()
      window.speechSynthesis?.cancel()
    }
  },[visible])
  useEffect(()=>()=>recognizer.current?.abort(),[])
  useEffect(()=>{if(visible&&history.length)chatEnd.current?.scrollIntoView?.({block:'end'})},[visible,history.length])
  function close() {
    setVisible(false)
    opener.current?.focus()
  }
  function voice() {
    if(!Speech||recognizer.current) return
    const initial=message.trim()
    try {
      setFeedback('')
      const recordingTool=new Speech()
      recognizer.current=recordingTool
      recordingTool.lang=chatLanguage==='ur'?'ur-PK':'en-PK'
      recordingTool.onresult=event=>{
        const words=Array.from(event.results).map(result=>result[0]?.transcript??'').join(' ').trim()
        setMessage([initial,words].filter(Boolean).join(' ').slice(0,1500))
        transcript.current?.focus()
      }
      recordingTool.onerror=()=>setFeedback(tr('Microphone input failed. You can type instead.','مائیک دستیاب نہیں۔ آپ لکھ سکتے ہیں۔'))
      recordingTool.onend=()=>{recognizer.current=null;setRecording(false)}
      setRecording(true)
      recordingTool.start()
    } catch {recognizer.current=null;setRecording(false);setFeedback(tr('Microphone input failed. You can type instead.','مائیک دستیاب نہیں۔ آپ لکھ سکتے ہیں۔'))}
  }
  async function ask(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if(busy||recording) return
    const form=new FormData(e.currentTarget)
    const sent=message.trim()
    if(sent.length<2) return
    setBusy(true)
    setFeedback('')
    try {
      const options=Object.fromEntries(['crop','district','reference','season'].map(key=>[key,read(form,key)]).filter(([,value])=>value))
      const photoData=photo?await compressPhoto(photo).then(blob=>new Promise<string>((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(String(reader.result).split(',')[1]??'')
        reader.onerror=reject
        reader.readAsDataURL(blob)
      })):undefined
      const response=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        message:sent,language:chatLanguage,topic,options,draft:{...draft,...proposed},photo:photoData,
      })})
      if(!response.ok) {
        setFeedback(response.status===429?tr('Wait a moment, then try again.','کچھ دیر بعد دوبارہ کوشش کریں۔'):
          tr('Could not send the question. You can edit it and try again.','سوال نہیں بھیجا جا سکا۔ اسے بدل کر دوبارہ کوشش کریں۔'))
        return
      }
      const data=await response.json() as Answer
      setHistory([...turns,{id:crypto.randomUUID(),message:sent,reply:data.text,language:chatLanguage}].slice(-30))
      setAnswer(data)
      if (Object.keys(data.patch).length) setProposed(previous=>({...previous,...data.patch}))
      setReviewNote(data.note??'')
      setMessage('')
      setPhoto(null)
      const file=transcript.current?.form?.elements.namedItem('photo')
      if(file instanceof HTMLInputElement) file.value=''
    } catch {setFeedback(tr('Could not send the question or photo. Check your connection and image.','سوال یا تصویر نہیں بھیجی جا سکی۔ کنکشن اور تصویر چیک کریں۔'))}
    finally {setBusy(false)}
  }
  function listen(text:string,l:string) {
    if(!('speechSynthesis' in window)) return
    const reply=new SpeechSynthesisUtterance(text)
    reply.lang=l==='ur'?'ur-PK':'en-PK'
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
      onClick={()=>visible?close():setVisible(true)}>{farmer?t('AI Farmer Assistant','زرعی معاون'):t('AI assistant','اے آئی معاون')}</button>
    {visible&&<section className="assistant panel" role="region" aria-label={farmer?tr('AI Farmer Assistant','زرعی معاون'):tr('AI assistant','اے آئی معاون')}
      dir={chatLanguage==='ur'?'rtl':'ltr'} lang={chatLanguage} onKeyDown={e=>{if(e.key==='Escape')close()}}>
      <div className="assistant-header">
        <h2>{farmer?tr('AI Farmer Assistant','زرعی معاون'):tr('AI assistant','اے آئی معاون')}</h2>
        <button type="button" className="secondary" onClick={close}>{tr('Close chat','گفتگو بند کریں')}</button>
      </div>
      <label>{tr('Reply and voice language','جواب اور آواز کی زبان')}
        <select value={chatLanguage} onChange={e=>{recognizer.current?.abort();setChatLanguage(e.target.value)}}>
          <option value="en">English</option><option value="ur">اردو</option>
        </select>
      </label>
      <div className="assistant-turns" role="log" aria-label={tr('Conversation','گفتگو')}>
        {turns.map(turn=><div className="assistant-turn" key={turn.id}>
          <p className="assistant-question" dir="auto">{turn.message}</p>
          <p dir="auto">{turn.reply}</p>
          {'speechSynthesis' in window&&<button type="button" className="secondary" onClick={()=>listen(turn.reply,turn.language??(/[\u0600-\u06ff]/.test(turn.reply)?'ur':'en'))}>
            {tr('Listen','سنیں')}</button>}
        </div>)}
        <div ref={chatEnd}/>
      </div>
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
      <form onSubmit={ask}>
        {farmer&&<label>{tr('Topic','موضوع')}<select value={topic} onChange={e=>setTopic(e.target.value as Topic)}>
          {Object.entries(topicLabels).map(([key,label])=><option key={key} value={key}>{tr(...label)}</option>)}
        </select></label>}
        {farmer&&['weather','support','market','expenses','bids','agreements'].includes(topic)&&<details className="assistant-source">
          <summary>{tr('Filter records or set a location','ریکارڈ فلٹر کریں یا مقام منتخب کریں')}</summary>
          {['weather','support'].includes(topic)&&<label>{tr('District for lookup','تلاش کا ضلع')}<input name="district" maxLength={100}/></label>}
          {['market','expenses'].includes(topic)&&<label>{tr('Crop','فصل')}<select name="crop"><option value="">{tr('All crops','تمام فصلیں')}</option>
            {['wheat','rice','maize'].map(crop=><option key={crop} value={crop}>{tr(...cropLabels[crop])}</option>)}</select></label>}
          {topic==='expenses'&&<label>{tr('Season','موسم')}<input name="season" maxLength={70}/></label>}
          {['bids','agreements'].includes(topic)&&<label>{tr('Listing or agreement reference number','فصل یا معاہدے کا حوالہ نمبر')}<input name="reference" pattern="[0-9]{1,18}" inputMode="numeric"/></label>}
        </details>}
        <label>{tr('Question or editable voice transcript','سوال یا قابل ترمیم صوتی عبارت')}
          <textarea ref={transcript} dir="auto" required value={message} maxLength={1500} onChange={e=>setMessage(e.target.value)}/>
        </label>
        {farmer&&<label>{tr('Crop photo (optional, sent to Gemini)','فصل کی تصویر (اختیاری، جیمنی کو بھیجی جائے گی)')}
          <input name="photo" type="file" accept="image/jpeg,image/png" onChange={e=>setPhoto(e.target.files?.[0]??null)}/></label>}
        <div className="actions">
          <button disabled={busy||recording}>{busy?tr('Sending…','بھیجا جا رہا ہے…'):tr('Send','بھیجیں')}</button>
          {Speech&&<button ref={speak} type="button" className="secondary" disabled={busy} onClick={()=>recording?recognizer.current?.stop():voice()}>
            {recording?tr('Stop recording','ریکارڈنگ بند کریں'):tr('Tap to speak','بولنے کے لیے دبائیں')}</button>}
        </div>
        {recording&&<p role="status">{tr('Microphone is recording.','مائیک ریکارڈ کر رہا ہے۔')}</p>}
        {!Speech&&<p>{tr('Voice input is unavailable in this browser. You can type instead.','اس براؤزر میں آواز دستیاب نہیں۔ آپ لکھ سکتے ہیں۔')}</p>}
      </form>
      {feedback&&<p role="status">{feedback}</p>}
    </section>}
  </>
}
