import { useEffect, useRef, useState } from 'react'

type VoiceState = 'idle' | 'connecting' | 'listening' | 'waiting' | 'speaking'
type Session = {
  peer:RTCPeerConnection; channel:RTCDataChannel; controller:AbortController; audio:HTMLAudioElement;
  microphone?:MediaStream; timeout?:ReturnType<typeof setTimeout>; turn:number; calls:Set<string>;
}
const voiceError='صوتی گفتگو دستیاب نہیں۔ آپ لکھ کر پوچھ سکتے ہیں۔'

export function useRealtimeFarmerVoice(answer:(message:string)=>Promise<string|undefined>,onError:(message:string)=>void) {
  const [state,setState]=useState<VoiceState>('idle')
  const active=useRef<Session|null>(null)
  const answerLatest=useRef(answer)
  useEffect(()=>{answerLatest.current=answer},[answer])

  function disconnect() {
    const session=active.current
    if(!session) return
    active.current=null
    clearTimeout(session.timeout)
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
      const call={peer,channel,audio,controller:new AbortController(),turn:0,calls:new Set<string>()}
      session=call
      active.current=session
      setState('connecting')
      session.timeout=setTimeout(()=>{
        if(active.current!==call) return
        stop()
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
          stop()
          onError(voiceError)
        }
      }
      channel.onopen=()=>{
        if(active.current!==call) return
        clearTimeout(session?.timeout)
        setState('listening')
      }
      channel.onclose=()=>{
        if(active.current===call){stop();onError(voiceError)}
      }
      channel.onmessage=event=>{
        if(active.current!==call) return
        let data:{type?:string;name?:string;call_id?:string;arguments?:string}
        try {data=JSON.parse(event.data)} catch {return}
        if(data.type==='input_audio_buffer.speech_started') {
          call.turn++
          setState('listening')
        } else if(data.type==='input_audio_buffer.speech_stopped') setState('waiting')
        else if(data.type==='output_audio_buffer.started') setState('speaking')
        else if(data.type==='output_audio_buffer.stopped'||data.type==='output_audio_buffer.cleared') setState('listening')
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
          const output=message.length>=2?await answerLatest.current(message).catch(()=>undefined):undefined
          const reply=output??'سوال کا جواب ابھی دستیاب نہیں۔ براہ کرم دوبارہ کہیں۔'
          send({type:'conversation.item.create',item:{type:'function_call_output',call_id:id,output:JSON.stringify({reply})}})
          if(call.turn===turn) send({type:'response.create',response:{tool_choice:'none',
            instructions:'Read the latest tool reply naturally in Urdu. Keep the answer brief and do not add facts.'}})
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
      const response=await fetch('/api/assistant/voice',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:call.controller.signal,
        body:JSON.stringify({sdp:offer.sdp}),
      })
      if(!response.ok) {
        const error=await response.json().catch(()=>({}))
        if(error.error==='voice_configuration_required') {
          if(active.current===call) {
            stop()
            onError('صوتی معاون کی کنفیگریشن ابھی مکمل نہیں۔')
          }
          return
        }
        throw Error()
      }
      const sdp=await response.text()
      if(active.current===call) await peer.setRemoteDescription({type:'answer',sdp})
    } catch {
      if(active.current===session) {stop();onError(voiceError)}
    }
  }
  return {state,start,stop}
}
