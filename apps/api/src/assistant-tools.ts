import { z } from 'zod'
import { assistantOfferDraft, buyerAssistantScreens, farmerAssistantScreens, listingPatch, listingRequired, marketplaceFilters, sharedAssistantScreens }
  from '../../../packages/shared/farmer-assistant.js'
import type { VoiceNavigation } from '../../../packages/shared/farmer-assistant.js'
import { searchCropListings } from './market.js'
import { prepareCropPublication } from './assistant-confirmation.js'
import { database } from './database.js'
import { farmerSources } from './farmer-assistant-data.js'
import { cropKind } from '../../../packages/shared/crops.js'

const publication=z.object({reference:z.string().regex(/^\d{1,18}$/)})
const inspectionLookup=publication.partial()
const emptyInput=z.strictObject({})
const recordFilters=inspectionLookup.extend({crop:cropKind.optional()})
const formInput=z.strictObject({form:z.enum(['listing','offer'])})
type DashboardContext={
  page?:string
  draft?:z.infer<typeof listingPatch>
  offer?:z.infer<typeof assistantOfferDraft>
}

const recordTools={
  get_my_crops:{topic:'listing',screen:'my-crops',description:'Read the farmer’s listings, status and available stock.'},
  get_offers:{topic:'bids',screen:'offers',description:'Read and compare offers linked to the signed-in account. The optional reference is the crop listing reference.'},
  get_agreements:{topic:'agreements',screen:'agreements',description:'Read agreements linked to the signed-in account. The optional reference is the agreement reference.'},
  get_order_status:{topic:'agreements',screen:'orders',description:'Read the signed-in account’s delivery and receipt status. The optional reference is the agreement reference.'},
  get_payment_status:{topic:'agreements',screen:'payments',description:'Read the signed-in account’s recorded payment status. The optional reference is the agreement reference.'},
  get_market_prices:{topic:'market',screen:'crops',description:'Read dated market quotes from configured sources for the specified crop.'},
} as const

