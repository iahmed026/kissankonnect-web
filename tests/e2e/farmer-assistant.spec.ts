import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const transcript='میرے پاس فیصل آباد میں 50 من 1121 باسمتی چاول ہیں۔ قیمت 4,500 روپے فی من ہے۔'
const listing={crop:'rice',variety:'Basmati 1121',quantity:'50',unit:'maund',unitPrice:'4500',locationLabel:'Faisalabad'}

async function mockAssistant(page:Page) {
  await page.route('https://api.openai.com/v1/realtime/calls',route=>route.fulfill({
    headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type',
      'access-control-allow-methods':'POST,OPTIONS','content-type':'application/sdp'},body:'v=0',
  }))
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/api/assistant/voice') return route.fulfill({json:{token:'ephemeral-test',duration:600}})
    if (path==='/api/assistant') {
      const body=route.request().postDataJSON()
      if(body.message.includes('بولیاں')) return route.fulfill({json:{text:'بولیاں کھول دی ہیں۔',destination:'offers',
        navigation:{screen:'offers'},patch:{},missing:[],expense:{},estimate:null,note:null,sources:[],topic:'bids'}})
      return route.fulfill({json:{text:body.language==='ur'?'کٹائی کی تاریخ کیا ہے؟':'What is the harvest date?',
        destination:'crops',patch:body.message.includes('قیمت 4600')?{unitPrice:'4600'}:
          body.message.includes('60')?{quantity:'60'}:listing,
        missing:['harvestDate','storage','packaging','description'],expense:{},estimate:null,note:null,sources:[],topic:'listing'}})
    }
    const json=path==='/api/auth/session'?{id:'farmer-assistant',name:'Farmer',role:'farmer',language:'en'}:
      path==='/api/dashboard'?{metrics:{},recent:[]}:path==='/api/marketplace/settings'?{supported_crops:['wheat','rice','maize']}:[]
    return route.fulfill({json})
  })
}

test('farmer banner buttons open crop selling and voice help',async({page})=>{
  await mockAssistant(page)
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('Denied','NotAllowedError')}})
  })
  await page.goto('/farmer')
  const banner=page.locator('.banner-farmer')
  const art=await banner.locator('.farmer-banner-art').boundingBox()
  if(!art) throw new Error('Farmer banner is missing')
  await page.mouse.click(art.x+art.width*.33,art.y+art.height*.57)
  await expect(page.getByRole('region',{name:'زرعی معاون'})).toBeVisible()
  await page.getByRole('button',{name:'گفتگو ختم کریں'}).click()
  await page.mouse.click(art.x+art.width*.13,art.y+art.height*.57)
  await expect(page).toHaveURL(/#crops$/)
  await expect(page.locator('#crops form').getByLabel('Quantity',{exact:true})).toBeVisible()
})

test('browser Urdu dictation works without opening realtime voice',async({page})=>{
  await page.addInitScript(value=>{
    Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:class {
      onresult?: (event:{results:{transcript:string}[][]})=>void
      onend?: ()=>void
      start() {
        this.onresult?.({results:[[{transcript:value}]]})
        this.onend?.()
      }
    }})
  },transcript)
  await mockAssistant(page)
  let openedRealtime=false
  page.on('request',request=>{if(request.url().endsWith('/api/assistant/voice')) openedRealtime=true})
  await page.goto('/farmer#crops')
  await page.getByRole('button',{name:'زرعی معاون',exact:true}).click()
  const assistant=page.getByRole('region',{name:'زرعی معاون'})
  await assistant.getByRole('button',{name:'آواز سے لکھیں',exact:true}).click()
  await expect(assistant.getByLabel('اپنا سوال لکھیں')).toHaveValue(transcript)
  await assistant.getByRole('button',{name:'بھیجیں',exact:true}).click()
  await expect(assistant.getByText('کٹائی کی تاریخ کیا ہے؟').first()).toBeVisible()
  expect(openedRealtime).toBe(false)
})

