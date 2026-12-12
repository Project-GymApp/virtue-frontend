import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { OWNER_EMAIL, PASSWORD, latestSetPasswordLink, navigation, ownerApi, signIn } from './platform.ts'

// Quickstart §3 and US7: the owner registers an employee, gives them a role from the catalog, gives
// them access by email (a second email retires the first link), and the employee signs in seeing only
// what the role allows. The owner role offers no deactivate and no recompose (US7-1); deactivating an
// employee says access ends within the session's bound (US7-4). Each run's records carry a tag and are
// deactivated by the run: the gym is shared.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

const tag = () => randomUUID().slice(0, 6).toUpperCase()

async function open(page: Page, path: string) {
  await page.goto(path)
  // A full load: the dev server may still be compiling a screen's module the first time.
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: /eliminar|borrar/i }).or(page.getByRole('link', { name: /eliminar|borrar/i }))).toHaveCount(0)
}

async function choosePassword(page: Page, link: string, email: string) {
  await page.goto(link)
  await page.getByLabel('Confirma tu correo').fill(email)
  await page.getByLabel('Contraseña nueva').fill(PASSWORD)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
}

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
})

test('quickstart §3, US7-2 and US7-3: employee, role, access by email, a new link retires the old, the employee sees only the role', async ({ page, request }) => {
  test.slow()
  const t = tag()
  const name = `Luis ${t}`
  const email = `e2e-luis-${t.toLowerCase()}@example.test`
  const roleName = `Recepción ${t}`

  // 1. Register Luis with a job title and a main branch.
  await open(page, '/personal/nuevo')
  await page.getByLabel('Nombres').fill('Luis')
  await page.getByLabel('Apellidos').fill(t)
  await page.getByLabel('Número de documento').fill(`8${randomUUID().replace(/\D/g, '').slice(0, 9)}`)
  await page.getByLabel('Correo (opcional)').fill(email)
  await page.getByLabel('Cargo').selectOption({ label: 'Recepción' })
  await page.getByLabel('Sede principal (opcional)').selectOption({ label: 'Sede Norte' })
  await page.getByRole('button', { name: 'Registrar' }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  const staffId = new URL(page.url()).pathname.split('/').pop() ?? ''

  // 2. A role from the catalog, by plain-language labels; then given to Luis.
  await open(page, '/roles/nuevo')
  await page.getByLabel('Nombre', { exact: true }).fill(roleName)
  for (const label of [
    'Ver clientes y sus fichas',
    'Registrar clientes',
    'Editar, activar y desactivar clientes',
    'Inscribir, renovar y cobrar',
    'Ver sedes',
    'Ver cobros, pagos y recibos',
    'Ver los campos de las fichas',
    'Ver membresías',
  ])
    await page.getByRole('checkbox', { name: label, exact: true }).check()
  await page.getByRole('button', { name: 'Crear rol' }).click()
  await expect(page.getByRole('heading', { level: 1, name: roleName })).toBeVisible()
  const roleId = new URL(page.url()).pathname.split('/').pop() ?? ''

  await open(page, `/personal/${staffId}/acceso`)
  await expect(page.getByText('Sin acceso', { exact: true })).toBeVisible()
  await page.getByLabel('Agregar un rol').selectOption({ label: roleName })
  await page.getByRole('button', { name: 'Agregar', exact: true }).click()
  // US7-2: each permission in plain language, with where it comes from.
  const effective = page.getByRole('region', { name: 'Lo que puede hacer' })
  await expect(effective.getByRole('listitem').filter({ hasText: 'Ver clientes y sus fichas' })).toContainText(`Rol ${roleName}`)

  // 3. Access: an email; again, a new email, and the first link no longer works.
  await page.getByRole('button', { name: 'Dar acceso' }).click()
  await expect(page.getByText('Correo enviado', { exact: true })).toBeVisible()
  let first: string | undefined
  await expect.poll(() => (first = latestSetPasswordLink(email)), { timeout: 30_000 }).toBeTruthy()
  await page.getByRole('button', { name: 'Enviar el correo de nuevo' }).click()
  await expect(page.getByText('Correo enviado. El enlace vale 72 horas.')).toBeVisible()
  let second: string | undefined
  await expect.poll(() => (second = latestSetPasswordLink(email)), { timeout: 30_000 }).not.toBe(first)

  // 4. In another tab (its own session): the old link refused, the new one sets the password.
  const luis = await page.context().newPage()
  await choosePassword(luis, String(first), email)
  await expect(luis.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible()
  await choosePassword(luis, String(second), email)
  await expect(luis.getByRole('heading', { name: 'Contraseña creada' })).toBeVisible()

  await signIn(luis, email)
  await expect(luis).toHaveURL(/\/(inicio|clientes)$/)
  const nav = await navigation(luis)
  for (const allowed of ['Inicio', 'Clientes', 'Membresías', 'Cobros', 'Pagos']) await expect(nav.getByRole('link', { name: allowed })).toBeVisible()
  // Sedes shows too: the role reads branches (to sell), and the branch list needs only that (quickstart §3 said otherwise).
  for (const hidden of ['Personal', 'Roles', 'Catálogo']) await expect(nav.getByRole('link', { name: hidden })).toHaveCount(0)
  await luis.goto('/roles')
  await expect(luis.getByRole('heading', { name: 'No tienes permiso para ver esto' })).toBeVisible()

  // The owner sees Luis can sign in now.
  await page.reload()
  await expect(page.getByText('Activo', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Dar acceso|Enviar el correo/ })).toHaveCount(0)

  const call = await ownerApi(request)
  await call('POST', `/people/api/v1/staff/${staffId}/deactivate`)
  await call('POST', `/auth/api/v1/roles/${roleId}/deactivate`)
})

test('US7-1: the owner role offers no deactivate and no recompose', async ({ page, request }) => {
  const call = await ownerApi(request)
  const { items } = await call<{ items: { staffId: string }[] }>('GET', `/people/api/v1/staff?email=${encodeURIComponent(OWNER_EMAIL)}`)
  const owner = await call<{ fromRoles: { roleId: string; roleName: string; protected: boolean }[] }>('GET', `/auth/api/v1/staff/${items[0].staffId}/authorization`)
  const ownerRole = owner.fromRoles.find((role) => role.protected)
  expect(ownerRole).toBeDefined()

  await open(page, `/roles/${ownerRole?.roleId}`)
  await expect(page.getByText(`El rol ${ownerRole?.roleName} está protegido.`)).toBeVisible()
  await expect(page.getByRole('button', { name: /Desactivar/ })).toHaveCount(0)
  const boxes = page.getByRole('checkbox')
  await expect(boxes.first()).toBeDisabled()
  await expect(page.getByRole('checkbox', { checked: false })).toHaveCount(0)
})

test('US7-4: deactivating an employee says access ends within ten minutes, not at once', async ({ page, request }) => {
  const call = await ownerApi(request)
  const t = tag()
  const positions = await call<{ positionId: string; name: string; status: string }[]>('GET', '/people/api/v1/positions')
  const positionId = positions.find((p) => p.name === 'Recepción' && p.status === 'ACTIVE')?.positionId
  const { staffId } = await call<{ staffId: string }>('POST', '/people/api/v1/staff', {
    documentType: 'CC',
    documentNumber: `7${randomUUID().replace(/\D/g, '').slice(0, 9)}`,
    firstName: 'Marta',
    lastName: t,
    positionId,
  })

  await open(page, `/personal/${staffId}`)
  await page.getByRole('button', { name: 'Desactivar empleado' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('en máximo 10 minutos, no al instante')
  await dialog.getByRole('button', { name: 'Desactivar empleado' }).click()
  await expect(page.getByText('Inactivo', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reactivar empleado' })).toBeVisible()
})
