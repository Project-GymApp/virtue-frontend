import { expect, test } from '@playwright/test'
import { OWNER_EMAIL, PASSWORD, employeeWith, signedIn } from './platform.ts'
import { leader, sessionLedBy } from './scheduling-sessions.ts'

// Quickstart §5 step 1: with `sessions.read.own` only, Carlos sees the sessions he leads; Laura's, by id, is not found.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('quickstart §5: a .own holder sees only the sessions he leads', async ({ page, request }) => {
  const carlos = await employeeWith(request, page, ['sessions.read.own'])
  const mine = await sessionLedBy(request, carlos.staffId, '07:00')
  const laura = await sessionLedBy(request, (await leader(request, 'Laura')).staffId, '09:00')

  await signedIn(page, carlos.email, PASSWORD)
  await page.goto(`/horario?semana=${new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)}`)
  await expect(page.getByRole('link', { name: mine.name })).toBeVisible()
  await expect(page.getByRole('link', { name: laura.name })).toBeHidden()

  await page.getByRole('link', { name: mine.name }).click()
  await expect(page.getByRole('heading', { name: 'Asisten (0)' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Reservar cliente' })).toBeHidden()

  await page.goto(`/horario/sesiones/${laura.sessionId}`)
  await expect(page.getByRole('heading', { name: 'No encontramos este registro' })).toBeVisible()
})
