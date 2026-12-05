import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { compressPhoto } from './photo'

type T=(en:string,ur:string)=>string
type Photo={id:string;captured_at:string;created_at:string}

export function Evidence({id,editable,t}:{id:string;editable:boolean;t:T}){
  const [status,setStatus]=useState('')
  const [working,setWorking]=useState(false)
  const [capturedAt,setCapturedAt]=useState('')
  const path='/api/inspections/'+id+'/photos'
  const gallery=useQuery({queryKey:['evidence',id],queryFn:async()=>{
    const response=await fetch(path)
    if(!response.ok)throw new Error()
    return await response.json() as Photo[]
  }})
  return <div>
    <h4>{t('Inspection evidence','معائنے کے شواہد')}</h4>
    <div className="grain-grid evidence-grid">{gallery.data?.map(photo=><figure key={photo.id}>
      <img src={'/api/inspection-photos/'+photo.id} alt={t('Officer evidence photograph','افسر کی معائنے کی تصویر')} loading="lazy"/>
      <figcaption>{new Intl.DateTimeFormat(document.documentElement.lang==='ur'?'ur-PK':'en-PK',{
        dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Karachi',
      }).format(new Date(photo.captured_at))}</figcaption>
    </figure>)}</div>
    {gallery.isError&&<button onClick={()=>void gallery.refetch()}>{t('Retry loading evidence','شواہد دوبارہ لوڈ کریں')}</button>}
    {editable&&<form onSubmit={async event=>{
      event.preventDefault()
      const form=event.currentTarget
      const data=new FormData(form)
      const file=data.get('photo')
      if(!(file instanceof File))return
      setWorking(true)
      setStatus('')
      try{
        const image=await compressPhoto(file)
        const headers:Record<string,string>={'Content-Type':image.type,'X-Captured-At':capturedAt||new Date().toISOString()}
        if(data.has('shareGps')&&navigator.geolocation){
          const coords=await new Promise<GeolocationCoordinates|null>(resolve=>
            navigator.geolocation.getCurrentPosition(result=>resolve(result.coords),()=>resolve(null),{timeout:8000}))
          if(coords){headers['X-Latitude']=String(coords.latitude);headers['X-Longitude']=String(coords.longitude)}
        }
        const response=await fetch(path,{method:'POST',headers,body:image})
        if(!response.ok)throw new Error()
        form.reset()
        await gallery.refetch()
        setStatus(t('Photo saved.','تصویر محفوظ ہو گئی۔'))
      }catch{setStatus(t('Photo not saved. Check the file and your connection, then retry.','تصویر محفوظ نہیں ہوئی۔ فائل اور کنکشن چیک کر کے دوبارہ کوشش کریں۔'))}
      finally{setWorking(false)}
    }}>
      <label>{t('Capture evidence photo','معائنے کی تصویر لیں')}<input required type="file" name="photo" accept="image/jpeg,image/png"
        capture="environment" onChange={()=>setCapturedAt(new Date().toISOString())}/></label>
      <label className="terms"><input type="checkbox" name="shareGps"/>{t('Include my location with this evidence','اس ثبوت میں میرا مقام شامل کریں')}</label>
      <button disabled={working}>{working?t('Uploading…','اپ لوڈ ہو رہا ہے…'):t('Upload photo','تصویر اپ لوڈ کریں')}</button>
    </form>}
    {status&&<p role="status">{status}</p>}
  </div>
}

