import { expect, test } from '@playwright/test'
import { activate, enrolledClient } from './client.ts'
import { someoneOnline } from './online.ts'
import { GYM, OWNER_EMAIL, PASSWORD, employeeWith, forget, mailsTo, ownerApi, signedIn } from './platform.ts'
import { newPerson, registerByApi, registrationLinks, setPage } from './registration.ts'

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
test.beforeEach(({ request }) => setPage(request))

const subjects = (email: string) => mailsTo(email).map((mail) => String(mail.subject))

test('quickstart §4.1 to §4.3: whoever is already a client is not registered twice, and their record does not change', async ({ page, request }) => {
  test.slow()
  const call = await ownerApi(request)
  const record = (clientId: string) => call<Record<string, unknown>>('GET', `/people/api/v1/clients/${clientId}`)

  const active = await enrolledClient(request)
  await activate(page, String(active.email))
  const before = await record(active.clientId)
  await registerByApi(request, { ...newPerson(), email: String(active.email) })
  await page.goto((await registrationLinks(String(active.email)))[0])
  await expect(page.getByRole('heading', { name: 'Ya tienes cuenta' })).toBeVisible()
  await page.goto('about:blank')

  const without = await enrolledClient(request)
  const untouched = await record(without.clientId)
  await registerByApi(request, { ...newPerson(), email: String(without.email) })
  await page.goto((await registrationLinks(String(without.email)))[0])
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Terminar mi registro' }).click()
  await expect(page).toHaveURL(/\/mi/)
  await forget(page)

  expect(await record(active.clientId)).toEqual(before)
  expect(await record(without.clientId)).toEqual(untouched)

  const inactive = await enrolledClient(request)
  const { etag } = await call<{ etag: string }>('GET', `/people/api/v1/clients/${inactive.clientId}`)
  await call('POST', `/people/api/v1/clients/${inactive.clientId}/deactivate`, undefined, { 'If-Match': etag })
  const mails = subjects(String(inactive.email)).length
  await registerByApi(request, { ...newPerson(), email: String(inactive.email) })
  await expect.poll(() => subjects(String(inactive.email)).length, { timeout: 30_000 }).toBeGreaterThan(mails)
  const last = mailsTo(String(inactive.email)).at(-1)
  expect(`${last?.html}${last?.text}`).not.toContain('confirm-registration')
})

test('an employee who is not a client confirms with one press and can then switch to being a client', async ({ page, request }) => {
  test.slow()
  const instructor = await employeeWith(request, page, ['sessions.read.own'])
  await registerByApi(request, { ...newPerson(), email: instructor.email })
  await page.goto((await registrationLinks(instructor.email))[0])
  await expect(page.getByLabel('Contraseña', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirmar' }).click()
  await expect(page.getByRole('button', { name: 'Confirmar' })).toHaveCount(0)
  await forget(page)
  await page.goto(`/g/${GYM}`)
  await page.getByLabel('Correo').fill(instructor.email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('button', { name: /cliente/i }).first()).toBeVisible()
})

test("quickstart §4.4: a document that is another client's is not kept, is shown with whose it is, and goes away when corrected", async ({ page, request }) => {
  test.slow()
  const holder = await enrolledClient(request)
  const laura = await someoneOnline(request, { documentNumber: holder.document })
  await signedIn(page)
  await page.goto('/clientes/en-linea')
  await expect(page.getByText(`Igual al de ${holder.name}`).locator('visible=true').first()).toBeVisible()
  await page.goto(`/clientes/${laura.clientId}`)
  await expect(page.getByText(/^Sin documento · Cliente desde/)).toBeVisible()
  const notice = page.getByRole('region', { name: 'Documento repetido' })
  await expect(notice).toContainText(`ya es de ${holder.name}`)
  await expect(notice.getByRole('link', { name: `Ver la ficha de ${holder.name}` })).toHaveAttribute('href', `/clientes/${holder.clientId}`)

  await notice.getByRole('link', { name: 'Corregir el documento' }).click()
  await page.getByLabel(/^Número de documento/).fill(laura.documentNumber)
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page).toHaveURL(`/clientes/${laura.clientId}`)
  await expect(page.getByText(`CC ${laura.documentNumber}`)).toBeVisible()
  await expect(notice).toHaveCount(0)
})

test('quickstart §4.5: the same email sent twice at once leaves one link that works and one client', async ({ request }) => {
  const person = newPerson()
  await Promise.all([registerByApi(request, person), registerByApi(request, person)])
  const links = await registrationLinks(person.email, 2)
  const answers = await Promise.all(
    links.map((link) => request.post('/auth/api/v1/auth/registration', { data: { tenantSlug: GYM, capability: new URLSearchParams(link.split('#')[1]).get('c'), secret: PASSWORD } })),
  )
  expect(answers.map((answer) => answer.status()).sort((a, b) => a - b)).toEqual([200, 401])
  const call = await ownerApi(request)
  expect((await call<{ items: unknown[] }>('GET', `/people/api/v1/clients?email=${encodeURIComponent(person.email)}`)).items).toHaveLength(1)
})
