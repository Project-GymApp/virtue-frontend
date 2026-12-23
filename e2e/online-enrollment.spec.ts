import { expect, test } from '@playwright/test'
import { billing } from './billing.ts'
import { PAYMENTS, announce, connect, enterPortal, orderOf, pay, placeOrder, someoneOnline } from './online.ts'
import { OWNER_EMAIL, forget, ownerApi, signedIn } from './platform.ts'
import { registeredClient, setPage } from './registration.ts'

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
test.beforeEach(({ request }) => setPage(request))
test.afterAll(({ request }) => connect(request, false))

const RECEIPT = /Pago en línea con Pago simulado/

test('quickstart §5.1 and §5.2: without online payment she orders, is told how to pay, and keeps her price', async ({ page, request }) => {
  test.slow()
  await connect(request, false)
  const { call, norte } = await billing(request)
  const { planId } = await call<{ planId: string }>('POST', '/catalog/api/v1/plans', {
    name: `Quincena ${Date.now()}`,
    description: 'Quince días',
    durationValue: 15,
    durationUnit: 'DAY',
    basePrice: 45000,
    branchIds: [norte],
  })
  await enterPortal(page, await registeredClient(request))
  await page.goto(`/mi/inscribirme?plan=${planId}`)
  await expect(page.getByText('Sede: Sede Norte')).toBeVisible()
  await expect(page.getByText('Cuota de inscripción, solo la primera vez')).toBeVisible()
  await expect(page.getByText(/Si pagas hoy, va del/)).toBeVisible()
  await page.getByRole('button', { name: 'Pedir este plan' }).click()

  const order = page.getByRole('region', { name: 'Tu pedido' })
  await expect(order).toContainText('95.000')
  await expect(order).toContainText('Paga en la recepción del gimnasio')
  await expect(order).toContainText(/Guardamos este valor hasta el/)
  await expect(order.getByRole('link', { name: /WhatsApp/ })).toBeVisible()
  await expect(order.getByRole('link', { name: /^Pagar/ })).toHaveCount(0)

  const { etag } = await call<{ etag: string }>('GET', `/catalog/api/v1/plans/${planId}`)
  await call('PATCH', `/catalog/api/v1/plans/${planId}`, { basePrice: 60000 }, { 'If-Match': etag })
  await page.reload()
  await expect(order).toContainText('95.000')

  await page.goto('/mi')
  await expect(page.getByRole('heading', { name: 'Tienes un pedido por pagar' })).toBeVisible()
  await page.goto('/mi/inscribirme')
  await order.getByRole('button', { name: 'Quitar el pedido' }).click()
  await expect(page.getByRole('heading', { name: 'Elige tu plan' })).toBeVisible()
  await page.goto(`/mi/inscribirme?plan=${planId}`)
  await expect(page.getByText('110.000')).toBeVisible()
  await page.goto('/mi')
  await expect(page.getByRole('heading', { name: 'Tienes un pedido por pagar' })).toHaveCount(0)
})

test('quickstart §6.1 and §6.2: Pedro pays, is a member in under 10 seconds, and staff see who paid and how', async ({ page, request }) => {
  test.slow()
  await connect(request, true)
  const { mensual, norte } = await billing(request)
  const pedro = await someoneOnline(request)
  await enterPortal(page, pedro)
  await page.goto(`/mi/inscribirme?plan=${mensual}&sede=${norte}`)
  await page.getByRole('button', { name: 'Pedir este plan' }).click()
  await page.getByRole('link', { name: /^Pagar/ }).click()
  await expect(page).toHaveURL(new RegExp(`^${PAYMENTS}/pagar`))
  await page.getByRole('button', { name: 'Aprobar' }).click()
  await expect(page.getByRole('heading', { name: 'Listo, tu membresía está activa' })).toBeVisible({ timeout: 10_000 })

  await page.goto('/mi')
  await expect(page.getByText('Sedes donde puedes entrenar')).toBeVisible()
  await page.goto('/mi/historial')
  await expect(page.getByRole('list', { name: 'Pagos' })).toContainText(RECEIPT)
  await expect(page.getByRole('list', { name: 'Pagos' })).toContainText(/Referencia SIM-/)

  await forget(page)
  await signedIn(page)
  await page.goto(`/clientes/${pedro.clientId}`)
  await expect(page.getByText(/Inscripción · Mensual\s*· en línea/)).toBeVisible()
  await page.getByRole('list', { name: 'Pagos' }).getByRole('link').click()
  const receipt = page.getByRole('article')
  await expect(receipt).toContainText(RECEIPT)
  await expect(receipt).toContainText(/ReferenciaSIM-/)
  await expect(receipt).not.toContainText('Atendió')
  await page.goto('/ajustes/metodos-de-pago')
  const online = page.getByRole('row', { name: /Pago en línea/ }).or(page.getByRole('listitem').filter({ hasText: 'Pago en línea' })).locator('visible=true').first()
  await expect(online).toBeVisible()
  await expect(online.getByRole('button')).toHaveCount(0)
  await page.goto('/reportes/pagos')
  await expect(page.getByText('En línea', { exact: true }).or(page.getByText(/Pago en línea/)).locator('visible=true').first()).toBeVisible()
})

