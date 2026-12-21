import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { OWNER_EMAIL, ownerApi, signedIn } from './platform.ts'

// Quickstart §1: activities, a weekly series, a one-off session, the named refusals and the
// leader-overlap warning, walked on the running platform with Scheduling on 8090.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

async function open(page: Page, path: string) {
  await signedIn(page)
  await page.goto(path)
}

/** A leader for this run. A deactivated one never reaches the form's list; the service's refusal of one is covered by its integration test. */
async function setUp(request: APIRequestContext) {
  const call = await ownerApi(request)
  const tag = randomUUID().slice(0, 6)
  const positions = await call<{ positionId: string; name: string; status: string }[]>('GET', '/people/api/v1/positions')
  const positionId = positions.find((p) => p.status === 'ACTIVE')?.positionId
  const employ = (firstName: string) =>
    call<{ staffId: string }>('POST', '/people/api/v1/staff', { documentType: 'CC', documentNumber: `6${randomUUID().replace(/\D/g, '').slice(0, 9)}`, firstName, lastName: tag, positionId })
  await employ('Laura')
  return { tag, laura: `Laura ${tag}` }
}

test('quickstart §1: publish activities, a series and a session; refusals are named; an overlap is saved with a warning', async ({ page, request }) => {
  test.slow()
  const { tag, laura } = await setUp(request)
  const spinning = `Spinning ${tag}`

  // 1. Activities.
  await open(page, '/horario/actividades/nueva')
  await page.getByLabel('Nombre').fill(spinning)
  await page.getByRole('button', { name: 'Crear actividad' }).click()
  await expect(page.getByRole('heading', { name: spinning })).toBeVisible()
  await page.goto('/horario/actividades/nueva')
  await page.getByLabel('Nombre').fill(spinning.toLowerCase())
  await page.getByRole('button', { name: 'Crear actividad' }).click()
  await expect(page.getByText('Ya existe una actividad con ese nombre.')).toBeVisible()

  // 2. A weekly series Mon/Wed/Fri 18:00-18:45, no last date.
  await page.goto('/horario/series/nueva')
  await page.getByLabel('Actividad').selectOption({ label: spinning })
  await page.getByLabel('Sede', { exact: true }).selectOption({ label: 'Sede Norte' })
  await page.getByLabel('Inicio').fill('18:00')
  await page.getByLabel('Fin').fill('18:45')
  await page.getByLabel('La dirige').selectOption({ label: laura })
  for (const day of ['lunes', 'miércoles', 'viernes']) await page.getByLabel(day, { exact: true }).check()
  await page.getByRole('button', { name: 'Crear serie' }).click()
  await expect(page).toHaveURL(/\/horario\?semana=/)
  await expect(page.getByRole('link', { name: spinning }).first()).toBeVisible()

  // 4. A one-off end before start is refused by name.
  await page.goto('/horario/sesiones/nueva')
  await page.getByLabel('Actividad').selectOption({ label: spinning })
  await page.getByLabel('Sede', { exact: true }).selectOption({ label: 'Sede Norte' })
  await page.getByLabel('Inicio').fill('09:00')
  await page.getByLabel('Fin').fill('08:00')
  await page.getByLabel('La dirige').selectOption({ label: laura })
  await page.getByRole('button', { name: 'Programar sesión' }).click()
  await expect(page.getByText('La hora de fin debe ser posterior a la de inicio.')).toBeVisible()

  // 5. Laura at the same time as her Spinning, on the series' first Monday: saved, with the warning.
  const nextMonday = (() => {
    const d = new Date()
    d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7))
    return d.toLocaleDateString('en-CA')
  })()
  await page.getByLabel('Fecha').fill(nextMonday)
  await page.getByLabel('Inicio').fill('18:15')
  await page.getByLabel('Fin').fill('19:00')
  await page.getByRole('button', { name: 'Programar sesión' }).click()
  await expect(page.getByRole('heading', { name: 'Sesión programada' })).toBeVisible()
  await expect(page.getByText('El responsable ya tiene a la misma hora:')).toBeVisible()
  await page.getByRole('link', { name: 'Ver en el horario' }).click()
  await expect(page.getByText('Responsable con otra sesión a la vez').first()).toBeVisible()
})
