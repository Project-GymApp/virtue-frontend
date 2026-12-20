import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { signedInClient } from './client.ts'
import { OWNER_EMAIL } from './platform.ts'

// Quickstart §2 and §3: a client books a free class in two taps, sees one place fewer, finds it under
// "Reservas" and gives it back, the place freed. Scheduling on 8090.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
test.use({ viewport: { width: 390, height: 844 } })

test('quickstart §3: book a class in three actions on a phone, then cancel it from "Reservas"', async ({ page, request }) => {
  test.slow()
  const client = await signedInClient(request, page)
  const tag = randomUUID().slice(0, 6)
  const positions = await client.call<{ positionId: string; status: string }[]>('GET', '/people/api/v1/positions')
  const { staffId } = await client.call<{ staffId: string }>('POST', '/people/api/v1/staff', {
    documentType: 'CC',
    documentNumber: `7${randomUUID().replace(/\D/g, '').slice(0, 9)}`,
    firstName: 'Laura',
    lastName: tag,
    positionId: positions.find((p) => p.status === 'ACTIVE')?.positionId,
  })
  const yoga = `Yoga ${tag}`
  const { activityId } = await client.call<{ activityId: string }>('POST', '/scheduling/api/v1/activities', { name: yoga, kind: 'FREE' })
  const localDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
  const { sessionId } = await client.call<{ sessionId: string }>('POST', '/scheduling/api/v1/sessions', {
    activityId,
    branchId: client.norte,
    localDate,
    startTime: '07:00',
    endTime: '08:00',
    leaderStaffId: staffId,
    capacity: 5,
  })

  await page.getByRole('link', { name: 'Clases' }).click()
  const row = page.getByRole('listitem').filter({ hasText: yoga })
  await expect(row).toContainText('5 cupos')
  await row.getByRole('button', { name: 'Reservar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
  await expect(page.getByText(`Reservaste ${yoga}`)).toBeVisible()
  await expect(row).toContainText('4 cupos')
  await expect(row).toContainText('Ya tienes tu cupo')
  const staffView = await client.call<{ free: number }>('GET', `/scheduling/api/v1/sessions/${sessionId}`)
  expect(staffView.free).toBe(4)

  await page.getByRole('link', { name: 'Reservas' }).click()
  const upcoming = page.getByRole('region', { name: 'Próximas' })
  await upcoming.getByRole('listitem').filter({ hasText: yoga }).getByRole('button', { name: 'Cancelar cupo' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar cupo' }).click()
  await expect(page.getByText('Cancelaste tu cupo')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Anteriores' })).toContainText('Cancelaste')
  expect((await client.call<{ free: number }>('GET', `/scheduling/api/v1/sessions/${sessionId}`)).free).toBe(5)
})
