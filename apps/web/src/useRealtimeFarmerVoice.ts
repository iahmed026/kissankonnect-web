import { useEffect, useRef, useState } from 'react'

type VoiceState = 'idle' | 'connecting' | 'listening' | 'waiting' | 'speaking' | 'disconnected' | 'muted'
type Session = {
  peer:RTCPeerConnection; channel:RTCDataChannel; controller:AbortController; audio:HTMLAudioElement;
  microphone?:MediaStream; timeout?:ReturnType<typeof setTimeout>; lifetime?:ReturnType<typeof setTimeout>;
  turn:number; muted:boolean; calls:Set<string>; transcript?:string;
}
const voiceError='صوتی گفتگو دستیاب نہیں۔ آپ لکھ کر پوچھ سکتے ہیں۔'

export function useRealtimeFarmerVoice(answer:(message:string,transcript?:string)=>Promise<string|undefined>,onError:(message:string)=>void,
  onTranscript:(text:string)=>void) {
  const [state,setState]=useState<VoiceState>('idle')
  const active=useRef<Session|null>(null)
  const answerLatest=useRef(answer)
  useEffect(()=>{answerLatest.current=answer},[answer])

  function disconnect() {
    const session=active.current
    if(!session) return
    active.current=null
    clearTimeout(session.timeout)
    clearTimeout(session.lifetime)
    session.controller.abort()
    session.microphone?.getTracks().forEach(track=>track.stop())
    session.audio.pause()
    session.audio.srcObject=null
    session.channel.close()
    session.peer.close()
  }
  function stop() {
    disconnect()
    setState('idle')
  }
  function mute() {
    const current=active.current
    if(!current?.microphone) return
    current.muted=!current.muted
    current.microphone.getAudioTracks().forEach(track=>{track.enabled=!current.muted})
    setState(current.muted?'muted':'listening')
  }
  function speakCorrection(reply:string) {
    const channel=active.current?.channel
    if(channel?.readyState!=='open') return
    if(state==='speaking') {
      channel.send(JSON.stringify({type:'response.cancel'}))
      channel.send(JSON.stringify({type:'output_audio_buffer.clear'}))
    }
    channel.send(JSON.stringify({type:'response.create',response:{
      tool_choice:'none',instructions:'Read this answer naturally in Urdu and do not add facts: '+JSON.stringify(reply),
    }}))
  }
  useEffect(()=>disconnect,[])

  async function start() {
    if(active.current) return
    if(!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection==='undefined') {
      onError(voiceError)
      return
    }
    onError('')
    let session:Session|undefined
    try {
      const peer=new RTCPeerConnection()
      const channel=peer.createDataChannel('oai-events')
      const audio=new Audio()
      audio.autoplay=true
      const call:Session={peer,channel,audio,controller:new AbortController(),turn:0,muted:false,calls:new Set<string>()}
      session=call
      active.current=session
      setState('connecting')
      session.timeout=setTimeout(()=>{
        if(active.current!==call) return
        disconnect()
        setState('disconnected')
        onError(voiceError)
      },25000)
      const send=(event:Record<string,unknown>)=>{
        if(active.current===call&&channel.readyState==='open') channel.send(JSON.stringify(event))
      }
      peer.ontrack=event=>{
        if(active.current!==call) return
        audio.srcObject=event.streams[0]??new MediaStream([event.track])
        void audio.play().catch(()=>{if(active.current===call){stop();onError(voiceError)}})
      }
      peer.onconnectionstatechange=()=>{
        if(active.current===call&&['failed','closed','disconnected'].includes(peer.connectionState)) {
          disconnect()
          setState('disconnected')
          onError(voiceError)
        }
      }
      channel.onopen=()=>{
        if(active.current!==call) return
        clearTimeout(session?.timeout)
        setState('listening')
      }
      channel.onclose=()=>{
        if(active.current===call){disconnect();setState('disconnected');onError(voiceError)}
      }
      channel.onmessage=event=>{
        if(active.current!==call) return
        let data:{type?:string;name?:string;call_id?:string;arguments?:string;transcript?:string}
        try {data=JSON.parse(event.data)} catch {return}
        if(data.type==='input_audio_buffer.speech_started') {
          call.turn++
          call.transcript=undefined
          setState('listening')
        } else if(data.type==='input_audio_buffer.speech_stopped') setState('waiting')
        else if(data.type==='conversation.item.input_audio_transcription.completed'&&typeof data.transcript==='string') {
          call.transcript=data.transcript
          onTranscript(data.transcript)
        }
        else if(data.type==='output_audio_buffer.started') setState('speaking')
        else if(data.type==='output_audio_buffer.stopped'||data.type==='output_audio_buffer.cleared') setState(call.muted?'muted':'listening')
        if(data.type!=='response.function_call_arguments.done'||data.name!=='ask_farmer_assistant'||!data.call_id||
          call.calls.has(data.call_id)) return
        const id=data.call_id
        call.calls.add(id)
        const turn=call.turn
        let message=''
        try {
          const args=JSON.parse(data.arguments??'{}')
          if(typeof args.message==='string') message=args.message.trim().slice(0,1500)
        } catch { /* Send a short clarification for malformed tool calls. */ }
        void (async()=>{
          const output=message.length>=2?await answerLatest.current(message,call.transcript).catch(()=>undefined):undefined
          const reply=output??'سوال کا جواب ابھی دستیاب نہیں۔ براہ کرم دوبارہ کہیں۔'
          send({type:'conversation.item.create',item:{type:'function_call_output',call_id:id,output:JSON.stringify({reply})}})
          if(call.turn===turn) send({type:'response.create',response:{tool_choice:'none',
            instructions:'Read the latest tool reply naturally in Urdu. Read every detail of a confirmation exactly as provided. Do not add facts.'}})
        })()
      }
      const microphone=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
      if(active.current!==call) {
        microphone.getTracks().forEach(track=>track.stop())
        return
      }
      session.microphone=microphone
      microphone.getAudioTracks().forEach(track=>peer.addTrack(track,microphone))
      const offer=await peer.createOffer()
      await peer.setLocalDescription(offer)
      const setup=await fetch('/api/assistant/voice',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:call.controller.signal,
        body:'{}',
      })
      if(!setup.ok) {
        const error=await setup.json().catch(()=>({}))
        if(error.error==='voice_configuration_required') {
          if(active.current===call) {
            stop()
            onError('صوتی معاون کی کنفیگریشن ابھی مکمل نہیں۔')
          }
          return
        }
        throw Error()
      }
      const {token,duration}=await setup.json() as {token:string;duration:number}
      if(active.current!==call) return
      const response=await fetch('https://api.openai.com/v1/realtime/calls',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/sdp'},
        body:offer.sdp,signal:call.controller.signal,
      })
      if(!response.ok) throw Error()
      const sdp=await response.text()
      if(active.current===call) {
        await peer.setRemoteDescription({type:'answer',sdp})
        if(active.current===call) call.lifetime=setTimeout(()=>{stop();onError('صوتی نشست کا وقت ختم ہو گیا۔ دوبارہ شروع کریں یا لکھ کر پوچھیں۔')},duration*1000)
      }
    } catch {
      if(active.current===session) {disconnect();setState('disconnected');onError(voiceError)}
    }
  }
  return {state,start,stop,mute,speakCorrection}
}
