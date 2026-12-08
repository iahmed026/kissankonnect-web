import { maximumPasswordLength, minimumPasswordLength } from '../../../packages/shared/accounts.js'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

type T=(en:string,ur:string)=>string
const roles:Record<string,[string,string]>={farmer:['Farmer','کسان'],buyer:['Buyer','خریدار'],inspector:['Inspection officer','معائنہ افسر'],admin:['Administrator','منتظم']}
const statuses:Record<string,[string,string]>={active:['Active','فعال'],pending:['Pending','زیر التوا'],rejected:['Rejected','مسترد'],suspended:['Suspended','معطل']}
type Person={id:string;name:string;role:string;district:string|null;status:string}
type Recovery={id:string;name:string;role:string;district:string|null;phone:string|null}
type Audit={id:string;action:string;actor:string|null;subject:string|null;created_at:string}
type Profile=Person & { has_photo: boolean; share_marketplace_profile: boolean; share_whatsapp: boolean } & Partial<Record<'phone'|'province'|'tehsil'|'locality'|'address',string>>

async function request<T>(path:string,body?:unknown):Promise<T>{
  const response=await fetch('/api/'+path,body===undefined?undefined:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  })
  if(!response.ok) throw new Error((await response.json().catch(()=>({}))).error||'server_error')
  return response.status===204?undefined as T:response.json()
}

export function PasswordHelp({t}:{t:T}){
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  return <details>
    <summary>{t('Forgot your password?','پاس ورڈ بھول گئے؟')}</summary>
    <form onSubmit={async event=>{
      event.preventDefault()
      const form=event.currentTarget
      setBusy(true)
      try{
        await request('auth/recovery',Object.fromEntries(new FormData(form)))
        setFeedback(t('If the account is eligible, an administrator will review your request.','اہل اکاؤنٹ کی درخواست کا منتظم جائزہ لے گا۔'))
      }catch{setFeedback(t('Could not submit the request. Wait briefly and check the CNIC.','درخواست جمع نہیں ہوئی۔ کچھ دیر انتظار کریں اور شناختی کارڈ نمبر چیک کریں۔'))}
      finally{setBusy(false)}
    }}>
      <label>{t('CNIC number','شناختی کارڈ نمبر')}<input dir="ltr" name="cnic" inputMode="numeric" required/></label>
      <button disabled={busy}>{t('Request administrator review','منتظم سے جائزے کی درخواست دیں')}</button>
    </form>
    <form onSubmit={async event=>{
      event.preventDefault()
      const form=event.currentTarget
      setBusy(true)
      try{
        await request('auth/reset',Object.fromEntries(new FormData(form)))
        form.reset()
        setFeedback(t('Password reset. Sign in with the new password.','پاس ورڈ تبدیل ہوگیا۔ نئے پاس ورڈ سے لاگ ان کریں۔'))
      }catch{setFeedback(t('Check the recovery credential and password fields.','بحالی کا کوڈ اور پاس ورڈ چیک کریں۔'))}
      finally{setBusy(false)}
    }}>
      <label>{t('Recovery credential from the administrator','منتظم کا دیا ہوا بحالی کوڈ')}<input dir="ltr" name="token" required autoComplete="off"/></label>
      <label>{t('New eight-digit password','نیا آٹھ ہندسوں کا پاس ورڈ')}<input name="password" type="password" minLength={minimumPasswordLength} maxLength={maximumPasswordLength} required autoComplete="new-password"/></label>
      <label>{t('Confirm new password','نئے پاس ورڈ کی تصدیق')}<input name="confirm" type="password" minLength={minimumPasswordLength} maxLength={maximumPasswordLength} required autoComplete="new-password"/></label>
      <button disabled={busy}>{t('Reset password','پاس ورڈ تبدیل کریں')}</button>
    </form>
    {feedback&&<p role="status">{feedback}</p>}
  </details>
}

