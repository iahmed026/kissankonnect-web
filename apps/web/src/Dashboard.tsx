import { Link } from 'react-router-dom'
import { BrandLogo } from './BrandLogo'
import { ShieldCheck, ShoppingCart } from 'lucide-react'
import type { ReactNode } from 'react'

type Text = [string, string]
type Translate = (en: string, ur: string) => string
export type Role = 'farmer' | 'buyer' | 'inspector' | 'admin'
export type Overview = {
  metrics: Record<string, number | string | null>
  recent: { id?: string; title: string; detail?: string; district?: string; quantity?: string; unit?: string; price?: string }[]
}
type LinkSpec = [page: string, icon: string, label: string, urdu: string, section?: string]
const notifications: LinkSpec = ['notifications', '💬', 'Messages & Notifications', 'پیغامات اور اطلاعات']

export const workspaceMenu: Record<Role, LinkSpec[]> = {
  farmer: [
    ['my-crops', '🌾', 'My Crops', 'میری فصلیں', 'crops'],
    ['crops', '➕', 'Sell Crops', 'فصل فروخت کریں'],
    ['inspections', '📍', 'Inspections', 'معائنے'],
    ['offers', '🤝', 'Buyer Offers', 'خریدار کی پیشکشیں'],
    ['agreements', '📑', 'Sales & Agreements', 'فروخت اور معاہدے'],
    ['feedback', '⭐', 'Ratings & Disputes', 'درجہ بندی اور شکایات'],
    notifications,
    ['orders', '📦', 'Orders & Delivery', 'آرڈر اور ترسیل', 'agreements'],
    ['ratings', '⭐', 'My Farmer Ratings', 'میری درجہ بندی', 'feedback'],
    ['location', '📍', 'GPS & Location', 'جی پی ایس اور مقام', 'inspections'],
    ['payments', '💵', 'Payments & Receipts', 'ادائیگیاں اور رسیدیں', 'agreements'],
  ],
  buyer: [
    ['crops', '🌾', 'Grain Marketplace', 'اناج منڈی'],
    ['offers', '🤝', 'My Offers', 'میری پیشکشیں'],
    ['agreements', '📑', 'Purchase Agreements', 'خریداری کے معاہدے'],
    notifications,
    ['orders', '📦', 'Orders & Delivery', 'آرڈر اور ترسیل', 'agreements'],
    ['saved', '♡', 'Saved Grains', 'محفوظ اناج', 'crops'],
    ['reports', '🛡️', 'Inspection Reports', 'معائنہ رپورٹس', 'crops'],
    ['payments', '💵', 'Payments', 'ادائیگیاں', 'agreements'],
    ['feedback', '⭐', 'Ratings & Disputes', 'درجہ بندی اور شکایات'],
  ],
  inspector: [
    ['inspections', '📋', 'Assignments', 'تفویض کردہ معائنے'],
    ['dispatch', '📍', 'GPS Dispatch', 'جی پی ایس تعیناتی', 'inspections'],
    ['reports', '📄', 'Quality Reports', 'معیار کی رپورٹس', 'inspections'],
    ['feedback', '⭐', 'Ratings & Feedback', 'درجہ بندی اور رائے'],
    notifications,
    ['schedule', '📅', 'Visit Schedule', 'دورے کا شیڈول', 'inspections'],
    ['profile', '⚙️', 'Officer Settings', 'افسر کی ترتیبات'],
  ],
  admin: [
    ['feedback', '🛡️', 'Farmer Issues & Disputes', 'کسان کی شکایات'],
    notifications,
    ['inspections', '📍', 'Inspection Oversight', 'معائنوں کی نگرانی'],
    ['crops', '🌾', 'Grain Listings', 'اناج کی فہرستیں'],
    ['agreements', '📑', 'Agreements & Payments', 'معاہدے اور ادائیگیاں'],
    ['administration', '👥', 'Accounts', 'اکاؤنٹس'],
    ['audit', '📜', 'Audit History', 'تبدیلیوں کا ریکارڈ', 'administration'],
    ['settings', '⚙️', 'Marketplace Settings', 'منڈی کی ترتیبات'],
    ['approvals', '🛡️', 'Inspector Approvals', 'افسران کی منظوری'],
  ],
}