test('typed listing review applies fields, keeps missing values blank and recovers after reload',async({page})=>{
  await mockAssistant(page)
  await page.goto('/farmer#crops')
  await page.getByRole('button',{name:'زرعی معاون',exact:true}).click()
  const assistant=page.getByRole('region',{name:'زرعی معاون'})
  await assistant.getByLabel('اپنا سوال لکھیں').fill('50 maunds of Basmati 1121 rice in Faisalabad at PKR 4500 per maund')
  await assistant.getByRole('button',{name:'بھیجیں',exact:true}).click()
  const form=page.locator('#crops form')
  await expect(form.getByRole('button',{name:'Rice'})).toHaveAttribute('aria-pressed','true')
  await expect(form.getByLabel('Variety')).toHaveValue('Basmati 1121')
  await expect(form.getByLabel('Quantity',{exact:true})).toHaveValue('50')
  await expect(form.getByLabel('Price per unit (PKR)',{exact:true})).toHaveValue('4500')
  await expect(form.locator('select[name="unit"]')).toHaveValue('maund')
  await expect(form.getByLabel('Location name')).toHaveValue('Faisalabad')
  await expect(form.getByLabel('Harvest date')).toHaveValue('')
  await assistant.getByRole('button',{name:'گفتگو دکھائیں'}).click()
  await assistant.getByLabel('اپنا سوال لکھیں').fill('قیمت 4600 روپے کر دیں۔')
  await assistant.getByRole('button',{name:'بھیجیں',exact:true}).click()
  await expect(form.getByLabel('Price per unit (PKR)',{exact:true})).toHaveValue('4600')
  await expect(form.getByLabel('Quantity',{exact:true})).toHaveValue('50')
  await page.reload()
  await expect(form.getByLabel('Quantity',{exact:true})).toHaveValue('50')
  await expect(form.getByLabel('Price per unit (PKR)',{exact:true})).toHaveValue('4600')
  await expect(form.getByLabel('Location name')).toHaveValue('Faisalabad')
  await expect(page.getByRole('button',{name:'Publish listing'})).toHaveCount(0)
})

