import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { OWNER_EMAIL, PASSWORD, employeeWith, ownerApi, signIn } from './platform.ts'

// Quickstart §4 step 1 and US2-1 to US2-5, as a front-desk employee whose role holds client
// permissions only. The gym has a required single-choice "Tipo de sangre" (quickstart Prerequisites).

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

const FRONT_DESK = ['clients.read', 'clients.create', 'clients.update', 'user_fields.read']

interface Field {
  label: string
  required: boolean
  visible: boolean
  status: string
  displayOrder: number
}

/** A name and a document no earlier run used; the name has no accents, so a search finds it. */
function newPerson() {
  const tag = randomUUID().replace(/\D/g, '').slice(0, 6).padEnd(6, '7')
  return { firstName: 'Paula', lastName: `Prueba${tag}`, document: `7${tag}${Date.now() % 1000}` }
}

async function register(page: Page, person: ReturnType<typeof newPerson>) {
  await page.goto('/clientes')
  await page.getByRole('link', { name: 'Registrar cliente' }).click()
  await page.getByLabel('Número de documento (obligatorio)').fill(person.document)
  await page.getByLabel('Nombres (obligatorio)').fill(person.firstName)
  await page.getByLabel('Apellidos (obligatorio)').fill(person.lastName)
}

test('quickstart §4.1, US2-1 and US2-2: the gym fields in order, a missing required one refused, then found by name and document', async ({ page, request }) => {
  const call = await ownerApi(request)
  const fields = (await call<Field[]>('GET', '/people/api/v1/person-fields?status=ACTIVE'))
    .filter((field) => field.status === 'ACTIVE' && field.visible)
    .sort((a, b) => a.displayOrder - b.displayOrder)
  const employee = await employeeWith(request, page, FRONT_DESK)
  await signIn(page, employee.email, PASSWORD)
  await expect(page).toHaveURL(/\/(inicio|clientes)$/)

  const person = newPerson()
  await register(page, person)

  // US2-2: every active field, in the gym's order, required ones marked.
  const gymFields = page.getByRole('group', { name: /^Campos de / })
  const labels = fields.map((field) => (field.required ? `${field.label} (obligatorio)` : field.label))
  for (const label of labels) await expect(gymFields.getByText(label, { exact: true })).toBeVisible()
  const shown = await gymFields.getByText(new RegExp(`^(${labels.map((l) => l.replace(/[()]/g, '\\$&')).join('|')})$`)).allInnerTexts()
  expect(shown).toEqual(labels)

  // Without "Tipo de sangre": refused beside the field, nothing registered.
  const bloodType = page.getByLabel('Tipo de sangre (obligatorio)')
  await page.getByRole('button', { name: 'Registrar cliente' }).click()
  await expect(page).toHaveURL('/clientes/nuevo')
  expect(await bloodType.evaluate((select) => (select as { validationMessage: string }).validationMessage)).not.toBe('')

  await bloodType.selectOption('O+')
  await page.getByRole('button', { name: 'Registrar cliente' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `${person.firstName} ${person.lastName}` })).toBeVisible()

  // US2-1: found as they type, by part of the name and by the document, within a second.
  await page.getByRole('link', { name: 'Clientes', exact: true }).first().click()
  const main = page.getByRole('main')
  const search = main.getByRole('searchbox', { name: 'Buscar', exact: true })
  for (const text of [person.lastName.slice(0, 9).toLowerCase(), person.document]) {
    await search.fill(text)
    // A table on a wide screen, a list on a narrow one.
    const row = main.getByRole('row').or(main.getByRole('listitem')).filter({ hasText: person.lastName })
    await expect(row).toBeVisible({ timeout: 1_000 })
    await expect(row).toContainText(person.document)
    await expect(row).toContainText('Activo')
  }
  expect(page.url()).not.toContain(person.document) // the search text stays out of the address
})

test('US2-3: a document already registered leads to that client instead of a second record', async ({ page, request }) => {
  const employee = await employeeWith(request, page, FRONT_DESK)
  await signIn(page, employee.email, PASSWORD)
  await expect(page).toHaveURL(/\/(inicio|clientes)$/)
  const person = newPerson()
  await register(page, person)
  await page.getByLabel('Tipo de sangre (obligatorio)').selectOption('A+')
  await page.getByRole('button', { name: 'Registrar cliente' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `${person.firstName} ${person.lastName}` })).toBeVisible()
  const record = page.url()

  await register(page, { ...person, firstName: 'Otra', lastName: 'Persona' })
  await page.getByLabel('Tipo de sangre (obligatorio)').selectOption('A+')
  await page.getByRole('button', { name: 'Registrar cliente' }).click()
  const notice = page.getByRole('alert').filter({ hasText: 'Ya hay un cliente con este documento' })
  await notice.getByRole('link', { name: `${person.firstName} ${person.lastName}` }).click()
  await expect(page).toHaveURL(record)
})

