import { expect, test } from '@playwright/test'

const id = '12345678-1234-4123-8123-123456789abc'
const terms = {
  option: 'farm_pickup', address: 'Test farm', expectedDate: '2027-03-20', quality: 'Grade 1',
  arranger: 'buyer', payer: 'buyer', transport: '0', paymentMethod: 'Bank transfer',
  paymentDeadline: '2027-03-20', advance: '0', charges: [],
}

test('buyer confirms receipt from the dashboard on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/actions')) return route.fulfill({ status: 204 })
    const records: Record<string, unknown> = {
      '/api/auth/session': { id: 'buyer-fixture', name: 'Buyer', role: 'buyer', language: 'en' },
      '/api/marketplace/settings': { supported_crops: ['wheat'] },
      '/api/agreements': [{
        id, reference: '1', created_at: '2026-12-07T00:00:00Z', status: 'active',
        is_buyer: true, is_farmer: false, order_id: id, order_reference: '1', order_status: 'active', active_version: 1,
        document: { templateVersion: 'managed-v1', farmer: 'Farmer', buyer: 'Buyer', crop: 'wheat',
          variety: 'Test wheat', quantity: '20', unit: 'kg', total: '2000.00', unitPrice: '100.00', bidId: id },
        versions: [{ version: 1, terms, issued_at: '2026-12-07T00:00:00Z', signatures: [], pdf_ready: true }],
        ledger: [{ id, role: 'farmer', detail: { kind: 'shipment', quantity: '10' }, created_at: '2026-12-07T00:00:00Z' }],
        disputes: [],
      }],
    }
    return route.fulfill({ json: records[path] ?? [] })
  })
  await page.goto('/buyer#agreements')
  await expect(page.getByRole('heading', { name: 'Purchase Agreements' })).toBeVisible()
  await page.locator('summary').filter({ hasText: /^Confirm receipt$/ }).click()
  const form=page.locator('form').filter({has:page.getByRole('button',{name:'Confirm receipt',exact:true})})
  await form.getByLabel('Date and time').fill('2027-03-20T12:00')
  await form.getByLabel('Quantity (kg)').fill('10')
  await form.getByLabel('Crop condition').fill('Good')
  const request = page.waitForRequest(req => req.url().endsWith('/actions'))
  await form.getByRole('button', { name: 'Confirm receipt' }).click()
  expect((await request).postDataJSON()).toMatchObject({ version: 1, action: {
    kind: 'receipt', shipmentId: id, quantity: '10', matches: true, condition: 'Good',
  } })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('public agreement verification renders in English and Urdu', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ status: 401, json: { error: 'unauthorized' } }))
  await page.route('**/api/agreement-verification/**', route => route.fulfill({ json: {
    reference: '1', version: 2, issued_at: '2026-12-07T00:00:00Z', status: 'active', superseded: true,
  } }))
  await page.goto('/verify-agreement/' + id)
  await expect(page.getByRole('heading', { name: 'Agreement verification' })).toBeVisible()
  await expect(page.getByText('AG-1', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'اردو' }).click()
  await expect(page.getByRole('heading', { name: 'معاہدے کی تصدیق' })).toBeVisible()
  await expect(page.getByText('ہاں', { exact: true })).toBeVisible()
})

