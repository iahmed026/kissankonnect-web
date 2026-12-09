import { z } from 'zod'
import { cropDraft, cropKind } from './crops.js'
import { decimal, scaled } from './agreement-fulfillment.js'

const bounded = (max:number) => z.string().trim().min(2).max(max)
export const locale = z.enum(['en','ur'])
export const assistantTopics = z.enum(['auto','guidance','listing','bids','agreements','expenses','market','weather','support'])
export type Topic = z.infer<typeof assistantTopics>
export const listingPatch = cropDraft.pick({crop:true,variety:true,harvestDate:true,quantity:true,unit:true,unitPrice:true,
  storage:true,packaging:true,description:true}).partial().extend({locationLabel:bounded(160).optional()})
export type ListingPatch = z.infer<typeof listingPatch>
export const shipmentDraft = z.object({
  quantity:z.string().regex(/^\d{1,9}(?:\.\d{1,3})?$/).optional(),
  at:z.iso.datetime({local:true}).optional(),
  notes:z.string().trim().min(1).max(600).optional(),
})
export const marketplaceFilters = z.object({
  crop:cropKind.optional(),
  search:z.string().trim().max(100).optional(),
  district:z.string().trim().max(100).optional(),
  minimumKg:z.string().regex(/^\d{1,10}(?:\.\d{1,3})?$/).optional(),
  maximumPriceKg:z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/).optional(),
  inspected:z.literal('true').optional(),
  aiVerified:z.literal('true').optional(),
  sort:z.enum(['newest','lowest_price','highest_quantity']).optional(),
})
export const assistantOfferDraft=z.object({
  reference:z.string().regex(/^\d{1,18}$/),
  unit:z.enum(['kg','maund']),
  quantity:z.string().regex(/^\d{1,9}(?:\.\d{1,3})?$/).refine(value=>Number(value)>0).optional(),
  unitPrice:z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/).refine(value=>Number(value)>0).optional(),
})
export const sharedAssistantScreens = ['home','profile','crops','offers','agreements','orders','payments','notifications','feedback'] as const
export const farmerAssistantScreens = ['my-crops','inspections','ratings','location'] as const
export const buyerAssistantScreens = ['saved','reports'] as const
export type VoiceNavigation = {
  screen:typeof sharedAssistantScreens[number]|typeof farmerAssistantScreens[number]|typeof buyerAssistantScreens[number]
  reference?:string
  offerReference?:string
  reviewListing?:boolean
  inspectListing?:boolean
  shipment?:z.infer<typeof shipmentDraft>
  filters?:z.infer<typeof marketplaceFilters>
  offer?:z.infer<typeof assistantOfferDraft>
}
export const listingRequired=['crop','variety','harvestDate','quantity','unit','unitPrice','storage','packaging','description'] as const
export const decimalInput = z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/)
export const expenseDraft = z.object({
  id:z.uuid(), crop:cropKind, season:bounded(70), category:z.enum(['seed','fertilizer','irrigation','labour','transport','equipment','other']),
  amount:decimalInput.refine(value=>scaled(value,2)>0n),
  spentOn:z.iso.date().refine(date=>date<=new Date().toISOString().slice(0,10)),
  notes:z.string().trim().max(300).default(''),
})
export const estimateInput=z.object({
  cost:decimalInput, acreage:decimalInput.refine(v=>scaled(v,2)>0n),
  yield:z.string().regex(/^\d{1,10}(?:\.\d{1,3})?$/).refine(v=>scaled(v,3)>0n),
  unit:z.enum(['kg','maund']), price:decimalInput.optional(),
})
export function estimateProfit(input:z.infer<typeof estimateInput>) {
  const cost=scaled(input.cost,2), acres=scaled(input.acreage,2), yieldAmount=scaled(input.yield,3)
  const revenue=input.price===undefined?undefined:(yieldAmount*scaled(input.price,2)+500n)/1000n
  return {
    costPerAcre:decimal((cost*100n+acres/2n)/acres,2),
    breakEven:decimal((cost*1000n+yieldAmount-1n)/yieldAmount,2),
    revenue:revenue===undefined?null:decimal(revenue,2),
    net:revenue===undefined?null:decimal(revenue-cost,2),
    unit:input.unit,
  }
}
export const maundKg = 40
export function normalizeRate(price:string,from:'kg'|'maund',to:'kg'|'maund') {
  const paisa=scaled(price,2), kg=BigInt(maundKg)
  return decimal(from===to?paisa:from==='kg'?paisa*kg:(paisa+kg/2n)/kg,2)
}
