import { expect, test } from '@playwright/test'

test('sign-out warning lets the user stay or end the session', async ({ page }) => {
  let requests = 0
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/logout') {
      requests++
      return route.fulfill({ status: 204 })
    }
    const json = path === '/api/auth/session' ? { id: 'signout-test', name: 'Test Farmer', role: 'farmer', language: 'en' } :
      path === '/api/dashboard' ? { metrics: {}, recent: [] } :
        path === '/api/marketplace/settings' ? { supported_crops: ['wheat'] } : []
    return route.fulfill({ json })
  })
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 850 })
    await page.goto('/farmer')
    if (width === 390) await page.getByRole('button', { name: 'Open menu' }).click()
    const trigger = page.getByRole('button', { name: 'Sign out', exact: true })
    const warning = page.getByRole('dialog', { name: 'Sign out of KissanKonnect?' })
    const previousRequests = requests
    await trigger.click()
    await expect(warning).toBeVisible()
    expect(requests).toBe(previousRequests)
    await warning.getByRole('button', { name: 'Stay on page' }).click()
    await expect(warning).toBeHidden()
    await expect(page).toHaveURL(/\/farmer$/)
    expect(requests).toBe(previousRequests)

    await trigger.click()
    await warning.getByRole('button', { name: 'Sign out', exact: true }).click()
    await expect(page).toHaveURL(/\/login$/)
    expect(requests).toBe(previousRequests + 1)
  }
})

test('English and Urdu login render in a narrow browser', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({
    status: 401, json: { error: 'session_required' },
  }))
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await page.getByRole('button', { name: 'اردو' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { name: 'خوش آمدید' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('landing page uses the supplied artwork for each viewport and links to account access', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({
    status: 401, json: { error: 'session_required' },
  }))
  for (const [width, height, artwork] of [[390, 844, 'phone'], [820, 1180, 'tablet'], [1440, 900, 'desktop']] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Pakistan’s grain marketplace' })).toBeVisible()
    await expect.poll(() => page.getByRole('img', { name: 'KissanKonnect' }).evaluate((img: HTMLImageElement, size) =>
      img.complete && img.naturalWidth > 0 && img.currentSrc.endsWith('landing-' + size + '.webp'), artwork)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.getByRole('link', { name: 'Create an account' }).click()
  await expect(page).toHaveURL(/\/register$/)
  await page.goto('/')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/login$/)
})


test('a signed-in buyer is redirected to the buyer dashboard', async ({ page }) => {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/session')) {
      await route.fulfill({
        json: { id: 'buyer-browser-fixture', name: 'Browser test buyer', role: 'buyer', language: 'en' },
      })
    } else if (path.endsWith('/dashboard')) {
      await route.fulfill({ json: { metrics: { listings: 3, inspections: 0, offers: 0, agreements: 0 }, recent: [
        { id: 'fixture-listing', title: 'wheat', quantity: '120', unit: 'maund', price: '3450', district: 'Multan' },
      ] } })
    } else if (path.endsWith('/marketplace/settings')) {
      await route.fulfill({ json: { supported_crops: ['wheat', 'rice', 'maize'] } })
    } else if (path.endsWith('/profile')) {
      await route.fulfill({ json: { name: 'Browser test buyer', role: 'buyer' } })
    } else await route.fulfill({ json: [] })
  })
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/buyer$/)
  await expect(page.getByRole('heading', { name: 'Buyer Workspace' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Discover trusted grain listings.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Recently listed grains' })).toBeVisible()
  await expect(page.getByRole('link', { name: '3 Grain listings' })).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: 'Grain Marketplace' }).click()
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
  await page.getByRole('radio', { name: 'Buyer' }).check()
  await page.getByLabel('Full name').fill('Test Buyer')
  await page.getByLabel('Mobile number').fill('03000000000')
  await page.getByRole('button', { name: 'Continue' }).click()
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
  await page.getByLabel('Locality name').fill('Sample town')
  await tehsil.selectOption({ index: 1 })
  await page.getByLabel('Complete address').fill('Sample address')
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByLabel('Full name')).toHaveValue('Test Buyer')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByLabel('Locality name')).toHaveValue('Sample town')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('CNIC number').fill('99999-9970001-2')
  await page.getByLabel(/Password \(at least 9 characters\)/).fill('TestPassword!1')
  await page.getByLabel('Confirm password').fill('TestPassword!1')
  await page.getByRole('checkbox').check()
  await page.route('**/api/auth/register', async route => {
    expect(route.request().postDataJSON()).toMatchObject({
      role: 'buyer', name: 'Test Buyer', district: 'Karachi East', local: 'Sample town', terms: true,
    })
    await route.fulfill({ status: 201, json: { status: 'active' } })
  })
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/login$/)
})

for (const role of ['farmer', 'buyer', 'inspector', 'admin']) {
  test(`${role} dashboard fits phones and tablets`, async ({ page }) => {
    await page.route('**/api/**', route => {
      const endpoint = new URL(route.request().url()).pathname
      const json = endpoint === '/api/auth/session' ? { id: 'responsive-fixture', name: 'Responsive test account', role, language: 'en' } :
        endpoint === '/api/dashboard' ? { metrics: {}, recent: [] } :
          endpoint === '/api/marketplace/settings' ? { supported_crops: ['wheat'] } : []
      return route.fulfill({ json })
    })
    await page.goto('/' + role)
    const hero = page.locator('main .banner')
    await expect(hero).toBeVisible()
    for (const width of [320, 390, 760, 820, 1366]) {
      await page.setViewportSize({ width, height: 850 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      if (role === 'farmer') {
        const banner = hero.locator('img')
        if (width <= 760) {
          await expect(banner).toBeHidden()
          await expect(hero.getByRole('heading', { name: 'Your harvest. Your marketplace.' })).toBeVisible()
        } else {
          await expect.poll(() => banner.evaluate((img: HTMLImageElement) => {
            const bounds = img.getBoundingClientRect()
            return Math.abs(bounds.height - bounds.width * img.naturalHeight / img.naturalWidth)
          })).toBeLessThan(1)
        }
      }
      if (width <= 760) {
        const action = await hero.getByRole('link').boundingBox()
        expect(action?.height).toBeGreaterThanOrEqual(44)
        if (role === 'farmer') {
          const voice = hero.getByRole('button', { name: 'Voice Help' })
          if (await voice.count()) {
            const voiceBounds = await voice.boundingBox()
            expect(voiceBounds?.y).toBe(action?.y)
          }
        }
      }
    }
    await page.setViewportSize({ width: 390, height: 850 })
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden()
    await page.getByRole('button', { name: 'Open menu' }).click()
    await expect(page.getByRole('button', { name: 'Close navigation' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
    await page.getByRole('button', { name: 'Close navigation' }).click()
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused()
  })
}
