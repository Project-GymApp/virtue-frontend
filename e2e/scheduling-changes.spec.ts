import { expect, test } from '@playwright/test'
import { accessToken, signedInClient } from './client.ts'
import { OWNER_EMAIL, mailsTo, signedIn } from './platform.ts'
import { leader, sessionLedBy } from './scheduling-sessions.ts'

// Quickstart §6 steps 1 and 3: the front desk changes one session, then cancels it; the client who had
// a place gets the SESSION_CANCELLED email and sees it in the portal. Series splits are covered by
// the service's integration test (session-changes.spec.ts).

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('quickstart §6: change one session, cancel it, the client is told by email and in the portal', async ({ browser, page, request }) => {
  test.slow()
  const client = await signedInClient(request, page)
  const session = await sessionLedBy(request, (await leader(request, 'Carlos')).staffId)
  const token = await accessToken(request, client.email)
  const booked = await request.post('/scheduling/api/v1/me/bookings', { headers: { authorization: `Bearer ${token}` }, data: { sessionId: session.sessionId } })
  expect(booked.status()).toBe(201)

  const staff = await browser.newPage()
  await signedIn(staff)
  await staff.goto(`/horario/sesiones/${session.sessionId}`)
  await staff.getByLabel('Cupo').fill('8')
  await staff.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(staff.getByRole('heading', { name: 'Sesión cambiada' })).toBeVisible()

  await staff.getByRole('button', { name: 'Cancelar sesión' }).click()
  await staff.getByRole('dialog').getByRole('button', { name: 'Cancelar sesión' }).click()
  await expect(staff.getByText('Cancelada', { exact: true })).toBeVisible()
  await expect(staff.getByRole('region', { name: /Cancelaron/ })).toContainText('Cancelada por el gimnasio')

  await expect.poll(() => mailsTo(client.email).some((m) => (m.html ?? '').includes(session.name)), { timeout: 30_000 }).toBe(true)
  await page.goto('/mi/reservas')
  await expect(page.getByRole('region', { name: 'Anteriores' }).getByRole('listitem').filter({ hasText: session.name })).toContainText('Cancelada por el gimnasio')
  await staff.close()
})
