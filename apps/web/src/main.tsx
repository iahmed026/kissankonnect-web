import { Dashboard, workspaceMenu } from './Dashboard'
import { BrandLogo } from './BrandLogo'
import type { Overview, Role } from './Dashboard'
import { pakistanLocations } from './pakistanLocations'
import { maximumPasswordLength, minimumPasswordLength } from '../../../packages/shared/accounts.js'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Bell, Eye, EyeOff, Languages, LogOut, Menu, X, Wheat, Store, ClipboardCheck } from 'lucide-react'
import type { FormEvent } from 'react'
import { Market } from './Market'
import { AgreementVerification } from './AgreementFulfillment'
import { Landing } from './Landing'
import { Settings } from './Settings'
import { compressPhoto } from './photo'
import { Administration, PasswordHelp, ProfilePanel } from './Accounts'
import { Assistant } from './Assistant'
import type { VoiceNavigation } from '../../../packages/shared/farmer-assistant'
import type { Prepared } from './Assistant'
import { Agreements } from './Agreements'
import { Feedback } from './Feedback'
import { Offers } from './Offers'
import { Inspections } from './Inspections'
import '@fontsource/noto-nastaliq-urdu/arabic-400.css'
import './styles.css'

type Language = 'en' | 'ur'
type User = { id: string; name: string; role: Role; language: Language }
type Notice = { id: string; category: string; created_at: string; read_at: string | null; body?: string; href?: string }
type Application = { id: string; name: string; qualifications: string; experience: string; service_district: string; service_radius_km: number; has_qualification: boolean }

