// Test-only provider doubles. Network calls other than these fixtures pass through.
const stored = new Map()
const fetchRemote = globalThis.fetch
globalThis.fetch = async (url, options) => {
  const target = new URL(url)
  if (target.hostname === 'integration-markets.invalid') return Response.json([
    {crop:'rice',market:'Fixture market A',date:'2025-06-01',source:'Fixture quote',unit:'maund',price:'4600'},
    {crop:'rice',market:'Fixture market B',date:'2025-06-01',source:'Fixture quote',unit:'kg',price:'112'},
  ])
  if (target.hostname === 'integration-storage.invalid') {
    const object = target.pathname.replace('/authenticated/', '/')
    if (options?.method === 'POST') {
      stored.set(object, options.body)
      return new Response(null, { status: 201 })
    }
    if (options?.method === 'DELETE') {
      stored.delete(object)
      return new Response(null, { status: 204 })
    }
    const bytes = stored.get(object)
    return bytes ? new Response(bytes) : new Response(null, { status: 404 })
  }
  if (target.hostname === 'api.openai.com' && process.env.OPENAI_API_KEY === 'fixture') {
      if(target.pathname==='/v1/realtime/calls') {
        const session=JSON.parse(options.body.get('session'))
        if(options.body.get('sdp')!=='v=0'||!session.audio.input.turn_detection.interrupt_response||
          session.tools[0].name!=='ask_farmer_assistant') return new Response(null,{status:400})
        return new Response('v=0',{headers:{'Content-Type':'application/sdp'}})
      }
      const request=JSON.parse(options.body)
      if(!request.instructions.includes('natural Urdu')||request.store!==false||!request.text.format.strict)
        return new Response(null,{status:400})
      const message=request.input.at(-1).content[0].text
      const data=message.includes('Basmati')||message.includes('باسمتی')?{
        text:'کٹائی کی تاریخ کیا ہے؟',destination:'crops',
        listing:{crop:'rice',variety:'Basmati 1121',quantity:'50',unit:'maund',unitPrice:'4500',
          locationLabel:message.includes('باسمتی')?'Lahore':'Faisalabad'},
      }:message.includes('break-even')?{text:'یہ تخمینہ دیکھیں۔',estimate:{cost:'40000',acreage:'2',yield:'25',unit:'maund',price:'4500'}}:
        message.includes('60')?{text:'مقدار بدل دی گئی۔',listing:{quantity:'60',unit:'kg',unitPrice:'5000'}}:
          {text:'نیچے موجود ریکارڈ دیکھیں۔'}
      return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]})
  }
  if (target.hostname === 'generativelanguage.googleapis.com' && process.env.GEMINI_API_KEY === 'fixture') {
    const request = JSON.parse(options.body)
    const parts = request.contents[0].parts
    const failed = parts.at(-1).inlineData?.data === process.env.KK_FAIL_PHOTO
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      passed: !failed, confidence: 0.95, observations: 'Integration fixture', retake: failed ? 'Retake fixture' : '',
      grade: failed ? 'ungraded' : 'B',
    }) }] } }] })
  }
  return fetchRemote(url, options)
}

