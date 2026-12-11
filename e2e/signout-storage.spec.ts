import { expect, test } from '@playwright/test'
import { GYM, OWNER_EMAIL, PASSWORD, navigation, signIn } from './platform.ts'

// SC-009 and FR-006: nothing of a session outlives sign-out, and no secret reaches the address, the
// history, the console or a shown error.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('sign-out leaves only the gym slug, and no secret ever shows', async ({ page }) => {
  const secrets = [PASSWORD]
  page.on('response', async (response) => {
    if (!/\/auth\/(sign-in|refresh)$/.test(new URL(response.url()).pathname) || !response.ok()) return
    const body = (await response.json()) as { accessToken: string; refreshToken: string }
    secrets.push(body.accessToken, body.refreshToken)
  })
  const consoleLines: string[] = []
  page.on('console', (message) => consoleLines.push(message.text()))

  await signIn(page)
  await expect(page).toHaveURL('/inicio')
  const search = (await navigation(page)).page().getByRole('searchbox', { name: 'Buscar cliente' }).locator('visible=true')
  await search.fill('1032456789')
  await search.press('Enter')
  await expect(page).toHaveURL('/clientes') // the search text is not in the address

  await navigation(page)
  await page.getByRole('button', { name: /^Tu cuenta/ }).locator('visible=true').click()
  await page.getByRole('button', { name: 'Cerrar sesión' }).locator('visible=true').click()
  await expect(page).toHaveURL(`/g/${GYM}`)

  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['virtue.gym'])
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible()
  const shown = await page.locator('body').innerText()
  for (const secret of secrets) {
    expect(shown).not.toContain(secret)
    expect(consoleLines.join('\n')).not.toContain(secret)
  }
  expect(shown).not.toContain('1032456789')
})

test('the set-password capability leaves the address and the history at once', async ({ page }) => {
  await page.goto('/inicio') // something to go back to
  await page.goto(`/g/${GYM}/set-password?c=capacidad-de-prueba`)
  await expect(page).toHaveURL(`/g/${GYM}/set-password`)
  await expect(page.getByRole('heading', { name: 'Crea tu contraseña' })).toBeVisible()
  await page.goBack()
  expect(page.url()).not.toContain('c=')
  await page.goForward()
  expect(page.url()).not.toContain('c=')
})
