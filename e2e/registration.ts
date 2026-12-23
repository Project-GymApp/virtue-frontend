import { randomUUID } from 'node:crypto'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { GYM, PASSWORD, mailsTo, ownerApi } from './platform.ts'

export const PAGE = `/gimnasio/${GYM}`
export const WHATSAPP = '+573001234567'

export async function setPage(request: APIRequestContext, changes: { published?: boolean; description?: string | null; whatsapp?: string | null } = {}) {
  const call = await ownerApi(request)
  await call('PUT', '/organization/api/v1/tenant/page', { published: true, description: 'Entrena a tu ritmo, cerca de tu casa.', whatsapp: WHATSAPP, ...changes })
}

export function newPerson() {
  const tag = randomUUID().replace(/\d/g, '').replace(/-/g, '').slice(0, 8).padEnd(8, 'a')
  return {
    firstName: 'Laura',
    lastName: `Gómez ${tag}`,
    email: `laura-${tag}-${randomUUID().slice(0, 4)}@example.test`,
    documentNumber: `4${randomUUID().replace(/\D/g, '').padEnd(9, '1').slice(0, 9)}`,
    birthDate: '1996-04-12',
    phone: '300 555 0199',
  }
}

export type Person = ReturnType<typeof newPerson>

export async function fillRegistration(page: Page, person: Person) {
  await page.getByLabel('Nombre', { exact: true }).fill(person.firstName)
  await page.getByLabel('Apellido').fill(person.lastName)
  await page.getByLabel('Número de documento').fill(person.documentNumber)
  await page.getByLabel('Fecha de nacimiento').fill(person.birthDate)
  await page.getByLabel('Correo', { exact: true }).fill(person.email)
  await page.getByLabel('Teléfono').fill(person.phone)
  await page.getByLabel('Tipo de sangre').selectOption('O+')
  await page.getByRole('checkbox', { name: /^Autorizo a / }).check()
}

export const sendRegistration = (page: Page) => page.getByRole('button', { name: 'Registrarme' }).click()

const bodies = (email: string) => mailsTo(email).map((mail) => `${mail.html ?? ''} ${mail.text ?? ''}`)

export async function registrationLinks(email: string, atLeast = 1): Promise<string[]> {
  const links = () => bodies(email).flatMap((body) => /https?:\/\/[^\s"'<>]+\/confirm-registration#c=[^\s"'<>&]+/.exec(body)?.[0] ?? [])
  await expect.poll(() => links().length, { timeout: 30_000 }).toBeGreaterThanOrEqual(atLeast)
  return links().map((link) => new URL(link).pathname + new URL(link).hash)
}

export async function registerByApi(request: APIRequestContext, person: Person, extra: Record<string, unknown> = {}) {
  const { privacyVersion } = await (await request.get(`/people/public/v1/gyms/${GYM}/registration`)).json()
  const answer = await request.post(`/people/public/v1/gyms/${GYM}/registrations`, {
    data: { ...person, documentType: 'CC', fields: { blood_type: 'O+' }, privacyVersion, privacyAccepted: true, ...extra },
  })
  expect(answer.status(), await answer.text()).toBe(202)
  return (await answer.json()) as { correction: string; expiresAt: string }
}

export async function registeredClient(request: APIRequestContext, extra: Record<string, unknown> = {}) {
  const person = newPerson()
  await registerByApi(request, person, extra)
  const [link] = await registrationLinks(person.email)
  const capability = new URLSearchParams(link.split('#')[1]).get('c')
  const confirmed = await request.post('/auth/api/v1/auth/registration', { data: { tenantSlug: GYM, capability, secret: PASSWORD } })
  expect(confirmed.status(), await confirmed.text()).toBe(200)
  const session = await request.post('/auth/api/v1/auth/sign-in', { data: { tenantSlug: GYM, email: person.email, password: PASSWORD } })
  const { accessToken } = await session.json()
  return { ...person, headers: { Authorization: `Bearer ${accessToken}` } }
}
