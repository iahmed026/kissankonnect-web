import { expect, test } from '@playwright/test'
import sharp from 'sharp'

test('a crop photo check gives feedback and advances only after a pass', async ({ page }) => {
  let saved = false
  let passed = 0
  let attempts = 0
  await page.route('**/api/**', route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/crops' && request.method() === 'POST') {
      saved = true
      return route.fulfill({ status: 201, json: { id: 'crop-fixture' } })
    }
    if (path === '/api/crops/crop-fixture/photos/1') {
      expect(request.headers()['content-type']).toBe('image/jpeg')
      if (++attempts === 1) {
        return route.fulfill({ json: { passed: false, retake: 'Use brighter lighting.' } })
      }
      passed = 1
      return route.fulfill({ json: { passed: true } })
    }
    const json = path === '/api/auth/session' ? { id: 'farmer-fixture', name: 'Test Farmer', role: 'farmer', language: 'en' } :
      path === '/api/marketplace/settings' ? { supported_crops: ['wheat'] } :
      path === '/api/crops' && saved ? [{
        id: 'crop-fixture', reference: 100, crop: 'wheat', status: 'draft', passed, description: 'Test crop', photos: [],
      }] : []
    return route.fulfill({ json })
  })
  await page.goto('/farmer#crops')
  const draft = page.locator('#crops form')
  await draft.getByLabel('Variety').fill('Test Wheat')
  await draft.getByLabel('Harvest date').fill('2025-05-01')
  await draft.getByLabel('Quantity').fill('120')
  await draft.getByLabel('Price per unit (PKR)').fill('3500')
  await draft.getByLabel('Storage conditions').fill('Dry sacks')
  await draft.getByLabel('Packaging').fill('Sacks')
  await draft.getByLabel('Description').fill('Test crop')
  await draft.getByRole('button', { name: 'Save draft' }).click()

  const review = page.locator('#crop-listing-review')
  const photo = review.getByLabel('Capture or retake photo')
  const check = review.getByRole('button', { name: 'Check photo' })
  const buffer = await sharp({ create: { width: 500, height: 500, channels: 3, background: '#c8a56e' } }).jpeg().toBuffer()
  await photo.setInputFiles({ name: 'wheat.jpg', mimeType: 'image/jpeg', buffer })
  await check.click()
  await expect(review.getByRole('status')).toHaveText('Use brighter lighting.')
  await expect(review.locator('strong')).toContainText('1/3')
  await check.click()
  await expect(review.locator('strong')).toContainText('2/3')
  await expect(photo).toHaveValue('')
})