test('buyer Urdu search applies marketplace filters and prepares an offer without sending it',async({page})=>{
  let submissions=0
  await page.route('**/api/**',route=>{
    const request=route.request()
    const url=new URL(request.url())
    if(url.pathname==='/api/auth/session') return route.fulfill({json:{id:'buyer-fixture',name:'Buyer',role:'buyer',language:'en'}})
    if(url.pathname==='/api/assistant'&&request.method()==='POST') {
      const body=request.postDataJSON()
      expect(body.language).toBe('ur')
      const navigation=body.message.includes('پیشکش')?
        {screen:'crops',offer:{reference:'123',unit:'maund',quantity:'50',unitPrice:'3500'}}:
        {screen:'crops',filters:{crop:'wheat',district:'Lahore',minimumKg:'2000'}}
      return route.fulfill({json:{text:'منڈی کھول رہے ہیں۔',navigation,patch:{},missing:[],expense:{},estimate:null,note:null,sources:[],topic:'guidance'}})
    }
    if(url.pathname==='/api/crops') return route.fulfill({json:[{
      id:'wheat-fixture',reference:'123',crop:'wheat',variety:'Test Wheat',district:'Lahore',description:'Test grain',
      quantity:'120',unit:'maund',unit_price:'3500',available:'120',status:'published',
    }]})
    if(url.pathname==='/api/offers'&&request.method()==='POST') submissions++
    return route.fulfill({json:url.pathname==='/api/dashboard'?{metrics:{},recent:[]}:[]})
  })
  await page.goto('/buyer')
  await page.getByRole('button',{name:'اے آئی معاون',exact:true}).click()
  const assistant=page.getByRole('region',{name:'اے آئی معاون'})
  const search=page.waitForRequest(request=>request.url().includes('minimumKg=2000')&&request.url().includes('district=Lahore'))
  await assistant.locator('textarea').fill('لاہور میں پچاس من گندم تلاش کریں۔')
  await assistant.getByRole('button',{name:'بھیجیں',exact:true}).click()
  await search
  await expect(page).toHaveURL(/#crops$/)
  await assistant.getByRole('button',{name:'گفتگو دکھائیں'}).click()
  await assistant.locator('textarea').fill('فصل 123 کی پیشکش تیار کریں۔')
  await assistant.getByRole('button',{name:'بھیجیں',exact:true}).click()
  const offer=page.locator('details').filter({has:page.getByText('Make an offer',{exact:true})})
  await expect(offer.getByLabel('Quantity',{exact:true})).toHaveValue('50')
  await expect(offer.getByLabel('Price per unit (PKR)',{exact:true})).toHaveValue('3500')
  page.once('dialog',async dialog=>{
    expect(dialog.message()).toContain('175000')
    await dialog.dismiss()
  })
  await offer.getByRole('button',{name:'Send offer',exact:true}).click()
  expect(submissions).toBe(0)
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
  const connect=page.waitForRequest(req=>req.url().endsWith('/api/assistant/voice'))
  await page.getByRole('button',{name:'بول کر فارم بھریں',exact:true}).click()
  const assistant=page.getByRole('region',{name:'زرعی معاون'})
  await expect(assistant).toHaveAttribute('dir','rtl')
  await expect(assistant.getByRole('combobox')).toHaveCount(0)
  expect((await connect).postDataJSON()).toEqual({})
  await expect(assistant.getByText('معاون سن رہا ہے۔')).toBeVisible()
  await page.evaluate(words=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{
    type:'conversation.item.input_audio_transcription.completed',transcript:words,
  }})),transcript)
  await expect(assistant.getByLabel('سنی گئی عبارت درست کریں')).toHaveValue(transcript)
  await assistant.getByRole('button',{name:'مائیک بند کریں',exact:true}).click()
  await expect(assistant.getByText('مائیک بند ہے۔')).toBeVisible()
  await assistant.getByRole('button',{name:'مائیک چلائیں',exact:true}).click()
  const firstTurn=page.waitForRequest(req=>req.url().endsWith('/api/assistant')&&req.method()==='POST')
  await page.evaluate(words=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{
    type:'response.function_call_arguments.done',name:'ask_farmer_assistant',call_id:'first',arguments:JSON.stringify({message:words}),
  }})),transcript)
  expect((await firstTurn).postDataJSON()).toMatchObject({message:transcript,language:'ur'})
  const form=page.locator('#crops form')
  await expect(form.getByLabel('Quantity',{exact:true})).toHaveValue('50')
  await expect(form.getByLabel('Location name')).toHaveAttribute('data-assistant-field','true')
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{type:'output_audio_buffer.started'}})))
  await expect(assistant.getByText('معاون جواب دے رہا ہے۔ آپ درمیان میں بول سکتے ہیں۔')).toBeVisible()
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{type:'input_audio_buffer.speech_started'}})))
  await expect(assistant.getByText('معاون سن رہا ہے۔')).toBeVisible()
  const secondTurn=page.waitForRequest(req=>req.url().endsWith('/api/assistant')&&req.method()==='POST')
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{
    type:'response.function_call_arguments.done',name:'ask_farmer_assistant',call_id:'second',arguments:'{"message":"quantity 60 kar dein"}',
  }})))
  expect((await secondTurn).postDataJSON()).toMatchObject({message:'quantity 60 kar dein',draft:{variety:'Basmati 1121'}})
  await expect(form.getByLabel('Quantity',{exact:true})).toHaveValue('60')
  await expect(form.getByLabel('Price per unit (PKR)')).toHaveValue('4500')
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('realtime-event',{detail:{
    type:'response.function_call_arguments.done',name:'ask_farmer_assistant',call_id:'third',arguments:'{"message":"میری بولیاں دکھائیں"}',
  }})))
  await expect(page).toHaveURL(/#offers$/)
  await expect(assistant.getByRole('button',{name:'مائیک بند کریں'})).toBeVisible()
  await page.evaluate(()=>window.addEventListener('microphone-stopped',()=>document.body.setAttribute('data-microphone-stopped','yes'),{once:true}))
  await assistant.getByRole('button',{name:'گفتگو ختم کریں'}).click()
  await expect(page.locator('body')).toHaveAttribute('data-microphone-stopped','yes')
  await page.goto('/farmer#crops')
  await expect(page.locator('#crops form').getByLabel('Quantity',{exact:true})).toHaveValue('60')
})

test('a denied microphone leaves Urdu typing usable',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('Denied','NotAllowedError')}})
  })
  await mockAssistant(page)
  await page.goto('/farmer#crops')
  await page.getByRole('button',{name:'بول کر فارم بھریں',exact:true}).click()
  const assistant=page.getByRole('region',{name:'زرعی معاون'})
  await expect(assistant.getByText('صوتی گفتگو دستیاب نہیں۔ آپ لکھ کر پوچھ سکتے ہیں۔')).toBeVisible()
  await assistant.getByLabel('اپنا سوال لکھیں').fill('List Basmati rice')
  await assistant.getByRole('button',{name:'بھیجیں',exact:true}).click()
  await expect(assistant.getByText('کٹائی کی تاریخ کیا ہے؟')).toBeVisible()
})