const home: Record<Role, { eyebrow: Text; title: Text; description: Text; action: Text; to: string; recent: Text; empty: Text }> = {
  farmer: {
    eyebrow: ['Welcome, farmer', 'خوش آمدید کسان'], title: ['Your harvest. Your marketplace.', 'آپ کی فصل، آپ کی منڈی'],
    description: ['List grain, manage offers and keep track of your harvest.', 'اناج فروخت کریں اور پیشکشوں کا ریکارڈ رکھیں۔'],
    action: ['Sell My Crop', 'فصل فروخت کریں'], to: 'crops', recent: ['My latest crop listings', 'میری تازہ فصلیں'],
    empty: ['No crop listings yet.', 'ابھی کوئی فصل درج نہیں۔'],
  },
  buyer: {
    eyebrow: ['Welcome, buyer', 'خوش آمدید خریدار'], title: ['Discover trusted grain listings.', 'قابل اعتماد اناج تلاش کریں۔'],
    description: ['Compare crop prices, view independent field reports, make offers and confirm purchase agreements.', 'قیمتوں کا موازنہ کریں، معائنہ رپورٹس دیکھیں اور خریداری کی پیشکش کریں۔'],
    action: ['Browse grain', 'اناج دیکھیں'], to: 'crops', recent: ['Recently listed grains', 'تازہ درج اناج'],
    empty: ['No grain listings yet.', 'ابھی کوئی اناج درج نہیں۔'],
  },
  inspector: {
    eyebrow: ['Field quality workspace', 'میدانی معائنہ'], title: ['Inspect crops with confidence.', 'اعتماد کے ساتھ فصل کا معائنہ کریں۔'],
    description: ['Receive nearby GPS assignments, record field measurements and give buyers trustworthy inspection evidence.', 'قریبی معائنے حاصل کریں، پیمائش درج کریں اور خریداروں کو معائنے کے شواہد فراہم کریں۔'],
    action: ['Open assignments', 'معائنے کھولیں'], to: 'inspections', recent: ['Your inspection queue', 'آپ کے زیر التوا معائنے'],
    empty: ['No inspection assignments yet.', 'ابھی کوئی معائنہ تفویض نہیں ہوا۔'],
  },
  admin: {
    eyebrow: ['Admin review center', 'انتظامی جائزہ'], title: ['Transparent inspection oversight.', 'معائنوں کی شفاف نگرانی۔'],
    description: ['Review farmer concerns and keep the inspection process accountable.', 'کسانوں کی شکایات کا جائزہ لیں اور معائنوں کی نگرانی کریں۔'],
    action: ['Review disputes', 'شکایات دیکھیں'], to: 'feedback', recent: ['Recent disputes', 'حالیہ شکایات'],
    empty: ['No complaints at the moment.', 'اس وقت کوئی شکایت نہیں۔'],
  },
}

const metrics: Record<Role, LinkSpec[]> = {
  farmer: [
    ['listings', '🌾', 'My grain listings', 'میری فصلیں', 'my-crops'],
    ['inspections', '📍', 'Inspection requests', 'معائنے کی درخواستیں'],
    ['offers', '🤝', 'Pending buyer offers', 'زیر التوا پیشکشیں'],
    ['agreements', '📑', 'Agreements', 'معاہدے'],
  ],
  buyer: [
    ['listings', '🌾', 'Grain listings', 'اناج کی فہرستیں', 'crops'],
    ['inspections', '🛡️', 'Quality reports', 'معیار کی رپورٹس', 'reports'],
    ['offers', '🤝', 'My offers', 'میری پیشکشیں'],
    ['agreements', '📑', 'Purchase agreements', 'خریداری کے معاہدے'],
  ],
  inspector: [
    ['incoming', '📍', 'Incoming GPS requests', 'آنے والی درخواستیں', 'inspections'],
    ['active', '📋', 'Active inspections', 'جاری معائنے', 'schedule'],
    ['reports', '📄', 'Completed reports', 'مکمل رپورٹس'],
    ['rating', '⭐', 'Average rating', 'اوسط درجہ بندی', 'feedback'],
  ],
  admin: [
    ['disputes', '🚩', 'Open disputes', 'زیر التوا شکایات', 'feedback'],
    ['reports', '📄', 'Inspection reports', 'معائنہ رپورٹس', 'inspections'],
    ['listings', '🌾', 'Listings', 'فہرستیں', 'crops'],
    ['unread', '💬', 'Unread updates', 'نئی اطلاعات', 'notifications'],
  ],
}

