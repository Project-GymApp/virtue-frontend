import { randomUUID } from 'node:crypto'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { billing } from './billing.ts'
import { GYM, PASSWORD, forget, latestSetPasswordLink } from './platform.ts'

export async function enrolledClient(request: APIRequestContext, { withEmail = true as boolean | string } = {}) {
  const sales = await billing(request)
  const tag = randomUUID().replace(/\D/g, '').slice(0, 7).padEnd(7, '4')
  const email = typeof withEmail === 'string' ? withEmail : withEmail ? `cliente-${tag}@example.test` : undefined
  const document = `6${tag}${Date.now() % 100}`
  const { clientId } = await sales.call<{ clientId: string }>('POST', '/people/api/v1/clients', {
    documentType: 'CC',
    documentNumber: document,
    firstName: 'Cliente',
    lastName: `Portal${tag}`,
    ...(email ? { email } : {}),
    mainBranchId: sales.norte,
    customFields: { blood_type: 'O+' },
  })
  await sales.enroll(clientId, sales.mensual)
  return { ...sales, clientId, email, document, name: `Cliente Portal${tag}` }
}

export async function activate(page: Page, email: string) {
  let link: string | undefined
  await expect.poll(() => (link = latestSetPasswordLink(email)), { timeout: 30_000 }).toBeTruthy()
  await page.goto(String(link))
  await expect(page).toHaveURL(new URL(String(link), 'http://x').pathname)
  await page.getByLabel('Confirma tu correo').fill(email)
  await page.getByLabel('Contraseña nueva').fill(PASSWORD)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page).toHaveURL('/mi')
  await forget(page)
}

export async function clientSignIn(page: Page, email: string, password = PASSWORD) {
  await page.goto(`/g/${GYM}`)
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL('/mi')
}

export async function signedInClient(request: APIRequestContext, page: Page) {
  const client = await enrolledClient(request)
  await activate(page, String(client.email))
  await clientSignIn(page, String(client.email))
  return client as typeof client & { email: string }
}

export async function accessToken(request: APIRequestContext, email: string, password = PASSWORD) {
  const response = await request.post('/auth/api/v1/auth/sign-in', { data: { tenantSlug: GYM, email, password } })
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).accessToken as string
}
