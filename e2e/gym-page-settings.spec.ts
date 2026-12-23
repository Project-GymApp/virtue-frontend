import { expect, test } from '@playwright/test'
import { OWNER_EMAIL, PASSWORD, employeeWith, ownerApi, signIn, signedIn } from './platform.ts'
import { PAGE, setPage } from './registration.ts'

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

const SETTINGS = '/ajustes/pagina'

test('quickstart §1.2 to §1.5: texts, a wrong number, a hidden plan, the preview, on and off, the link and the code', async ({ page, request, context, browser }, info) => {
  test.slow()
  await setPage(request, { published: false, description: null, whatsapp: null })
  await signedIn(page)
  await page.goto(SETTINGS)
  await expect(page.getByRole('heading', { name: 'La página está apagada' })).toBeVisible()

  await page.getByLabel('Descripción (opcional)').fill('Pesas y clases de grupo.\nAbrimos a las 5.')
  await page.getByLabel('WhatsApp (opcional)').fill('+57 300 123 456')
  await page.getByRole('button', { name: 'Guardar textos' }).click()
  await expect(page.getByLabel('WhatsApp (opcional)')).toHaveAccessibleDescription(/10 números después de \+57/)
  await page.getByLabel('WhatsApp (opcional)').fill('+57 300 123 4567')
  await expect(page.getByRole('link', { name: /Probar el número/ })).toHaveAttribute('href', /^https:\/\/wa\.me\/573001234567\?text=Hola/)
  await page.getByRole('button', { name: 'Guardar textos' }).click()
  await expect(page.getByText('Guardado.')).toBeVisible()

  const plans = page.getByRole('region', { name: 'Planes en la página' })
  const preview = page.getByRole('region', { name: 'Vista previa' })
  await expect(preview.getByText('Pesas y clases de grupo.')).toBeVisible()
  await expect(preview.getByRole('heading', { name: 'Trimestral' })).toBeVisible()
  await plans.getByRole('button', { name: 'Ocultar Trimestral' }).click()
  await expect(preview.getByRole('heading', { name: 'Trimestral' })).toHaveCount(0)
  await expect(preview.getByRole('heading', { name: 'Mensual' })).toBeVisible()
  await expect(preview.getByText(/cuota de inscripción de/)).toContainText('50.000')
  for (const branch of ['Sede Norte', 'Sede Sur']) await expect(preview.getByRole('heading', { name: branch })).toBeVisible()

  const visitor = await browser.newContext()
  const outside = await visitor.newPage()
  await outside.goto(new URL(PAGE, page.url()).href)
  await expect(outside.getByRole('heading', { name: 'Esta página no está disponible' })).toBeVisible()

  await page.getByRole('button', { name: 'Encender la página' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Los planes que elegiste mostrar')
  await dialog.getByRole('button', { name: 'Encender' }).click()
  await expect(page.getByRole('heading', { name: 'La página está encendida' })).toBeVisible()
  await outside.reload()
  await expect(outside.getByRole('heading', { name: 'Mensual' })).toBeVisible()
  await expect(outside.getByRole('heading', { name: 'Trimestral' })).toHaveCount(0)

  if (info.project.name !== 'webkit') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('button', { name: 'Copiar enlace' }).click()
    await expect(page.getByText('Enlace copiado.')).toBeVisible()
  }
  await expect(page.getByRole('img', { name: /^Código QR de la página/ })).toBeVisible()

  await page.getByRole('button', { name: 'Apagar la página' }).click()
  await dialog.getByRole('button', { name: 'Apagar' }).click()
  await expect(page.getByRole('heading', { name: 'La página está apagada' })).toBeVisible()
  await outside.reload()
  await expect(outside.getByRole('heading', { name: 'Esta página no está disponible' })).toBeVisible()
  await visitor.close()

  await plans.getByRole('button', { name: 'Mostrar Trimestral' }).click()
  await expect(preview.getByRole('heading', { name: 'Trimestral' })).toBeVisible()
})

test('without tenant.update the page is read and not changed', async ({ page, request }) => {
  const employee = await employeeWith(request, page, ['tenant.read'])
  await signIn(page, employee.email, PASSWORD)
  await expect(page).not.toHaveURL(/\/g\//)
  await page.goto(SETTINGS)
  await expect(page.getByRole('heading', { name: 'Vista previa' })).toBeVisible()
  await expect(page.getByLabel('Descripción (opcional)')).toBeDisabled()
  for (const name of ['Guardar textos', 'Encender la página', 'Apagar la página']) await expect(page.getByRole('button', { name })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Planes en la página' })).toHaveCount(0)
})

test('a plan says whether the page shows it, and its own screen changes it', async ({ page, request }) => {
  const call = await ownerApi(request)
  const { items } = await call<{ items: { planId: string; name: string }[] }>('GET', '/catalog/api/v1/plans?status=ACTIVE')
  const anual = items.find((plan) => plan.name === 'Anual')?.planId
  await signedIn(page)
  await page.goto(`/catalogo/planes/${anual}`)
  const shown = page.getByRole('checkbox', { name: 'Mostrar en la página del gimnasio' })
  for (const now of [false, true]) {
    await shown.setChecked(now)
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect.poll(async () => (await call<{ shownOnPage: boolean }>('GET', `/catalog/api/v1/plans/${anual}`)).shownOnPage).toBe(now)
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled()
  }
  await page.goto('/catalogo/planes')
  await expect(page.getByText('Se muestra', { exact: true }).locator('visible=true').first()).toBeVisible()
})
