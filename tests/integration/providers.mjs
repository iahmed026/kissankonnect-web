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
  if (target.hostname === 'generativelanguage.googleapis.com' && process.env.GEMINI_API_KEY === 'fixture') {
    const request = JSON.parse(options.body)
    if (request.generationConfig.responseSchema?.properties?.listing) {
      const message=request.contents.at(-1).parts.at(-1).text
      const data=message.includes('Basmati')||message.includes('باسمتی')?{
        text:'What date was the crop harvested?',destination:'crops',
        listing:{crop:'rice',variety:'Basmati 1121',quantity:'50',unit:'maund',unitPrice:'4500',
          locationLabel:message.includes('باسمتی')?'Lahore':'Faisalabad'},
      }:message.includes('break-even')?{text:'Here is the estimate.',estimate:{cost:'40000',acreage:'2',yield:'25',unit:'maund',price:'4500'}}:
        message.includes('60')?{text:'Quantity updated.',listing:{quantity:'60',unit:'kg',unitPrice:'5000'}}:
          {text:'Review the source records below.'}
      return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(data)}]}}]})
    }
    const parts = request.contents[0].parts
    const failed = parts.at(-1).inlineData?.data === process.env.KK_FAIL_PHOTO
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      passed: !failed, confidence: 0.95, observations: 'Integration fixture', retake: failed ? 'Retake fixture' : '',
    }) }] } }] })
  }
  return fetchRemote(url, options)
}

