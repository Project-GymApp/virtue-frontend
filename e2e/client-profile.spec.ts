import { expect, test, type Page } from '@playwright/test'
import { accessToken, clientSignIn, signedInClient } from './client.ts'
import { GYM, OWNER_EMAIL, PASSWORD, mailsTo } from './platform.ts'

// 013 US7, quickstart §8: the client changes their phone; an email change waits for the link sent to
// the new address, and the old one is told.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

/** The newest email-change link sent to this address, as a path of the client. */
function confirmLink(email: string) {
  for (const mail of mailsTo(email).reverse()) {
    const match = /https?:\/\/[^\s"'<>]+\/confirm-email\?c=[^\s"'<>&]+/.exec(`${mail.html ?? ''} ${mail.text ?? ''}`)
    if (match) return new URL(match[0]).pathname + new URL(match[0]).search
  }
  return undefined
}

async function askEmailChange(page: Page, to: string) {
  await page.goto('/mi/perfil')
  await page.getByLabel('Correo nuevo').fill(to)
  await page.getByRole('button', { name: 'Cambiar correo' }).click()
  await expect(page.getByText(`Te enviamos un enlace a ${to}`)).toBeVisible()
}

test('quickstart §8: the phone changes and staff see it', async ({ page, request }) => {
  test.slow()
  const client = await signedInClient(request, page)
  const phone = `300${Date.now() % 10_000_000}`
  await page.goto('/mi/perfil')
  await page.getByLabel('Teléfono').fill(phone)
  await page.getByRole('button', { name: 'Guardar teléfono' }).click()
  await expect(page.getByText('Teléfono guardado.')).toBeVisible()
  expect((await client.call<{ phone: string }>('GET', `/people/api/v1/clients/${client.clientId}`)).phone).toBe(phone)
})

test('quickstart §8: an email change takes effect only through the link; old address until then, new one after', async ({ page, request }) => {
  test.slow()
  const client = await signedInClient(request, page)
  const old = client.email
  const next = old.replace('cliente-', 'nuevo-')
  const oldMails = mailsTo(old).length

  await askEmailChange(page, next)
  let link: string | undefined
  await expect.poll(() => (link = confirmLink(next)), { timeout: 30_000 }).toBeTruthy()
  await expect.poll(() => mailsTo(old).length, { timeout: 30_000 }).toBe(oldMails + 1) // the notice
  expect(`${mailsTo(old).at(-1)?.html ?? ''}`).not.toMatch(/[?&]c=/)

  // Not yet confirmed: the old address still signs in.
  await accessToken(request, old)

  await page.goto(String(link))
  await expect(page).toHaveURL(`/g/${GYM}/confirm-email`) // `c` left the address (R-914)
  await page.getByRole('button', { name: 'Confirmar correo' }).click()
  await expect(page.getByRole('heading', { name: 'Correo cambiado' })).toBeVisible()

  const refused = await request.post('/auth/api/v1/auth/sign-in', { data: { tenantSlug: GYM, email: old, password: PASSWORD } })
  expect(refused.status()).toBe(401)
  await clientSignIn(page, next)
})

test('quickstart §8: an address another client holds gets the same answer, and its link is refused', async ({ page, request, browser }) => {
  test.slow()
  const other = await signedInClient(request, await browser.newPage())
  await signedInClient(request, page)
  const before = confirmLink(other.email)

  await askEmailChange(page, other.email)
  let link: string | undefined
  await expect.poll(() => (link = confirmLink(other.email)), { timeout: 30_000 }).not.toBe(before)
  await page.goto(String(link))
  await page.getByRole('button', { name: 'Confirmar correo' }).click()
  await expect(page.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible()
})
