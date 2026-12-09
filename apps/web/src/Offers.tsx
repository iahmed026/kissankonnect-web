import { useEffect, useRef, useState } from 'react'
import { Messages } from './Messages'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import type { VoiceNavigation } from '../../../packages/shared/farmer-assistant'
import { decimal, scaled } from '../../../packages/shared/agreement-fulfillment'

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

export function MakeOffer({ listingId, reference, unit, t, prepared }: {
  listingId:string; reference:string; unit:string; t:Translate; prepared?:VoiceNavigation['offer']
}) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const cache = useQueryClient()
  const details=useRef<HTMLDetailsElement>(null)
  const offerForm=useRef<HTMLFormElement>(null)
  useEffect(()=>{
    if(!prepared||!details.current||!offerForm.current) return
    for(const field of ['quantity','unitPrice'] as const) {
      const input=offerForm.current.elements.namedItem(field)
      if(input instanceof HTMLInputElement&&prepared[field]!==undefined) input.value=prepared[field]
    }
    details.current.open=true
    details.current.scrollIntoView({block:'nearest'})
  },[prepared])
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values=quantities(form)
    if(pending||typeof values.quantity!=='string'||typeof values.unitPrice!=='string') return
    const total=decimal((scaled(values.quantity,3)*scaled(values.unitPrice,2)+500n)/1000n,2)
    const urduUnit=unit==='maund'?'من':'کلوگرام'
    const summary=`فصل KK-${reference} کی مقدار ${values.quantity} ${urduUnit}، قیمت ${values.unitPrice} روپے فی ${urduUnit}، کل ${total} روپے۔ پیشکش بھیجیں؟`
    if(!window.confirm(prepared?summary:t(
      `Send offer for KK-${reference}: ${values.quantity} ${unit} at PKR ${values.unitPrice} per ${unit}, total PKR ${total}?`,summary))) return
    setPending(true)
    try {
      await update('', { listingId, ...values })
      form.reset()
      setMessage(t('Offer sent.', 'پیشکش بھیج دی گئی۔'))
      await cache.invalidateQueries({ queryKey: ['offers'] })
    } catch (error) {
      setMessage(failure((error as Error).message, t))
    } finally { setPending(false) }
  }
  return <details ref={details}>
    <summary>{t('Make an offer', 'پیشکش کریں')}</summary>
    <form ref={offerForm} onSubmit={send}>
      <p>{unit === 'maund' ? t('Quantity in maunds', 'مقدار من میں') : t('Quantity in kilograms', 'مقدار کلوگرام میں')}</p>
      <Fields t={t} />
      <button disabled={pending}>{t('Send offer', 'پیشکش بھیجیں')}</button>
      {message && <p role="status">{message}</p>}
    </form>
  </details>
}

export function Offers({userId,t,locale,listingReference,offerReference}:{
  userId:string;t:Translate;locale:string;listingReference?:string;offerReference?:string
}) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState('')
  const [before, setBefore] = useState('')
  useEffect(()=>setBefore(''),[listingReference,offerReference])
  const cache = useQueryClient()
  const query = useQuery({
    queryKey: ['offers', userId, before, listingReference, offerReference], refetchInterval: 8000,
    queryFn: async () => {
      const params=new URLSearchParams()
      if(before) params.set('before',before)
      if(listingReference) params.set('listing',listingReference)
      if(offerReference) params.set('offer',offerReference)
      const response = await fetch('/api/offers?' + params)
      if (!response.ok) throw new Error()
      return await response.json() as Offer[]
    },
  })
  async function act(offer: Offer, action: string, extra?: object) {
    if (action === 'accept' && !window.confirm(t('Accept this offer and reserve stock?', 'پیشکش منظور کر کے مقدار محفوظ کریں؟'))) return
    if (action === 'reject' && !window.confirm(t('Reject this offer?', 'یہ پیشکش مسترد کریں؟'))) return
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

