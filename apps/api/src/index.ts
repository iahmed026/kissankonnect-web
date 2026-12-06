import { dashboardOverview } from './dashboard.js'
import cookieParser from 'cookie-parser'
import { market } from './market.js'
import { disputeEvidence } from './dispute-evidence.js'
import { notificationStream } from './notification-stream.js'
import { settings } from './settings.js'
import { catalog } from './catalog.js'
import { storeAccountPhotos } from './account-photos.js'
import { evidence } from './inspection-photos.js'
import { accounts } from './accounts.js'
import { documents } from './documents.js'
import { communication } from './communication.js'
import { feedbackRoutes } from './feedback.js'
import { agreements } from './agreements.js'
import { dispatchInspections, inspections } from './inspections.js'
import { expireReservations, offers } from './offers.js'
import express from 'express'
import helmet from 'helmet'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { identity, registration } from '../../../packages/shared/accounts.js'
import { database, HttpError, transaction } from './database.js'
import { cnicLookup, hashPassword, ipLookup, protectCnic, sessionHash, verifyPassword } from './security.js'

const app = express()
const webOrigin = process.env.WEB_ORIGIN || 'http://localhost:5173'
const production = process.env.NODE_ENV === 'production'
const cookieName = production ? '__Host-kk_session' : 'kk_session'
const cookie = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' } as const
const sessionMs = 8 * 60 * 60 * 1000

app.disable('x-powered-by')
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY)
app.use(helmet(), cookieParser())
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  // Exact Origin verification protects all browser writes, including login.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('origin') !== webOrigin) {
    return next(new HttpError(403, 'invalid_origin'))
  }
  next()
})

app.use('/api/auth/register', express.json({ limit: '9mb' }))
app.use(express.json({ limit: '96kb' }))

app.get('/api/health', async (_req, res) => {
  await database().query('select 1 from kissan.users limit 1')
  res.json({ database: 'connected', gemini: process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL
    ? 'credentials_present' : 'configuration_required' })
})

app.post('/api/auth/register', async (req, res) => {
  const input = registration.parse(req.body)
  const lookup = cnicLookup(input.cnic)
  const quota = await database().query(
    `insert into kissan.login_limits(scope,failures,next_attempt) values($1,1,now()+interval '10 minutes')
     on conflict(scope) do update set failures=case when kissan.login_limits.next_attempt<=now() then 1 else kissan.login_limits.failures+1 end,
     next_attempt=case when kissan.login_limits.next_attempt<=now() then excluded.next_attempt else kissan.login_limits.next_attempt end
     where kissan.login_limits.next_attempt<=now() or kissan.login_limits.failures<8 returning scope`,
    ['register-ip:'+ipLookup(req.ip||'unknown')])
  if (!quota.rowCount) throw new HttpError(429,'rate_limited')
  const hash = await hashPassword(input.password)
  const photos = await storeAccountPhotos(req.body, input.role === 'inspector')
  const status = input.role === 'inspector' ? 'pending' : 'active'
  try {
  await transaction(async client => {
    const { rows: [user] } = await client.query(
      `insert into kissan.users(role,status,name,phone,province,district,tehsil,locality,address,language,terms_version)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,1) returning id`,
      [input.role, status, input.name, input.phone, input.province, input.district, input.tehsil,
        input.local, input.address, input.language])
    await client.query('insert into kissan.user_credentials values ($1,$2,$3,$4)',
      [user.id, lookup, protectCnic(input.cnic), hash])
    if (photos.profile) await client.query('update kissan.users set profile_photo_path=$2 where id=$1',[user.id,photos.profile])
    if (input.role === 'inspector') {
      const details = input.details!
      await client.query(
        `insert into kissan.inspector_profiles(user_id,qualifications,experience,service_district,service_radius_km)
         values ($1,$2,$3,$4,$5)`, [user.id, details.qualifications, details.experience, details.serviceDistrict, details.radius])
      await client.query('update kissan.inspector_profiles set qualification_photo_path=$2 where user_id=$1',[user.id,photos.qualification])
      await client.query('insert into kissan.inspector_approval_requests(user_id) values ($1)', [user.id])
    }
    await client.query("insert into kissan.notifications(user_id,category) values ($1,'registration')", [user.id])
    await client.query("insert into kissan.audit_logs(subject_id,action) values ($1,'registered')", [user.id])
  })
  } catch (error) { await photos.cleanup(); throw error }
  res.status(201).json({ status })
})

