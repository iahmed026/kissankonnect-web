import sharp from 'sharp'
import { HttpError } from './database.js'

export async function decodeImage(raw:unknown,submittedType:string|undefined,minimum={width:480,height:360}) {
  if(!Buffer.isBuffer(raw)||!(submittedType==='image/jpeg'||submittedType==='image/png')) {
    throw new HttpError(400,'invalid_photo')
  }
  try{
    const decoded=sharp(raw,{limitInputPixels:24000000,failOn:'error'})
    const metadata=await decoded.metadata()
    const expected=submittedType==='image/jpeg'?'jpeg':'png'
    if(metadata.format!==expected||(metadata.width??0)<minimum.width||(metadata.height??0)<minimum.height)throw new Error('Invalid image')
    return await decoded.rotate().flatten({background:'#ffffff'})
      .resize({width:1440,height:1440,fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).toBuffer()
  }catch{throw new HttpError(400,'invalid_photo')}
}
export function privatePhotos(){
  const {SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:key}=process.env
  if(!url||!key)throw new HttpError(503,'storage_configuration_required')
  return{
    fetch:(path:string,init?:RequestInit)=>fetch(
      url.replace(/\/$/,'')+'/storage/v1/object/'+(init?.method?'':'authenticated/')+'kissan-private/'+path,
      {...init,headers:{Authorization:'Bearer '+key,apikey:key,...init?.headers},signal:AbortSignal.timeout(15000)}),
  }
}

