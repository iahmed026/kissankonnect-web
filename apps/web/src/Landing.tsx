import { Link } from 'react-router-dom'
import './landing.css'

export function Landing({ t, toggleLanguage }: {
  t: (english: string, urdu: string) => string
  toggleLanguage: () => void
}) {
  return <main className="landing">
    <picture className="landing-art">
      <source media="(max-width: 600px)" srcSet="/art/landing-phone.webp" width={941} height={1672} />
      <source media="(max-width: 1024px)" srcSet="/art/landing-tablet.webp" width={1254} height={1254} />
      <img src="/art/landing-desktop.webp" width={1600} height={900} fetchPriority="high" alt="KissanKonnect" />
    </picture>
    <img className="landing-logo" src="/art/kissankonnect-mark.png" width={128} height={128} alt="" />
    <button type="button" className="landing-language" onClick={toggleLanguage}>{t('اردو', 'English')}</button>
    <section className="landing-intro" aria-labelledby="landing-title">
      <h1 id="landing-title">{t('Pakistan’s grain marketplace', 'پاکستان کی اناج منڈی')}</h1>
      <p>{t('List your crops, buy grain, and request independent field inspections.',
        'اپنی فصل درج کریں، اناج خریدیں اور آزاد میدانی معائنے کی درخواست کریں۔')}</p>
      <div className="landing-actions">
        <Link to="/register">{t('Create an account', 'اکاؤنٹ بنائیں')}</Link>
        <Link to="/login">{t('Sign in', 'لاگ ان کریں')}</Link>
      </div>
    </section>
  </main>
}