let dummyHash: Promise<string> | undefined
app.post('/api/auth/login', async (req, res) => {
  const input = identity.parse(req.body)
  const lookup = cnicLookup(input.cnic)
  const scopes = ['account:' + lookup, 'ip:' + ipLookup(req.ip || 'unknown')]
  const token = randomBytes(32).toString('base64url')
  const result = await transaction(async client => {
    for (const scope of scopes) {
      await client.query('insert into kissan.login_limits(scope) values ($1) on conflict do nothing', [scope])
    }
    const { rows: limits } = await client.query(
      'select failures,next_attempt > now() as blocked from kissan.login_limits where scope=any($1) order by scope for update',
      [scopes])
    if (limits.some(limit => limit.blocked)) return 'rate_limited'
    const { rows: [user] } = await client.query(
      `select u.id,u.status,c.password_hash from kissan.user_credentials c
       join kissan.users u on u.id=c.user_id where c.cnic_lookup=$1 for share of u,c`, [lookup])
    const hash = user?.password_hash || await (dummyHash ??= hashPassword(randomBytes(32).toString('hex')))
    const valid = await verifyPassword(hash, input.password)
    if (!user || !valid) {
      await client.query(
        `update kissan.login_limits set failures=least(failures+1,20),next_attempt=now()+
         make_interval(secs=>case when failures >= 4 then 900 else power(2,failures) end)
         where scope=any($1)`, [scopes])
      await client.query("insert into kissan.audit_logs(subject_id,action) values ($1,'login_failed')", [user?.id ?? null])
      return 'invalid_login'
    }
    if (user.status !== 'active') return user.status === 'pending' ? 'inspector_pending' : 'account_inactive'
    await client.query('delete from kissan.login_limits where scope=$1', [scopes[0]])
    await client.query(
      "insert into kissan.sessions(token_hash,user_id,expires_at) values ($1,$2,now()+interval '8 hours')",
      [sessionHash(token), user.id])
    await client.query("insert into kissan.audit_logs(actor_id,action) values ($1,'login')", [user.id])
    return 'ok'
  })
  if (result !== 'ok') throw new HttpError(result === 'rate_limited' ? 429 : result === 'invalid_login' ? 401 : 403, result)
  res.cookie(cookieName, token, { ...cookie, maxAge: sessionMs }).json({ ok: true })
})

async function account(token: unknown) {
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) throw new HttpError(401, 'session_required')
  const { rows: [user] } = await database().query(
    `select u.id,u.name,u.role,u.language from kissan.sessions s join kissan.users u on u.id=s.user_id
     where s.token_hash=$1 and s.expires_at>now() and u.status='active'`, [sessionHash(token)])
  if (!user) throw new HttpError(401, 'session_required')
  return user
}

app.get('/api/dashboard', async (req, res) => res.json(await dashboardOverview(await account(req.cookies[cookieName]))))
app.get('/api/auth/session', async (req, res) => res.json(await account(req.cookies[cookieName])))
app.post('/api/auth/language', async (req, res) => {
  const user = await account(req.cookies[cookieName])
  const preference = z.enum(['en', 'ur']).parse(req.body.language)
  await database().query('update kissan.users set language=$1 where id=$2', [preference, user.id])
  res.status(204).end()
})
app.post('/api/auth/logout', async (req, res) => {
  const token = req.cookies[cookieName]
  if (typeof token === 'string') await database().query('delete from kissan.sessions where token_hash=$1', [sessionHash(token)])
  res.clearCookie(cookieName, cookie).status(204).end()
})

