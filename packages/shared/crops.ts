import { z } from 'zod'

export const cropKind = z.enum(['wheat', 'rice', 'maize'])
const detail = z.string().trim().min(2).max(160)
export const cropDraft = z.object({
  crop: cropKind, variety: detail,
  harvestDate: z.iso.date().refine(date => date <= new Date().toISOString().slice(0, 10)),
  quantity: z.string().regex(/^\d{1,9}(?:\.\d{1,3})?$/).refine(value => Number(value) > 0),
  unit: z.enum(['kg', 'maund']),
  unitPrice: z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/).refine(value => Number(value) > 0),
  district: detail.optional(), storage: detail, packaging: detail,
  locationLabel: detail.optional(),
  location: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }).nullable().optional(),
  description: z.string().trim().min(2).max(1500),
  partialAllowed: z.boolean().default(true),
})

