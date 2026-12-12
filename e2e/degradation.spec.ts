import { expect, test, type Page } from '@playwright/test'
import { billing } from './billing.ts'
import { OWNER_EMAIL, signIn } from './platform.ts'

// SC-007: each service down in turn. The part that reads it says it is unavailable - never a 0 or an
// empty list - and the rest of the client keeps working.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

const down = (page: Page, service: string) => page.route(`**/${service}/api/v1/**`, (route) => route.abort('connectionrefused'))

async function signedIn(page: Page) {
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
}

const NO_ZERO_OR_EMPTY = /^\$\s?0$|^Aún no hay|^Ningún|^Sin membresía vigente/

async function noFalseNothing(page: Page) {
  await expect(page.getByRole('main').getByText(NO_ZERO_OR_EMPTY)).toHaveCount(0)
}

test('Reporting down: the dashboard says its summary is unavailable; clients still work', async ({ page }) => {
  await signedIn(page)
  await down(page, 'reporting')
  await page.goto('/inicio')
  await expect(page.getByText('El resumen: no disponible ahora')).toBeVisible()
  await noFalseNothing(page)
  await page.goto('/reportes/pagos')
  await expect(page.getByRole('heading', { name: 'Ese servicio no responde ahora' })).toBeVisible()
  await page.goto('/clientes')
  await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible()
})

test('Membership & Billing down: the record shows the person and says its billing parts are unavailable; work lists say so', async ({ page, request }) => {
  const b = await billing(request)
  const client = await b.newClient()
  await b.enroll(client.clientId, b.mensual)
  await signedIn(page)
  await down(page, 'billing')
  await page.goto(`/clientes/${client.clientId}`)
  await expect(page.getByRole('heading', { name: client.name })).toBeVisible()
  await expect(page.getByText(/no disponible ahora/).first()).toBeVisible()
  await noFalseNothing(page)
  for (const path of ['/pagos', '/cobros', '/membresias']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Ese servicio no responde ahora' })).toBeVisible()
  }
  await page.goto('/clientes')
  await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible()
})

test('People down: the client screens say the service does not answer; the dashboard still shows', async ({ page }) => {
  await signedIn(page)
  await down(page, 'people')
  await page.goto('/clientes')
  await expect(page.getByRole('heading', { name: 'Ese servicio no responde ahora' })).toBeVisible()
  await page.goto('/inicio')
  await expect(page.getByRole('region', { name: 'Clientes activos' })).toBeVisible()
})

test('Catalog down: the dashboard still shows; no setup step is invented from a list it could not read', async ({ page }) => {
  await signedIn(page)
  await down(page, 'catalog')
  await page.goto('/inicio')
  await expect(page.getByRole('region', { name: 'Clientes activos' })).toBeVisible()
  await expect(page.getByText('Crea un plan para vender')).toHaveCount(0)
})

test('Organization down: the signed-in client says the service does not answer instead of an empty gym', async ({ page }) => {
  await signedIn(page)
  await down(page, 'organization')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Ese servicio no responde ahora' })).toBeVisible()
  await noFalseNothing(page)
})