const titles: Record<Role, [string, string]> = {
  farmer: ['Farmer Workspace', 'کسان ڈیش بورڈ'], buyer: ['Buyer Workspace', 'خریدار ڈیش بورڈ'],
  inspector: ['Inspection Officer Workspace', 'معائنہ افسر ڈیش بورڈ'], admin: ['Admin Review Workspace', 'انتظامیہ'],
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
  inspection_payment_approved: ['Inspection payment approved', 'معائنے کی ادائیگی منظور ہو گئی'],
  inspection_payment_rejected: ['Inspection payment proof rejected', 'معائنے کی ادائیگی کا ثبوت مسترد ہو گیا'],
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
  const signOutDialog = useRef<HTMLDialogElement>(null)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
    window.scrollTo(0, 0)
  }, [location.pathname, location.hash])

  useEffect(() => {
    if (!menuOpen) return
    document.getElementById('menu-close')?.focus()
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
  const [listingDraft,setListingDraft]=useState<Prepared>({})
  const [voiceListingRequest,setVoiceListingRequest]=useState(0)
  const [voiceListing,setVoiceListing]=useState(false)
  const [voiceTarget,setVoiceTarget]=useState<VoiceNavigation|null>(null)
  const [feedback, setFeedback] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [qualificationPhoto, setQualificationPhoto] = useState<File | null>(null)
  const [registrationStep, setRegistrationStep] = useState(0)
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
    const steps = [t('Account', 'اکاؤنٹ'), t('Location', 'مقام'), t('Security', 'سیکیورٹی')]
    function moveToStep(step: number) {
      setRegistrationStep(step)
      setFeedback('')
      window.requestAnimationFrame(() => document.getElementById('registration-step')?.focus())
    }
    function switchForm() {
      setFeedback('')
      setRegistrationStep(0)
      setShowPassword(false)
      setQualificationPhoto(null)
      reset()
    }
    return <section className="auth-card">
      <nav className="auth-switch" aria-label={t('Account access', 'اکاؤنٹ تک رسائی')}>
        <Link to="/login" aria-current={signup ? undefined : 'page'} onClick={switchForm}>
          {t('Sign in', 'لاگ ان کریں')}
        </Link>
        <Link to="/register" aria-current={signup ? 'page' : undefined} onClick={() => { setFeedback(''); reset() }}>
          {t('Register', 'رجسٹر کریں')}
        </Link>
      </nav>
      <h1>{signup ? t('Create your account', 'اکاؤنٹ بنائیں') : t('Welcome back', 'خوش آمدید')}</h1>
      {signup && <ol className="auth-steps" aria-label={t('Registration progress', 'رجسٹریشن کی پیش رفت')}>
        {steps.map((label, index) => <li key={label} aria-current={index === registrationStep ? 'step' : undefined}
          data-complete={index < registrationStep}>
          <span aria-hidden="true">{index < registrationStep ? '✓' : index + 1}</span>{label}
        </li>)}
      </ol>}
      {!signup && <p className="auth-intro">{t('Sign in with your CNIC and password.', 'اپنے شناختی کارڈ نمبر اور پاس ورڈ سے لاگ ان کریں۔')}</p>}
      <form className={signup ? "auth-form auth-form-register" : "auth-form"} onSubmit={event => {
        if (signup && registrationStep < steps.length - 1) {
          event.preventDefault()
          moveToStep(registrationStep + 1)
          return
        }
        void handleSubmit(async values => {
        setFeedback('')
        try {
          if (signup) {
            const qualification = await encodePhoto(registeringRole === 'inspector' ? qualificationPhoto : null)
            const result = await api<{ status: string }>('/auth/register', {
              qualificationPhoto: qualification,
              ...values, local: values.cityChoice === otherLocality ? values.local : values.cityChoice, role: registeringRole, language, terms: Boolean(values.terms),
              details: registeringRole === 'inspector' ? {
                qualifications: values.qualifications, experience: values.experience,
                serviceDistrict: values.serviceDistrict, radius: Number(values.radius),
              } : undefined,
            })
            reset()
            setRegistrationStep(0)
            setQualificationPhoto(null)
            setFeedback(result.status === 'pending' ? 'inspector_pending' : 'registration_done')
            navigate('/login', { replace: true })
          } else {
            await api('/auth/login', { cnic: values.cnic, password: values.password })
            reset()
            await cache.invalidateQueries({ queryKey: ['session'] })
          }
        } catch (error) { setFeedback((error as Error).message) }
        })(event)
      }}>
        {signup && <fieldset className="auth-step-fields" hidden={signup && registrationStep !== 0} disabled={signup && registrationStep !== 0}>
          <legend id={signup && registrationStep === 0 ? 'registration-step' : undefined} tabIndex={-1} className="sr-only">{steps[0]}</legend>
          {signup && <fieldset className="auth-full auth-roles">
            <legend>{t('Account type', 'اکاؤنٹ کی قسم')}</legend>
            <div className="auth-role-options">
              {([
                ['farmer', 'Farmer', 'کسان', Wheat],
                ['buyer', 'Buyer', 'خریدار', Store],
                ['inspector', 'Inspection officer', 'معائنہ افسر', ClipboardCheck],
              ] as const).map(([role, label, urdu, Icon]) => <label key={role}>
                <input type="radio" name="account-role" value={role} checked={registeringRole === role}
                  onChange={() => setRegisteringRole(role)} />
                <Icon size={21} aria-hidden="true" />
                <span>{t(label, urdu)}</span>
              </label>)}
            </div>
          </fieldset>}
        {signup && fields.map(([key, en, ur]) => <label key={key}>{t(en, ur)}<input required {...register(key)} /></label>)}
        {signup && registeringRole === 'inspector' && ([
          ['qualifications', 'Qualifications', 'تعلیمی قابلیت'], ['experience', 'Inspection experience', 'معائنہ کا تجربہ'],
          ['radius', 'Service radius (km)', 'خدمت کا دائرہ (کلومیٹر)'],
        ].map(([key, en, ur]) => <label key={key}>{t(en, ur)}<input required type={key === 'radius' ? 'number' : 'text'} {...register(key)} /></label>))}
        {signup && registeringRole === 'inspector' && <label className="auth-full">{t('Photograph of qualification document', 'تعلیمی سند کی تصویر')}
          <input type="file" required accept="image/jpeg,image/png" onChange={event=>setQualificationPhoto(event.target.files?.[0]??null)}/>
        </label>}
        </fieldset>}
        {signup && <fieldset className="auth-step-fields" hidden={signup && registrationStep !== 1} disabled={signup && registrationStep !== 1}>
          <legend id={signup && registrationStep === 1 ? 'registration-step' : undefined} tabIndex={-1} className="sr-only">{steps[1]}</legend>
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
        {signup && registeringRole === 'inspector' && <label>{t('Service district', 'خدمت کا ضلع')}
          <select required disabled={!province} {...register('serviceDistrict')}>
            <option value="">{t('Select service district', 'خدمت کا ضلع منتخب کریں')}</option>
            {Object.keys(districts).map(name => <option key={name}>{name}</option>)}
          </select>
        </label>}
        </fieldset>}
        <fieldset className="auth-step-fields" hidden={signup && registrationStep !== 2} disabled={signup && registrationStep !== 2}>
          <legend id={signup && registrationStep === 2 ? 'registration-step' : undefined} tabIndex={-1} className="sr-only">{steps[2]}</legend>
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
        {signup && <label className="terms auth-full"><input type="checkbox" required {...register('terms')} />
          {t('I agree to provide accurate registration details and use the marketplace responsibly.',
            'میں درست معلومات فراہم کرنے اور بازار کو ذمہ داری سے استعمال کرنے پر متفق ہوں۔')}</label>}
        </fieldset>
        {feedback && <p role="status" className="auth-full">{translate(feedback)}</p>}
        <div className="auth-step-actions auth-full">
          {signup && registrationStep > 0 && <button type="button" className="secondary" disabled={isSubmitting}
            onClick={() => moveToStep(registrationStep - 1)}>{t('Back', 'واپس')}</button>}
          <button className="auth-submit" disabled={isSubmitting}>
            {signup ? registrationStep < steps.length - 1 ? t('Continue', 'جاری رکھیں') : t('Create account', 'اکاؤنٹ بنائیں') : t('Sign in', 'لاگ ان کریں')}
          </button>
        </div>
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
  const menu = user ? workspaceMenu[user.role] : []
  const activeItem = menu.find(([id]) => id === requested)
  const page = activeItem ? activeItem[4] ?? activeItem[0] : requested === 'profile' ? 'profile' : 'home'
  const activePage = activeItem?.[0] ?? page
  const title = user ? t(...titles[user.role]) : 'KissanKonnect'
  const [assistantOpen, setAssistantOpen] = useState(false)
  const canUseAssistant = user?.role === 'farmer' || user?.role === 'buyer'
  const overview = useQuery({
    queryKey: ['dashboard', user?.id],
    queryFn: () => api<Overview>('/dashboard'),
    enabled: Boolean(user && page === 'home'),
    refetchInterval: 8000,
  })
  const unread = notices.data?.filter(note => !note.read_at).length ?? 0
  const formatTime = new Intl.DateTimeFormat(language === 'ur' ? 'ur-PK' : 'en-PK',
    { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' })
  const recentMessages = notices.data?.length ? notices.data.slice(0, 3).map(note =>
    <article key={note.id} className="dashboard-row">
      <div><strong>{note.body ?? translate(note.category)}</strong><small>{formatTime.format(new Date(note.created_at))}</small></div>
      {note.href && <Link className="dashboard-row-link" to={note.href}>{t('View agreement','معاہدہ دیکھیں')}</Link>}
    </article>) : <p>{t('No messages yet. Updates from other dashboards will appear here.', 'ابھی کوئی پیغام نہیں۔ دوسرے ڈیش بورڈز کی اطلاعات یہاں ظاہر ہوں گی۔')}</p>
  async function changeLanguage(next: Language) {
    try {
      if (user) {
        await api('/auth/language', { language: next })
        cache.setQueryData(['session'], { ...user, language: next })
      }
      setLanguage(next)
    } catch (error) { setFeedback((error as Error).message) }
  }
  async function signOut() {
    signOutDialog.current?.close()
    setSigningOut(true)
    try {
      await api('/auth/logout', {})
      cache.setQueryData(['session'], null)
      cache.removeQueries({ queryKey: ['dashboard'] })
      cache.removeQueries({ queryKey: ['notifications'] })
      cache.removeQueries({ queryKey: ['applications'] })
      cache.removeQueries({ queryKey: ['crops'] })
      cache.removeQueries({ queryKey: ['offers'] })
      cache.removeQueries({ queryKey: ['inspections'] })
      cache.removeQueries({ queryKey: ['report'] })
      cache.removeQueries({ queryKey: ['evidence'] })
      cache.removeQueries({ queryKey: ['agreements'] })
      cache.removeQueries({ queryKey: ['assistant-history'] })
      cache.removeQueries({ queryKey: ['disputes'] })
      cache.removeQueries({ queryKey: ['dispute-evidence'] })
      cache.removeQueries({ queryKey: ['reviews'] })
      cache.removeQueries({ queryKey: ['messages'] })
      cache.removeQueries({ queryKey: ['profile'] })
      cache.removeQueries({ queryKey: ['accounts'] })
      cache.removeQueries({ queryKey: ['recovery'] })
      cache.removeQueries({ queryKey: ['audit'] })
      setAssistantOpen(false)
      setPrepared(null)
      setListingDraft({})
      setVoiceListingRequest(0)
      setVoiceTarget(null)
    } catch (error) { setFeedback((error as Error).message) }
    finally { setSigningOut(false) }
    setMenuOpen(false)
  }
  const brand = <BrandLogo />
  function openVoice(listing=false) {
    setAssistantOpen(true)
    setMenuOpen(false)
    setVoiceListing(listing)
    setVoiceListingRequest(request=>request+1)
  }
  const voiceButton = 'speechSynthesis' in window && <button type="button" className="hero-action" onClick={() => {
    if (canUseAssistant) { setAssistantOpen(true); setMenuOpen(false); return }
    const utterance = new SpeechSynthesisUtterance(t('Use the workspace menu to access your dashboard and account.', 'اپنے ڈیش بورڈ اور اکاؤنٹ تک رسائی کے لیے مینیو استعمال کریں۔'))
    utterance.lang = language === 'ur' ? 'ur-PK' : 'en-PK'
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  }}>{t('Voice Help', 'صوتی مدد')}</button>

  const verification = location.pathname.match(/^\/verify-agreement\/([\da-f-]+)\/?$/i)
  if (verification) return <main>
    <button type="button" className="secondary" onClick={()=>setLanguage(language==='ur'?'en':'ur')}>{t('اردو','English')}</button>
    <AgreementVerification token={verification[1]} t={t}/>
  </main>
  if (!user && !session.isPending && location.pathname === '/') {
    return <Landing t={t} toggleLanguage={() => void changeLanguage(language === 'ur' ? 'en' : 'ur')} />
  }

  return <div className={user ? 'workspace-shell' + (menuOpen ? ' mobile-open' : '') : 'auth-root'}>
    {user && <>
      {menuOpen && <button type="button" className="mobile-scrim" aria-label={t('Close menu', 'مینیو بند کریں')} onClick={() => setMenuOpen(false)} />}
      <aside className="sidebar" id="dashboard-menu">
        <div className="sidebar-heading">
          <Link to={'/' + user.role} className="workspace-brand" onClick={() => setMenuOpen(false)}>{brand}</Link>
          <button type="button" id="menu-close" className="secondary sidebar-close" aria-label={t('Close navigation', 'مینیو بند کریں')} onClick={() => {
            setMenuOpen(false)
            document.getElementById('menu-toggle')?.focus()
          }}><X size={18} aria-hidden="true" /></button>
        </div>
        <p className="nav-heading">{t('Connected workspace', 'مشترکہ ورک اسپیس')}</p>
        <nav aria-label={t('Dashboard menu', 'ڈیش بورڈ مینیو')}>
          {([['home', '▦', 'Dashboard', 'ڈیش بورڈ'], ...menu]).map(([id, icon, label, urdu]) =>
            <Link key={id} to={'#' + id} aria-current={activePage === id ? 'page' : undefined} onClick={() => {setMenuOpen(false);setVoiceTarget(null)}}>
              <span className="nav-icon" aria-hidden="true">{icon}</span>
              <span>{t(label, urdu)}</span>
              {id === 'notifications' && unread > 0 && <span className="nav-count">{unread}</span>}
            </Link>)}
        </nav>
        {(canUseAssistant || voiceButton) && <div className="voice-help">
          <strong>🎙 {canUseAssistant ? t('AI Voice Helper', 'اے آئی صوتی معاون') : t('Voice Help', 'صوتی مدد')}</strong>
          <p>{t('Get guidance in Urdu and English.', 'اردو اور انگریزی میں رہنمائی حاصل کریں۔')}</p>
          {canUseAssistant ? <button type="button" className="hero-action" onClick={() => { setAssistantOpen(true); setMenuOpen(false) }}>
            <img className="assistant-avatar" src="/art/assistant-robot.webp" alt="" width={32} height={32} />
            {t('Open voice assistant', 'صوتی معاون کھولیں')}
          </button> : voiceButton}
        </div>}
        <Link className="sidebar-account" to="#profile" onClick={() => setMenuOpen(false)}>
          <span className="account-avatar" aria-hidden="true">{user.name.slice(0, 1)}</span>
          <span><strong>{user.name}</strong><small>{title}</small></span>
        </Link>
        <button type="button" className="secondary sidebar-signout" disabled={signingOut} onClick={() => signOutDialog.current?.showModal()}>
          <LogOut size={17} /> {t('Sign out', 'لاگ آؤٹ')}
        </button>
      </aside>
    </>}
    <header className="topbar">
      <div className="topbar-title">
        {user && <button type="button" id="menu-toggle" className="secondary menu-toggle" aria-label={t('Open menu', 'مینیو کھولیں')} aria-expanded={menuOpen} aria-controls="dashboard-menu" onClick={() => setMenuOpen(!menuOpen)}><Menu size={20} aria-hidden="true" /></button>}
        {user ? <div>
          {user.role !== 'inspector' && <Link className="workspace-mobile-brand" to={'/' + user.role}>{brand}</Link>}
          <h2>{title}</h2><p className="workspace-subtitle">{t('Farmer · Buyer · Inspection Officer · Admin', 'کسان · خریدار · معائنہ افسر · منتظم')}</p><p className="workspace-mobile-name">{user.name}</p>
        </div> : <Link className="workspace-brand" to="/">{brand}</Link>}
      </div>
      <div className="actions">
        {user && (user.role === 'farmer' || user.role === 'buyer') && <Assistant key={user.id} userId={user.id} farmer={user.role === 'farmer'}
          page={activePage} previousAction={voiceTarget} visible={assistantOpen} setVisible={setAssistantOpen} draft={listingDraft} voiceRequest={voiceListingRequest} voiceListing={voiceListing}
          navigateVoice={target=>{setVoiceTarget(target);navigate('#'+target.screen)}}
          prepare={draft => { setPrepared(draft); navigate('#crops') }} />}
        {user && <>
          <Link to="#profile" className="workspace-control">{user.name}</Link>
          <Link to="#notifications" className="mobile-notifications" aria-label={t('Notifications', 'اطلاعات') + (unread ? ' (' + unread + ')' : '')}>
            <Bell size={18} aria-hidden="true" />
            {unread > 0 && <span aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
          </Link>
        </>}
        {user ?
          <select aria-label={t('Language', 'زبان')} value={language} onChange={event => void changeLanguage(event.target.value as Language)}>
            <option value="en">English</option>
            <option value="ur">اردو</option>
          </select> :
          <button className="secondary" onClick={() => void changeLanguage(language === 'ur' ? 'en' : 'ur')}>
            <Languages size={17} /> {t('اردو', 'English')}
          </button>}
        {user && <button type="button" className="secondary workspace-signout" disabled={signingOut} onClick={() => signOutDialog.current?.showModal()}>
          <LogOut size={17} /> {t('Sign out', 'لاگ آؤٹ')}
        </button>}
      </div>
    </header>
    {user && <div className="workspace-strip">
      <span className="workspace-strip-brand">{user.role !== 'inspector' && <BrandLogo />}{t('Marketplace', 'منڈی')}</span>
      <Link to="#notifications">{t('Notifications', 'اطلاعات')}{unread > 0 ? ' (' + unread + ')' : ''}</Link>
      <Link to="#profile">{t('My account', 'میرا اکاؤنٹ')}</Link>
    </div>}
    <main className={user ? "workspace-page" : "auth-page"}>
      {!online && <p role="status" className="network-banner">{t('You are offline. Reconnect before submitting changes.', 'آپ آف لائن ہیں۔ تبدیلیاں جمع کرنے سے پہلے دوبارہ منسلک ہوں۔')}</p>}
      {session.isPending ? <p role="status">{t('Loading…', 'لوڈ ہو رہا ہے…')}</p> : user ?
        <Routes><Route path="/:role" element={location.pathname !== '/' + user.role ? <Navigate to={'/' + user.role} replace /> : <>
          {page === 'home' && <Dashboard role={user.role} t={t} overview={overview.data} failed={overview.isError}
            voiceHelp={user.role==='farmer'?<button type="button" className="hero-action" onClick={()=>openVoice()}>
              {t('Voice Help', 'صوتی مدد')}</button>:voiceButton} messages={recentMessages} />}
          {feedback && <p role="status">{translate(feedback)}</p>}

          <section className="panel" id="notifications" hidden={page !== 'notifications'}>
            <h2><Bell size={20} /> {t('Notifications', 'اطلاعات')}</h2>
            {!notices.data?.length && <p>{t('No notifications yet.', 'ابھی کوئی اطلاع نہیں۔')}</p>}
            {notices.data?.map(note => <article key={note.id}>
              <strong>{note.body ?? translate(note.category)}</strong>
              {note.href && <Link className="document-link" to={note.href}>{t('View agreement','معاہدہ دیکھیں')}</Link>}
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
          {user.role !== 'inspector' && <div className="dashboard-view" hidden={page !== 'crops'}><Market key={user.id} farmer={user.role === 'farmer'} admin={user.role === 'admin'} userId={user.id} t={t} prepared={prepared} view={activePage}
            onEdit={() => navigate('#crops')} onDraft={setListingDraft} openVoice={()=>openVoice(true)}
            assistantFilters={voiceTarget?.screen==='crops'?voiceTarget.filters:undefined}
            assistantOffer={voiceTarget?.screen==='crops'?voiceTarget.offer:undefined}
            inspectionReference={voiceTarget?.screen==='my-crops'&&voiceTarget.inspectListing?voiceTarget.reference:undefined}
            reportReference={voiceTarget?.screen==='reports'?voiceTarget.reference:undefined}
            reviewListing={voiceTarget?.screen==='crops'&&voiceTarget.reviewListing?voiceTarget:undefined}/></div>}
          {(user.role === 'farmer' || user.role === 'buyer') && <div className="dashboard-view" hidden={page !== 'offers'}><Offers key={user.id} userId={user.id} t={t} locale={language === 'ur' ? 'ur-PK' : 'en-PK'}
            listingReference={voiceTarget?.screen==='offers'?voiceTarget.reference:undefined}
            offerReference={voiceTarget?.screen==='offers'?voiceTarget.offerReference:undefined} /></div>}
          {user.role !== 'inspector' && <div className="dashboard-view" hidden={page !== 'agreements'}><Agreements key={user.id} userId={user.id} role={user.role} t={t}
            voiceTarget={voiceTarget&&['agreements','orders','payments'].includes(voiceTarget.screen)?voiceTarget:undefined} /></div>}
          <div className="dashboard-view" hidden={page !== 'feedback'}><Feedback key={user.id} userId={user.id} t={t} admin={user.role === 'admin'} /></div>
          {user.role !== 'buyer' && <div className="dashboard-view" hidden={page !== 'inspections'}><Inspections key={user.id} userId={user.id} role={user.role} view={activePage} t={t} locale={language === 'ur' ? 'ur-PK' : 'en-PK'} /></div>}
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
          {user.role === 'admin' && <div className="dashboard-view" hidden={page !== 'administration'}><Administration userId={user.id} showAudit={activePage === 'audit'} t={t} locale={language === 'ur' ? 'ur-PK' : 'en-PK'} /></div>}
          {user.role === 'admin' && <div className="dashboard-view" hidden={page !== 'settings'}><Settings t={t} /></div>}
          <div className="dashboard-view" hidden={page !== 'profile'}><ProfilePanel userId={user.id} t={t} /></div>

        </>} /><Route path="*" element={<Navigate to={'/' + user.role} replace />} /></Routes>
        : <div className="auth-layout">
          <aside className="auth-market-rail" aria-hidden="true">
            <BrandLogo decorative />
          </aside>
          <div className="auth-market-form">
          <Routes>
          <Route path="/register" element={authForm(true)} />
          <Route path="/login" element={authForm(false)} />
          <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
          </div>
        </div>}
    </main>
    {user && <dialog ref={signOutDialog} className="signout-dialog" aria-labelledby="signout-title" aria-describedby="signout-description">
      <h2 id="signout-title">{t('Sign out of KissanKonnect?', 'کسان کنیکٹ سے لاگ آؤٹ کریں؟')}</h2>
      <p id="signout-description">{t('You’ll need to sign in again to access your dashboard.', 'اپنے ڈیش بورڈ تک رسائی کے لیے آپ کو دوبارہ لاگ اِن کرنا ہوگا۔')}</p>
      <div className="actions">
        <button type="button" className="secondary" autoFocus onClick={() => signOutDialog.current?.close()}>{t('Stay on page', 'صفحے پر رہیں')}</button>
        <button type="button" onClick={() => void signOut()}>{t('Sign out', 'لاگ آؤٹ')}</button>
      </div>
    </dialog>}
  </div>
}

const client = new QueryClient()
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider>,
)

