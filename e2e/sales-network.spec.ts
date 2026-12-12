import { expect, test, type Page, type Route } from '@playwright/test'
import { billing } from './billing.ts'
import { OWNER_EMAIL, signIn } from './platform.ts'

// SC-006: a sale whose request or answer is lost is sent again as the same attempt, by itself and then
// by the person, and Billing records it once.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

type Loss = 'request' | 'answer'

/** The first `times` sends of `path` are lost: before Billing hears them, or after it answered. */
async function lose(page: Page, path: string, loss: Loss, times: number) {
  let lost = 0
  await page.route(`**/billing/api/v1${path}`, async (route: Route) => {
    if (route.request().method() !== 'POST' || lost >= times) return route.continue()
    lost++
    if (loss === 'answer') await route.fetch()
    await route.abort('connectionreset')
  })
}

async function open(page: Page, path: string) {
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
  await page.goto(path)
}

const receipt = (page: Page) => expect(page).toHaveURL(/\/pagos\/[^/]+\/recibo$/, { timeout: 20_000 })

for (const loss of ['request', 'answer'] as const) {
  test(`enrollment, ${loss} lost once: resent by itself, one payment`, async ({ page, request }) => {
    const b = await billing(request)
    const client = await b.newClient()
    await lose(page, '/enrollments', loss, 1)
    await open(page, `/clientes/${client.clientId}/inscribir?sede=${b.norte}`)
    await page.getByRole('radio', { name: /^Mensual/ }).check()
    await page.getByRole('button', { name: 'Ir a cobrar' }).click()
    await page.getByRole('button', { name: /^Registrar pago/ }).click()
    await receipt(page)
    expect(await b.paymentsOf(client.clientId)).toHaveLength(1)
  })

  test(`renewal on account, ${loss} lost once: one charge`, async ({ page, request }) => {
    const b = await billing(request)
    const client = await b.newClient()
    await b.enroll(client.clientId, b.mensual)
    await lose(page, '/renewals', loss, 1)
    await open(page, `/clientes/${client.clientId}/renovar?sede=${b.norte}`)
    await page.getByRole('radio', { name: /^Mensual/ }).check()
    await page.getByRole('radio', { name: 'A cuenta' }).check()
    await page.getByRole('button', { name: 'Ir a cobrar' }).click()
    await page.getByRole('button', { name: 'Renovar a cuenta' }).click()
    await expect(page).toHaveURL(`/clientes/${client.clientId}`, { timeout: 20_000 })
    expect((await b.chargesOf(client.clientId)).filter((c) => c.status === 'PENDING')).toHaveLength(1)
  })

  test(`payment of a charge, ${loss} lost every time: not known yet, survives a reload, retried once by the person`, async ({ page, request }) => {
    const b = await billing(request)
    const client = await b.newClient()
    const { membershipId } = await b.enroll(client.clientId, b.mensual)
    await b.renewOnAccount(client.clientId, b.mensual)
    await b.endMembership(membershipId)
    await lose(page, '/payments', loss, 3)
    await open(page, `/clientes/${client.clientId}/cobrar`)
    await page.getByRole('button', { name: /^Registrar pago/ }).click()
    await expect(page.getByText('Todavía no está confirmado.')).toBeVisible({ timeout: 20_000 })

    // The attempt outlives a reload: still not known, still the same attempt to retry.
    page.on('dialog', (dialog) => void dialog.accept())
    await page.reload()
    await expect(page.getByText('Todavía no está confirmado.')).toBeVisible()
    await page.getByRole('button', { name: 'Reintentar' }).click()
    await receipt(page)
    expect(await b.paymentsOf(client.clientId)).toHaveLength(2) // the enrollment and this one
  })
}
