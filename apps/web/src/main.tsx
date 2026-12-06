import { pakistanLocations } from './pakistanLocations'
import { maximumPasswordLength, minimumPasswordLength } from '../../../packages/shared/accounts.js'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Bell, Eye, EyeOff, Languages, LogOut } from 'lucide-react'
import type { FormEvent } from 'react'
import { Market } from './Market'
import { Settings } from './Settings'
import { compressPhoto } from './photo'
import { Administration, PasswordHelp, ProfilePanel } from './Accounts'
import { Assistant } from './Assistant'
import type { Prepared } from './Assistant'
import { Agreements } from './Agreements'
import { Feedback } from './Feedback'
import { Offers } from './Offers'
import { Inspections } from './Inspections'
import '@fontsource/noto-nastaliq-urdu/arabic-400.css'
import './styles.css'

type Language = 'en' | 'ur'
type Role = 'farmer' | 'buyer' | 'inspector' | 'admin'
type User = { id: string; name: string; role: Role; language: Language }
type Notice = { id: string; category: string; created_at: string; read_at: string | null }
type Application = { id: string; name: string; qualifications: string; experience: string; service_district: string; service_radius_km: number; has_qualification: boolean }

const titles: Record<Role, [string, string]> = {
  farmer: ['Farmer dashboard', 'کسان ڈیش بورڈ'], buyer: ['Buyer dashboard', 'خریدار ڈیش بورڈ'],
  inspector: ['Inspection officer dashboard', 'معائنہ افسر ڈیش بورڈ'], admin: ['Administration', 'انتظامیہ'],
}
const messages: Record<string, [string, string]> = {
  offer_received: ['New buyer offer', 'خریدار کی نئی پیشکش'],
  offer_countered: ['Counteroffer received', 'جوابی پیشکش موصول ہوئی'],
  offer_accepted: ['Offer accepted and stock reserved', 'پیشکش منظور اور مقدار محفوظ ہوئی'],
  offer_rejected: ['Offer rejected', 'پیشکش مسترد ہوئی'],
  offer_cancelled: ['Offer cancelled', 'پیشکش منسوخ ہوئی'],
  reservation_cancelled: ['Reservation cancelled', 'محفوظ مقدار منسوخ ہوئی'],
  reservation_expired: ['Reservation expired', 'محفوظ مقدار کی مدت ختم ہوئی'],
  inspection_offered: ['New inspection assignment', 'معائنے کی نئی ذمہ داری'],
  inspection_assigned: ['Inspection offered to an officer', 'افسر کو معائنے کی پیشکش بھیجی گئی'],
  inspection_requested: ['Inspection awaiting an officer', 'معائنہ افسر کا منتظر ہے'],
  inspection_accepted: ['Officer accepted the inspection', 'افسر نے معائنہ قبول کیا'],
  inspection_scheduled: ['Inspection visit scheduled', 'معائنے کا وقت طے ہوا'],
  inspection_on_site: ['Officer arrived', 'افسر پہنچ گیا'],
  inspection_completed: ['Officer report submitted', 'افسر کی رپورٹ جمع ہو گئی'],
  agreement_created: ['New purchase agreement', 'خریداری کا نیا معاہدہ'],
  agreement_buyer_accepted: ['Buyer accepted the agreement', 'خریدار نے معاہدہ قبول کیا'],
  agreement_active: ['Agreement is active', 'معاہدہ فعال ہے'],
  order_delivery_arranged: ['Order delivery arranged', 'آرڈر کی ترسیل طے ہو گئی'],
  order_buyer_confirmed: ['Buyer declared delivery and payment', 'خریدار نے وصولی اور ادائیگی درج کی'],
  order_completed: ['Farmer confirmed payment and completed the order', 'کسان نے ادائیگی کی تصدیق کر کے آرڈر مکمل کیا'],
  order_disputed: ['Payment dispute opened', 'ادائیگی کی شکایت درج ہوئی'],
  dispute_opened: ['New dispute', 'نئی شکایت'],
  dispute_updated: ['Dispute updated', 'شکایت اپ ڈیٹ ہوئی'],
  review_received: ['New rating received', 'نئی درجہ بندی موصول ہوئی'],
  message_received: ['New offer message', 'پیشکش کا نیا پیغام'],
  registration: ['Registration received', 'رجسٹریشن موصول ہوئی'],
  inspector_approved: ['Inspector application approved', 'معائنہ افسر کی درخواست منظور ہوئی'],
  inspector_rejected: ['Inspector application rejected', 'معائنہ افسر کی درخواست مسترد ہوئی'],
  inspector_pending: ['Your application is awaiting approval.', 'آپ کی درخواست منظوری کی منتظر ہے۔'],
  duplicate_identity: ['An account already uses this CNIC.', 'اس شناختی کارڈ سے پہلے ہی اکاؤنٹ موجود ہے۔'],
  invalid_login: ['Check your CNIC and password.', 'شناختی کارڈ اور پاس ورڈ چیک کریں۔'],
  invalid_input: ['Check the form fields and try again.', 'فارم کی تفصیلات چیک کریں اور دوبارہ کوشش کریں۔'],
  rate_limited: ['Too many attempts. Try again later.', 'بہت زیادہ کوششیں۔ کچھ دیر بعد دوبارہ کوشش کریں۔'],
  database_configuration_required: ['The database needs configuration.', 'ڈیٹابیس کی ترتیب درکار ہے۔'],
  security_configuration_required: ['The server needs security configuration.', 'سرور کی حفاظتی ترتیب درکار ہے۔'],
  invalid_photo: ['Use a clear JPEG or PNG at least 480 by 360 pixels.', 'کم از کم ۴۸۰ بائی ۳۶۰ پکسل کی واضح تصویر منتخب کریں۔'],
  qualification_required: ['Attach a qualification document photograph.', 'تعلیمی سند کی تصویر منسلک کریں۔'],
  storage_configuration_required: ['Private file storage needs configuration.', 'نجی فائل اسٹوریج کی ترتیب درکار ہے۔'],
  registration_done: ['Account created. You can now sign in.', 'اکاؤنٹ بن گیا۔ اب آپ لاگ ان کر سکتے ہیں۔'],
  account_inactive: ['Your account is inactive. Contact support.', 'آپ کا اکاؤنٹ غیر فعال ہے۔ مدد سے رابطہ کریں۔'],
}

