import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { randomBytes, randomUUID } from 'node:crypto'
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
const socket = new PGLiteSocketServer({ db: database, port: await availablePort(), host: '127.0.0.1', maxConnections: 5 })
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
    FARMER_MARKET_RATES_URL:'https://integration-markets.invalid',FARMER_OPEN_METEO:'false',OPENAI_API_KEY:'fixture',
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
    const data = response.status === 204 ? null : response.headers.get('content-type')?.startsWith('image/')
      ? await response.arrayBuffer() : await response.json()
    assert.equal(response.status,status,`${path}: ${JSON.stringify(data)}`)
    return { data,cookie:response.headers.get('set-cookie')?.split(';')[0],headers:response.headers }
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
    unit:'maund',unitPrice:'3500',storage:'Dry sacks',packaging:'Sacks',description:'Test crop'}
  const location={latitude:31.51,longitude:74.31}
  const {data:crop}=await call('/crops',201,{cookie:farmerCookie,values:{...listing,location}})
  const base='/crops/'+crop.id
  await call(base+'/publish',409,{cookie:farmerCookie,values:{}})
  await call(base+'/draft',403,{cookie:buyerCookie})
  await call(base+'/draft',200,{cookie:farmerCookie,values:{...listing,description:'Updated test crop'}})
  const {data:locatedDraft}=await call(base+'/draft',200,{cookie:farmerCookie})
  assert.equal(locatedDraft.district,signup.district)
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
  const { data: [farmerListing] } = await call('/crops',200,{cookie:farmerCookie})
  assert.deepEqual(farmerListing.ai_inspection.map(photo=>photo.stage),[1,2,3])
  assert.ok(farmerListing.ai_inspection.every(photo=>photo.observations==='Integration fixture'))
  assert.equal(farmerListing.ai_visual_grade,'B')
  const checkedPhoto='/crops/photos/'+farmerListing.ai_inspection[0].photoId
  assert.ok((await call(checkedPhoto,200,{cookie:farmerCookie})).data.byteLength>0)
  await call(checkedPhoto,404,{cookie:buyerCookie})
  const {data:publication}=await call('/assistant',200,{cookie:farmerCookie,
    values:{message:'فصل KK-'+crop.reference+' شائع کریں اور معائنہ بھی کروائیں'}})
  assert.match(publication.confirmation.summary,new RegExp('KK-'+crop.reference))
  const confirmation={token:publication.confirmation.token}
  assert.equal((await call('/crops',200,{cookie:buyerCookie})).data.length,0)
  await call('/assistant/confirm-publication',403,{cookie:buyerCookie,values:confirmation})
  await call('/assistant/confirm-publication',409,{cookie:farmerCookie,values:{token:confirmation.token+'x'}})
  const {data:confirmed}=await call('/assistant/confirm-publication',200,{cookie:farmerCookie,values:confirmation})
  assert.equal(confirmed.reference,crop.reference)
  assert.equal(confirmed.inspectAfterPublication,true)
  await call('/assistant/confirm-publication',409,{cookie:farmerCookie,values:confirmation})
  const { data: [buyerListing] } = await call('/crops',200,{cookie:buyerCookie})
  assert.deepEqual(buyerListing.ai_inspection,farmerListing.ai_inspection)
  assert.equal((await call('/crops?aiVerified=true',200,{cookie:buyerCookie})).data[0].id,crop.id)
  assert.equal((await call('/crops?inspected=true',200,{cookie:buyerCookie})).data.length,0)
  assert.equal(buyerListing.ai_visual_grade,'B')
  assert.ok((await call(checkedPhoto,200,{cookie:buyerCookie})).data.byteLength>0)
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
    values:{listingId:crop.id,latitude:31.51,longitude:74.31,feeAccepted:900,address:'Test farm',
      notes:'',quantity:'50',unit:'maund',receipt:png(80).toString('base64'),receiptType:'image/png'}})
  assert.equal((await call('/dashboard',200,{cookie:officerCookie})).data.metrics.incoming,0)
  await call('/inspections/'+inspection.id+'/payment-review',403,{cookie:farmerCookie,values:{decision:'approved'}})
  await call('/inspections/'+inspection.id+'/payment-review',204,{cookie:adminCookie,values:{decision:'approved'}})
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
  const {data:farmerOffers}=await call('/offers',200,{cookie:farmerCookie})
  const offerReference=farmerOffers.find(row=>row.id===offer.id).reference
  const {data:exactOffer}=await call('/offers?offer='+offerReference,200,{cookie:buyerCookie})
  assert.deepEqual(exactOffer.map(row=>row.id),[offer.id])
  await call('/offers?offer='+offerReference,403,{cookie:adminCookie})
  await call('/offers/'+offer.id,204,{cookie:farmerCookie,values:{action:'counter',revision:1,quantity:'20',unitPrice:'3450'}})
  await call('/offers/'+offer.id,409,{cookie:buyerCookie,values:{action:'accept',revision:1}})
  await Promise.all([1,2].map(()=>call('/offers/'+offer.id,204,{cookie:buyerCookie,values:{action:'accept',revision:2}})))
  const {data:drafts}=await call('/agreements',200,{cookie:buyerCookie})
  assert.equal(drafts.length,1)
  const [draft]=drafts
  const address={option:'farm_pickup',address:'Test farm pickup',expectedDate:'2027-03-20',quality:'Agreed Grade 1',
    transport:'0',advance:'1000',paymentMethod:'Bank transfer',paymentDeadline:'2027-03-20'}
  assert.equal(draft.document.templateVersion,'managed-v1')
  assert.equal(draft.document.farmerRecord.cnic,farmer.cnic)
  assert.equal((await call('/agreements',200,{cookie:officerCookie})).data.length,0)
  const agreement='/agreements/'+draft.id
  const details=async cookie=>(await call('/agreements',200,{cookie})).data[0]
  await call(agreement+'/versions',201,{cookie:buyerCookie,values:{baseVersion:0,terms:address}})
  const sign=(cookie,identity,v,status)=>call(agreement+'/consent',status,{cookie,values:{
    ...identity,password:pin,accepted:true,hash:v.hash,version:v.version,
  }})
  const first=(await details(buyerCookie)).versions[0]
  assert.equal(first.terms.payer,'buyer')
  assert.equal(first.terms.arranger,'buyer')
  await sign(officerCookie,officer,first,404)
  await sign(buyerCookie,buyer,first,204)
  await sign(buyerCookie,buyer,first,204)
  assert.equal((await details(farmerCookie)).active_version,null)
  await sign(farmerCookie,farmer,first,200)
  const amendment={...address,option:'farmer_delivery',address:'Buyer warehouse',arranger:'farmer',payer:'shared',
    transport:'300',farmerShare:'100',buyerShare:'200'}
  await call(agreement+'/versions',400,{cookie:farmerCookie,values:{baseVersion:1,terms:{...amendment,buyerShare:'50'}}})
  await call(agreement+'/versions',201,{cookie:farmerCookie,values:{baseVersion:1,terms:amendment}})
  assert.equal((await details(buyerCookie)).active_version,1)
  await sign(buyerCookie,buyer,first,409)
  const second=(await details(buyerCookie)).versions[0]
  await sign(farmerCookie,farmer,second,204)
  await sign(buyerCookie,buyer,second,200)
  await call('/offers/'+offer.id,409,{cookie:farmerCookie,values:{action:'cancel',revision:3}})
  const active=await details(buyerCookie)
  assert.equal(active.active_version,2)
  const {rows:[tokenRow]}=await database.query('select verification_id from kissan.agreement_versions where agreement_id=$1 and version=1',[draft.id])
  const {data:verification}=await call('/agreement-verification/'+tokenRow.verification_id,200,{})
  assert.deepEqual(Object.keys(verification).sort(),['issued_at','reference','status','superseded','version'])
  assert.equal(verification.superseded,true)
  await call('/orders/'+active.order_id+'/action',404,{cookie:buyerCookie,values:{action:'buyer_confirmed',confirmed:true}})
  const action=(cookie,detail,key=randomUUID(),status=204)=>call(agreement+'/actions',status,{cookie,values:{key,version:2,action:detail}})
  const at='2027-03-20T07:00:00.000Z'
  const shipment1=randomUUID(), shipment2=randomUUID(), receipt1=randomUUID(), payment=randomUUID()
  await action(buyerCookie,{kind:'shipment',at,quantity:'10'},randomUUID(),403)
  await action(farmerCookie,{kind:'shipment',at,quantity:'10'},shipment1)
  const receipt={kind:'receipt',shipmentId:shipment1,at,quantity:'10',matches:true,condition:'Good'}
  await action(buyerCookie,receipt,receipt1)
  await action(buyerCookie,receipt,receipt1)
  await action(buyerCookie,receipt,randomUUID(),409)
  for(const cookie of [farmerCookie,buyerCookie]){
    const notes=(await call('/notifications',200,{cookie})).data.filter(n=>n.category==='shipment_received')
    assert.equal(notes.length,1)
    assert.match(notes[0].body,/10\.000/)
  }
  await call('/agreement-actions/'+receipt1+'/evidence',201,{cookie:buyerCookie,image:png(42)})
  const {data:[receiptEvidence]}=await call('/agreement-actions/'+receipt1+'/evidence',200,{cookie:farmerCookie})
  assert.equal((await fetch(origin+'/api/agreement-evidence/'+receiptEvidence.id,{headers:{Cookie:officerCookie}})).status,404)
  await action(farmerCookie,{kind:'shipment',at,quantity:'10'},shipment2)
  await action(buyerCookie,{...receipt,shipmentId:shipment2})
  for(const cookie of [farmerCookie,buyerCookie]){
    const notes=(await call('/notifications',200,{cookie})).data.filter(n=>n.category==='shipment_received')
    assert.equal(notes.length,2)
  }
  await action(buyerCookie,{kind:'payment',at,amount:'69000',method:'Bank transfer'},payment)
  const outcome={kind:'outcome',quantity:'20',condition:'Good',obligationsResolved:true}
  await action(farmerCookie,outcome)
  await action(buyerCookie,outcome)
  assert.notEqual((await details(farmerCookie)).order_status,'completed')
  await call('/disputes',201,{cookie:buyerCookie,values:{kind:'order',referenceId:active.order_id,
    category:'delivery_problem',description:'Test open delivery dispute.'}})
  await call('/disputes',201,{cookie:farmerCookie,values:{kind:'order',referenceId:active.order_id,
    category:'other',description:'Second dispute for mutual resolution.'}})
  await action(farmerCookie,{kind:'payment_review',paymentId:payment,received:'69000',mismatch:false})
  assert.notEqual((await details(farmerCookie)).order_status,'completed')
  const openDisputes=(await details(farmerCookie)).disputes
  const mutual=openDisputes.find(d=>d.description.startsWith('Second'))
  const resolution={kind:'dispute_resolution',disputeId:mutual.id,resolution:'Both parties reviewed the dispatch record.'}
  await action(farmerCookie,resolution)
  assert.equal((await details(buyerCookie)).disputes.find(d=>d.id===mutual.id).status,'open')
  await action(buyerCookie,resolution)
  assert.equal((await details(farmerCookie)).disputes.find(d=>d.id===mutual.id).status,'resolved')
  const orderDispute=openDisputes.find(d=>d.id!==mutual.id)
  await call('/disputes/'+orderDispute.id,204,{cookie:adminCookie,values:{status:'resolved',response:'Delivery dispute resolved.'}})
  const completed=await details(farmerCookie)
  assert.equal(completed.order_status,'completed')
  assert.equal(completed.receipt.total,'69000.00')
  const farmerAccount=(await call('/auth/session',200,{cookie:farmerCookie})).data
  await call('/assistant/voice',403,{cookie:adminCookie,values:{}})
  await call('/assistant/voice',200,{cookie:buyerCookie,values:{}})
  const {data:buyerSearch}=await call('/assistant',200,{cookie:buyerCookie,
    values:{message:'دستیاب گندم تلاش کریں',language:'en'}})
  assert.equal(buyerSearch.text,'جیمینائی کو گندم کی دستیاب فصلیں مل گئیں۔')
  assert.deepEqual(buyerSearch.navigation,{screen:'crops',filters:{crop:'wheat',minimumKg:'1000'}})
  const voice=await call('/assistant/voice',200,{cookie:farmerCookie,values:{}})
  assert.deepEqual(voice.data,{token:'ephemeral-fixture',expiresAt:9999999999,duration:600})
  await call('/assistant/voice',429,{cookie:farmerCookie,values:{}})
  const ask=async values=>{
    await database.query("delete from kissan.login_limits where scope=$1",['assistant:'+farmerAccount.id])
    return (await call('/assistant',200,{cookie:farmerCookie,values})).data
  }
  const notices=await ask({message:'میری اطلاعات کھولیں'})
  assert.deepEqual(notices.navigation,{screen:'notifications'})
  assert.match(notices.text,/متعلقہ صفحہ کھول دیا/)
  const listingDraft=await ask({message:'I want to list 50 maunds of Basmati rice in Faisalabad at PKR 4500 a maund',language:'en'})
  assert.deepEqual(listingDraft.patch,{crop:'rice',variety:'Basmati 1121',quantity:'50',unit:'maund',unitPrice:'4500',locationLabel:'Faisalabad'})
  assert.ok(listingDraft.missing.includes('harvestDate'))
  assert.ok(!listingDraft.missing.includes('quantity'))
  const urduListing=await ask({message:'میرے پاس فیصل آباد میں 50 من 1121 باسمتی چاول ہیں۔ قیمت 4,500 روپے فی من ہے۔',language:'ur'})
  assert.deepEqual(urduListing.patch,listingDraft.patch)
  const wheat=await ask({message:'میرے پاس فیصل آباد میں ۵۰ من گندم ہے۔ قیمت ۳۲۰۰ روپے فی من ہے۔'})
  assert.deepEqual(wheat.patch,{crop:'wheat',quantity:'50',unit:'maund',unitPrice:'3200',locationLabel:'Faisalabad'})
  assert.deepEqual(wheat.navigation,{screen:'crops'})
  const revised=await ask({message:'۵۰ نہیں، ۶۰ من کر دیں',draft:wheat.patch})
  assert.deepEqual(revised.patch,{quantity:'60'})
  const offersScreen=await ask({message:'میری بولیاں دکھائیں۔'})
  assert.equal(offersScreen.navigation.screen,'offers')
  const publishReview=await ask({message:'لسٹنگ شائع کریں۔',draft:wheat.patch})
  assert.equal(publishReview.navigation.screen,'crops')
  const correction=await ask({message:'quantity 60 kar dein',language:'ur',topic:'listing',draft:listingDraft.patch})
  assert.deepEqual(correction.patch,{quantity:'60'})
  const actual=await ask({message:'کیا خریدار کو فصل مل گئی؟ AG-'+active.reference})
  assert.equal(Number(actual.sources[0].rows[0].received),20)
  assert.equal(Number(actual.sources[0].rows[0].farmer_confirmed_paid),69000)
  assert.match(actual.text,/مکمل فصل وصول/)
  assert.ok(!JSON.stringify(actual.sources).includes(farmer.cnic))
  const unauthorized=await ask({message:'میرا معاہدہ AG-999999999999 کھولیں۔'})
  assert.equal(unauthorized.sources[0].rows.length,0)
  assert.equal(unauthorized.navigation.reference,undefined)
  const estimate=await ask({message:'calculate my break-even at 40000 PKR cost',topic:'expenses'})
  assert.deepEqual(estimate.estimate,{costPerAcre:'20000.00',breakEven:'1600.00',revenue:'112500.00',net:'72500.00',unit:'maund'})
  const rates=await ask({message:'Compare the market rates for rice',topic:'market',options:{crop:'rice'}})
  assert.deepEqual(rates.sources[0].rows.map(row=>row.price_per_kg),['115.00','112.00'])
  const weather=await ask({message:'What is the forecast?',topic:'weather'})
  assert.equal(weather.sources[0].available,false)
  assert.match(weather.text,/unavailable|دستیاب نہیں/)
  const expense={id:randomUUID(),crop:'rice',season:'Kharif 2025',category:'seed',amount:'1500',spentOn:'2025-06-01'}
  await call('/assistant/expenses',403,{cookie:buyerCookie,values:expense})
  await call('/assistant/expenses',201,{cookie:farmerCookie,values:expense})
  await call('/assistant/expenses',200,{cookie:farmerCookie,values:expense})
  assert.equal((await call('/assistant/expenses',200,{cookie:farmerCookie})).data.length,1)
  const buyerHistory=(await call('/assistant/history',200,{cookie:buyerCookie})).data
  assert.deepEqual(buyerHistory.map(turn=>turn.message),['دستیاب گندم تلاش کریں'])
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
  const {data:pickupOffer}=await call('/offers',201,{cookie:buyerCookie,values:{listingId:crop.id,quantity:'4',unitPrice:'3400'}})
  await call('/offers/'+pickupOffer.id,204,{cookie:farmerCookie,values:{action:'accept',revision:1}})
  const pickup=await details(buyerCookie)
  const pickupPath='/agreements/'+pickup.id
  await call(pickupPath+'/versions',201,{cookie:buyerCookie,values:{baseVersion:0,terms:address}})
  const pickupVersion=(await details(buyerCookie)).versions[0]
  for(const [cookie,identity,status] of [[farmerCookie,farmer,204],[buyerCookie,buyer,200]]) {
    await call(pickupPath+'/consent',status,{cookie,values:{...identity,password:pin,accepted:true,
      version:1,hash:pickupVersion.hash}})
  }
  const pickupAction=(cookie,action,key=randomUUID(),status=204)=>call(pickupPath+'/actions',status,{cookie,values:{key,version:1,action}})
  const handover=randomUUID()
  await pickupAction(farmerCookie,{kind:'shipment',at,quantity:'4'},handover)
  await pickupAction(buyerCookie,{kind:'receipt',shipmentId:handover,at,quantity:'3',condition:'Damaged',matches:false},randomUUID(),409)
  await pickupAction(buyerCookie,{kind:'receipt',shipmentId:handover,at,quantity:'3',condition:'Damaged',
    matches:false,discrepancy:'One unit missing and sack damaged'})
  const partial=await ask({message:'کیا خریدار کو فصل مل گئی؟ AG-'+pickup.reference})
  assert.match(partial.text,/وصولی جزوی ہے/)
  await pickupAction(farmerCookie,{kind:'outcome',quantity:'3',condition:'Damaged',obligationsResolved:true},randomUUID(),409)
  const cancel={kind:'cancellation',obligations:'Return the received crop to the farmer. No cash transferred.'}
  await pickupAction(buyerCookie,cancel)
  assert.equal((await details(farmerCookie)).status,'active')
  await pickupAction(farmerCookie,cancel)
  assert.equal((await details(buyerCookie)).status,'cancelled')
  const {rows:[cancelledToken]}=await database.query('select verification_id from kissan.agreement_versions where agreement_id=$1',[pickup.id])
  const {data:cancelledVerification}=await call('/agreement-verification/'+cancelledToken.verification_id,200,{})
  assert.equal(cancelledVerification.status,'cancelled')
  await call('/messages/'+offer.id,404,{cookie:officerCookie})
  await call('/messages/'+offer.id,201,{cookie:buyerCookie,values:{body:'Where is the delivery pickup?'}})
  const thread='/messages/'+offer.id
  const privateMessages=await call(thread,200,{cookie:farmerCookie})
  assert.equal(privateMessages.data.length,1)
  assert.equal(privateMessages.headers.get('X-WhatsApp-Url'),null)
  await call('/profile/marketplace-privacy',204,{cookie:buyerCookie,values:{photo:false,whatsapp:true}})
  assert.equal((await call(thread,200,{cookie:farmerCookie})).headers.get('X-WhatsApp-Url'),'https://wa.me/923000000000')
  assert.equal((await call(thread,200,{cookie:buyerCookie})).headers.get('X-WhatsApp-Url'),null)
  await call('/profile/marketplace-privacy',204,{cookie:buyerCookie,values:{photo:false,whatsapp:false}})
  assert.equal((await call(thread,200,{cookie:farmerCookie})).headers.get('X-WhatsApp-Url'),null)
  await call('/disputes',201,{cookie:farmerCookie,values:{
    kind:'inspection',referenceId:inspection.id,category:'other',description:'Fixture dispute for review.',
  }})
  assert.equal((await call('/disputes',200,{cookie:buyerCookie})).data.filter(d=>d.inspection_reference).length,0)
  const complaint=(await call('/disputes',200,{cookie:adminCookie})).data.find(d=>d.inspection_reference)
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
  if(process.env.KK_TEST_PDF==='1'){
    const paths=[['agreement',active.id],['receipt',active.order_id],['inspection',inspection.id]]
    for(const [kind,id] of paths){
      const url=origin+(kind==='agreement'?'/api/agreement-versions/'+id+'/2/pdf':'/api/documents/'+kind+'/'+id)
      const forbidden=await fetch(url,{headers:{Cookie:officerCookie}})
      assert.equal(forbidden.status,kind==='inspection'?200:404)
      const result=await fetch(url,{headers:{Cookie:buyerCookie},signal:AbortSignal.timeout(30000)})
      assert.equal(result.status,200,await result.clone().text().then(text=>text.slice(0,120)))
      assert.match(result.headers.get('content-type'),/^application\/pdf/)
      const bytes=Buffer.from(await result.arrayBuffer())
      assert.equal(bytes.subarray(0,4).toString(),'%PDF')
      const cached=await fetch(url,{headers:{Cookie:kind==='agreement'?farmerCookie:buyerCookie}})
      assert.deepEqual(Buffer.from(await cached.arrayBuffer()),bytes)
      if(process.env.KK_TEST_PDF_DIR) await writeFile(process.env.KK_TEST_PDF_DIR+'/'+kind+'.pdf',bytes)
    }
    console.log('Authorized agreement, receipt and inspection PDF rendering and cache passed (Storage mocked).')
  }
  await call('/auth/reset',204,{values:reset})
  await call('/auth/reset',409,{values:reset})
  await call('/auth/session',401,{cookie:farmerCookie})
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

