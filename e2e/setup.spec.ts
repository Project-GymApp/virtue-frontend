import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { billing } from './billing.ts'
import { OWNER_EMAIL, signIn } from './platform.ts'

// The owner sets the gym up. Rule refusals show beside their field, a
// started promotion can only be ended, an archived plan stays listed, closing a branch
// says who still has it and offers to move them, and nothing anywhere offers "Eliminar".
// Every run's records carry a tag and are deactivated, archived or ended by the run: the gym is shared.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

const tag = () => randomUUID().slice(0, 6).toUpperCase()

async function open(page: Page, path: string) {
  await page.goto(path)
  // A full load: the dev server may still be compiling a screen's module the first time.
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: /eliminar|borrar/i }).or(page.getByRole('link', { name: /eliminar|borrar/i }))).toHaveCount(0)
}

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
})

test('quickstart §2: branch, plan and running promotion; a taken name and a taken code are refused beside the field', async ({ page }) => {
  test.slow()
  const t = tag()
  await open(page, '/sedes/nueva')
  await page.getByLabel('Nombre', { exact: true }).fill('Sede Norte')
  await page.getByRole('button', { name: 'Crear sede' }).click()
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveAccessibleDescription('Ya existe una sede con ese nombre.')
  await page.getByLabel('Nombre', { exact: true }).fill(`E2E Sede ${t}`)
  await page.getByLabel('Ciudad (opcional)').fill('Bogotá')
  await page.getByRole('button', { name: 'Crear sede' }).click()
  await expect(page.getByRole('heading', { name: `E2E Sede ${t}` })).toBeVisible()
  const branchUrl = page.url()

  await open(page, '/catalogo/planes/nuevo')
  await page.getByLabel('Nombre', { exact: true }).fill('Mensual')
  await page.getByLabel('Precio').fill('80000')
  await page.getByRole('checkbox', { name: `E2E Sede ${t}` }).check()
  await page.getByRole('button', { name: 'Crear plan' }).click()
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveAccessibleDescription('Ya existe un plan con ese nombre.')
  await page.getByLabel('Nombre', { exact: true }).fill(`E2E Plan ${t}`)
  await page.getByRole('button', { name: 'Crear plan' }).click()
  await expect(page.getByRole('heading', { name: `E2E Plan ${t}` })).toBeVisible()
  const planUrl = page.url()

  await open(page, '/catalogo/promociones/nueva')
  await page.getByLabel('Nombre', { exact: true }).fill(`E2E Promo ${t}`)
  await page.getByLabel('Código').fill('ENERO10')
  await page.getByLabel('Descuento', { exact: true }).fill('10')
  await page.getByRole('checkbox', { name: `E2E Plan ${t}` }).check()
  await page.getByRole('button', { name: 'Crear promoción' }).click()
  await expect(page.getByLabel('Código')).toHaveAccessibleDescription(/Otra promoción usa este código/)
  await page.getByLabel('Código').fill(`E2E${t}`)
  await page.getByRole('button', { name: 'Crear promoción' }).click()

  // Started (it begins today at 00:00): nothing to edit, only to end.
  await expect(page.getByText('Vigente', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0)
  await expect(page.getByLabel('Código')).toBeDisabled()
  await page.getByRole('button', { name: 'Terminar promoción' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Terminar' }).click()
  await expect(page.getByText('Terminada', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Terminar promoción' })).toHaveCount(0)

  // Archived: off the active list, still in the catalog, marked.
  await open(page, planUrl.replace(/^https?:\/\/[^/]+/, ''))
  await page.getByRole('button', { name: 'Archivar plan' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Archivar' }).click()
  await expect(page.getByRole('button', { name: 'Reactivar plan' })).toBeVisible()
  await open(page, '/catalogo/planes')
  await expect(page.getByRole('link', { name: `E2E Plan ${t}` }).locator('visible=true')).toHaveCount(0)
  await open(page, '/catalogo/planes?estado=archivados')
  // Archived plans pile up run after run (nothing is deleted): page on until this one shows.
  const archived = page.getByRole('link', { name: `E2E Plan ${t}` }).locator('visible=true')
  const more = page.getByRole('button', { name: 'Cargar más' })
  for (let i = 0; i < 20 && !(await archived.isVisible()) && (await more.isVisible()); i++) {
    await more.click()
    await expect(more.or(archived).first()).toBeVisible()
  }
  await expect(archived).toBeVisible()

  // The run's branch closes again, so open branches do not pile up.
  await open(page, branchUrl.replace(/^https?:\/\/[^/]+/, ''))
  await page.getByRole('button', { name: 'Cerrar sede' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar sede' }).click()
  await expect(page.getByText('Cerrada', { exact: true })).toBeVisible()
})

test('US6-3: closing a branch says who still has it as main branch and moves them to an open one', async ({ page, request }) => {
  const t = tag()
  const b = await billing(request)
  const { branchId } = await b.call<{ branchId: string }>('POST', '/organization/api/v1/branches', { name: `E2E Cierre ${t}` })
  await b.call('POST', '/people/api/v1/clients', {
    documentType: 'CC',
    documentNumber: `7${randomUUID().replace(/\D/g, '').slice(0, 9)}`,
    firstName: 'Cierre',
    lastName: t,
    mainBranchId: branchId,
    customFields: { blood_type: 'O+' },
  })

  await open(page, `/sedes/${branchId}`)
  await expect(page.getByText('1 cliente y 0 empleados.')).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar sede' }).click()
  await expect(page.getByRole('dialog')).toContainText('1 cliente y 0 empleados la tienen como sede principal')
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar sede' }).click()
  await expect(page.getByText('Cerrada', { exact: true })).toBeVisible()

  await page.getByLabel('Moverlas a').selectOption({ label: 'Sede Norte' })
  await page.getByRole('button', { name: 'Mover a todas' }).click()
  await expect(page.getByText('Se movieron 1 personas.')).toBeVisible()
  await expect(page.getByText('Nadie tiene esta sede como principal.')).toBeVisible()
})

test('payment methods, job titles and person fields: created, refused by name, deactivated; nothing deleted', async ({ page }) => {
  const t = tag()

  await open(page, '/ajustes/metodos-de-pago')
  await page.getByRole('button', { name: 'Nueva forma de pago' }).click()
  let dialog = page.getByRole('dialog', { name: 'Nueva forma de pago' })
  await dialog.getByLabel('Nombre').fill('Efectivo')
  await dialog.getByRole('button', { name: 'Crear' }).click()
  await expect(dialog.getByLabel('Nombre')).toHaveAccessibleDescription('Ya existe una forma de pago con ese nombre.')
  await dialog.getByLabel('Nombre').fill(`E2E Pago ${t}`)
  await dialog.getByRole('button', { name: 'Crear' }).click()
  await expect(dialog).toBeHidden()
  let row = page.getByRole('row', { name: new RegExp(`E2E Pago ${t}`) }).or(page.getByRole('listitem').filter({ hasText: `E2E Pago ${t}` }))
  await row.getByRole('button', { name: 'Desactivar' }).click()
  await expect(row).toContainText('Inactiva')

  await open(page, '/ajustes/cargos')
  await page.getByRole('button', { name: 'Nuevo cargo' }).click()
  dialog = page.getByRole('dialog', { name: 'Nuevo cargo' })
  await dialog.getByLabel('Nombre').fill('Administrador')
  await dialog.getByRole('button', { name: 'Crear' }).click()
  await expect(dialog.getByLabel('Nombre')).toHaveAccessibleDescription('Ya existe un cargo con ese nombre.')
  await dialog.getByLabel('Nombre').fill(`E2E Cargo ${t}`)
  await dialog.getByRole('button', { name: 'Crear' }).click()
  await expect(dialog).toBeHidden()
  row = page.getByRole('row', { name: new RegExp(`E2E Cargo ${t}`) }).or(page.getByRole('listitem').filter({ hasText: `E2E Cargo ${t}` }))
  await row.getByRole('button', { name: 'Desactivar' }).click()
  await expect(row).toContainText('Inactivo')

  // Not required: a required field would stop the other walks' clients from registering meanwhile.
  await open(page, '/ajustes/campos')
  await page.getByRole('button', { name: 'Nuevo campo' }).click()
  dialog = page.getByRole('dialog', { name: 'Nuevo campo' })
  await dialog.getByLabel('Etiqueta').fill(`E2E Talla ${t}`)
  await dialog.getByLabel('Nombre interno').fill('blood_type')
  await dialog.getByLabel('Tipo').selectOption('SINGLE_CHOICE')
  await dialog.getByLabel('Opciones').fill('S\nM\nL')
  await dialog.getByRole('button', { name: 'Crear' }).click()
  await expect(dialog.getByLabel('Nombre interno')).toHaveAccessibleDescription(/Ya existe un campo con ese nombre interno/)
  await dialog.getByLabel('Nombre interno').fill(`e2e_talla_${t.toLowerCase()}`)
  await dialog.getByRole('button', { name: 'Crear' }).click()
  await expect(dialog).toBeHidden()
  row = page.getByRole('row', { name: new RegExp(`E2E Talla ${t}`) }).or(page.getByRole('listitem').filter({ hasText: `E2E Talla ${t}` }))
  await expect(row).toContainText('Una opción de una lista')
  await row.getByRole('button', { name: 'Desactivar' }).click()
  await expect(row).toContainText('Inactivo')
})

test('the gym profile: an unknown currency is refused beside it; the shell shows a new name at once', async ({ page }) => {
  await open(page, '/ajustes/gimnasio')
  await page.getByLabel('Moneda').fill('XYZ')
  await page.getByRole('button', { name: 'Guardar configuración' }).click()
  await expect(page.getByLabel('Moneda')).toHaveAccessibleDescription(/Escribe un código de moneda de 3 letras/)

  const name = page.getByLabel('Nombre', { exact: true })
  const before = await name.inputValue()
  await name.fill(`${before} E2E`)
  await page.getByRole('button', { name: 'Guardar perfil' }).click()
  await expect(page).toHaveTitle(`Gimnasio · ${before} E2E`)
  await name.fill(before)
  await page.getByRole('button', { name: 'Guardar perfil' }).click()
  await expect(page).toHaveTitle(`Gimnasio · ${before}`)
})
