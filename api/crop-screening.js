import { createHash, timingSafeEqual } from 'node:crypto'

const digest = value => createHash('sha256').update(value).digest()

export default async function cropScreening(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).end()
  }

  const { CROP_SCREENING_TOKEN: token, CROP_SCREENING_GEMINI_KEY: key, CROP_SCREENING_GEMINI_MODEL: model } = process.env
  const authorization = req.headers.authorization
  if (!token || typeof authorization !== 'string' ||
    !timingSafeEqual(digest(authorization), digest('Bearer ' + token))) {
    return res.status(401).end()
  }
  if (!key || !model || !/^[\w.-]+$/.test(model)) {
    return res.status(503).json({ error: 'gemini_configuration_required' })
  }
  if (!req.body || typeof req.body !== 'object' || !Array.isArray(req.body.contents)) {
    return res.status(400).json({ error: 'invalid_screening_request' })
  }

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(req.body),
      redirect: 'error',
      signal: AbortSignal.timeout(22000),
    })
    const body = await response.text()
    return res.status(response.status).setHeader('Content-Type', 'application/json').end(body)
  } catch {
    return res.status(503).json({ error: 'gemini_unavailable' })
  }
}
