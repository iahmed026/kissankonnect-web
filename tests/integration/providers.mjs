// Test-only provider doubles. Network calls other than these fixtures pass through.
const stored = new Map()
const fetchRemote = globalThis.fetch
globalThis.fetch = async (url, options) => {
  const target = new URL(url)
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
    const parts = request.contents[0].parts
    const failed = parts.at(-1).inlineData?.data === process.env.KK_FAIL_PHOTO
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      passed: !failed, confidence: 0.95, observations: 'Integration fixture', retake: failed ? 'Retake fixture' : '',
    }) }] } }] })
  }
  return fetchRemote(url, options)
}

