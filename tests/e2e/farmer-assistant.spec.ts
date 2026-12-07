import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const transcript='میرے پاس فیصل آباد میں 50 من 1121 باسمتی چاول ہیں۔ قیمت 4,500 روپے فی من ہے۔'
const listing={crop:'rice',variety:'Basmati 1121',quantity:'50',unit:'maund',unitPrice:'4500',locationLabel:'Faisalabad'}

async function mockAssistant(page:Page) {
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname
    if (path==='/api/assistant') {
      const body=route.request().postDataJSON()
      return route.fulfill({json:{text:body.language==='ur'?'کٹائی کی تاریخ کیا ہے؟':'What is the harvest date?',
        destination:'crops',patch:body.message.includes('60')?{quantity:'60'}:listing,
        missing:['harvestDate','storage','packaging','description'],expense:{},estimate:null,note:null,sources:[],topic:'listing'}})
    }
    const json=path==='/api/auth/session'?{id:'farmer-assistant',name:'Farmer',role:'farmer',language:'en'}:
      path==='/api/dashboard'?{metrics:{},recent:[]}:path==='/api/marketplace/settings'?{supported_crops:['wheat','rice','maize']}:[]
    return route.fulfill({json})
  })
}

test('typed listing review applies fields, keeps missing values blank and recovers after reload',async({page})=>{
  await mockAssistant(page)
  await page.goto('/farmer#crops')
  await page.getByRole('button',{name:'زرعی معاون',exact:true}).click()
  const assistant=page.getByRole('region',{name:'زرعی معاون'})
  await assistant.getByLabel('سوال یا قابل ترمیم صوتی عبارت').fill('50 maunds of Basmati 1121 rice in Faisalabad at PKR 4500 per maund')
  await assistant.getByRole('button',{name:'بھیجیں',exact:true}).click()
  await expect(assistant.getByRole('heading',{name:'فصل کے مسودے کا جائزہ'})).toBeVisible()
  await expect(assistant.getByText(/ابھی درکار ہے/)).toContainText('کٹائی کی تاریخ')
  await assistant.getByRole('button',{name:'جائزے کے لیے فصل کا فارم بھریں'}).click()
  const form=page.locator('#crops form')
  await expect(form.getByRole('button',{name:'Rice'})).toHaveAttribute('aria-pressed','true')
  await expect(form.getByLabel('Variety')).toHaveValue('Basmati 1121')
  await expect(form.getByLabel('Quantity',{exact:true})).toHaveValue('50')
  await expect(form.getByLabel('Price per unit (PKR)',{exact:true})).toHaveValue('4500')
  await expect(form.locator('select[name="unit"]')).toHaveValue('maund')
  await expect(form.getByLabel('Location name')).toHaveValue('Faisalabad')
  await expect(form.getByLabel('Harvest date')).toHaveValue('')
  await page.reload()
  await expect(form.getByLabel('Quantity',{exact:true})).toHaveValue('50')
  await expect(form.getByLabel('Location name')).toHaveValue('Faisalabad')
  await expect(page.getByRole('button',{name:'Publish listing'})).toHaveCount(0)
})

test('Urdu hands-free voice sends a turn, plays its reply, and listens again',async({page})=>{
  await page.setViewportSize({width:390,height:850})
  await page.addInitScript(()=>{
    Object.defineProperty(window,'SpeechRecognition',{value:class {
      lang=''
      onresult?: (e:unknown)=>void
      onend?: ()=>void
      start() {
        window.addEventListener('fixture-voice',event=>{
          this.onresult?.({results:[[{transcript:(event as CustomEvent).detail}]]})
          this.onend?.()
        },{once:true})
      }
      abort() {this.onend?.()}
    }})
    Object.defineProperty(window,'speechSynthesis',{value:{
      speak(utterance:SpeechSynthesisUtterance) {
        window.addEventListener('fixture-reply-done',()=>utterance.onend?.(new Event('end') as SpeechSynthesisEvent),{once:true})
      },
      cancel() {},
    }})
  })
  await mockAssistant(page)
  await page.goto('/farmer#crops')
  await page.getByRole('button',{name:'List Crop by Voice',exact:true}).click()
  const assistant=page.getByRole('region',{name:'زرعی معاون'})
  await expect(assistant).toHaveAttribute('dir','rtl')
  await expect(assistant.getByRole('combobox')).toHaveCount(0)
  await assistant.getByRole('button',{name:'صوتی گفتگو شروع کریں'}).click()
  await expect(assistant.getByText('مائیک ریکارڈ کر رہا ہے۔')).toBeVisible()
  const firstTurn=page.waitForRequest(req=>req.url().endsWith('/api/assistant')&&req.method()==='POST')
  await page.evaluate(words=>window.dispatchEvent(new CustomEvent('fixture-voice',{detail:words})),transcript)
  expect((await firstTurn).postDataJSON()).toMatchObject({message:transcript,language:'ur'})
  await expect(assistant.getByText('معاون جواب پڑھ رہا ہے۔')).toBeVisible()
  await expect(assistant.getByText('مائیک ریکارڈ کر رہا ہے۔')).toHaveCount(0)
  await page.evaluate(()=>window.dispatchEvent(new Event('fixture-reply-done')))
  await expect(assistant.getByText('مائیک ریکارڈ کر رہا ہے۔')).toBeVisible({timeout:7000})
  const secondTurn=page.waitForRequest(req=>req.url().endsWith('/api/assistant')&&req.method()==='POST')
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('fixture-voice',{detail:'quantity 60 kar dein'})))
  expect((await secondTurn).postDataJSON()).toMatchObject({message:'quantity 60 kar dein',draft:{variety:'Basmati 1121'}})
  await expect(assistant.getByText('معاون جواب پڑھ رہا ہے۔')).toBeVisible()
  await assistant.getByRole('button',{name:'صوتی گفتگو بند کریں'}).click()
  await assistant.getByRole('button',{name:'جائزے کے لیے فصل کا فارم بھریں'}).click()
  const form=page.locator('#crops form')
  await expect(form.getByLabel('Quantity',{exact:true})).toHaveValue('60')
  await expect(form.getByLabel('Price per unit (PKR)')).toHaveValue('4500')
})

test('a denied microphone leaves the text composer usable',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(window,'SpeechRecognition',{value:class {
      onerror?:()=>void
      onend?:()=>void
      start() {this.onerror?.();this.onend?.()}
      abort() {this.onend?.()}
    }})
  })
  await mockAssistant(page)
  await page.goto('/farmer#crops')
  await page.getByRole('button',{name:'List Crop by Voice',exact:true}).click()
  const assistant=page.getByRole('region',{name:'زرعی معاون'})
  await assistant.getByRole('button',{name:'صوتی گفتگو شروع کریں'}).click()
  await expect(assistant.getByText('مائیک دستیاب نہیں۔ آپ لکھ سکتے ہیں۔')).toBeVisible()
  await assistant.getByLabel('سوال یا قابل ترمیم صوتی عبارت').fill('List Basmati rice')
  await assistant.getByRole('button',{name:'بھیجیں',exact:true}).click()
  await expect(assistant.getByText('کٹائی کی تاریخ کیا ہے؟')).toBeVisible()
})
