import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { billing } from './billing.ts'
import { OWNER_EMAIL, signIn } from './platform.ts'

// Quickstart §4 steps 2-5 and US3, at the front desk: every figure on screen is Billing's, and the
// receipt carries the quote's total.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

async function open(page: Page, path: string) {
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
  await page.goto(path)
}

const summary = (page: Page) => page.getByRole('region', { name: 'Resumen' })
const figure = (page: Page, term: string | RegExp) => summary(page).locator('dt', { hasText: term }).locator('+ dd')

test('quickstart §4.2, US3-1 and US3-2: enroll with a code, pay the quoted total, the receipt shows the same figures every time', async ({ page, request }) => {
  const b = await billing(request)
  const client = await b.newClient()
  await open(page, `/clientes/${client.clientId}/inscribir?sede=${b.norte}`)

  await page.getByRole('radio', { name: /^Mensual/ }).check()
  await expect(figure(page, 'Cuota de inscripción')).toBeVisible()
  await page.getByLabel('Código', { exact: true }).fill('VERANO99')
  await page.getByRole('button', { name: 'Aplicar' }).click()
  await expect(page.getByText('El código VERANO99 no es válido. Puedes seguir sin él.')).toBeVisible()
  await page.getByLabel('Código', { exact: true }).fill('ENERO10')
  await page.getByRole('button', { name: 'Aplicar' }).click()
  await expect(figure(page, /^Enero, 10%/)).toBeVisible()
  const total = await figure(page, /^Total$/).innerText()

  await page.getByRole('button', { name: 'Ir a cobrar' }).click()
  await page.getByRole('radio', { name: 'Efectivo' }).check()
  await page.getByRole('button', { name: `Registrar pago ${total}` }).click()

  await expect(page).toHaveURL(/\/pagos\/[^/]+\/recibo$/)
  const paid = page.locator('dt', { hasText: 'Total pagado' }).locator('+ dd')
  await expect(paid).toHaveText(total)
  await expect(page.getByText(client.name)).toBeVisible()
  await page.reload()
  await expect(paid).toHaveText(total)
  expect(await b.paymentsOf(client.clientId)).toHaveLength(1)
})

test('quickstart §4.3-4.4, US3-5 and US3-6: renewing while active goes on account; it is collected once the membership ends', async ({ page, request }) => {
  const b = await billing(request)
  const client = await b.newClient()
  const { membershipId } = await b.enroll(client.clientId, b.mensual)
  await open(page, `/clientes/${client.clientId}/renovar?sede=${b.norte}`)

  // Pay now while the current membership runs: refused with its end date, on account offered.
  await page.getByRole('radio', { name: /^Mensual/ }).check()
  await page.getByRole('button', { name: 'Ir a cobrar' }).click()
  await page.getByRole('button', { name: /^Registrar pago/ }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'No se puede cobrar ahora.' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'A cuenta' })).toBeChecked()
  await page.getByRole('button', { name: 'Renovar a cuenta' }).click()
  await expect(page).toHaveURL(`/clientes/${client.clientId}`)

  // Billing Q1: the renewal is paid when the current membership ends, so the new one starts then.
  await page.goto(`/clientes/${client.clientId}/cobrar`)
  const pay = page.getByRole('button', { name: /^Registrar pago/ })
  await pay.click()
  await expect(page.getByRole('alert').filter({ hasText: 'La renovación se cobra cuando termine' })).toBeVisible()

  await page.goto(`/membresias/${membershipId}`)
  await page.getByRole('button', { name: 'Terminar membresía' }).click()
  const dialog = page.getByRole('dialog', { name: 'Terminar membresía' })
  await dialog.getByLabel('Motivo').fill('Cambio de plan')
  await dialog.getByRole('button', { name: 'Terminar membresía' }).click()
  await expect(page.getByText('Terminada')).toBeVisible()

  await page.goto(`/clientes/${client.clientId}/cobrar`)
  await expect(page.getByRole('checkbox', { name: /Renovación/ })).toBeChecked()
  const total = await figure(page, /^Total$/).innerText()
  await pay.click()
  await expect(page).toHaveURL(/\/pagos\/[^/]+\/recibo$/)
  await expect(page.locator('dt', { hasText: 'Total pagado' }).locator('+ dd')).toHaveText(total)
  expect(await b.paymentsOf(client.clientId)).toHaveLength(2)
})

test('quickstart §4.5, US3-3: a quote holds its price; once it expires the new price is pointed out before charging', async ({ page, request }) => {
  const b = await billing(request)
  const client = await b.newClient()
  const name = `E2E precio ${randomUUID().slice(0, 8)}`
  const plan = await b.call<{ planId: string }>('POST', '/catalog/api/v1/plans', { name, durationValue: 30, durationUnit: 'DAY', basePrice: 50000, branchIds: [b.norte] })
  await page.clock.install()
  await open(page, `/clientes/${client.clientId}/inscribir?sede=${b.norte}`)

  await page.getByRole('radio', { name: new RegExp(`^${name}`) }).check()
  await page.getByRole('button', { name: 'Ir a cobrar' }).click()
  await expect(page.getByRole('button', { name: /^Registrar pago/ })).toBeVisible() // quoted before the price changes
  const quoted = await figure(page, /^Total$/).innerText()

  const { etag } = await b.call<{ etag: string }>('GET', `/catalog/api/v1/plans/${plan.planId}`)
  await b.call('PATCH', `/catalog/api/v1/plans/${plan.planId}`, { basePrice: 60000 }, { 'If-Match': etag })
  await expect(figure(page, /^Total$/)).toHaveText(quoted) // the quote holds for 30 minutes

  await page.clock.fastForward('31:00')
  await expect(page.getByRole('alert').filter({ hasText: `El gimnasio cambió el precio. Antes era ${quoted}.` })).toBeVisible()
  const now = await figure(page, /^Total$/).innerText()
  expect(now).not.toBe(quoted)
  await page.getByRole('button', { name: `Cobrar ${now}` }).click()
  await expect(page.locator('dt', { hasText: 'Total pagado' }).locator('+ dd')).toHaveText(now)

  // Off the sale screens again: left offered, these plans would push "Mensual" past the first page.
  const current = await b.call<{ etag: string }>('GET', `/catalog/api/v1/plans/${plan.planId}`)
  await b.call('POST', `/catalog/api/v1/plans/${plan.planId}/archive`, undefined, { 'If-Match': current.etag })
})
