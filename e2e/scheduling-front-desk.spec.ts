import { expect, test } from '@playwright/test'
import { enrolledClient } from './client.ts'
import { OWNER_EMAIL, signedIn } from './platform.ts'
import { leader, sessionLedBy } from './scheduling-sessions.ts'

// US7: the front desk finds a client, books them a place, sees it on the session and on the client record,
// and gives it back.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('US7: book a client from the session page, see it on the record, cancel it', async ({ page, request }) => {
  test.slow()
  const client = await enrolledClient(request, { withEmail: false })
  const session = await sessionLedBy(request, (await leader(request, 'Laura')).staffId)

  await signedIn(page)
  await page.goto(`/horario/sesiones/${session.sessionId}`)
  await page.getByLabel('Nombre o documento').fill(client.document)
  await page.getByRole('button', { name: 'Buscar' }).click()
  await page.getByRole('listitem').filter({ hasText: client.name }).getByRole('button', { name: 'Reservar' }).click()
  const coming = page.getByRole('region', { name: /Asisten/ })
  await expect(coming).toContainText(client.name)
  await expect(page.getByRole('heading', { name: 'Asisten (1)' })).toBeVisible()

  await page.goto(`/clientes/${client.clientId}`)
  await expect(page.getByRole('region', { name: 'Reservas' })).toContainText(session.name)

  await page.goto(`/horario/sesiones/${session.sessionId}`)
  await coming.getByRole('listitem').filter({ hasText: client.name }).getByRole('button', { name: 'Cancelar cupo' }).click()
  await expect(page.getByRole('heading', { name: 'Asisten (0)' })).toBeVisible()
  await expect(page.getByRole('region', { name: /Cancelaron/ })).toContainText(client.name)
})
