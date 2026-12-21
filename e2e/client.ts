import { randomUUID } from 'node:crypto'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { billing } from './billing.ts'
import { GYM, PASSWORD, latestSetPasswordLink } from './platform.ts'

// The client portal (013) as a walk sets it up: a client registered and enrolled through the owner's
// API, the activation email from Auth, the password chosen on the page like a person would.

/** `withEmail`: a new address (default), none, or this one (a staff member's, to be both). */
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

/** Opens the newest set-password link sent to `email` and chooses the walk's password. */
export async function activate(page: Page, email: string) {
  let link: string | undefined
  await expect.poll(() => (link = latestSetPasswordLink(email)), { timeout: 30_000 }).toBeTruthy()
  await page.goto(String(link))
  await expect(page).toHaveURL(new URL(String(link), 'http://x').pathname) // `c` left the address (R-914)
  await page.getByLabel('Confirma tu correo').fill(email)
  await page.getByLabel('Contraseña nueva').fill(PASSWORD)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('heading', { name: 'Contraseña creada' })).toBeVisible()
}

/** Signs in on the gym's page as a client and waits for the client area. */
export async function clientSignIn(page: Page, email: string, password = PASSWORD) {
  await page.goto(`/g/${GYM}`)
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL('/mi')
}

/** A client enrolled with an email, access active, signed in on `page`. */
export async function signedInClient(request: APIRequestContext, page: Page) {
  const client = await enrolledClient(request)
  await activate(page, String(client.email))
  await clientSignIn(page, String(client.email))
  return client as typeof client & { email: string }
}

/** A session's access token through the dev server's proxy, for the contract checks. */
export async function accessToken(request: APIRequestContext, email: string, password = PASSWORD) {
  const response = await request.post('/auth/api/v1/auth/sign-in', { data: { tenantSlug: GYM, email, password } })
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).accessToken as string
}
