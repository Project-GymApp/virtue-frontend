import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { CONSOLE, createOperator, setUpAccess, someSource } from './operators.ts'

// 015 quickstart §2.2–§2.4: Virtue's plans in the console, against the running platform.

test.use({ baseURL: CONSOLE, extraHTTPHeaders: someSource() })

const offeredNames = async (page: Page) =>
  ((await (await page.request.get('http://localhost:5173/subscription/public/v1/signup-options')).json()) as { plans: { name: string }[] }).plans.map((plan) => plan.name)

const heading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 })

async function createPlan(page: Page, name: string, monthly: string, yearly: string) {
  await page.goto('/planes/nuevo')
  await page.getByLabel('Nombre').fill(name)
  await page.getByLabel('Descripción (opcional)').fill('Para empezar')
  await page.getByLabel('Precio al mes').fill(monthly)
  await page.getByLabel('Precio al año').fill(yearly)
  await page.getByRole('button', { name: 'Crear y ofrecer' }).click()
}

test('plans are made, corrected by one at a time, withdrawn and offered again', async ({ page }) => {
  test.slow()
  await setUpAccess(page, createOperator())
  const tag = randomUUID().slice(0, 6)
  const [basic, free] = [`Básico ${tag}`, `Libre ${tag}`]

  // The preview is what the site shows.
  await page.goto('/planes/nuevo')
  const preview = page.getByRole('region', { name: 'Así lo ven los gimnasios' })
  await page.getByLabel('Nombre').fill(basic)
  await page.getByLabel('Precio al mes').fill('40000')
  await expect(preview).toContainText(basic)
  await expect(preview).toContainText(/40\.000/)
  await page.getByLabel('Precio al mes').fill('40.000')
  await page.getByLabel('Precio al año').fill('400000')
  await page.getByRole('button', { name: 'Crear y ofrecer' }).click()
  await expect(page.getByText(/sin puntos de miles/)).toBeVisible()
  await page.getByLabel('Precio al mes').fill('40000')
  await page.getByRole('button', { name: 'Crear y ofrecer' }).click()
  await expect(heading(page, basic)).toBeVisible()
  await expect(page.getByText('Se creó')).toBeVisible()
  const address = page.url()

  await createPlan(page, free, '0', '0')
  await expect(heading(page, free)).toBeVisible()
  await expect(preview).toContainText('Gratis')
  expect(await offeredNames(page)).toEqual(expect.arrayContaining([basic, free]))

  await createPlan(page, `  básico   ${tag.toUpperCase()}`, '1', '1')
  await expect(page.getByLabel('Nombre')).toHaveAccessibleDescription(/Ya existe un plan con ese nombre/)

  // Two windows on one plan: the second is told, and nothing is lost unseen.
  await page.goto(address)
  const second = await page.context().newPage()
  await second.goto(address)
  await second.evaluate((token) => sessionStorage.setItem('virtue.console.session', String(token)), await page.evaluate(() => sessionStorage.getItem('virtue.console.session')))
  await second.goto(address)
  await expect(heading(second, basic)).toBeVisible()
  await page.getByLabel('Precio al mes').fill('45000')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText(/Cambios guardados/)).toBeVisible()
  await expect(page.getByText(/Precio al mes: de .*40\.000 a .*45\.000/)).toBeVisible()
  await second.getByLabel('Precio al mes').fill('50000')
  await second.getByRole('button', { name: 'Guardar cambios' }).click()
  const changed = second.getByRole('alert')
  await expect(changed).toContainText('Otra persona cambió este plan')
  await expect(changed.getByRole('row', { name: /Precio al mes/ })).toContainText(/45\.000.*50\.000/)
  await expect(second.getByLabel('Precio al mes')).toHaveValue('50000')
  await second.getByRole('button', { name: 'Descartar lo mío' }).click()
  await expect(second.getByLabel('Precio al mes')).toHaveValue('45000.00')

  await second.getByRole('button', { name: 'Retirar' }).click()
  await second.getByRole('dialog').getByRole('button', { name: 'Retirar' }).click()
  await expect(second.getByText('El plan ya no se ofrece.')).toBeVisible()
  expect(await offeredNames(page)).not.toContain(basic)
  await second.getByRole('button', { name: 'Ofrecer otra vez' }).click()
  await expect(second.getByText('Se ofreció otra vez')).toBeVisible()
  expect(await offeredNames(page)).toContain(basic)

  // Left out of the site the walk's plans would crowd.
  for (const name of [basic, free]) {
    await second.goto('/planes')
    await second.getByRole('link', { name }).locator('visible=true').click()
    await second.getByRole('button', { name: 'Retirar' }).click()
    await second.getByRole('dialog').getByRole('button', { name: 'Retirar' }).click()
    await expect(second.getByText('El plan ya no se ofrece.')).toBeVisible()
  }
})
