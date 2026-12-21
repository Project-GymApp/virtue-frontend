import { expect, test } from '@playwright/test'
import { OWNER_EMAIL, signedIn } from './platform.ts'
import { leader, sessionLedBy } from './scheduling-sessions.ts'

// Quickstart §7: a deactivated leader's session waits in "Necesitan instructor" until another person is chosen;
// and the booking horizon is the gym's own setting.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('quickstart §7: a session whose leader left is listed, and leaves the list with a new one', async ({ page, request }) => {
  const carlos = await leader(request, 'Carlos')
  const laura = await leader(request, 'Laura')
  const session = await sessionLedBy(request, carlos.staffId)
  await session.call('POST', `/people/api/v1/staff/${carlos.staffId}/deactivate`)

  await signedIn(page)
  // A table row's link, or under 768 px the whole card.
  const row = page.getByRole('link').filter({ hasText: session.name }).locator('visible=true')
  await expect(async () => {
    await page.goto('/horario/sin-instructor')
    await expect(row).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 30_000 })

  await row.click()
  await expect(page.getByLabel('La dirige')).toHaveValue(carlos.staffId)
  await page.getByLabel('La dirige').selectOption(laura.staffId)
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('heading', { name: 'Sesión cambiada' })).toBeVisible()
  await page.goto('/horario/sin-instructor')
  await expect(page.getByRole('heading', { name: 'Horario' })).toBeVisible()
  await expect(row).toBeHidden()
})

test('the booking horizon is changed in the timetable settings', async ({ page }) => {
  await signedIn(page)
  await page.goto('/horario/ajustes')
  const days = page.getByLabel('Días de anticipación para reservar')
  const before = await days.inputValue()
  await days.fill('61')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Escribe un número de días de 1 a 60.')).toBeVisible()
  await days.fill('10')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Guardado.')).toBeVisible()
  await page.reload()
  await expect(days).toHaveValue('10')
  await days.fill(before)
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Guardado.')).toBeVisible()
})
