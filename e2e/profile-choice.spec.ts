import { expect, test } from '@playwright/test'
import { enrolledClient } from './client.ts'
import { GYM, OWNER_EMAIL, PASSWORD, employeeWith, mailsTo, navigation } from './platform.ts'

// 013 US6, quickstart §7: a person who is staff and client chooses the profile at sign-in. An
// employee, not the owner, so the other walks keep signing the owner in without a choice.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('quickstart §7: staff made a client get a notice without link, then choose by keyboard; each session sees only its profile', async ({ page, request }) => {
  test.slow()
  const employee = await employeeWith(request, page, ['clients.read'])
  const linksBefore = mailsTo(employee.email).length
  await enrolledClient(request, { withEmail: employee.email })
  await expect.poll(() => mailsTo(employee.email).length, { timeout: 30_000 }).toBe(linksBefore + 1)
  const notice = mailsTo(employee.email).at(-1)
  expect(`${notice?.html ?? ''} ${notice?.text ?? ''}`).not.toMatch(/[?&]c=/)

  const signInAs = async () => {
    await page.goto(`/g/${GYM}`)
    await page.getByLabel('Correo').fill(employee.email)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByRole('group', { name: '¿Cómo quieres entrar?' })).toBeVisible()
  }

  await signInAs()
  await expect(page.getByRole('button', { name: 'Entrar como personal' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/inicio')
  await page.goto('/mi')
  await expect(page).toHaveURL('/inicio')

  await navigation(page)
  await page.getByRole('button', { name: /^Tu cuenta/ }).locator('visible=true').click()
  await page.getByRole('button', { name: 'Cerrar sesión' }).locator('visible=true').click()
  await signInAs()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Entrar como cliente' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/mi')
  await page.goto('/clientes')
  await expect(page).toHaveURL('/mi')
})