app.get('/api/notifications', async (req, res) => {
  const user = await account(req.cookies[cookieName])
  const { rows } = await database().query(
    'select id,category,read_at,created_at from kissan.notifications where user_id=$1 order by created_at desc limit 50', [user.id])
  res.json(rows)
})
app.post('/api/notifications/read', async (req, res) => {
  const user = await account(req.cookies[cookieName])
  await database().query('update kissan.notifications set read_at=now() where user_id=$1 and read_at is null', [user.id])
  res.status(204).end()
})

app.get('/api/admin/applications', async (req, res) => {
  const user = await account(req.cookies[cookieName])
  if (user.role !== 'admin') throw new HttpError(403, 'forbidden')
  const { rows } = await database().query(
    `select u.id,u.name,p.qualifications,p.experience,p.service_district,p.service_radius_km,p.qualification_photo_path is not null as has_qualification
     from kissan.inspector_approval_requests a join kissan.users u on u.id=a.user_id
     join kissan.inspector_profiles p on p.user_id=u.id where a.status='pending' order by a.created_at limit 50`)
  res.json(rows)
})

app.post('/api/admin/applications/:id', async (req, res) => {
  const admin = await account(req.cookies[cookieName])
  if (admin.role !== 'admin') throw new HttpError(403, 'forbidden')
  const id = z.uuid().parse(req.params.id)
  const input = z.discriminatedUnion('decision', [
    z.object({ decision: z.literal('approved') }),
    z.object({ decision: z.literal('rejected'), reason: z.string().trim().min(3).max(500) }),
  ]).parse(req.body)
  await transaction(async client => {
    const changed = await client.query(
      `update kissan.inspector_approval_requests set status=$1,reason=$2,decided_by=$3,decided_at=now()
       where user_id=$4 and status='pending'`,
      [input.decision, input.decision === 'rejected' ? input.reason : null, admin.id, id])
    if (!changed.rowCount) throw new HttpError(409, 'application_already_decided')
    await client.query('update kissan.users set status=$1 where id=$2', [input.decision === 'approved' ? 'active' : 'rejected', id])
    const category = 'inspector_' + input.decision
    await client.query('insert into kissan.notifications(user_id,category) values ($1,$2)', [id, category])
    await client.query('insert into kissan.audit_logs(actor_id,subject_id,action) values ($1,$2,$3)', [admin.id, id, category])
  })
  res.status(204).end()
})

app.use('/api', market(account, cookieName))
app.use('/api', notificationStream(account, cookieName))
app.use('/api', settings(account, cookieName))
app.use('/api', catalog(account, cookieName))
app.use('/api', accounts(account, cookieName))
app.use('/api', offers(account, cookieName))
app.use('/api', communication(account, cookieName))
app.use('/api', agreements(account, cookieName))
app.use('/api', documents(account, cookieName))
app.use('/api', feedbackRoutes(account, cookieName))
app.use('/api', disputeEvidence(account, cookieName))
app.use('/api', inspections(account, cookieName))
app.use('/api', evidence(account, cookieName))
app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }))
const errors: express.ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) { next(error); return }
  if (error instanceof HttpError) { res.status(error.status).json({ error: error.code }); return }
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: 'invalid_input', fields: error.issues.map(issue => issue.path.join('.')) })
    return
  }
  if (error.code === '23505' && error.constraint === 'user_credentials_cnic_lookup_key') {
    res.status(409).json({ error: 'duplicate_identity' })
    return
  }
  if (error.status === 400 || error.status === 413) { res.status(error.status).json({ error: 'invalid_input' }); return }
  console.error('API request failed', { code: error.code, name: error.name })
  res.status(500).json({ error: 'server_error' })
}
app.use(errors)
app.listen(Number(process.env.PORT || 4000), () => console.log('KissanKonnect API listening.'))


if (process.env.DATABASE_URL) {
  setInterval(() => void dispatchInspections().catch(error => {
    console.error('Inspection dispatch failed', { code: error.code })
  }), 60000).unref()
  setInterval(() => void expireReservations().catch(error => {
    console.error('Reservation expiry failed', { code: error.code })
  }), 60000).unref()
}