export function assistantTools(user:{id:string;role:'farmer'|'buyer'},context:DashboardContext) {
  const {role}=user
  const availableRecords=Object.entries(recordTools).filter(([name])=>role==='farmer'||name!=='get_my_crops')
  const navigation = z.object({
    screen:z.enum([...sharedAssistantScreens, ...(role==='farmer'?farmerAssistantScreens:buyerAssistantScreens)]),
  })
  const definitions = [
    ...availableRecords.map(([name,{description}])=>({name,description,schema:recordFilters})),
    {name:'get_dashboard_context',description:'Read the signed-in role, current section and available dashboard sections.',schema:emptyInput},
    {name:'get_form_state',description:'Read the current listing or offer draft, its schema, and missing required fields.',schema:formInput},
    {name:'open_dashboard_section',description:'Open the requested section for the signed-in user.',schema:navigation},
    {name:'open_offer',description:'Open an exact OF reference for review, negotiation, or a decision by the signed-in participant.',schema:publication},
    {name:'get_notifications',description:'Read the signed-in user’s most recent notification categories and read status.',schema:emptyInput},
    ...(role==='farmer'?[{name:'prepare_crop_publication',
      description:'Prepare publication for the requested crop reference. Requires three passed photographs and explicit user confirmation. This does not publish.',
      schema:publication.extend({inspectAfterPublication:z.boolean().optional().describe('True only if the farmer also requested an officer inspection after publishing.')})},{
      name:'open_officer_inspection_form',
      description:'Open the existing officer inspection request form for the farmer’s published crop reference. Does not request or pay for the inspection.',
      schema:publication,
    },{
      name:'get_inspection_status',
      description:'Read the farmer’s inspection status and configured first inspection fee. Optionally provide the crop listing reference.',
      schema:inspectionLookup,
    }]:[]),
    ...(role==='buyer'?[{
      name:'apply_marketplace_filters',
      description:'Open the marketplace with buyer filters. Convert maunds to kilograms (1 maund = 40 kg) and price limits to PKR per kg. Use inspected "true" for independent officer inspection, or aiVerified "true" for AI photo inspection. Clarify when the requested verification is ambiguous.',
      schema:marketplaceFilters,
    },{
      name:'prepare_buyer_offer',
      description:'Open the offer form for an exact public crop reference and fill only explicitly supplied quantity and price. Unit must match that listing. Does not submit the offer.',
      schema:assistantOfferDraft,
    },{
      name:'open_officer_report',
      description:'Open an existing officer inspection report for a published crop with an exact reference.',
      schema:publication,
    }]:[]),
  ]
  return {
    declarations:definitions.map(({name,description,schema})=>({
      type:'function',name,description,strict:false,parameters:z.toJSONSchema(schema),
    })),
    async execute(name:string,args:unknown):Promise<{
      navigation?:VoiceNavigation;records?:unknown[];confirmation?:{token:string;summary:string}
    }|undefined> {
      if(name==='get_dashboard_context'&&emptyInput.safeParse(args).success) {
        return {records:[{role,page:context.page,sections:navigation.shape.screen.options}]}
      }
      if(name==='get_form_state') {
        const target=formInput.safeParse(args)
        if(!target.success||(target.data.form==='listing')!==(role==='farmer')) return
        if(role==='farmer') {
          const fields=context.draft??{}
          return {records:[{fields,schema:z.toJSONSchema(listingPatch),required:listingRequired,
            missing:listingRequired.filter(field=>!fields[field])}]}
        }
        const fields=context.offer??{}
        const required=['reference','unit','quantity','unitPrice'] as const
        return {records:[{fields,schema:z.toJSONSchema(assistantOfferDraft),required,
          missing:required.filter(field=>!(field in fields))}]}
      }
      const record=availableRecords.find(([tool])=>tool===name)?.[1]
      if(record) {
        const filters=recordFilters.safeParse(args)
        if(!filters.success) return
        const sources=await farmerSources(user.id,record.topic,filters.data,role)
        const match=record.topic==='agreements'&&sources[0]?.rows?.length===1?sources[0].rows[0]:undefined
        const reference=typeof match?.reference==='string'?match.reference:undefined
        return {navigation:{screen:record.screen,reference},records:sources}
      }
      if(name==='get_notifications'&&emptyInput.safeParse(args).success) {
        const {rows}=await database().query(
          `select category,created_at,read_at is not null as read from kissan.notifications
           where user_id=$1 order by created_at desc,id desc limit 8`,[user.id])
        return {navigation:{screen:'notifications'},records:rows}
      }
      if(name==='get_inspection_status'&&role==='farmer') {
        const target=inspectionLookup.safeParse(args)
        if(!target.success) return
        const {rows}=await database().query(
          `select i.reference::text,i.status,i.visit_at,l.reference::text as listing_reference,l.crop
           from kissan.inspection_requests i join kissan.crop_listings l on l.id=i.listing_id
           where i.farmer_id=$1 and ($2::text is null or l.reference::text=$2)
           order by i.reference desc limit 8`,[user.id,target.data.reference??null])
        const {rows:[settings]}=await database().query('select first_inspection_fee_pkr from kissan.marketplace_settings')
        return {navigation:{screen:'inspections'},records:[{configured_first_inspection_fee_pkr:settings?.first_inspection_fee_pkr,inspections:rows}]}
      }
      if(name==='prepare_crop_publication'&&role==='farmer') {
        const target=publication.extend({inspectAfterPublication:z.boolean().optional()}).safeParse(args)
        if(!target.success) return
        const confirmation=await prepareCropPublication(user.id,target.data.reference,target.data.inspectAfterPublication)
        if(confirmation) return {navigation:{screen:'crops',reference:target.data.reference,reviewListing:true},confirmation}
      }
      if(name==='open_officer_inspection_form'&&role==='farmer') {
        const target=publication.safeParse(args)
        if(!target.success) return
        const [listing]=await searchCropListings(user,{offset:0,sort:'newest'},target.data.reference)
        if(listing?.status==='published') return {navigation:{screen:'my-crops',reference:target.data.reference,inspectListing:true}}
      }
      if(name==='open_dashboard_section') {
        const target=navigation.safeParse(args)
        if(target.success) return {navigation:target.data}
      }
      if(name==='open_offer') {
        const target=publication.safeParse(args)
        if(!target.success) return
        const {rows}=await database().query(
          `select o.reference::text,o.quantity::text,o.unit_price::text,o.status,l.unit
           from kissan.offers o join kissan.crop_listings l on l.id=o.listing_id
           where o.reference::text=$2 and (o.buyer_id=$1 or l.farmer_id=$1)`,[user.id,target.data.reference])
        if(rows.length) return {navigation:{screen:'offers',offerReference:target.data.reference},records:rows}
      }
      if(name==='apply_marketplace_filters'&&role==='buyer') {
        const filters=marketplaceFilters.safeParse(args)
        if(filters.success) {
          const rows=await searchCropListings(user,{...filters.data,offset:0,sort:filters.data.sort??'newest'})
          return {navigation:{screen:'crops',filters:filters.data},
            records:rows.slice(0,8).map(({reference,crop,variety,district,unit,unit_price,available,inspected,average_rating})=>
              ({reference,crop,variety,district,unit,unit_price,available,inspected,average_rating}))}
        }
      }
      if(name==='prepare_buyer_offer'&&role==='buyer') {
        const offer=assistantOfferDraft.safeParse(args)
        if(!offer.success||!offer.data.quantity&&!offer.data.unitPrice) return
        const [listing]=await searchCropListings(user,{offset:0,sort:'newest'},offer.data.reference)
        if(!listing||listing.unit!==offer.data.unit||Number(listing.available)<=0||
          (offer.data.quantity&&Number(offer.data.quantity)>Number(listing.available))) return
        return {navigation:{screen:'crops',offer:offer.data}}
      }
      if(name==='open_officer_report'&&role==='buyer') {
        const target=publication.safeParse(args)
        if(!target.success) return
        const [listing]=await searchCropListings(user,{offset:0,sort:'newest',inspected:'true'},target.data.reference)
        if(listing) return {navigation:{screen:'reports',reference:target.data.reference}}
      }
    },
  }
}
