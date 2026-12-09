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
      if(target.pathname==='/v1/realtime/client_secrets') {
        const {session,expires_after}=JSON.parse(options.body)
        if(expires_after.seconds!==60||session.audio.input.transcription.language!=='ur'||!session.audio.input.turn_detection.interrupt_response||
          session.tools[0].name!=='ask_farmer_assistant') return new Response(null,{status:400})
        return Response.json({value:'ephemeral-fixture',expires_at:9999999999})
      }
      const request=JSON.parse(options.body)
      if(!request.instructions.includes('natural Urdu')||request.store!==false||!request.text.format.strict)
        return new Response(null,{status:400})
      const last=request.input.at(-1)
      if(last.type==='function_call_output') {
        const result=JSON.parse(last.output)
        if(last.call_id==='publication-fixture') return Response.json({status:'completed',output:[{type:'message',content:[{
          type:'output_text',text:JSON.stringify({text:result.ready?'اشاعت کی تصدیق کریں۔':'فصل ابھی اشاعت کے لیے تیار نہیں۔'}),
        }]}]})
        if(!result.ready||!result.records?.some(row=>row.crop==='wheat')||
          result.records.some(row=>'contact_phone' in row)) return new Response(null,{status:400})
        return Response.json({status:'completed',output:[{type:'message',content:[{
          type:'output_text',text:JSON.stringify({text:'گندم کی دستیاب فصلیں یہ ہیں۔'}),
        }]}]})
      }
      const message=last.content[0].text
      const publication=message.match(/فصل KK-(\d+) شائع کریں/)
      if(publication&&request.tools?.some(tool=>tool.name==='prepare_crop_publication')) {
        return Response.json({status:'completed',output:[{type:'function_call',call_id:'publication-fixture',
          name:'prepare_crop_publication',arguments:JSON.stringify({reference:publication[1],
            inspectAfterPublication:message.includes('معائنہ')})}]})
      }
      if(message==='دستیاب گندم تلاش کریں') {
        if(!request.tools?.some(tool=>tool.name==='apply_marketplace_filters')) return new Response(null,{status:400})
        return Response.json({status:'completed',output:[{type:'function_call',call_id:'search-fixture',name:'apply_marketplace_filters',
          arguments:JSON.stringify({crop:'wheat',minimumKg:'1000'})}]})
      }
      const data=message.includes('گندم')?{text:'کٹائی کی تاریخ کیا ہے؟',destination:'crops',
        listing:{crop:'wheat',quantity:'50',unit:'maund',unitPrice:'3200',locationLabel:'Lahore'}}:
        message.includes('Basmati')||message.includes('باسمتی')?{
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
    if(request.systemInstruction?.parts[0]?.text.includes('natural Urdu')) {
      const last=request.contents.at(-1).parts[0]
      const send=part=>Response.json({candidates:[{content:{parts:[part]}}]})
      if(last.text==='دستیاب گندم تلاش کریں') {
        if(!request.tools?.[0]?.functionDeclarations.some(tool=>tool.name==='apply_marketplace_filters')) {
          return new Response(null,{status:400})
        }
        return send({functionCall:{id:'gemini-search',name:'apply_marketplace_filters',args:{crop:'wheat',minimumKg:'1000'}}})
      }
      if(last.functionResponse?.id==='gemini-search') {
        const {ready,records}=last.functionResponse.response
        if(!ready||!records?.some(row=>row.crop==='wheat')||records.some(row=>'contact_phone' in row)) {
          return new Response(null,{status:400})
        }
        return send({text:JSON.stringify({text:'جیمینائی کو گندم کی دستیاب فصلیں مل گئیں۔'})})
      }
      return new Response(null,{status:503})
    }
    const parts = request.contents[0].parts
    const failed = parts.at(-1).inlineData?.data === process.env.KK_FAIL_PHOTO
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      passed: !failed, confidence: 0.95, observations: 'Integration fixture', retake: failed ? 'Retake fixture' : '',
      grade: failed ? 'ungraded' : 'B',
    }) }] } }] })
  }
  return fetchRemote(url, options)
}