test('quickstart §6.4 and §6.5: a refused payment sells nothing and can be tried again; one that takes long arrives by itself', async ({ page, request }) => {
  test.slow()
  await connect(request, true)
  const { mensual, norte } = await billing(request)
  const person = await registeredClient(request)
  const order = await placeOrder(request, person.headers, mensual, norte)
  await enterPortal(page, person)

  await pay(request, order.orderId, 'reject')
  await page.goto('/mi/inscribirme')
  await expect(page.getByRole('alert')).toContainText('no se aprobó y no te inscribimos')
  await expect(page.getByRole('link', { name: /^Pagar/ })).toBeVisible()

  const slow = await pay(request, order.orderId, 'delay')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Estamos confirmando tu pago' })).toBeVisible()
  const approved = Date.now()
  await announce(request, slow, 'APPROVED')
  await expect(page.getByRole('heading', { name: 'Listo, tu membresía está activa' })).toBeVisible({ timeout: 10_000 })
  expect(Date.now() - approved).toBeLessThan(10_000)
})

test('quickstart §6.6: repeated, altered and late approvals sell once at most, and the money is shown until it is resolved', async ({ page, request }) => {
  test.slow()
  await connect(request, true)
  const { call, mensual, norte, enroll, paymentsOf } = await billing(request)

  const twice = await someoneOnline(request)
  const paid = await pay(request, (await placeOrder(request, twice.headers, mensual, norte)).orderId, 'approve')
  await announce(request, paid, 'APPROVED')
  await expect.poll(async () => (await paymentsOf(twice.clientId)).length).toBe(1)

  const altered = await someoneOnline(request)
  await announce(request, await pay(request, (await placeOrder(request, altered.headers, mensual, norte)).orderId, 'delay'), 'APPROVED', 1000)
  await expect.poll(async () => (await orderOf(request, altered.headers))?.status).toBe('NOT_SOLD')
  expect(await paymentsOf(altered.clientId)).toHaveLength(0)

  const late = await someoneOnline(request)
  const waiting = await pay(request, (await placeOrder(request, late.headers, mensual, norte)).orderId, 'delay')
  await enroll(late.clientId, mensual)
  await announce(request, waiting, 'APPROVED')
  await expect.poll(async () => (await call<{ items: { clientId: string }[] }>('GET', '/billing/api/v1/online-payments?resolved=false&limit=200')).items.some((one) => one.clientId === late.clientId)).toBe(true)

  const gone = await someoneOnline(request)
  const last = await pay(request, (await placeOrder(request, gone.headers, mensual, norte)).orderId, 'delay')
  const { etag } = await call<{ etag: string }>('GET', `/people/api/v1/clients/${gone.clientId}`)
  await call('POST', `/people/api/v1/clients/${gone.clientId}/deactivate`, undefined, { 'If-Match': etag })
  await announce(request, last, 'APPROVED')

  await signedIn(page)
  await page.goto('/pagos')
  await page.getByRole('link', { name: 'Revisarlos' }).click()
  const row = (name: string) => page.locator('tr, li').filter({ hasText: name }).locator('visible=true').first()
  await expect(row(altered.name)).toContainText('El valor pagado no es el del pedido.')
  await expect(row(late.name)).toContainText('Ya se le había vendido en la recepción.')
  await expect(row(gone.name)).toContainText('El cliente está inactivo.')
  await expect(row(altered.name)).toContainText(/Referencia SIM-/)

  await row(altered.name).getByRole('button', { name: 'Marcar como resuelto' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Marcar como resuelto' }).click()
  await expect(dialog.getByLabel('Qué se hizo (obligatorio)')).toHaveAccessibleDescription(/entre 3 y 300/)
  await dialog.getByLabel('Qué se hizo (obligatorio)').fill('Se le devolvió por transferencia')
  await dialog.getByRole('button', { name: 'Marcar como resuelto' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText(altered.name)).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver los resueltos' }).click()
  await expect(row(altered.name)).toContainText('Se le devolvió por transferencia')
})

test('quickstart §6.8 and §6.9: after a membership it is a renewal without fee, a debt stops ordering, and a gym that disconnects keeps the order', async ({ page, request }) => {
  test.slow()
  await connect(request, true)
  const { mensual, norte, enroll, endMembership, renewOnAccount } = await billing(request)
  const back = await someoneOnline(request)
  const { membershipId } = await enroll(back.clientId, mensual)
  await enterPortal(page, back)
  await page.goto(`/mi/inscribirme?plan=${mensual}&sede=${norte}`)
  await expect(page.getByText('Tu membresía sigue vigente')).toBeVisible()
  await endMembership(membershipId)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Renovar tu membresía' })).toBeVisible()
  await expect(page.getByText(/Cuota de inscripción/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Pedir este plan' }).click()
  await expect(page.getByRole('link', { name: /^Pagar/ })).toBeVisible()
  await connect(request, false)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tu pedido' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Pagar/ })).toHaveCount(0)

  const owes = await someoneOnline(request)
  const first = await enroll(owes.clientId, mensual)
  await endMembership(first.membershipId)
  await renewOnAccount(owes.clientId, mensual)
  await forget(page)
  await enterPortal(page, owes)
  await page.goto(`/mi/inscribirme?plan=${mensual}&sede=${norte}`)
  await expect(page.getByText('Tienes una renovación sin pagar')).toBeVisible()
  await expect(page.getByText(/Son \$\s?80\.000/)).toBeVisible()
})

test('a browser cannot approve a payment, and only those who read payments see the money without a sale', async ({ request }) => {
  const person = await registeredClient(request)
  for (const headers of [{}, person.headers]) {
    expect((await request.get('/billing/api/v1/online-payments?resolved=false', { headers })).status()).toBeGreaterThanOrEqual(401)
    const inside = await request.put('/billing/internal/v1/online-payment', { headers, data: { connected: true, payUrl: 'http://localhost/pagar' } })
    expect(inside.ok() && !(await inside.text()).includes('<html')).toBe(false)
  }
  expect(await (await ownerApi(request))<{ total: number }>('GET', '/billing/api/v1/online-payments?resolved=false&limit=1')).toHaveProperty('total')
})
