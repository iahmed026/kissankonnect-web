import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
type T=(en:string,ur:string)=>string
type Values={first_inspection_fee_pkr:number;reservation_minutes:number;assignment_minutes:number;supported_crops:string[]}
async function fetchData<T>(path:string):Promise<T>{
  const result=await fetch(path)
  if(!result.ok)throw new Error()
  return result.json()
}
export function useMarketplaceSettings(){
  return useQuery({queryKey:['marketplace-settings'],queryFn:()=>fetchData<Values>('/api/marketplace/settings')})
}
export function Settings({t}:{t:T}){
  const configuration=useMarketplaceSettings()
  const health=useQuery({queryKey:['system-health'],queryFn:()=>fetchData<{database:string;gemini:string}>('/api/health'),
    refetchInterval:20000})
  const cache=useQueryClient()
  const [feedback,report]=useState('')
  const [working,setWorking]=useState(false)
  const settings=configuration.data
  return <section className="panel" id="settings">
    <h2>{t('Marketplace settings','بازار کی ترتیبات')}</h2>
    {configuration.isError&&<button onClick={()=>void configuration.refetch()}>{t('Retry loading settings','ترتیبات دوبارہ لوڈ کریں')}</button>}
    {settings&&<form onSubmit={async event=>{
      event.preventDefault()
      const data=new FormData(event.currentTarget)
      setWorking(true)
      try{
        const response=await fetch('/api/marketplace/settings',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({fee:Number(data.get('fee')),reservation:Number(data.get('reservation')),
            assignment:Number(data.get('assignment')),crops:data.getAll('crop')}),
        })
        if(!response.ok) throw new Error()
        report(t('Marketplace settings saved.','بازار کی ترتیبات محفوظ ہو گئیں۔'))
        await cache.invalidateQueries({queryKey:['marketplace-settings']})
      }catch{report(t('Check the settings and try again.','ترتیبات چیک کر کے دوبارہ کوشش کریں۔'))}
      finally{setWorking(false)}
    }}>
      <label>{t('Single-crop inspection fee (PKR)','ایک فصل کے معائنے کی فیس (روپے)')}<input required type="number" name="fee"
        min={0} max={100000} defaultValue={settings.first_inspection_fee_pkr}/></label>
      <label>{t('Reservation duration (minutes)','مقدار محفوظ رکھنے کی مدت (منٹ)')}<input required type="number" name="reservation"
        min={10} max={10080} defaultValue={settings.reservation_minutes}/></label>
      <label>{t('Inspection offer timeout (minutes)','معائنے کی پیشکش کی مدت (منٹ)')}<input required type="number" name="assignment"
        min={5} max={240} defaultValue={settings.assignment_minutes}/></label>
      <fieldset><legend>{t('Enabled crops','فعال فصلیں')}</legend>
        {([['wheat','Wheat','گندم'],['rice','Rice','چاول'],['maize','Maize','مکئی']]).map(([value,en,ur])=>
          <label key={value} className="terms"><input type="checkbox" name="crop" value={value}
            defaultChecked={settings.supported_crops.includes(value)}/>{t(en,ur)}</label>)}
      </fieldset>
      <button disabled={working}>{t('Save settings','ترتیبات محفوظ کریں')}</button>
    </form>}
    {feedback&&<p role="status">{feedback}</p>}
    <h3>{t('System health','نظام کی حالت')}</h3>
    {health.isError&&<p>{t('Database unavailable','ڈیٹابیس دستیاب نہیں')}</p>}
    {health.data&&<><p>{t('Database connected','ڈیٹابیس منسلک ہے')}</p>
      <p>{health.data.gemini==='credentials_present'?
        t('Gemini credentials configured','جیمنی کی اسناد موجود ہیں'):
        t('Gemini configuration required','جیمنی کی ترتیب درکار ہے')}</p></>}
  </section>
}

