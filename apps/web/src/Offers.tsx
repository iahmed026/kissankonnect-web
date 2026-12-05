import { useState } from 'react'
import { Messages } from './Messages'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { FormEvent } from 'react'

type Translate = (english: string, urdu: string) => string
type Offer = {
  id: string; reference: string; listing_reference: string; quantity: string; unit_price: string;
  unit: string; revision: number; proposed_by: string; status: string; expires_at: string | null; agreement_status: string | null;
}

const statuses: Record<string, [string, string]> = {
  open: ['Open', 'کھلی'], accepted: ['Accepted', 'منظور'], rejected: ['Rejected', 'مسترد'],
  cancelled: ['Cancelled', 'منسوخ'], expired: ['Expired', 'مدت ختم'],
}

function failure(code: string, t: Translate) {
  if (code === 'quantity_unavailable') return t('That quantity is unavailable.', 'یہ مقدار دستیاب نہیں۔')
  if (code === 'offer_already_open') return t('You already have an open offer for this crop.', 'اس فصل کی ایک پیشکش پہلے سے موجود ہے۔')
  return t('The offer could not be updated. Refresh and try again.', 'پیشکش تبدیل نہ ہو سکی۔ تازہ کر کے دوبارہ کوشش کریں۔')
}

async function update(path: string, payload: unknown) {
  const response = await fetch('/api/offers' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'server_error')
}

function quantities(form: HTMLFormElement) {
  const data = new FormData(form)
  return { quantity: data.get('quantity'), unitPrice: data.get('unitPrice') }
}

function Fields({ t }: { t: Translate }) {
  return <>
    <label>{t('Quantity', 'مقدار')}<input name="quantity" required inputMode="decimal" pattern="[0-9]{1,9}(\.[0-9]{1,3})?" /></label>
    <label>{t('Price per unit (PKR)', 'فی اکائی قیمت (روپے)')}<input name="unitPrice" required inputMode="decimal" pattern="[0-9]{1,10}(\.[0-9]{1,2})?" /></label>
  </>
}

export function MakeOffer({ listingId, unit, t }: { listingId: string; unit: string; t: Translate }) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const cache = useQueryClient()
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setPending(true)
    try {
      await update('', { listingId, ...quantities(form) })
      form.reset()
      setMessage(t('Offer sent.', 'پیشکش بھیج دی گئی۔'))
      await cache.invalidateQueries({ queryKey: ['offers'] })
    } catch (error) {
      setMessage(failure((error as Error).message, t))
    } finally { setPending(false) }
  }
  return <details>
    <summary>{t('Make an offer', 'پیشکش کریں')}</summary>
    <form onSubmit={send}>
      <p>{unit === 'maund' ? t('Quantity in maunds', 'مقدار من میں') : t('Quantity in kilograms', 'مقدار کلوگرام میں')}</p>
      <Fields t={t} />
      <button disabled={pending}>{t('Send offer', 'پیشکش بھیجیں')}</button>
      {message && <p role="status">{message}</p>}
    </form>
  </details>
}

export function Offers({ userId, t, locale }: { userId: string; t: Translate; locale: string }) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState('')
  const [before, setBefore] = useState('')
  const cache = useQueryClient()
  const query = useQuery({
    queryKey: ['offers', userId, before], refetchInterval: 8000,
    queryFn: async () => {
      const response = await fetch('/api/offers' + (before ? '?before=' + before : ''))
      if (!response.ok) throw new Error()
      return await response.json() as Offer[]
    },
  })
  async function act(offer: Offer, action: string, extra?: object) {
    if (action === 'accept' && !window.confirm(t('Accept this offer and reserve stock?', 'پیشکش منظور کر کے مقدار محفوظ کریں؟'))) return
    if (action === 'cancel' && !window.confirm(t('Cancel this offer or reservation?', 'پیشکش یا محفوظ مقدار منسوخ کریں؟'))) return
    setPending(offer.id)
    setMessage('')
    try {
      await update('/' + offer.id, { action, revision: offer.revision, ...extra })
      await Promise.all([query.refetch(), cache.invalidateQueries({ queryKey: ['crops'] })])
    } catch (error) {
      setMessage(failure((error as Error).message, t))
      await query.refetch()
    } finally { setPending('') }
  }
  return <section className="panel" id="offers">
    <h2>{t('Offers and reservations', 'پیشکشیں اور محفوظ مقدار')}</h2>
    {query.isPending && <p role="status">{t('Loading offers…', 'پیشکشیں لوڈ ہو رہی ہیں…')}</p>}
    {query.isError && <button onClick={() => void query.refetch()}>{t('Retry loading offers', 'پیشکشیں دوبارہ لوڈ کریں')}</button>}
    {query.data?.length === 0 && <p>{t('No offers to show.', 'کوئی پیشکش موجود نہیں۔')}</p>}
    {message && <p role="status">{message}</p>}
    {query.data?.map(offer => {
      const canRespond = offer.status === 'open' && offer.proposed_by !== userId
      const canCancel = (offer.status === 'accepted' && offer.agreement_status !== 'active') || (offer.status === 'open' && !canRespond)
      return <article key={offer.id}>
        <div>
          <strong>OF-{offer.reference} · KK-{offer.listing_reference} · {t(...statuses[offer.status])}</strong>
          <p>{offer.quantity} {offer.unit === 'maund' ? t('maund', 'من') : t('kg', 'کلو')} · PKR {offer.unit_price}</p>
          {offer.status === 'accepted' && offer.expires_at && <time>{t('Reserved until', 'محفوظ تا')} {new Intl.DateTimeFormat(locale, {
            dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi',
          }).format(new Date(offer.expires_at))}</time>}
        </div>
        {canRespond && <div>
          <div className="actions">
            <button disabled={!!pending} onClick={() => void act(offer, 'accept')}>{t('Accept', 'منظور کریں')}</button>
            <button disabled={!!pending} className="secondary" onClick={() => void act(offer, 'reject')}>{t('Reject', 'مسترد کریں')}</button>
          </div>
          <details><summary>{t('Counteroffer', 'جوابی پیشکش')}</summary>
            <form onSubmit={event => {
              event.preventDefault()
              void act(offer, 'counter', quantities(event.currentTarget))
            }}>
              <Fields t={t} /><button disabled={!!pending}>{t('Send counteroffer', 'جوابی پیشکش بھیجیں')}</button>
            </form>
          </details>
        </div>}
        <Messages id={offer.id} userId={userId} t={t} />
        {canCancel && <button className="secondary" disabled={!!pending} onClick={() => void act(offer, 'cancel')}>{t('Cancel', 'منسوخ کریں')}</button>}
      </article>
    })}
    <div className="actions">
      {before && <button className="secondary" onClick={() => setBefore('')}>{t('Newest offers', 'تازہ ترین پیشکشیں')}</button>}
      {query.data?.length === 20 && <button className="secondary" onClick={() => setBefore(query.data!.at(-1)!.reference)}>{t('Older offers', 'پرانی پیشکشیں')}</button>}
    </div>
  </section>
}