test('each party can download the agreement after the second approval', async ({page}) => {
  let role: 'buyer'|'farmer'='buyer'
  const signatures: {role:string;accepted_at:string;method:string}[]=[]
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname
    const issued=signatures.length===2
    if(path==='/api/auth/session') return route.fulfill({json:{id:role,name:role==='buyer'?'Buyer':'Farmer',role,language:'en'}})
    if(path==='/api/marketplace/settings') return route.fulfill({json:{supported_crops:['wheat']}})
    if(path.endsWith('/consent')){
      signatures.push({role,accepted_at:'2026-12-07T00:00:00Z',method:'account_password'})
      return signatures.length===2?route.fulfill({json:{issued:1}}):route.fulfill({status:204})
    }
    if(path.endsWith('/pdf')) return route.fulfill({contentType:'application/pdf',body:'%PDF-test'})
    if(path==='/api/agreements') return route.fulfill({json:[{
      id,reference:'2',created_at:'2026-12-07T00:00:00Z',status:issued?'active':'awaiting_buyer',
      is_buyer:role==='buyer',is_farmer:role==='farmer',
      document:{templateVersion:'managed-v1',farmer:'Farmer',buyer:'Buyer',crop:'wheat',variety:'Test wheat',
        quantity:'20',unit:'kg',total:'2000.00',unitPrice:'100.00',bidId:id},
      versions:[{version:1,terms,signatures,issued_at:issued?'2026-12-07T00:00:00Z':null}],ledger:[],disputes:[],
    }]})
    return route.fulfill({json:[]})
  })
  async function openAgreement() {
    await page.goto('/'+role+'#agreements')
    await page.locator('summary').filter({hasText:/^AG-2/}).click()
  }
  async function accept() {
    await page.getByRole('button',{name:'Go to my approval'}).click()
    await page.getByLabel('Registered CNIC').fill('9999999700011')
    await page.getByLabel('Account password').fill('Test-password-1')
    await page.getByLabel('I accept this version').check()
    await page.getByRole('button',{name:'Authenticate and accept'}).click()
  }
  await openAgreement()
  await accept()
  await expect(page.getByText('The other party still needs to accept this version.',{exact:false})).toBeVisible()
  await expect(page.getByRole('button',{name:'Download agreement PDF'})).toHaveCount(0)
  role='farmer'
  await openAgreement()
  await accept()
  async function download() {
    const result=page.waitForEvent('download')
    await page.getByRole('button',{name:'Download agreement PDF'}).click()
    expect((await result).suggestedFilename()).toBe('AG-2-v1.pdf')
  }
  await download()
  role='buyer'
  await openAgreement()
  await download()
})

test('buyer gets an actionable shared transport error, then saves corrected terms for review', async ({page}) => {
  let stored: Record<string,unknown> | undefined
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/api/auth/session') return route.fulfill({json:{id:'buyer-fixture',name:'Buyer',role:'buyer',language:'en'}})
    if(path==='/api/marketplace/settings') return route.fulfill({json:{supported_crops:['wheat']}})
    if(path.endsWith('/versions')){
      stored=route.request().postDataJSON()
      return route.fulfill({status:201,json:{version:1}})
    }
    if(path==='/api/agreements') return route.fulfill({json:[{
      id,reference:'2',created_at:'2026-12-07T00:00:00Z',status:'awaiting_buyer',is_buyer:true,is_farmer:false,
      document:{templateVersion:'managed-v1',farmer:'Farmer',buyer:'Buyer',crop:'wheat',variety:'Test wheat',
        quantity:'20',unit:'kg',total:'2000.00',unitPrice:'100.00',bidId:id,farmerRecord:{address:'Test farm'}},
      versions:stored?[{version:1,terms:stored.terms,issued_at:null,signatures:[]}]:[],ledger:[],disputes:[],
    }]})
    return route.fulfill({json:[]})
  })
  await page.goto('/buyer#agreements')
  await page.locator('summary').filter({hasText:/^AG-2/}).click()
  await page.getByText('Enter agreement terms',{exact:true}).click()
  await page.getByLabel('Expected date').fill('2027-03-20')
  await page.getByLabel('Agreed grade or quality').fill('Grade 1')
  await page.getByLabel('Off-platform payment method').fill('Bank transfer')
  await page.getByLabel('Payment deadline').fill('2027-03-20')
  await page.getByLabel('Who will pay transport charges?').selectOption('shared')
  await page.getByLabel('Transport charges (PKR)').fill('100')
  await page.getByLabel('Farmer share (PKR)').fill('40')
  await page.getByLabel('Buyer share (PKR)').fill('50')
  await page.getByRole('button',{name:'Save terms for review'}).click()
  await expect(page.getByRole('alert')).toContainText('Together they must equal the total transport charge.')
  expect(stored).toBeUndefined()
  await page.getByLabel('Buyer share (PKR)').fill('60')
  await page.getByRole('button',{name:'Save terms for review'}).click()
  await expect(page.getByText('Terms saved for review.',{exact:false})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Version 1 · Pending acceptance'})).toBeVisible()
  expect(stored).toMatchObject({baseVersion:0,terms:{transport:'100',farmerShare:'40',buyerShare:'60'}})
})
