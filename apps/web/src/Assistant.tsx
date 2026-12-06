import { useState } from 'react'
import type { FormEvent } from 'react'

type T = (english:string, urdu:string) => string
export type Prepared = { crop:string|null; quantity:string|null; unit:string|null; price:string|null }
type Answer = Prepared & { text:string; destination:string|null }
type Recognition = {
  lang:string; start():void; abort():void;
  onresult: ((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void) | null
  onerror:(()=>void)|null
}
type SpeechWindow = Window & {
  SpeechRecognition?:new()=>Recognition; webkitSpeechRecognition?:new()=>Recognition;
}

export function Assistant({ farmer,language,t,prepare,visible,setVisible }: {
  farmer:boolean;language:string;t:T;prepare:(value:Prepared)=>void;visible:boolean;setVisible:(visible:boolean)=>void
}) {
  const [message,setMessage] = useState('')
  const [answer,setAnswer] = useState<Answer|null>(null)
  const [feedback,setFeedback] = useState('')
  const [busy,setBusy] = useState(false)
  const Speech = (window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition
  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setFeedback('')
    setAnswer(null)
    try {
      const response = await fetch('/api/assistant',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message}),
      })
      const data = await response.json()
      if (!response.ok) {
        setFeedback(data.error === 'gemini_configuration_required' ?
          t('The assistant needs Gemini configuration.','معاون کے لیے جیمنی کی ترتیب درکار ہے۔') :
          t('The assistant is unavailable. Try again shortly.','معاون دستیاب نہیں۔ کچھ دیر بعد دوبارہ کوشش کریں۔'))
        return
      }
      setAnswer(data)
    } catch {setFeedback(t('Connection lost. Try again.','کنکشن منقطع ہے۔ دوبارہ کوشش کریں۔'))}
    finally {setBusy(false)}
  }
  const destinations: Record<string,[string,string]> = {
    crops:['Open crops','فصلیں کھولیں'],offers:['Open offers','پیشکشیں کھولیں'],
    agreements:['Open agreements','معاہدے کھولیں'],inspections:['Open inspections','معائنے کھولیں'],
  }
  return <>
    <button className="workspace-assistant" aria-expanded={visible} onClick={() => setVisible(!visible)}>{t('AI assistant','اے آئی معاون')}</button>
    {visible && <section className="assistant panel" aria-label={t('AI assistant','اے آئی معاون')}>
      <h2>{t('AI assistant','اے آئی معاون')}</h2>
      <form onSubmit={ask}>
        <label>{t('Ask about selling, buying or using the app. Keep account details private.',
          'خرید و فروخت یا ایپ کے بارے میں پوچھیں۔ اکاؤنٹ کی معلومات نجی رکھیں۔')}
          <textarea required value={message} maxLength={1500} onChange={event => setMessage(event.target.value)} />
        </label>
        <div className="actions">
          <button disabled={busy}>{t('Ask','پوچھیں')}</button>
          {Speech && <button type="button" className="secondary" onClick={() => {
            try {
              const recognition = new Speech()
              recognition.lang = language === 'ur' ? 'ur-PK' : 'en-PK'
              recognition.onresult = event => setMessage(event.results[0][0].transcript)
              recognition.onerror = () => setFeedback(t('Microphone input failed. You can type your question.','مائیک دستیاب نہیں۔ آپ سوال لکھ سکتے ہیں۔'))
              recognition.start()
            } catch {setFeedback(t('Microphone input failed. You can type your question.','مائیک دستیاب نہیں۔ آپ سوال لکھ سکتے ہیں۔'))}
          }}>{t('Speak','بولیں')}</button>}
        </div>
      </form>
      {feedback && <p role="status">{feedback}</p>}
      {answer && <>
        <p role="status">{answer.text}</p>
        <div className="actions">
          {'speechSynthesis' in window && <button className="secondary" onClick={() => {
            const utterance = new SpeechSynthesisUtterance(answer.text)
            utterance.lang = language === 'ur' ? 'ur-PK' : 'en-PK'
            window.speechSynthesis.cancel()
            window.speechSynthesis.speak(utterance)
          }}>{t('Listen','سنیں')}</button>}
          {answer.destination && destinations[answer.destination] && (farmer || answer.destination !== 'inspections') &&
            <a href={'#' + answer.destination} onClick={() => setVisible(false)}>{t(...destinations[answer.destination])}</a>}
          {farmer && (answer.crop || answer.quantity || answer.unit || answer.price) && <button
            onClick={() => {prepare(answer);setVisible(false);document.getElementById('crops')?.scrollIntoView()}}>
            {t('Fill crop form for review','جائزے کے لیے فصل کا فارم بھریں')}</button>}
        </div>
      </>}
    </section>}
  </>
}