export function ProfilePanel({userId,t}:{userId:string;t:T}){
  const [privacy,setPrivacy]=useState('')
  const profile=useQuery({queryKey:['profile',userId],queryFn:()=>request<Profile>('profile')})
  const fields=[['name','Name','نام'],['phone','Mobile','موبائل'],['province','Province','صوبہ'],
    ['district','District','ضلع'],['tehsil','Tehsil','تحصیل'],['locality','Village or city','گاؤں یا شہر'],['address','Address','پتہ']] as const
  return <section className="panel" id="profile"><h2>{t('Account and profile','اکاؤنٹ اور پروفائل')}</h2>
    {profile.isError&&<button onClick={()=>void profile.refetch()}>{t('Retry loading profile','پروفائل دوبارہ لوڈ کریں')}</button>}
    {profile.data?.has_photo && <img className="profile-photo" src="/api/profile/photo" alt={t('Profile photograph','پروفائل کی تصویر')} />}
    {(profile.data?.role==='farmer'||profile.data?.role==='buyer') && <form onSubmit={async event=>{
      event.preventDefault()
      const options=new FormData(event.currentTarget)
      try{
        await request('profile/marketplace-privacy',{photo:options.has('photo'),whatsapp:options.has('whatsapp')})
        setPrivacy(t('Marketplace privacy preferences saved.','بازار کی رازداری کی ترجیحات محفوظ ہو گئیں۔'))
        await profile.refetch()
      }catch{setPrivacy(t('Could not save preferences.','ترجیحات محفوظ نہیں ہو سکیں۔'))}
    }}>
      {profile.data.role==='farmer' && <label className="terms"><input type="checkbox" name="photo" defaultChecked={profile.data.share_marketplace_profile}/>
        {t('Show my profile photograph on public listings','بازار کی فہرستوں پر میری پروفائل تصویر دکھائیں')}</label>}
      <label className="terms"><input type="checkbox" name="whatsapp" defaultChecked={profile.data.share_whatsapp}/>
        {profile.data.role==='buyer'
          ? t('Let farmers I make offers to contact my registered number on WhatsApp','جن کسانوں کو میں پیشکش بھیجوں وہ میرے رجسٹرڈ نمبر پر واٹس ایپ سے رابطہ کر سکیں')
          : t('Share my mobile number with marketplace buyers on WhatsApp','خریداروں کے لیے میرا موبائل نمبر واٹس ایپ پر شیئر کریں')}</label>
      <button>{t('Save privacy preferences','رازداری کی ترجیحات محفوظ کریں')}</button>
      {privacy&&<p role="status">{privacy}</p>}
    </form>}
    {profile.data&&<dl>{fields.map(([key,en,ur])=>profile.data[key]&&<div key={key}>
      <dt><strong>{t(en,ur)}</strong></dt><dd>{profile.data[key]}</dd></div>)}</dl>}
  </section>
}

