import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { MessageCircle } from 'lucide-react'

type T = (en:string,ur:string)=>string
type Message = {id:string;sender_id:string;body:string;created_at:string}

export function Messages({ id,userId,t }: {id:string;userId:string;t:T}) {
  const [open,setOpen] = useState(false)
  const [feedback,setFeedback] = useState('')
  const [busy,setBusy] = useState(false)
  const path = '/api/messages/' + id
  const query = useQuery({queryKey:['messages',userId,id],enabled:open,refetchInterval:8000,queryFn:async()=>{
    const response = await fetch(path)
    if (!response.ok) throw new Error()
    return { messages: await response.json() as Message[], whatsappUrl: response.headers.get('X-WhatsApp-Url') }
  }})
  return <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>{t('Messages','پیغامات')}</summary>
    {query.data?.whatsappUrl && <div className="actions">
      <a className="document-link" href={query.data.whatsappUrl} target="_blank" rel="noopener noreferrer">
        <MessageCircle size={16} aria-hidden="true" /> {t('Chat with buyer on WhatsApp','خریدار سے واٹس ایپ پر بات کریں')}
      </a>
    </div>}
    {query.data?.messages.map(message=><p key={message.id}><strong>{message.sender_id===userId?t('You','آپ'):t('Other participant','دوسرا فریق')}</strong> · {message.body}</p>)}
    {query.isError && <button onClick={()=>void query.refetch()}>{t('Retry loading messages','پیغامات دوبارہ لوڈ کریں')}</button>}
    <form onSubmit={async event=>{
      event.preventDefault()
      const form=event.currentTarget
      setBusy(true)
      setFeedback('')
      try {
        const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({body:new FormData(form).get('body')})})
        if(!response.ok) throw new Error()
        form.reset()
        await query.refetch()
      } catch {setFeedback(t('Message could not be sent.','پیغام نہیں بھیجا جا سکا۔'))}
      finally {setBusy(false)}
    }}>
      <label>{t('Message','پیغام')}<textarea required maxLength={2000} name="body"/></label>
      <button disabled={busy}>{t('Send message','پیغام بھیجیں')}</button>
      {feedback && <p role="status">{feedback}</p>}
    </form>
  </details>
}

