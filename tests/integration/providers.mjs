// Test-only provider doubles. Network calls other than these fixtures pass through.
const stored = new Map()
const fetchRemote = globalThis.fetch
globalThis.fetch = async (url, options) => {
  const target = new URL(url)
  if (target.hostname === 'integration-storage.invalid') {
    const object = target.pathname.replace('/authenticated/', '/')
    if (options?.method === 'POST') {
      if (Buffer.from(options.body).toString('base64') === process.env.KK_FAIL_PHOTO) return new Response(null, { status: 503 })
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
  return fetchRemote(url, options)
}

