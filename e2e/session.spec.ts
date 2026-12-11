import { expect, test } from '@playwright/test'
import { GYM, OWNER_EMAIL, PASSWORD, latestSetPasswordLink, mailsTo, navigation, refusalText, signIn } from './platform.ts'

// Quickstart §1 (US1). E2E_EMAIL is the owner of E2E_GYM. Steps 1–2 use the activation link once, so
// they run only with E2E_ACTIVATE=1, on a gym whose owner has not chosen a password yet.

test.describe.configure({ mode: 'serial' })
test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('1–2. the email link sets the password once, then no longer works', async ({ page }) => {
  test.skip(process.env.E2E_ACTIVATE !== '1', 'needs an unused activation link (E2E_ACTIVATE=1)')
  const link = latestSetPasswordLink(OWNER_EMAIL)
  if (!link) throw new Error('no ACTIVATION email for the owner in the mail file')

  await page.goto(link)
  await expect(page).toHaveURL(`/g/${GYM}/set-password`) // the capability left the address
  await page.getByLabel('Confirma tu correo').fill(OWNER_EMAIL)
  await page.getByLabel('Contraseña nueva').fill(PASSWORD)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('heading', { name: 'Contraseña creada' })).toBeVisible()
  await page.getByRole('link', { name: 'Entrar' }).click()
  await expect(page.getByText(`Gimnasio ${GYM}`)).toBeVisible()

  await page.goto(link)
  await page.getByLabel('Confirma tu correo').fill(OWNER_EMAIL)
  await page.getByLabel('Contraseña nueva').fill(PASSWORD)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible()
})

test('3. every sign-in refusal reads the same', async ({ page }) => {
  await signIn(page, OWNER_EMAIL, 'no es la contraseña')
  const wrongPassword = await refusalText(page)
  await signIn(page, 'nadie@ejemplo.co', PASSWORD)
  const unknownEmail = await refusalText(page)
  await signIn(page, OWNER_EMAIL, PASSWORD, 'nadie')
  const unknownGym = await refusalText(page)
  expect(new Set([wrongPassword, unknownEmail, unknownGym]).size).toBe(1)
})

test('4–5. signed in, the session renews by itself and survives a reload', async ({ page }) => {
  await page.clock.install()
  await signIn(page)
  await expect(page).toHaveURL('/inicio')
  await expect(page).toHaveTitle(/^Inicio · /)

  await page.clock.fastForward('11:00') // past one access-token lifetime
  await (await navigation(page)).getByRole('link', { name: 'Clientes' }).click()
  await expect(page).toHaveURL('/clientes')
  await expect(page.getByRole('dialog', { name: 'Vuelve a entrar' })).toBeHidden()

  await page.reload()
  await expect(page).toHaveURL('/clientes')
})

test('6. recovery confirms the same way whether the email exists or not', async ({ page }) => {
  // Auth sends at most 3 recovery emails per person per hour, and the browsers share one mailbox.
  test.skip(test.info().project.name !== 'chromium', 'one browser covers it')
  const before = mailsTo(OWNER_EMAIL).length
  const confirmation = async (email: string) => {
    await page.goto(`/g/${GYM}/recuperar`)
    await page.getByLabel('Correo').fill(email)
    await page.getByRole('button', { name: 'Enviar enlace' }).click()
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
    return (await page.locator('main').innerText()).replace(email, '…')
  }
  expect(await confirmation(OWNER_EMAIL)).toBe(await confirmation('nadie@ejemplo.co'))
  await expect.poll(() => mailsTo(OWNER_EMAIL).length, { timeout: 15_000 }).toBe(before + 1)
  expect(mailsTo('nadie@ejemplo.co')).toHaveLength(0)
})

test('7. sign-out ends every tab, and back shows nothing of the session', async ({ page, context }) => {
  await signIn(page)
  await expect(page).toHaveURL('/inicio')
  const other = await context.newPage()
  await signIn(other)
  await expect(other).toHaveURL('/inicio')

  await navigation(page)
  await page.getByRole('button', { name: /^Tu cuenta/ }).locator('visible=true').click()
  await page.getByRole('button', { name: 'Cerrar sesión' }).locator('visible=true').click()
  await expect(page).toHaveURL(`/g/${GYM}`)
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible()

  await expect(other).toHaveURL(`/g/${GYM}`)
})

test('a link opened in a new tab starts at sign-in', async ({ page, context }) => {
  await signIn(page)
  await expect(page).toHaveURL('/inicio')
  const fresh = await context.newPage()
  await fresh.goto('/clientes')
  await expect(fresh.getByRole('heading', { name: '¿A qué gimnasio entras?' })).toBeVisible()
})
