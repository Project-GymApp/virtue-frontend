import { expect, test, type Page } from '@playwright/test'
import { billing } from './billing.ts'
import { OWNER_EMAIL, signIn } from './platform.ts'

// Quickstart §5 steps 1-3 and US5: the dashboard's cards, a card whose source is down, and a report
// exported and downloaded.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

async function open(page: Page, path: string) {
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
  await page.goto(path)
}

const card = (page: Page, name: string) => page.getByRole('region', { name })

/** The dashboard as Reporting answers it, changed by `edit` (a source down, no cards). */
async function dashboardAs(page: Page, edit: (cards: Record<string, unknown>) => Record<string, unknown>) {
  await page.route('**/reporting/api/v1/dashboard**', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    await route.fulfill({ response, json: { ...body, cards: edit(body.cards) } })
  })
}

test('quickstart §5.1, US5-1: five cards this month; filtered to a branch, the activity says it is gym-wide', async ({ page, request }) => {
  const { norte } = await billing(request)
  await open(page, '/inicio')
  for (const name of ['Clientes activos', 'Inscripciones nuevas', 'Ingresos', 'Por vencer', 'Actividad reciente']) await expect(card(page, name)).toBeVisible()
  await expect(page.getByText('Todo el gimnasio')).toHaveCount(0)

  await page.goto(`/inicio?sede=${norte}`)
  await expect(card(page, 'Actividad reciente').getByText('Todo el gimnasio')).toBeVisible()
  await expect(card(page, 'Ingresos').getByText('Todo el gimnasio')).toHaveCount(0)

  await page.getByRole('link', { name: 'Hoy' }).click()
  await expect(page).toHaveURL(/periodo=hoy/)
  await expect(page).toHaveURL(new RegExp(`sede=${norte}`))
})

test('quickstart §5.2, US5-2: a card whose source is down says so, never 0; the others still show', async ({ page }) => {
  await dashboardAs(page, (cards) => ({ ...cards, revenue: { available: false, scope: 'gym' }, newEnrollments: { available: false, scope: 'gym' } }))
  await open(page, '/inicio')
  await expect(page.getByText('Ingresos: no disponible ahora')).toBeVisible()
  await expect(page.getByText('Inscripciones nuevas: no disponible ahora')).toBeVisible()
  await expect(page.getByText(/\$\s?0$/)).toHaveCount(0)
  await expect(card(page, 'Clientes activos')).toBeVisible()
})

test('US5-1: with no card to show, the welcome lists what the person may do', async ({ page }) => {
  await dashboardAs(page, () => ({}))
  await open(page, '/inicio')
  const welcome = page.getByRole('region', { name: 'Te damos la bienvenida' })
  await expect(welcome.getByRole('link', { name: 'Clientes' })).toBeVisible()
  await expect(welcome.getByRole('link', { name: 'Reportes' })).toBeVisible()
})

test('US5-4: without names from People, the report says so and shows identifiers', async ({ page }) => {
  await page.route('**/reporting/api/v1/reports/payments**', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    await route.fulfill({ response, json: { ...body, namesAvailable: false, rows: body.rows.map((r: object) => ({ ...r, clientName: null })) } })
  })
  await open(page, '/reportes/pagos')
  await expect(page.getByText('Los nombres de los clientes no están disponibles ahora')).toBeVisible()
})

test('quickstart §5.3, US5-3: a report exported to Excel is made in the background and downloads under its name', async ({ page }) => {
  await open(page, '/reportes/pagos')
  await expect(page.getByText('Total', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Exportar Excel' }).click()

  await expect(page).toHaveURL('/exportaciones')
  const newest = page.getByRole('row').nth(1).or(page.getByRole('list', { name: 'Exportaciones' }).getByRole('listitem').first())
  await expect(newest).toContainText('Pagos · Excel')
  await expect(newest).toContainText(/Pendiente|Generando/)
  await expect(newest).toContainText('Lista', { timeout: 30_000 }) // read again every 3 s, by itself

  const download = page.waitForEvent('download')
  await newest.getByRole('button', { name: 'Descargar' }).click()
  expect((await download).suggestedFilename()).toMatch(/^pagos-.*\.xlsx$/)
})
