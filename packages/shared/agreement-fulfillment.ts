import { z } from 'zod'

export const managedAgreementTemplate = 'managed-v1'
const detail = z.string().trim().min(2).max(600)
const notes = z.string().trim().max(1500).default('')
export const money = z.string().regex(/^\d{1,16}(?:\.\d{1,2})?$/)
const quantity = z.string().regex(/^\d{1,12}(?:\.\d{1,3})?$/)
const dateTime = z.iso.datetime({ offset: true })
export function scaled(value: string, digits: number) {
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole + fraction.padEnd(digits, '0'))
}
export function decimal(value: bigint, digits: number) {
  const sign = value < 0n ? '-' : ''
  const text = (value < 0n ? -value : value).toString().padStart(digits + 1, '0')
  return sign + text.slice(0, -digits) + '.' + text.slice(-digits)
}
export const managedTerms = z.object({
  option: z.enum(['farm_pickup', 'farmer_delivery']),
  address: detail, expectedDate: z.iso.date(), quality: detail,
  arranger: z.enum(['buyer','farmer','third_party','shared']).optional(),
  payer: z.enum(['buyer','farmer','shared']).optional(),
  transport: money, farmerShare: money.optional(), buyerShare: money.optional(),
  paymentMethod: detail, paymentDeadline: z.iso.date(), advance: money,
  paymentReference: z.string().trim().max(160).optional(),
  charges: z.array(z.object({ label: detail, amount: money, recipient: z.enum(['farmer','transporter']) })).max(10).default([]),
}).superRefine((terms, ctx) => {
  const issue = (path: string) => ctx.addIssue({ code: 'custom', path: [path], message: 'Invalid transport arrangement' })
  if (terms.option === 'farmer_delivery' && (!terms.arranger || !terms.payer)) issue('arranger')
  if (terms.payer === 'shared' && (terms.farmerShare === undefined || terms.buyerShare === undefined ||
    scaled(terms.farmerShare, 2) + scaled(terms.buyerShare, 2) !== scaled(terms.transport, 2))) issue('farmerShare')
  if (terms.payer !== 'shared' && (terms.farmerShare !== undefined || terms.buyerShare !== undefined)) issue('farmerShare')
}).transform(terms => ({ ...terms, arranger: terms.arranger ?? 'buyer', payer: terms.payer ?? 'buyer' }))

export type ManagedTerms = z.output<typeof managedTerms>
export const agreementAmount = (subtotal: string, terms: ManagedTerms) =>
  scaled(subtotal, 2) + terms.charges.filter(charge => charge.recipient === 'farmer')
    .reduce((total, charge) => total + scaled(charge.amount, 2), 0n)

export const fulfillmentAction = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('shipment'), at: dateTime, quantity: quantity.refine(value => scaled(value, 3) > 0n), notes }),
  z.object({ kind: z.literal('receipt'), shipmentId: z.uuid(), at: dateTime, quantity, condition: detail, matches: z.boolean(), discrepancy: notes, notes }),
  z.object({ kind: z.literal('outcome'), quantity, condition: detail, resolution: notes,
    obligationsResolved: z.boolean(), adjustment: money.optional() }),
  z.object({ kind: z.literal('payment'), purpose:z.enum(['advance','installment','balance']).default('installment'),
    amount: money.refine(value => scaled(value, 2) > 0n), method: detail, at: dateTime,
    reference: z.string().trim().max(160).optional(), notes }),
  z.object({ kind: z.literal('payment_review'), paymentId: z.uuid(), received: money, mismatch: z.boolean(), notes }),
  z.object({ kind: z.literal('remark'), notes: detail }),
  z.object({ kind: z.literal('cancellation'), obligations: detail }),
  z.object({ kind: z.literal('dispute_resolution'), disputeId:z.uuid(), resolution:detail }),
])
export type FulfillmentAction = z.infer<typeof fulfillmentAction>
