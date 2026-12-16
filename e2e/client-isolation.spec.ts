import { expect, test } from '@playwright/test'
import { accessToken, signedInClient } from './client.ts'
import { OWNER_EMAIL, PASSWORD } from './platform.ts'

// 013 US3, quickstart §4, SC-003: a client reaches only the client area and only their own data.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('a client typing staff addresses lands back in the client area', async ({ page, request }) => {
  test.slow()
  await signedInClient(request, page)
  for (const address of ['/inicio', '/clientes', '/pagos', '/ajustes/gimnasio']) {
    await page.goto(address)
    await expect(page).toHaveURL('/mi')
  }
})

test('two clients signed in at once each see only their own record', async ({ browser, request }) => {
  test.slow()
  const one = await browser.newPage()
  const two = await browser.newPage()
  const first = await signedInClient(request, one)
  const second = await signedInClient(request, two)

  for (const [page, own, other] of [
    [one, first, second],
    [two, second, first],
  ] as const) {
    await page.goto('/mi/perfil')
    await expect(page.getByRole('heading', { name: own.name })).toBeVisible()
    await expect(page.getByText(own.email)).toBeVisible()
    await expect(page.getByText(other.email)).toHaveCount(0)
  }
})

test('quickstart §4: a client token on staff routes and a staff token on client routes are refused 401', async ({ page, request }) => {
  test.slow()
  const client = await signedInClient(request, page)
  const clientToken = await accessToken(request, client.email)
  const ownerToken = await accessToken(request, OWNER_EMAIL, PASSWORD)
  const as = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } })

  for (const path of ['/people/api/v1/clients', `/people/api/v1/clients/${client.clientId}`, '/billing/api/v1/payments', '/organization/api/v1/branches']) {
    expect((await request.get(path, as(clientToken))).status(), path).toBe(401)
  }
  for (const path of ['/billing/api/v1/me/membership', '/people/api/v1/me/profile']) {
    expect((await request.get(path, as(ownerToken))).status(), path).toBe(401)
  }
  expect((await request.get('/billing/api/v1/me/membership', as(clientToken))).status()).toBe(200)
})
