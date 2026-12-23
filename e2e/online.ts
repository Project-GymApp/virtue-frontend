import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { accessToken } from './client.ts'
import { GYM, OWNER_EMAIL, PASSWORD, ownerApi } from './platform.ts'
import { registeredClient, type Person } from './registration.ts'

export const PAYMENTS = process.env.E2E_PAYMENTS_URL ?? 'http://localhost:5175'

type Headers = Record<string, string>

const tenant = async (request: APIRequestContext) =>
  String(JSON.parse(Buffer.from((await accessToken(request, OWNER_EMAIL)).split('.')[1], 'base64url').toString()).tenant)

export async function connect(request: APIRequestContext, connected: boolean) {
  const answer = await request.post(`${PAYMENTS}/gimnasio`, { form: { gym: await tenant(request), connected: connected ? 'si' : 'no' } })
  expect(answer.ok(), await answer.text()).toBe(true)
}

export async function pay(request: APIRequestContext, orderId: string, choice: 'approve' | 'reject' | 'delay') {
  const answer = await request.post(`${PAYMENTS}/pagar`, { form: { gym: await tenant(request), order: orderId, choice }, maxRedirects: 0 })
  expect(answer.status(), await answer.text()).toBe(303)
  const listed = await (await request.get(PAYMENTS)).text()
  const reference = /name="reference" value="(SIM-[0-9a-f]+)"/.exec(listed)?.[1]
  expect(reference, 'the payment just made').toBeTruthy()
  return String(reference)
}

export async function announce(request: APIRequestContext, reference: string, state: 'APPROVED' | 'ENDED', amount?: number) {
  const answer = await request.post(`${PAYMENTS}/anunciar`, { form: { reference, state, ...(amount && { amount: String(amount) }) }, maxRedirects: 0 })
  expect(answer.status(), await answer.text()).toBe(303)
}

export interface PlacedOrder {
  orderId: string
  status: string
  total: number
  enrollmentFee: number
  kind: string
}

export async function orderOf(request: APIRequestContext, headers: Headers) {
  const answer = await request.get('/billing/api/v1/me/order', { headers })
  expect(answer.ok(), await answer.text()).toBe(true)
  return (await answer.json()).order as PlacedOrder | null
}

export async function placeOrder(request: APIRequestContext, headers: Headers, planId: string, branchId: string) {
  const figures = await (await request.get(`/billing/api/v1/me/order/figures?planId=${planId}&branchId=${branchId}`, { headers })).json()
  const placed = await request.post('/billing/api/v1/me/order', { headers, data: { planId, branchId, total: figures.total } })
  expect(placed.ok(), await placed.text()).toBe(true)
  return (await orderOf(request, headers)) as PlacedOrder
}

export async function someoneOnline(request: APIRequestContext, extra?: Record<string, unknown>) {
  const person = await registeredClient(request, extra)
  const call = await ownerApi(request)
  const { items } = await call<{ items: { clientId: string }[] }>('GET', `/people/api/v1/clients?email=${encodeURIComponent(person.email)}&limit=1`)
  return { ...person, clientId: items[0].clientId, name: `${person.firstName} ${person.lastName}` }
}

export async function enterPortal(page: Page, person: Pick<Person, 'email'>) {
  await page.goto(`/g/${GYM}`)
  await page.getByLabel('Correo').fill(person.email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL('/mi')
}
