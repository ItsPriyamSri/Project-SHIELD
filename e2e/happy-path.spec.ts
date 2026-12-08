import { expect, test } from '@playwright/test'
import { join } from 'node:path'

// Register → discover → verify → act → track, through the UI only.
test('upload, scan, prove, take down, track', async ({ page }) => {
  await page.goto('/')
  await page.getByPlaceholder('you@example.com').fill(`e2e-${Date.now()}@example.com`)
  await page.getByRole('button', { name: 'Sign in locally' }).click()

  // Onboarding
  await page.getByRole('radio', { name: /My videos and photos/ }).click()
  await page.getByRole('button', { name: /Continue|Finish/ }).click()

  // Upload lands on the library with the upload dialog open
  const dialog = page.getByRole('dialog', { name: 'Upload originals' })
  await dialog.locator('input[type=file]').setInputFiles(join(import.meta.dirname, '.fixtures/original.mp4'))
  await dialog.getByLabel(/Title for/).fill('Night Orbit')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: /^Upload 1 file/ }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('row', { name: /Night Orbit/ }).getByText('Ready')).toBeVisible()

  // Scan; the fixture source returns two pirate copies and one unrelated page
  await page.getByRole('button', { name: 'Scan now' }).first().click()
  await expect(page).toHaveURL(/\/scans/)
  await expect(page.getByText('Manual scan').locator('..').getByText('Finished', { exact: true })).toBeVisible()

  // Proof-first home: the strongest match is on stage
  await page.getByRole('link', { name: 'Home' }).click()
  await expect(page.getByRole('heading', { name: /Same video: \d+ s matched in order/ })).toBeVisible()
  await page.getByRole('button', { name: "It's mine — take it down" }).click()

  // Take action: identity stays in the browser; notice is recorded, never sent by Shield
  await expect(page).toHaveURL(/\/action\?ids=/)
  await page.getByLabel('Full legal name').fill('Test Owner')
  await page.getByLabel('Postal address').fill('1 Test Street, Testville')
  await page.getByLabel('Email', { exact: true }).fill('owner@example.com')
  await page.getByRole('button', { name: 'Save details' }).click()
  await page.getByRole('checkbox', { name: /good-faith belief/ }).check()
  await page.getByRole('checkbox', { name: /penalty of perjury/ }).check()
  await page.getByRole('button', { name: /I sent it/ }).click()
  await expect(page.getByText(/Recorded as case SH-\d{4}/)).toBeVisible()

  // Tracking
  await page.getByRole('link', { name: /SH-\d{4}/ }).click()
  await expect(page.getByText('Notice sent').first()).toBeVisible()
})
