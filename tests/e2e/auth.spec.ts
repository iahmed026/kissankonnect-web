import { expect, test } from '@playwright/test'

test('English and Urdu login render in a narrow browser', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({
    status: 401, json: { error: 'session_required' },
  }))
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await page.getByRole('button', { name: 'اردو' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { name: 'خوش آمدید' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})


test('a signed-in buyer is redirected to the buyer dashboard', async ({ page }) => {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/session')) {
      await route.fulfill({
        json: { id: 'buyer-browser-fixture', name: 'Browser test buyer', role: 'buyer', language: 'en' },
      })
    } else if (path.endsWith('/marketplace/settings')) {
      await route.fulfill({ json: { supported_crops: ['wheat', 'rice', 'maize'] } })
    } else if (path.endsWith('/profile')) {
      await route.fulfill({ json: { name: 'Browser test buyer', role: 'buyer' } })
    } else await route.fulfill({ json: [] })
  })
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/buyer$/)
  await expect(page.getByRole('heading', { name: 'Buyer dashboard' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Discover trusted grain listings.' })).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: 'Marketplace' }).click()
  await expect(page.getByRole('heading', { name: 'Grain marketplace' })).toBeVisible()

  await page.setViewportSize({ width: 360, height: 800 })
  await expect(page.getByRole('navigation')).toBeHidden()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByRole('navigation')).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Discover trusted grain listings.' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await expect(page.getByRole('heading', { name: 'Inspector applications' })).toHaveCount(0)
})
test('registration filters districts and localities and clears dependent selections', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({
    status: 401, json: { error: 'session_required' },
  }))
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/login')
  await page.getByRole('link', { name: 'Register' }).click()
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  const province = page.getByRole('combobox', { name: 'Province', exact: true })
  const district = page.getByRole('combobox', { name: 'District', exact: true })
  const tehsil = page.getByRole('combobox', { name: 'Tehsil', exact: true })
  const city = page.getByRole('combobox', { name: 'City or town', exact: true })
  await expect(district).toBeDisabled()
  await province.selectOption('Punjab')
  await district.selectOption('Lahore')
  await tehsil.selectOption('Lahore City')
  await city.selectOption('Lahore')
  await province.selectOption('Sindh')
  await expect(district).toHaveValue('')
  await expect(city).toBeDisabled()
  await expect(city).toHaveValue('')
  await district.selectOption('Karachi East')
  await city.selectOption('Karachi')
  await city.selectOption('__other__')
  await expect(page.getByLabel('Locality name')).toBeVisible()
})