test('US2-4: the record shows the parts each person may see', async ({ browser, page, request }) => {
  const employee = await employeeWith(request, page, FRONT_DESK)
  await signIn(page, employee.email, PASSWORD)
  await expect(page).toHaveURL(/\/(inicio|clientes)$/)
  const person = newPerson()
  await register(page, person)
  await page.getByLabel('Tipo de sangre (obligatorio)').selectOption('B+')
  await page.getByLabel('Teléfono', { exact: true }).fill('3004127781')
  await page.getByRole('button', { name: 'Registrar cliente' }).click()
  await expect(page.getByRole('heading', { name: 'Datos del cliente' })).toBeVisible()
  const record = new URL(page.url()).pathname

  const details = page.getByRole('region', { name: 'Datos del cliente' })
  await expect(details).toContainText('3004127781')
  await expect(details).toContainText('Tipo de sangre')
  for (const part of ['Membresía actual', 'Pendiente', 'Historial']) await expect(page.getByRole('heading', { name: part })).toBeHidden()
  await expect(page.getByRole('link', { name: 'Cobrar' })).toBeHidden() // no sales.write

  const owner = await (await browser.newContext()).newPage()
  await signIn(owner)
  await expect(owner).toHaveURL('/inicio')
  await owner.goto(record)
  await expect(owner.getByRole('region', { name: 'Membresía actual' })).toContainText('Sin membresía vigente.')
  await expect(owner.getByRole('region', { name: 'Pendiente' })).toContainText('Al día')
  await expect(owner.getByRole('region', { name: 'Historial' })).toContainText('Todavía no tiene membresías ni pagos.')
})

test('US2-5: a save over someone else’s change to the same field stops and shows it; other fields merge', async ({ browser, page, request }) => {
  const employee = await employeeWith(request, page, FRONT_DESK)
  await signIn(page, employee.email, PASSWORD)
  await expect(page).toHaveURL(/\/(inicio|clientes)$/)
  const person = newPerson()
  await register(page, person)
  await page.getByLabel('Tipo de sangre (obligatorio)').selectOption('O-')
  await page.getByLabel('Teléfono', { exact: true }).fill('3000000001')
  await page.getByRole('button', { name: 'Registrar cliente' }).click()
  await expect(page.getByRole('heading', { name: 'Datos del cliente' })).toBeVisible()
  const record = new URL(page.url()).pathname

  const owner = await (await browser.newContext()).newPage()
  await signIn(owner)
  await expect(owner).toHaveURL('/inicio')

  // Both open the edit form; the owner saves first.
  await page.goto(`${record}/editar`)
  await owner.goto(`${record}/editar`)
  await owner.getByLabel('Teléfono', { exact: true }).fill('3000000002')
  await owner.getByLabel('Ciudad').fill('Envigado')
  await owner.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(owner).toHaveURL(record)

  // Same field: stopped, shown what was saved, nothing written.
  await page.getByLabel('Teléfono', { exact: true }).fill('3000000003')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  const notice = page.getByRole('alert').filter({ hasText: 'Otra persona cambió esta ficha' })
  await expect(notice).toContainText('Teléfono: guardado 3000000002')
  await expect(page.getByLabel('Teléfono', { exact: true })).toHaveValue('3000000003') // what was typed stays
  await owner.reload()
  await expect(owner.getByRole('region', { name: 'Datos del cliente' })).toContainText('3000000002')

  // Choosing to keep their own and saving again: theirs wins, the owner's city is kept.
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page).toHaveURL(record)
  const details = page.getByRole('region', { name: 'Datos del cliente' })
  await expect(details).toContainText('3000000003')
  await expect(details).toContainText('Envigado')

  // A different field changed by someone else: saved without stopping, both changes kept.
  await page.goto(`${record}/editar`)
  await owner.goto(`${record}/editar`)
  await owner.getByLabel('Ciudad').fill('Sabaneta')
  await owner.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(owner).toHaveURL(record)
  await page.getByLabel('Observaciones').fill('Prefiere las mañanas')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page).toHaveURL(record)
  await expect(details).toContainText('Sabaneta')
  await expect(details).toContainText('Prefiere las mañanas')
})