export function Administration({userId,t,locale,showAudit}:{userId:string;t:T;locale:string;showAudit:boolean}){
  const [selectedRole,setSelectedRole]=useState('')
  const [status,setStatus]=useState('')
  const [search,setSearch]=useState('')
  const [token,setToken]=useState('')
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  const [auditOpen,setAuditOpen]=useState(false)
  const people=useQuery({queryKey:['accounts',userId,selectedRole,status,search],queryFn:()=>{
    const query=new URLSearchParams()
    if(selectedRole)query.set('role',selectedRole)
    if(status)query.set('status',status)
    if(search)query.set('search',search)
    return request<Person[]>('admin/accounts?'+query)
  }})
  const recovery=useQuery({queryKey:['recovery',userId],queryFn:()=>request<Recovery[]>('admin/recovery'),refetchInterval:10000})
  const audit=useQuery({queryKey:['audit',userId],queryFn:()=>request<Audit[]>('admin/audit'),enabled:auditOpen || showAudit})
  const stamp=(value:string)=>new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Karachi'}).format(new Date(value))
  async function accountAction(person:Person,action:string,label:string){
    if(!window.confirm(label+' · '+person.name+'?'))return
    setBusy(true)
    try{await request('admin/accounts/'+person.id,{action});await people.refetch();setFeedback(t('Account updated.','اکاؤنٹ اپ ڈیٹ ہو گیا۔'))}
    catch{setFeedback(t('Could not update the account.','اکاؤنٹ اپ ڈیٹ نہیں ہو سکا۔'))}
    finally{setBusy(false)}
  }
  return <section className="panel" id="administration">
    <h2>{t('User management','صارفین کا انتظام')}</h2>
    {feedback&&<p role="status">{feedback}</p>}
    <form onSubmit={event=>{event.preventDefault();setSearch(String(new FormData(event.currentTarget).get('search')).trim())}}>
      <label>{t('Search by name','نام سے تلاش کریں')}<input name="search" maxLength={100}/></label>
      <div className="actions">
        <label>{t('Role','کردار')}<select value={selectedRole} onChange={event=>setSelectedRole(event.target.value)}>
          <option value="">{t('All roles','تمام کردار')}</option>
          {Object.entries(roles).map(([value,label])=><option key={value} value={value}>{t(...label)}</option>)}
        </select></label>
        <label>{t('Status','حالت')}<select value={status} onChange={event=>setStatus(event.target.value)}>
          <option value="">{t('All statuses','تمام حالتیں')}</option>
          {Object.entries(statuses).map(([value,label])=><option key={value} value={value}>{t(...label)}</option>)}
        </select></label>
        <button>{t('Search','تلاش کریں')}</button>
      </div>
    </form>
    {people.isError&&<button onClick={()=>void people.refetch()}>{t('Retry loading accounts','اکاؤنٹس دوبارہ لوڈ کریں')}</button>}
    {people.data?.map(person=><article key={person.id}>
      <div><strong>{person.name}</strong><p>{t(...roles[person.role])} · {t(...statuses[person.status])} · {person.district}</p></div>
      {person.role!=='admin'&&<div className="actions">
        {person.status==='active'&&<button className="secondary" disabled={busy} onClick={()=>void accountAction(person,'suspend',t('Suspend account','اکاؤنٹ معطل کریں'))}>{t('Suspend','معطل کریں')}</button>}
        {person.status==='suspended'&&<button disabled={busy} onClick={()=>void accountAction(person,'reactivate',t('Reactivate account','اکاؤنٹ بحال کریں'))}>{t('Reactivate','بحال کریں')}</button>}
        <button className="secondary" disabled={busy} onClick={()=>void accountAction(person,'revoke_sessions',t('Revoke all sessions','تمام سیشن ختم کریں'))}>{t('Revoke sessions','سیشن ختم کریں')}</button>
      </div>}
    </article>)}
    <h3>{t('Password recovery reviews','پاس ورڈ بحالی کا جائزہ')}</h3>
    {token&&<div role="status">
      <label>{t('Single-use credential. Give it to the manually verified account holder within 30 minutes.',
        'ایک بار استعمال کا کوڈ۔ ۳۰ منٹ کے اندر دستی تصدیق شدہ اکاؤنٹ ہولڈر کو دیں۔')}<input value={token} readOnly dir="ltr"/></label>
      <button className="secondary" onClick={()=>setToken('')}>{t('Hide credential','کوڈ چھپائیں')}</button>
    </div>}
    {recovery.data?.length===0&&<p>{t('No pending recovery requests.','بحالی کی کوئی زیر التوا درخواست نہیں۔')}</p>}
    {recovery.data?.map(item=><form key={item.id} onSubmit={async event=>{
      event.preventDefault()
      const form=new FormData(event.currentTarget)
      const button=(event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
      setBusy(true)
      setToken('')
      try{
        const result=await request<{token:string|null}>('admin/recovery/'+item.id,{
          decision:button.value,note:form.get('note'),manuallyReviewed:form.has('reviewed'),
        })
        setToken(result.token||'')
        await recovery.refetch()
      }catch{setFeedback(t('Could not save the recovery decision.','بحالی کا فیصلہ محفوظ نہیں ہو سکا۔'))}
      finally{setBusy(false)}
    }}>
      <p><strong>{item.name}</strong> · {item.district} · {item.phone}</p>
      <label>{t('Review notes','جائزے کے نوٹس')}<textarea name="note" required minLength={12}/></label>
      <label className="terms"><input type="checkbox" name="reviewed" required/>{t('I reviewed the request manually.','میں نے درخواست کا دستی جائزہ لیا ہے۔')}</label>
      <div className="actions">
        <button value="approved" disabled={busy}>{t('Issue reset credential','بحالی کوڈ جاری کریں')}</button>
        <button value="rejected" className="secondary" disabled={busy}>{t('Reject request','درخواست مسترد کریں')}</button>
      </div>
    </form>)}
    <details open={showAudit || undefined} onToggle={event=>setAuditOpen(event.currentTarget.open)}>
      <summary>{t('Recent audit history','حالیہ آڈٹ ریکارڈ')}</summary>
      {audit.data?.map(item=><article key={item.id}><div><strong>{item.action}</strong><p>{item.actor} · {item.subject}</p></div><time>{stamp(item.created_at)}</time></article>)}
    </details>
  </section>
}

