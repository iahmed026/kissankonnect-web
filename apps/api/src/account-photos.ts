import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { decodeImage, privatePhotos } from './photos.js'
import { HttpError } from './database.js'

const image = z.object({
  type:z.enum(['image/jpeg','image/png']),
  data:z.string().min(16).max(4194304).regex(/^[A-Za-z0-9+/]+={0,2}$/),
})
const attachments = z.object({
  profilePhoto:image.optional(),
  qualificationPhoto:image.optional(),
})

export async function storeAccountPhotos(input:unknown, inspector:boolean) {
  const photos=attachments.parse(input)
  if(inspector&&!photos.qualificationPhoto)throw new HttpError(400,'qualification_required')
  if(!photos.profilePhoto&&!photos.qualificationPhoto)return{profile:null,qualification:null,cleanup:async()=>{}}
  const storage=privatePhotos()
  const prefix='accounts/'+randomUUID()
  const saved:string[]=[]
  async function save(name:string,file:z.infer<typeof image>|undefined){
    if(!file)return null
    const encoded=await decodeImage(Buffer.from(file.data,'base64'),file.type)
    const path=prefix+'/'+name+'.jpg'
    const result=await storage.fetch(path,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:new Uint8Array(encoded)})
    if(!result.ok)throw new HttpError(503,'storage_unavailable')
    saved.push(path)
    return path
  }
  async function cleanup(){
    await Promise.allSettled(saved.map(path=>storage.fetch(path,{method:'DELETE'})))
  }
  try{
    const profile=await save('profile',photos.profilePhoto)
    const qualification=await save('qualification',inspector?photos.qualificationPhoto:undefined)
    return{profile,qualification,cleanup}
  }catch(error){await cleanup();throw error}
}

