import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const transcript='میرے پاس فیصل آباد میں 50 من 1121 باسمتی چاول ہیں۔ قیمت 4,500 روپے فی من ہے۔'
const listing={crop:'rice',variety:'Basmati 1121',quantity:'50',unit:'maund',unitPrice:'4500',locationLabel:'Faisalabad'}

async function mockAssistant(page:Page) {
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/api/assistant/voice') return route.fulfill({contentType:'application/sdp',body:'v=0'})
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
  await assistant.getByLabel('اپنا سوال لکھیں').fill('50 maunds of Basmati 1121 rice in Faisalabad at PKR 4500 per maund')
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


test('real-time Urdu voice uses the authenticated assistant and supports interruptions',async({page})=>{
  await page.setViewportSize({width:390,height:850})
  await page.addInitScript(()=>{
    const track={stop:()=>window.dispatchEvent(new Event('microphone-stopped'))}
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>({
      getTracks:()=>[track],getAudioTracks:()=>[track],
    })})
    Object.defineProperty(window,'RTCPeerConnection',{value:class {
      channel={
        readyState:'open',
        onopen:()=>{},
        onmessage:(()=>{}) as (event:{data:string})=>void,
        send:(data:string)=>window.dispatchEvent(new CustomEvent('realtime-sent',{detail:JSON.parse(data)})),
        close:()=>{},
      }
      createDataChannel() {
        window.addEventListener('realtime-event',event=>this.channel.onmessage({data:JSON.stringify((event as CustomEvent).detail)}))
        return this.channel
      }
      addTrack() {}
      async createOffer(){return {type:'offer',sdp:'v=0'}}
      async setLocalDescription(){}
      async setRemoteDescription(){this.channel.onopen()}
      close(){}
    }})
  })
  await mockAssistant(page)
  await page.goto('/farmer#crops')
  await page.getByRole('button',{name:'List Crop by Voice',exact:true}).click()
  const assistant=page.getByRole('region',{name:'زرعی معاون'})
  await expect(assistant).toHaveAttribute('dir','rtl')
  await expect(assistant.getByRole('combobox')).toHaveCount(0)
  const connect=page.waitForRequest(req=>req.url().endsWith('/api/assistant/voice'))
  await assistant.getByRole('button',{name:'صوتی گفتگو شروع کریں'}).click()
  expect((await connect).postDataJSON()).toMatchObject({sdp:'v=0'})
  await expect(assistant.getByText('معاون سن رہا ہے۔')).toBeVisible()
  const firstTurn=page.waitForRequest(req=>req.url().endsWith('/api/assistant')&&req.method()==='POST')
  await page.evaluate(words=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{
    type:'response.function_call_arguments.done',name:'ask_farmer_assistant',call_id:'first',arguments:JSON.stringify({message:words}),
  }})),transcript)
  expect((await firstTurn).postDataJSON()).toMatchObject({message:transcript,language:'ur'})
  await expect(assistant.getByText('کٹائی کی تاریخ کیا ہے؟')).toBeVisible()
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{type:'output_audio_buffer.started'}})))
  await expect(assistant.getByText('معاون جواب دے رہا ہے۔ آپ درمیان میں بول سکتے ہیں۔')).toBeVisible()
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{type:'input_audio_buffer.speech_started'}})))
  await expect(assistant.getByText('معاون سن رہا ہے۔')).toBeVisible()
  const secondTurn=page.waitForRequest(req=>req.url().endsWith('/api/assistant')&&req.method()==='POST')
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{
    type:'response.function_call_arguments.done',name:'ask_farmer_assistant',call_id:'second',arguments:'{"message":"quantity 60 kar dein"}',
  }})))
  expect((await secondTurn).postDataJSON()).toMatchObject({message:'quantity 60 kar dein',draft:{variety:'Basmati 1121'}})
  await expect(assistant.getByText('quantity 60 kar dein',{exact:true})).toBeVisible()
  await page.evaluate(()=>window.addEventListener('microphone-stopped',()=>document.body.setAttribute('data-microphone-stopped','yes'),{once:true}))
  await assistant.getByRole('button',{name:'صوتی گفتگو بند کریں'}).click()
  await expect(page.locator('body')).toHaveAttribute('data-microphone-stopped','yes')
  await assistant.getByRole('button',{name:'جائزے کے لیے فصل کا فارم بھریں'}).click()
  await expect(page.locator('#crops form').getByLabel('Quantity',{exact:true})).toHaveValue('60')
})

test('a denied microphone leaves Urdu typing usable',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('Denied','NotAllowedError')}})
  })
  await mockAssistant(page)
  await page.goto('/farmer#crops')
  await page.getByRole('button',{name:'List Crop by Voice',exact:true}).click()
  const assistant=page.getByRole('region',{name:'زرعی معاون'})
  await assistant.getByRole('button',{name:'صوتی گفتگو شروع کریں'}).click()
  await expect(assistant.getByText('صوتی گفتگو دستیاب نہیں۔ آپ لکھ کر پوچھ سکتے ہیں۔')).toBeVisible()
  await assistant.getByLabel('اپنا سوال لکھیں').fill('List Basmati rice')
  await assistant.getByRole('button',{name:'بھیجیں',exact:true}).click()
  await expect(assistant.getByText('کٹائی کی تاریخ کیا ہے؟')).toBeVisible()
})
