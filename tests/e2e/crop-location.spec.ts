import { expect, test } from '@playwright/test'

test.use({ geolocation: { latitude: 31.51, longitude: 74.31 }, permissions: ['geolocation'] })

test('a farmer can capture GPS coordinates and adjust them before saving a crop', async ({ page }) => {
  await page.route('**/api/**', route => {
    const endpoint = new URL(route.request().url()).pathname
    if (endpoint === '/api/crops' && route.request().method() === 'POST') {
      return route.fulfill({ status: 201, json: { id: 'crop-fixture' } })
    }
    const json = endpoint === '/api/auth/session' ? { id: 'gps-fixture', name: 'Test Farmer', role: 'farmer', language: 'en' } :
      endpoint === '/api/marketplace/settings' ? { supported_crops: ['wheat'] } : []
    return route.fulfill({ json })
  })
  await page.goto('/farmer#crops')
  const form = page.locator('#crops form')
  await expect(form.getByLabel('District', { exact: true })).toHaveCount(0)
  await form.getByRole('button', { name: 'Use my current location' }).click()
  await expect(form.getByLabel('Latitude')).toHaveValue('31.510000')
  await expect(form.getByLabel('Longitude')).toHaveValue('74.310000')
  await form.getByLabel('Longitude').fill('74.32')

  await form.getByLabel('Variety').fill('Test Wheat')
  await form.getByLabel('Harvest date').fill('2025-05-01')
  await form.getByLabel('Quantity').fill('120')
  await form.getByLabel('Price per unit (PKR)').fill('3500')
  await form.getByLabel('Storage conditions').fill('Dry sacks')
  await form.getByLabel('Packaging').fill('Sacks')
  await form.getByLabel('Description').fill('Test crop')
  const request = page.waitForRequest(req => req.url().endsWith('/api/crops') && req.method() === 'POST')
  await form.getByRole('button', { name: 'Save draft' }).click()
  const payload = (await request).postDataJSON()
  expect(payload).not.toHaveProperty('district')
  expect(payload).toMatchObject({
    location: { latitude: 31.51, longitude: 74.32 },
  })
})