async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch('/api' + path, data === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  if (!response.ok) {
    const failure = await response.json().catch(() => ({}))
    throw new Error(failure.error || 'server_error')
  }
  return response.status === 204 ? undefined as T : response.json()
}

async function encodePhoto(file: File | null) {
  if(!file) return undefined
  try {
    const image = await compressPhoto(file)
    const encoded = await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader()
      reader.onerror=()=>reject(reader.error)
      reader.onload=()=>resolve(String(reader.result).split(',')[1])
      reader.readAsDataURL(image)
    })
    return { type:image.type, data:encoded }
  } catch { throw new Error('invalid_photo') }
}

function App() {
  const cache = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
    window.scrollTo(0, 0)
  }, [location.pathname, location.hash])

  useEffect(() => {
    if (!menuOpen) return
    function onEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        document.getElementById('menu-toggle')?.focus()
      }
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [menuOpen])
  const session = useQuery({ queryKey: ['session'], queryFn: () => api<User>('/auth/session'), retry: false })
  const user = session.data
  const [language, setLanguage] = useState<Language>(localStorage.getItem('kk-language') === 'ur' ? 'ur' : 'en')
  const [online,setOnline]=useState(navigator.onLine)
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine)
    window.addEventListener('online',update)
    window.addEventListener('offline',update)
    return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}
  },[])
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const [feedback, setFeedback] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null)
  const [qualificationPhoto, setQualificationPhoto] = useState<File | null>(null)
  const [registeringRole, setRegisteringRole] = useState('farmer')
  const { register, handleSubmit, reset, setValue, watch, formState: { isSubmitting } } = useForm<Record<string, string>>()
  const t = (english: string, urdu: string) => language === 'ur' ? urdu : english
  const translate = (code: string) => t(...(messages[code] || ['Request failed. Try again.', 'درخواست ناکام رہی۔ دوبارہ کوشش کریں۔'] as const))

  useEffect(() => {
    if (user) setLanguage(user.language)
  }, [user])
  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr'
    localStorage.setItem('kk-language', language)
  }, [language])

  useEffect(()=>{
    if(!user||!('EventSource' in window))return
    const source=new EventSource('/api/notifications/events')
    source.addEventListener('changed',()=>{
      for(const key of ['notifications','applications','crops','offers','inspections','agreements','messages','disputes','reviews']) {
        void cache.invalidateQueries({queryKey:[key]})
      }
    })
    return ()=>source.close()
  },[user,cache])

  const notices = useQuery({ queryKey: ['notifications', user?.id], queryFn: () => api<Notice[]>('/notifications'),
    enabled: Boolean(user), refetchInterval: 8000 })
  const applications = useQuery({ queryKey: ['applications', user?.id], queryFn: () => api<Application[]>('/admin/applications'),
    enabled: user?.role === 'admin' })

  const province = watch('province')
  const district = watch('district')
  const cityChoice = watch('cityChoice')
  const districts = pakistanLocations[province] ?? {}
  const localityOptions = districts[district]
  const otherLocality = '__other__'

  function authForm(signup: boolean) {
    const fields: [string, string, string][] = [
      ['name', 'Full name', 'پورا نام'], ['phone', 'Mobile number', 'موبائل نمبر'],
    ]
    return <section className="auth-card">
      <nav className="auth-switch" aria-label={t('Account access', 'اکاؤنٹ تک رسائی')}>
        <Link to="/login" aria-current={signup ? undefined : 'page'} onClick={() => { setFeedback(''); reset() }}>
          {t('Sign in', 'لاگ ان کریں')}
        </Link>
        <Link to="/register" aria-current={signup ? 'page' : undefined} onClick={() => { setFeedback(''); reset() }}>
          {t('Register', 'رجسٹر کریں')}
        </Link>
      </nav>
      <h1>{signup ? t('Create your account', 'اکاؤنٹ بنائیں') : t('Welcome back', 'خوش آمدید')}</h1>
      {!signup && <p className="auth-intro">{t('Sign in with your CNIC and password.', 'اپنے شناختی کارڈ نمبر اور پاس ورڈ سے لاگ ان کریں۔')}</p>}
      <form className={signup ? "auth-form auth-form-register" : "auth-form"} onSubmit={handleSubmit(async values => {
        setFeedback('')
        try {
          if (signup) {
            const [profile, qualification] = await Promise.all([encodePhoto(profilePhoto), encodePhoto(registeringRole === 'inspector' ? qualificationPhoto : null)])
            const result = await api<{ status: string }>('/auth/register', {
              profilePhoto:profile,qualificationPhoto:qualification,
              ...values, local: values.cityChoice === otherLocality ? values.local : values.cityChoice, role: registeringRole, language, terms: Boolean(values.terms),
              details: registeringRole === 'inspector' ? {
                qualifications: values.qualifications, experience: values.experience,
                serviceDistrict: values.serviceDistrict, radius: Number(values.radius),
              } : undefined,
            })
            reset()
            setProfilePhoto(null)
            setQualificationPhoto(null)
            setFeedback(result.status === 'pending' ? 'inspector_pending' : 'registration_done')
            navigate('/login', { replace: true })
          } else {
            await api('/auth/login', { cnic: values.cnic, password: values.password })
            reset()
            await cache.invalidateQueries({ queryKey: ['session'] })
          }
        } catch (error) { setFeedback((error as Error).message) }
      })}>
        {signup && <label className="auth-full">{t('Account type', 'اکاؤنٹ کی قسم')}
          <select value={registeringRole} onChange={event => setRegisteringRole(event.target.value)}>
            <option value="farmer">{t('Farmer', 'کسان')}</option>
            <option value="buyer">{t('Buyer', 'خریدار')}</option>
            <option value="inspector">{t('Inspection officer', 'معائنہ افسر')}</option>
          </select>
        </label>}
        {signup && fields.map(([key, en, ur]) => <label key={key}>{t(en, ur)}<input required {...register(key)} /></label>)}
        {signup && <>
          <label>{t('Province', 'صوبہ')}
            <select required {...register('province', { onChange: () => {
              setValue('district', '')
              setValue('tehsil', '')
              setValue('cityChoice', '')
              setValue('local', '')
              setValue('serviceDistrict', '')
            } })}>
              <option value="">{t('Select province', 'صوبہ منتخب کریں')}</option>
              {Object.keys(pakistanLocations).map(name => <option key={name} value={name}>
                {name === 'Khyber Pakhtunkhwa' ? t('Khyber Pakhtunkhwa (KPK)', 'خیبر پختونخوا') :
                  name === 'Punjab' ? t(name, 'پنجاب') : name === 'Sindh' ? t(name, 'سندھ') : t(name, 'بلوچستان')}
              </option>)}
            </select>
          </label>
          <label>{t('District', 'ضلع')}
            <select required disabled={!province} {...register('district', { onChange: () => {
              setValue('tehsil', '')
              setValue('cityChoice', '')
              setValue('local', '')
            } })}>
              <option value="">{t('Select district', 'ضلع منتخب کریں')}</option>
              {Object.keys(districts).map(name => <option key={name}>{name}</option>)}
            </select>
          </label>
          <label>{t('Tehsil', 'تحصیل')}
            {localityOptions && !localityOptions.tehsils.length ? <input required {...register('tehsil')} /> :
              <select required disabled={!localityOptions} {...register('tehsil')}>
                <option value="">{t('Select tehsil', 'تحصیل منتخب کریں')}</option>
                {localityOptions?.tehsils.map(name => <option key={name}>{name}</option>)}
              </select>}
          </label>
          <label>{t('City or town', 'شہر یا قصبہ')}
            <select required disabled={!localityOptions} {...register('cityChoice')}>
              <option value="">{t('Select city or town', 'شہر یا قصبہ منتخب کریں')}</option>
              {localityOptions?.cities.map(name => <option key={name}>{name}</option>)}
              <option value={otherLocality}>{t('Other city, town or village', 'دوسرا شہر، قصبہ یا گاؤں')}</option>
            </select>
          </label>
          {cityChoice === otherLocality && <label className="auth-full">{t('Locality name', 'علاقے کا نام')}<input required {...register('local')} /></label>}
          <label className="auth-full">{t('Complete address', 'مکمل پتہ')}<input required {...register('address')} /></label>
        </>}
        <label className="auth-full">{t('CNIC number', 'شناختی کارڈ نمبر')}<input required dir="ltr" inputMode="numeric" placeholder="00000-0000000-0" {...register('cnic')} /></label>
        <label>{signup ? t('Password (at least 9 characters)', 'پاس ورڈ (کم از کم ۹ حروف)') : t('Password', 'پاس ورڈ')}
          <span className="password">
            <input required dir="ltr" type={showPassword ? 'text' : 'password'}
              minLength={signup ? minimumPasswordLength : undefined} maxLength={maximumPasswordLength} autoComplete={signup ? 'new-password' : 'current-password'} {...register('password')} />
            <button type="button" className="secondary" onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? t('Hide password', 'پاس ورڈ چھپائیں') : t('Show password', 'پاس ورڈ دکھائیں')}>
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
        {signup && <label>{t('Confirm password', 'پاس ورڈ کی تصدیق')}
          <input required type={showPassword ? 'text' : 'password'} minLength={minimumPasswordLength} maxLength={maximumPasswordLength} autoComplete="new-password" {...register('confirm')} />
        </label>}
        {signup && registeringRole === 'inspector' && ([
          ['qualifications', 'Qualifications', 'تعلیمی قابلیت'], ['experience', 'Inspection experience', 'معائنہ کا تجربہ'],
          ['radius', 'Service radius (km)', 'خدمت کا دائرہ (کلومیٹر)'],
        ].map(([key, en, ur]) => <label key={key}>{t(en, ur)}<input required type={key === 'radius' ? 'number' : 'text'} {...register(key)} /></label>))}
        {signup && registeringRole === 'inspector' && <label>{t('Service district', 'خدمت کا ضلع')}
          <select required disabled={!province} {...register('serviceDistrict')}>
            <option value="">{t('Select service district', 'خدمت کا ضلع منتخب کریں')}</option>
            {Object.keys(districts).map(name => <option key={name}>{name}</option>)}
          </select>
        </label>}
        {signup && <label className="auth-full">{t('Profile photograph', 'پروفائل کی تصویر')}
          <input type="file" accept="image/jpeg,image/png" onChange={event=>setProfilePhoto(event.target.files?.[0]??null)}/>
        </label>}
        {signup && registeringRole === 'inspector' && <label className="auth-full">{t('Photograph of qualification document', 'تعلیمی سند کی تصویر')}
          <input type="file" required accept="image/jpeg,image/png" onChange={event=>setQualificationPhoto(event.target.files?.[0]??null)}/>
        </label>}
        {signup && <label className="terms auth-full"><input type="checkbox" required {...register('terms')} />
          {t('I agree to provide accurate registration details and use the marketplace responsibly.',
            'میں درست معلومات فراہم کرنے اور بازار کو ذمہ داری سے استعمال کرنے پر متفق ہوں۔')}</label>}
        {feedback && <p role="status" className="auth-full">{translate(feedback)}</p>}
        <button className="auth-full auth-submit" disabled={isSubmitting}>{signup ? t('Register', 'رجسٹر کریں') : t('Sign in', 'لاگ ان کریں')}</button>
      </form>
      {!signup && <PasswordHelp t={t} />}
    </section>
  }

  async function decide(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
    const form = new FormData(event.currentTarget)
    try {
      await api('/admin/applications/' + id, { decision: button.value, reason: form.get('reason') })
      setFeedback('')
      await cache.invalidateQueries({ queryKey: ['applications', user?.id] })
    } catch (error) { setFeedback((error as Error).message) }
  }

  const requested = location.hash.slice(1)
  const rolePages: Record<Role, string[]> = {
    farmer: ['crops', 'offers', 'agreements', 'inspections'],
    buyer: ['crops', 'offers', 'agreements'],
    inspector: ['inspections'],
    admin: ['crops', 'agreements', 'inspections', 'approvals', 'administration', 'settings'],
  }
  const available = ['notifications', 'feedback', 'profile', ...(user ? rolePages[user.role] : [])]
  const page = available.includes(requested) ? requested : 'home'
  const title = user ? t(...titles[user.role]) : 'KissanKonnect'
  const primary = user?.role === 'inspector' ? 'inspections' : user?.role === 'admin' ? 'feedback' : 'crops'
  const primaryLabel = user?.role === 'inspector' ? t('Open assignments', 'معائنے کھولیں') :
    user?.role === 'admin' ? t('Review disputes', 'شکایات دیکھیں') :
      user?.role === 'buyer' ? t('Browse grain', 'اناج دیکھیں') : t('Sell my crop', 'فصل فروخت کریں')
  const brand = <><span className="logo-icon" aria-hidden="true">🌿</span><strong>Kissan<span>Konnect</span></strong></>
  const voiceButton = 'speechSynthesis' in window && <button type="button" className="hero-action" onClick={() => {
    const utterance = new SpeechSynthesisUtterance(t('Use the workspace menu to access your dashboard and account.', 'اپنے ڈیش بورڈ اور اکاؤنٹ تک رسائی کے لیے مینیو استعمال کریں۔'))
    utterance.lang = language === 'ur' ? 'ur-PK' : 'en-PK'
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  }}>{t('Play voice guidance', 'صوتی رہنمائی سنیں')}</button>

  return <div className={user ? 'workspace-shell' + (menuOpen ? ' mobile-open' : '') : 'auth-root'}>
    {user && <>
      {menuOpen && <button type="button" className="mobile-scrim" aria-label={t('Close menu', 'مینیو بند کریں')} onClick={() => setMenuOpen(false)} />}
      <aside className="sidebar" id="dashboard-menu">
        <Link to={'/' + user.role} className="workspace-brand" onClick={() => setMenuOpen(false)}>{brand}</Link>
        <p className="nav-heading">{t('Connected workspace', 'مشترکہ ورک اسپیس')}</p>
        <nav aria-label={t('Dashboard menu', 'ڈیش بورڈ مینیو')}>
              <Link to="#home" aria-current={page === 'home' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Dashboard', 'ڈیش بورڈ')}</Link>
              <Link to="#notifications" aria-current={page === 'notifications' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Notifications', 'اطلاعات')}</Link>
              {(user.role === 'farmer' || user.role === 'buyer') && <>
                <Link to="#crops" aria-current={page === 'crops' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{user.role === 'farmer' ? t('Sell crops', 'فصل فروخت کریں') : t('Marketplace', 'اناج منڈی')}</Link>
                <Link to="#offers" aria-current={page === 'offers' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Offers and messages', 'پیشکشیں اور پیغامات')}</Link>
              </>}
              {user.role !== 'inspector' && <Link to="#agreements" aria-current={page === 'agreements' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Agreements and orders', 'معاہدے اور آرڈرز')}</Link>}
              {user.role !== 'buyer' && <Link to="#inspections" aria-current={page === 'inspections' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Inspections', 'معائنے')}</Link>}
              <Link to="#feedback" aria-current={page === 'feedback' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Disputes and feedback', 'شکایات اور رائے')}</Link>
              {user.role === 'admin' && <>
                <Link to="#approvals" aria-current={page === 'approvals' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Inspector approvals', 'افسران کی منظوری')}</Link>
                <Link to="#crops" aria-current={page === 'crops' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Grain listings', 'اناج کی فہرستیں')}</Link>
                <Link to="#administration" aria-current={page === 'administration' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Administration', 'انتظامیہ')}</Link>
                <Link to="#settings" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Settings and health', 'ترتیبات اور نظام کی حالت')}</Link>
              </>}
              <Link to="#profile" aria-current={page === 'profile' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{t('Account and profile', 'اکاؤنٹ اور پروفائل')}</Link>
            </nav>
        {voiceButton && <div className="voice-help"><strong>{t('Need a little help?', 'مدد چاہیے؟')}</strong>{voiceButton}</div>}
        <Link className="sidebar-account" to="#profile" onClick={() => setMenuOpen(false)}>
          <span className="account-avatar" aria-hidden="true">{user.name.slice(0, 1)}</span>
          <span><strong>{user.name}</strong><small>{title}</small></span>
        </Link>
      </aside>
    </>}
    <header className="topbar">
      <div className="topbar-title">
        {user && <button type="button" id="menu-toggle" className="secondary menu-toggle" aria-label={t('Open menu', 'مینیو کھولیں')} aria-expanded={menuOpen} aria-controls="dashboard-menu" onClick={() => setMenuOpen(!menuOpen)}>☰</button>}
        {user ? <div><h2>{title}</h2><p>{user.name}</p></div> : <Link className="workspace-brand" to="/">{brand}</Link>}
      </div>
      <div className="actions">
        <button className="secondary" onClick={async () => {
          const next = language === 'ur' ? 'en' : 'ur'
          try {
            if (user) {
              await api('/auth/language', { language: next })
              cache.setQueryData(['session'], { ...user, language: next })
            }
            setLanguage(next)
          } catch (error) { setFeedback((error as Error).message) }
        }}><Languages size={17} /> {t('اردو', 'English')}</button>
        {user && (user.role === 'farmer' || user.role === 'buyer') && <Assistant key={user.id} farmer={user.role === 'farmer'} language={language} t={t} prepare={draft => { setPrepared(draft); navigate('#crops') }} />}
        {user && <button className="secondary" onClick={async () => {
          try {
            await api('/auth/logout', {})
            cache.setQueryData(['session'], null)
            cache.removeQueries({ queryKey: ['notifications'] })
            cache.removeQueries({ queryKey: ['applications'] })
            cache.removeQueries({ queryKey: ['crops'] })
            cache.removeQueries({ queryKey: ['offers'] })
            cache.removeQueries({ queryKey: ['inspections'] })
            cache.removeQueries({ queryKey: ['report'] })
            cache.removeQueries({ queryKey: ['evidence'] })
            cache.removeQueries({ queryKey: ['agreements'] })
            cache.removeQueries({ queryKey: ['disputes'] })
            cache.removeQueries({ queryKey: ['dispute-evidence'] })
            cache.removeQueries({ queryKey: ['reviews'] })
            cache.removeQueries({ queryKey: ['messages'] })
            cache.removeQueries({ queryKey: ['profile'] })
            cache.removeQueries({ queryKey: ['accounts'] })
            cache.removeQueries({ queryKey: ['recovery'] })
            cache.removeQueries({ queryKey: ['audit'] })
            setPrepared(null)
          } catch (error) { setFeedback((error as Error).message) }
        }}><LogOut size={17} /> {t('Sign out', 'لاگ آؤٹ')}</button>}
      </div>
    </header>
    <main className={user ? "workspace-page" : "auth-page"}>
      {!online && <p role="status" className="network-banner">{t('You are offline. Reconnect before submitting changes.', 'آپ آف لائن ہیں۔ تبدیلیاں جمع کرنے سے پہلے دوبارہ منسلک ہوں۔')}</p>}
      {session.isPending ? <p role="status">{t('Loading…', 'لوڈ ہو رہا ہے…')}</p> : user ?
        <Routes><Route path="/:role" element={location.pathname !== '/' + user.role ? <Navigate to={'/' + user.role} replace /> : <>
          <div hidden={page !== 'home'}>
            <section className={`banner banner-${user.role}`}>
              {user.role === 'farmer' ? <img className="farmer-banner" src="/art/farmerbanner.webp" alt={title} /> : <>
                <p className="hero-eyebrow">{title}</p>
                <h1>{user.role === 'buyer' ? t('Discover trusted grain listings.', 'قابل اعتماد اناج تلاش کریں۔') :
                  user.role === 'inspector' ? t('Inspect crops with confidence.', 'اعتماد کے ساتھ فصل کا معائنہ کریں۔') :
                    t('Transparent inspection oversight.', 'معائنوں کی شفاف نگرانی۔')}</h1>
              </>}
              <div className="hero-actions">
                <Link className="hero-action" to={'#' + primary}>{primaryLabel} →</Link>
                {user.role === 'farmer' && voiceButton}
              </div>
            </section>
            <div className="dashboard-shortcuts">
              <Link to={'#' + primary}><span aria-hidden="true">🌾</span>{primaryLabel}</Link>
              <Link to="#notifications"><span aria-hidden="true">🔔</span><strong>{notices.data?.filter(note => !note.read_at).length ?? '—'}</strong>{t('Unread notifications', 'نئی اطلاعات')}</Link>
              {user.role === 'admin' ? <Link to="#crops"><span aria-hidden="true">🌾</span>{t('Grain listings', 'اناج کی فہرستیں')}</Link> : <Link to={user.role === 'inspector' ? '#feedback' : '#offers'}><span aria-hidden="true">💬</span>{user.role === 'inspector' ? t('Feedback', 'رائے') : t('Offers and messages', 'پیشکشیں اور پیغامات')}</Link>}
              <Link to={user.role === 'admin' ? '#approvals' : '#profile'}><span aria-hidden="true">👤</span>{user.role === 'admin' ? t('Inspector approvals', 'افسران کی منظوری') : t('Account and profile', 'اکاؤنٹ اور پروفائل')}</Link>
            </div>
          </div>
          {feedback && <p role="status">{translate(feedback)}</p>}

          <section className="panel" id="notifications" hidden={page !== 'home' && page !== 'notifications'}>
            <h2><Bell size={20} /> {t('Notifications', 'اطلاعات')}</h2>
            {!notices.data?.length && <p>{t('No notifications yet.', 'ابھی کوئی اطلاع نہیں۔')}</p>}
            {notices.data?.map(note => <article key={note.id}>
              <strong>{translate(note.category)}</strong>
              <time>{Intl.DateTimeFormat(language === 'ur' ? 'ur-PK' : 'en-PK',
                { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' }).format(new Date(note.created_at))}</time>
            </article>)}
            {notices.data?.some(note => !note.read_at) && <button onClick={async () => {
              try {
                await api('/notifications/read', {})
                await notices.refetch()
              } catch (error) { setFeedback((error as Error).message) }
            }}>{t('Mark all as read', 'سب کو پڑھا ہوا نشان لگائیں')}</button>}
          </section>
          {user.role !== 'inspector' && <div className="dashboard-view" hidden={page !== 'crops'}><Market key={user.id} farmer={user.role === 'farmer'} admin={user.role === 'admin'} userId={user.id} t={t} prepared={prepared} /></div>}
          {(user.role === 'farmer' || user.role === 'buyer') && <div className="dashboard-view" hidden={page !== 'offers'}><Offers key={user.id} userId={user.id} t={t} locale={language === 'ur' ? 'ur-PK' : 'en-PK'} /></div>}
          {user.role !== 'inspector' && <div className="dashboard-view" hidden={page !== 'agreements'}><Agreements key={user.id} userId={user.id} t={t} /></div>}
          <div className="dashboard-view" hidden={page !== 'feedback'}><Feedback key={user.id} userId={user.id} t={t} admin={user.role === 'admin'} /></div>
          {user.role !== 'buyer' && <div className="dashboard-view" hidden={page !== 'inspections'}><Inspections key={user.id} userId={user.id} role={user.role} t={t} locale={language === 'ur' ? 'ur-PK' : 'en-PK'} /></div>}
          {user.role === 'admin' && <section className="panel" id="approvals" hidden={page !== 'approvals'}>
            <h2>{t('Inspector applications', 'معائنہ افسر کی درخواستیں')}</h2>
            {!applications.data?.length && <p>{t('No pending applications.', 'کوئی زیر التوا درخواست نہیں۔')}</p>}
            {applications.data?.map(item => <form key={item.id} onSubmit={event => void decide(event, item.id)}>
              <h3>{item.name}</h3>
              <p>{item.qualifications} · {item.experience}</p>
              <p>{item.service_district} · {item.service_radius_km} km</p>
              {item.has_qualification && <a className="document-link" href={'/api/admin/applications/' + item.id + '/qualification'}
                target="_blank" rel="noreferrer">{t('Review qualification document', 'تعلیمی سند دیکھیں')}</a>}
              <label>{t('Rejection reason', 'مسترد کرنے کی وجہ')}<input name="reason" /></label>
              <div className="actions"><button value="approved">{t('Approve', 'منظور کریں')}</button>
                <button value="rejected" className="secondary">{t('Reject', 'مسترد کریں')}</button></div>
            </form>)}
          </section>}
          {user.role === 'admin' && <div className="dashboard-view" hidden={page !== 'administration'}><Administration userId={user.id} t={t} locale={language === 'ur' ? 'ur-PK' : 'en-PK'} /></div>}
          {user.role === 'admin' && <div className="dashboard-view" hidden={page !== 'settings'}><Settings t={t} /></div>}
          <div className="dashboard-view" hidden={page !== 'profile'}><ProfilePanel userId={user.id} t={t} /></div>

        </>} /><Route path="*" element={<Navigate to={'/' + user.role} replace />} /></Routes>
        : <div className="auth-layout">
          <div className="auth-photo">
            <img src="/art/auth-wheat.jpg" alt="" fetchPriority="high" />
            <div className="auth-photo-caption">
              <p>{t('Pakistan’s grain marketplace', 'پاکستان کی اناج منڈی')}</p>
              <span>{t('For farmers, buyers and inspection officers', 'کسانوں، خریداروں اور معائنہ افسران کے لیے')}</span>
            </div>
          </div>
          <Routes>
          <Route path="/register" element={authForm(true)} />
          <Route path="/login" element={authForm(false)} />
          <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </div>}
    </main>
  </div>
}

const client = new QueryClient()
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider>,
)

