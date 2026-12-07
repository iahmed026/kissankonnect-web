import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { crc32, deflateSync } from 'node:zlib'
import sharp from 'sharp'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

function png(color) {
  const chunk = (name, data) => {
    const header = Buffer.alloc(8)
    header.writeUInt32BE(data.length)
    header.write(name, 4)
    const checksum = Buffer.alloc(4)
    checksum.writeUInt32BE(crc32(Buffer.concat([Buffer.from(name), data])))
    return Buffer.concat([header, data, checksum])
  }
  const width = 640
  const height = 480
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  const scanlines = Buffer.alloc((width + 1) * height, color)
  for (let y = 0; y < height; y++) scanlines[y * (width + 1)] = 0
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR',header),
    chunk('IDAT',deflateSync(scanlines)),chunk('IEND',Buffer.alloc(0))])
}

const availablePort = async () => {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}
const database = new PGlite()
const socket = new PGLiteSocketServer({ db: database, port: await availablePort(), host: '127.0.0.1' })
let processApi
let output = ''
try {
  await database.exec(`create role anon; create role authenticated; create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);`)
  for (const filename of (await readdir('supabase/migrations')).sort()) {
    await database.exec(await readFile('supabase/migrations/' + filename, 'utf8'))
  }
  await socket.start()
  const port = await availablePort()
  const origin = 'http://127.0.0.1:' + port
  const pin = '0Grain!29'
  const runtime = {
    ...process.env, NODE_ENV: 'test', PORT: String(port), WEB_ORIGIN: origin,
    DATABASE_URL: 'postgresql://postgres@' + socket.getServerConn() + '/postgres',
    SESSION_SECRET: randomBytes(32).toString('hex'), DATA_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    CNIC_LOOKUP_KEY: randomBytes(32).toString('hex'), GEMINI_API_KEY: 'fixture', GEMINI_MODEL: 'fixture',
    SUPABASE_URL: 'https://integration-storage.invalid', SUPABASE_SERVICE_ROLE_KEY: 'fixture',
    KK_FAIL_PHOTO: (await sharp(png(40)).flatten({background:'#ffffff'}).jpeg({quality:82}).toBuffer()).toString('base64'),
  }
  const administrator = { name:'Integration Administrator',cnic:'9999999999990' }
  const provision = spawn(process.execPath, ['--import','tsx','apps/api/src/provision.ts'], {
    env: { ...runtime, KK_ADMIN_PASSWORD: pin }, stdio: ['pipe','pipe','pipe'],
  })
  // Readline prompts sequentially. Send each line when its prompt arrives.
  provision.stdout.on('data', chunk => {
    if (chunk.toString().includes('Administrator name:')) provision.stdin.write(administrator.name + '\n')
    if (chunk.toString().includes('Administrator CNIC:')) provision.stdin.end(administrator.cnic + '\n')
  })
  const [provisionExit] = await once(provision,'exit')
  assert.equal(provisionExit,0,'administrator provisioning')
  processApi = spawn(process.execPath, ['--import','tsx','--import','./tests/integration/providers.mjs','apps/api/src/index.ts'],
    { env:runtime, stdio:['ignore','pipe','pipe'] })
  processApi.stderr.on('data',data => {output += data})
  processApi.stdout.on('data',data => {output += data})

  async function call(path, status, { values, cookie, image, foreignOrigin, extraHeaders } = {}) {
    const headers = { ...extraHeaders }
    if (cookie) headers.Cookie = cookie
    if (values !== undefined || image) {
      headers.Origin = foreignOrigin ? 'https://unauthorized.invalid' : origin
      headers['Content-Type'] = image ? 'image/png' : 'application/json'
    }
    const response = await fetch(origin + '/api' + path, {
      method: values !== undefined || image ? 'POST' : 'GET',
      headers, body: image || (values === undefined ? undefined : JSON.stringify(values)),
      signal: AbortSignal.timeout(15000),
    })
    const data = response.status === 204 ? null : await response.json()
    assert.equal(response.status,status,`${path}: ${JSON.stringify(data)}`)
    return { data,cookie:response.headers.get('set-cookie')?.split(';')[0] }
  }
  for (let attempt=0; attempt<40; attempt++) {
    const ready=await fetch(origin+'/api/health').catch(()=>null)
    if (ready?.ok) break
    if (attempt===39) throw new Error('API did not start')
    await new Promise(resolve=>setTimeout(resolve,250))
  }

  const signup = { phone:'03000000000',province:'Punjab',district:'Lahore',tehsil:'Lahore',
    local:'Test City',address:'Integration test address',language:'ur',password:pin,confirm:pin,terms:true }
  const farmer={name:'Integration Farmer',cnic:'9999999999991',role:'farmer'}
  const buyer={name:'Integration Buyer',cnic:'9999999999992',role:'buyer'}
  const officer={name:'Integration Inspector',cnic:'9999999999993',role:'inspector',
    qualificationPhoto:{type:'image/png',data:png(70).toString('base64')},
    details:{qualifications:'Agriculture',experience:'Testing experience',serviceDistrict:'Lahore',radius:20}}
  for (const account of [farmer,buyer,officer]) await call('/auth/register',201,{values:{...signup,...account}})
  await call('/auth/register',409,{values:{...signup,...farmer}})
  await call('/auth/login',403,{values:{cnic:officer.cnic,password:pin}})
  await call('/auth/login',401,{values:{cnic:'9999999999994',password:pin}})
  await call('/auth/login',401,{values:{cnic:'9999999999994',password:pin}})
  await call('/auth/login',401,{values:{cnic:farmer.cnic,password:'WrongPassword!1'}})
  async function signIn(actor) {
    const result=await call('/auth/login',200,{values:{cnic:actor.cnic,password:pin}})
    assert.ok(result.cookie)
    return result.cookie
  }
  const farmerCookie=await signIn(farmer), buyerCookie=await signIn(buyer), adminCookie=await signIn(administrator)
  await call('/admin/applications',403,{cookie:buyerCookie})
  const {data:apps}=await call('/admin/applications',200,{cookie:adminCookie})
  const qualification=origin+'/api/admin/applications/'+apps[0].id+'/qualification'
  assert.equal((await fetch(qualification,{headers:{Cookie:buyerCookie}})).status,403)
  const certificate=await fetch(qualification,{headers:{Cookie:adminCookie}})
  assert.equal(certificate.status,200)
  assert.equal(certificate.headers.get('Content-Type'),'image/jpeg')
  await certificate.arrayBuffer()
  assert.equal((await call('/marketplace/settings',200,{cookie:farmerCookie})).data.first_inspection_fee_pkr,900)
  await call('/marketplace/settings',403,{cookie:buyerCookie,values:{fee:900,reservation:1440,assignment:30,crops:['wheat','rice','maize']}})
  await call('/marketplace/settings',204,{cookie:adminCookie,values:{fee:900,reservation:1440,assignment:30,crops:['wheat','rice','maize']}})
  await call('/admin/applications/'+apps[0].id,204,{cookie:adminCookie,values:{decision:'approved'}})
  const officerCookie=await signIn(officer)
  await call('/inspections/availability',204,{cookie:officerCookie,values:{available:true,latitude:31.5,longitude:74.3}})
  await call('/auth/logout',403,{cookie:buyerCookie,values:{},foreignOrigin:true})
  console.log('Accounts, approval, independent sessions, origin and role checks passed.')

  const listing={crop:'wheat',variety:'Test Wheat',harvestDate:'2025-05-01',quantity:'120',
    unit:'maund',unitPrice:'3500',district:'Lahore',storage:'Dry sacks',packaging:'Sacks',description:'Test crop'}
  const location={latitude:31.51,longitude:74.31}
  const {data:crop}=await call('/crops',201,{cookie:farmerCookie,values:{...listing,location}})
  const base='/crops/'+crop.id
  const publish=()=>call(base+'/publish',204,{cookie:farmerCookie,values:{}})
  await call(base+'/publish',409,{cookie:farmerCookie,values:{}})
  await call(base+'/draft',403,{cookie:buyerCookie})
  await call(base+'/draft',200,{cookie:farmerCookie,values:{...listing,description:'Updated test crop'}})
  const {data:locatedDraft}=await call(base+'/draft',200,{cookie:farmerCookie})
  assert.equal(Number(locatedDraft.latitude),location.latitude)
  assert.equal(Number(locatedDraft.longitude),location.longitude)
  await call(base+'/photos/2',409,{cookie:farmerCookie,image:png(20)})
  assert.equal((await call(base+'/photos/1',200,{cookie:farmerCookie,image:png(40)})).data.passed,false)
  await call(base+'/photos/2',409,{cookie:farmerCookie,image:png(20)})
  for (const stage of [1,2,3]) {
    assert.equal((await call(base+'/photos/'+stage,200,{cookie:farmerCookie,image:png(stage*20)})).data.passed,stage!==2)
    if (stage===2) assert.equal((await call(base+'/photos/2',200,{cookie:farmerCookie,image:png(41)})).data.passed,true)
  }
  assert.equal((await call('/crops',200,{cookie:buyerCookie})).data.length,0)
  await publish()
  assert.equal((await call('/dashboard',200,{cookie:farmerCookie})).data.metrics.listings,1)
  const buyerOverview=(await call('/dashboard',200,{cookie:buyerCookie})).data
  assert.equal(buyerOverview.metrics.listings,1)
  assert.equal(buyerOverview.recent[0].id,crop.id)
  assert.equal((await call('/dashboard',200,{cookie:adminCookie})).data.metrics.listings,1)
  await call('/dashboard',401,{})
  assert.equal((await call('/crops',200,{cookie:buyerCookie})).data[0].id,crop.id)
  await call(base+'/save',204,{cookie:buyerCookie,values:{saved:true}})
  assert.equal((await call('/crops?saved=true&search=Test&maximumPriceKg=100&minimumKg=1000',200,{cookie:buyerCookie})).data[0].id,crop.id)
  assert.equal((await call('/crops?maximumPriceKg=1',200,{cookie:buyerCookie})).data.length,0)
  await call(base+'/visibility',204,{cookie:farmerCookie,values:{action:'pause'}})
  assert.equal((await call('/crops',200,{cookie:buyerCookie})).data.length,0)
  await call(base+'/visibility',204,{cookie:farmerCookie,values:{action:'resume'}})
  console.log('Draft, sequential photo gate, failure retry and buyer visibility passed (Gemini and Storage mocked).')

  const {data:inspection}=await call('/inspections',201,{cookie:farmerCookie,
    values:{listingId:crop.id,latitude:31.51,longitude:74.31,feeAccepted:900}})
  const officerOverview=(await call('/dashboard',200,{cookie:officerCookie})).data
  assert.equal(officerOverview.metrics.incoming,1)
  assert.equal(officerOverview.recent[0].title,'wheat')
  const job='/inspections/'+inspection.id+'/action'
  await call(job,204,{cookie:officerCookie,values:{action:'accept'}})
  await call(job,204,{cookie:officerCookie,values:{action:'arrive'}})
  await call('/inspections/'+inspection.id+'/photos',201,{
    cookie:officerCookie,image:png(100),extraHeaders:{'X-Captured-At':new Date().toISOString()},
  })
  await call(job,204,{cookie:officerCookie,values:{action:'submit',report:{
    sampling:'Composite sample',sampleSize:'500 g',appearance:'Uniform',moisture:null,moistureMethod:null,
    damaged:'1.25',foreignMatter:'0.5',insects:'None seen',discoloration:'None seen',odor:'Normal',
    storage:'Dry sacks',packaging:'Intact',observations:'Fixture observations',grade:'Inspector recommendation',comments:'',
  }}})
  assert.ok((await call(base+'/report',200,{cookie:buyerCookie})).data.details)
  console.log('GPS assignment, officer acceptance, arrival, evidence and report visibility passed.')

  const {data:offer}=await call('/offers',201,{cookie:buyerCookie,values:{listingId:crop.id,quantity:'20',unitPrice:'3400'}})
  await call('/offers/'+offer.id,204,{cookie:farmerCookie,values:{action:'counter',revision:1,quantity:'20',unitPrice:'3450'}})
  await call('/offers/'+offer.id,409,{cookie:buyerCookie,values:{action:'accept',revision:1}})
  await call('/offers/'+offer.id,204,{cookie:buyerCookie,values:{action:'accept',revision:2}})
  const {data:[draft]}=await call('/agreements',200,{cookie:buyerCookie})
  const address={destination:'Test delivery city',deadline:'2027-03-20',responsibility:'Buyer collects',
    method:'Cash on delivery',quality:'Per inspection report',cancellation:'By mutual agreement',resolution:'Resolve directly',
    quantityTolerance:'Weigh at the collection site',packaging:'40 kg sacks',inspection:'Inspect before loading',
    transportCosts:'Buyer pays freight and assumes risk at pickup',deliveryExceptions:'Call to reschedule if access is blocked',
    paymentSchedule:'Full payment at pickup',additionalConditions:'Bring weighing slip'}
  assert.equal(draft.document.templateVersion,'4.0')
  const acceptance='/agreements/'+draft.id+'/accept'
  await call(acceptance,204,{cookie:buyerCookie,values:{...buyer,password:pin,accepted:true,delivery:address}})
  const {data:[review]}=await call('/agreements',200,{cookie:farmerCookie})
  assert.deepEqual(review.document.delivery,address)
  await call(acceptance,204,{cookie:farmerCookie,values:{...farmer,password:pin,accepted:true,hash:review.document_hash}})
  await call('/offers/'+offer.id,409,{cookie:farmerCookie,values:{action:'cancel',revision:3}})
  const {data:[active]}=await call('/agreements',200,{cookie:buyerCookie})
  assert.equal(active.document_hash,review.document_hash)
  const order='/orders/'+active.order_id+'/action'
  await call(order,409,{cookie:buyerCookie,values:{action:'payment_received',confirmed:true}})
  await call(order,204,{cookie:buyerCookie,values:{action:'buyer_confirmed',confirmed:true}})
  await call(order,204,{cookie:farmerCookie,values:{action:'payment_received',confirmed:true}})
  await call(order,409,{cookie:farmerCookie,values:{action:'payment_received',confirmed:true}})
  const {data:[completed]}=await call('/agreements',200,{cookie:adminCookie})
  assert.equal(completed.receipt.total,'69000.00')
  await call('/reviews/order/'+active.order_id,201,{cookie:buyerCookie,values:{
    scores:{communication:4,overall:5,quality:4,accuracy:5,delivery:5},feedback:'Test feedback',
  }})
  await call('/reviews/inspection/'+inspection.id,201,{cookie:farmerCookie,values:{
    scores:{communication:4,overall:5,professionalism:4,punctuality:5,process:5},feedback:'Test feedback',
  }})
  const {data:[stock]}=await call('/crops',200,{cookie:farmerCookie})
  assert.equal(Number(stock.sold),20)
  assert.equal(Number(stock.reserved),0)
  assert.equal(Number(stock.available),100)
  await call('/messages/'+offer.id,404,{cookie:officerCookie})
  await call('/messages/'+offer.id,201,{cookie:buyerCookie,values:{body:'Where is the delivery pickup?'}})
  assert.equal((await call('/messages/'+offer.id,200,{cookie:farmerCookie})).data.length,1)
  await call('/disputes',201,{cookie:farmerCookie,values:{
    kind:'inspection',referenceId:inspection.id,category:'other',description:'Fixture dispute for review.',
  }})
  assert.equal((await call('/disputes',200,{cookie:buyerCookie})).data.length,0)
  const {data:[complaint]}=await call('/disputes',200,{cookie:adminCookie})
  await call('/disputes/'+complaint.id+'/evidence',201,{cookie:farmerCookie,image:png(120)})
  const {data:[evidence]}=await call('/disputes/'+complaint.id+'/evidence',200,{cookie:adminCookie})
  const hiddenEvidence=await fetch(origin+'/api/dispute-evidence/'+evidence.id,{headers:{Cookie:buyerCookie}})
  assert.equal(hiddenEvidence.status,404)
  await call('/admin/reviews/farmer/'+active.order_id,204,{cookie:adminCookie,values:{reason:'Test moderation decision'}})
  assert.equal((await call('/crops',200,{cookie:buyerCookie})).data[0].rating_count,0)
  await call('/disputes/'+complaint.id,204,{cookie:adminCookie,values:{status:'resolved',response:'Administrator reviewed the fixture.'}})
  assert.equal((await call('/disputes',200,{cookie:farmerCookie})).data[0].status,'resolved')
  await call('/auth/recovery',202,{values:{cnic:farmer.cnic}})
  const {data:[recovery]}=await call('/admin/recovery',200,{cookie:adminCookie})
  const {data:{token}}=await call('/admin/recovery/'+recovery.id,200,{cookie:adminCookie,values:{
    decision:'approved',manuallyReviewed:true,note:'Account manually reviewed for test fixture.',
  }})
  const reset={token,password:'0Harvest!29',confirm:'0Harvest!29'}
  await call('/auth/reset',204,{values:reset})
  await call('/auth/reset',409,{values:reset})
  await call('/auth/session',401,{cookie:farmerCookie})
  if(process.env.KK_TEST_PDF==='1'){
    const paths=[['agreement',active.id],['receipt',active.order_id],['inspection',inspection.id]]
    for(const [kind,id] of paths){
      const url=origin+'/api/documents/'+kind+'/'+id
      const forbidden=await fetch(url,{headers:{Cookie:officerCookie}})
      assert.equal(forbidden.status,kind==='inspection'?200:404)
      const result=await fetch(url,{headers:{Cookie:buyerCookie},signal:AbortSignal.timeout(30000)})
      assert.equal(result.status,200,await result.clone().text().then(text=>text.slice(0,120)))
      assert.match(result.headers.get('content-type'),/^application\/pdf/)
      const bytes=Buffer.from(await result.arrayBuffer())
      assert.equal(bytes.subarray(0,4).toString(),'%PDF')
      const cached=await fetch(url,{headers:{Cookie:buyerCookie}})
      assert.deepEqual(Buffer.from(await cached.arrayBuffer()),bytes)
      if(process.env.KK_TEST_PDF_DIR) await writeFile(process.env.KK_TEST_PDF_DIR+'/'+kind+'.pdf',bytes)
    }
    console.log('Authorized agreement, receipt and inspection PDF rendering and cache passed (Storage mocked).')
  }
  await call('/auth/logout',204,{cookie:buyerCookie,values:{}})
  await call('/auth/session',401,{cookie:buyerCookie})
  console.log('Offer countering, stock reservation, two-party agreement and payment, receipt, ratings, private messaging, dispute resolution and single-use recovery passed.')
} catch (error) {
  console.error(output)
  throw error
} finally {
  if (processApi && processApi.exitCode === null) {
    const exited=once(processApi,'exit')
    processApi.kill()
    await exited
  }
  await socket.stop()
  await database.close()
}

