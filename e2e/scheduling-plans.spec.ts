import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { billing } from './billing.ts'
import { OWNER_EMAIL, signedIn } from './platform.ts'
import { leader } from './scheduling-sessions.ts'

// Quickstart §2: a plan includes Yoga; who bought it can book Yoga, and still can after the plan drops
// it; a later sale of the plan cannot.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('quickstart §2: include an activity in a plan, sell it, drop it; the sold membership keeps it', async ({ page, request }) => {
  test.slow()
  const { call, norte, newClient, enroll } = await billing(request)
  const tag = randomUUID().slice(0, 6)
  const yoga = `Yoga ${tag}`
  const { activityId } = await call<{ activityId: string }>('POST', '/scheduling/api/v1/activities', { name: yoga, kind: 'INCLUDED' })
  const plan = await call<{ planId: string }>('POST', '/catalog/api/v1/plans', { name: `Full ${tag}`, durationValue: 1, durationUnit: 'MONTH', basePrice: 150000, branchIds: [norte] })
  const { sessionId } = await call<{ sessionId: string }>('POST', '/scheduling/api/v1/sessions', {
    activityId,
    branchId: norte,
    localDate: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
    startTime: '07:00',
    endTime: '08:00',
    leaderStaffId: (await leader(request, 'Laura')).staffId,
    capacity: 5,
  })

  await signedIn(page)
  await page.goto(`/catalogo/planes/${plan.planId}`)
  const box = page.getByRole('group', { name: 'Actividades incluidas' }).getByLabel(yoga)
  await box.check()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect.poll(async () => (await call<{ includedActivityIds: string[] }>('GET', `/catalog/api/v1/plans/${plan.planId}`)).includedActivityIds).toEqual([activityId])
  const before = await newClient()
  await enroll(before.clientId, plan.planId)

  await page.reload()
  await expect(box).toBeChecked()
  await box.uncheck()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect.poll(async () => (await call<{ includedActivityIds: string[] }>('GET', `/catalog/api/v1/plans/${plan.planId}`)).includedActivityIds).toEqual([])
  const after = await newClient()
  await enroll(after.clientId, plan.planId)

  await page.goto(`/horario/sesiones/${sessionId}`)
  for (const [client, answer] of [
    [before, 'Listo.'],
    [after, 'Su plan no incluye esta actividad.'],
  ] as const) {
    await page.getByLabel('Nombre o documento').fill(client.document)
    await page.getByRole('button', { name: 'Buscar' }).click()
    await page.getByRole('listitem').filter({ hasText: client.name }).getByRole('button', { name: 'Reservar' }).click()
    await expect(page.getByText(answer)).toBeVisible()
  }
})
