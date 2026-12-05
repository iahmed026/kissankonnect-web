import { describe, expect, it } from 'vitest'
import { cropDraft } from '../packages/shared/crops.js'

const draft = {
  crop: 'wheat', variety: 'Example variety', harvestDate: '2025-05-01',
  quantity: '120.125', unit: 'maund', unitPrice: '3500.07',
  district: 'Lahore', storage: 'Dry sacks', packaging: 'Sacks', description: 'Example crop details',
}

describe('crop drafts', () => {
  it('keeps exact quantity and price as text and enables partial purchases by default', () => {
    expect(cropDraft.parse(draft)).toMatchObject({ quantity: '120.125', unitPrice: '3500.07', partialAllowed: true })
    expect(cropDraft.parse({ ...draft, partialAllowed: false }).partialAllowed).toBe(false)
  })
  it.each([{ crop: 'barley' }, { quantity: '0' }, { quantity: '0.0001' },
    { unitPrice: '4.999' }, { unitPrice: 3500 }, { harvestDate: '2099-01-01' }])(
    'rejects invalid input %j', patch => expect(cropDraft.safeParse({ ...draft, ...patch }).success).toBe(false),
  )
})

