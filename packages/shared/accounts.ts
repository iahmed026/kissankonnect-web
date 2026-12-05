import { z } from 'zod'

export const cnic = z.string().trim().regex(/^(?:[0-9]{13}|[0-9]{5}-[0-9]{7}-[0-9])$/)
  .transform(value => value.replaceAll('-', ''))
export const digits = z.string().regex(/^[0-9]{8}$/)
export const password = digits.refine(value =>
  !/^(\d)\1{7}$/.test(value) &&
  !['12345678', '87654321', '01234567', '11223344', '12341234'].includes(value))
export const language = z.enum(['en', 'ur'])
export const role = z.enum(['farmer', 'buyer', 'inspector', 'admin'])
export const identity = z.object({ cnic, password: digits })
const text = z.string().trim().min(2).max(160)
export const registration = z.object({
  cnic, password, confirm: digits, name: text,
  role: z.enum(['farmer', 'buyer', 'inspector']),
  phone: z.string().trim().regex(/^(?:\+92|0)3[0-9]{9}$/),
  province: text, district: text, tehsil: text, local: text,
  address: z.string().trim().min(5).max(500), language,
  terms: z.literal(true),
  details: z.object({
    qualifications: text.optional(), experience: text.optional(),
    serviceDistrict: text.optional(), radius: z.number().int().min(1).max(200).optional(),
  }).optional(),
}).refine(input => input.password === input.confirm, { path: ['confirm'] })
  .refine(input => input.role !== 'inspector' || Boolean(input.details?.qualifications &&
    input.details.experience && input.details.serviceDistrict && input.details.radius), { path: ['details'] })