export function Dashboard({ role, t, overview, failed, messages, voiceHelp }: {
  role: Role; t: Translate; overview?: Overview; failed: boolean; messages: ReactNode; voiceHelp: ReactNode
}) {
  const info = home[role]
  const cropNames: Record<string, Text> = { wheat: ['Wheat', 'گندم'], rice: ['Rice', 'چاول'], maize: ['Maize', 'مکئی'] }
  const recent = overview?.recent ?? []
  return <>
    <section className={`banner banner-${role}`}>
      {role === 'farmer' ? <>
        <h1 className="sr-only farmer-desktop-title">{t(...info.title)}</h1>
        <div className="farmer-mobile-copy">
          <p className="hero-eyebrow">{t(...info.eyebrow)}</p>
          <h1>{t(...info.title)}</h1>
          <p className="hero-description">{t(...info.description)}</p>
        </div>
        <div className="farmer-banner">
          <img className="farmer-banner-art" src="/art/farmerbanner.webp" width={1200} height={461}
            alt={t('Welcome banner for Pakistani farmers', 'پاکستانی کسانوں کے لیے خوش آمدید')} />
          <div className="farmer-banner-brand"><BrandLogo decorative /></div>
        </div>
      </> : <>
        <p className="hero-eyebrow">{t(...info.eyebrow)}</p>
        <h1>{t(...info.title)}</h1>
        <p className="hero-description">{t(...info.description)}</p>
        {role === 'buyer' && <ShoppingCart className="hero-symbol" aria-hidden="true" />}
        {role === 'admin' && <ShieldCheck className="hero-symbol" aria-hidden="true" />}
      </>}
      <div className="hero-actions">
        <Link className="hero-action" to={'#' + info.to}>{t(...info.action)} {role !== 'farmer' && '→'}</Link>
        {role === 'farmer' && voiceHelp}
      </div>
    </section>
    <div className="dashboard-shortcuts">
      {metrics[role].map(([key, icon, label, urdu, to]) =>
        <Link key={key} to={'#' + (to ?? key)}>
          <span aria-hidden="true">{icon}</span>
          <strong>{overview?.metrics?.[key] ?? '—'}</strong>
          <small>{t(label, urdu)}</small>
        </Link>)}
    </div>
    <div className="dashboard-panels">
      <section className="panel">
        <h2>{t(...info.recent)}</h2>
        {recent.map((item, index) => <article className="dashboard-row" key={item.id ?? index}>
          {item.quantity && <span className="dashboard-row-icon" aria-hidden="true">🌾</span>}
          <div>
            <strong>{cropNames[item.title] ? t(...cropNames[item.title]) : item.title.replaceAll('_', ' ')}</strong>
            <small>{item.quantity ? [`${Number(item.quantity)} ${item.unit}`, `Rs ${Number(item.price).toLocaleString('en-PK')}/${item.unit}`, item.district].filter(Boolean).join(' · ') : item.detail?.replaceAll('_', ' ')}</small>
          </div>
          <Link className="dashboard-row-link" to={role === 'farmer' ? '#my-crops' : '#' + info.to}>{t('View', 'دیکھیں')}</Link>
        </article>)}
        {!recent.length && <p>{failed ? t('Could not load workspace activity.', 'سرگرمی لوڈ نہیں ہو سکی۔') : overview ? t(...info.empty) : t('Loading…', 'لوڈ ہو رہا ہے…')}</p>}
      </section>
      <section className="panel">
        <h2>{t('Latest messages & notifications', 'تازہ پیغامات اور اطلاعات')}</h2>
        {messages}
      </section>
    </div>
    {role !== 'inspector' && <footer className="dashboard-footer"><BrandLogo />{t('Connected workspace', 'مشترکہ ورک اسپیس')}</footer>}
  </>
}
