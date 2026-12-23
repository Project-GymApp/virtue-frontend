import { expect, test } from '@playwright/test'
import { billing } from './billing.ts'
import { connect, enterPortal, orderOf, placeOrder, someoneOnline } from './online.ts'
import { OWNER_EMAIL, PASSWORD, employeeWith, forget, signIn, signedIn } from './platform.ts'
import { setPage } from './registration.ts'

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
test.beforeEach(({ request }) => setPage(request))

test('quickstart §5.3 to §5.5: the desk sees who waits, sells what they ordered, and marks the document', async ({ page, request }) => {
  test.slow()
  await connect(request, false)
  const { mensual, norte } = await billing(request)
  const laura = await someoneOnline(request)
  const order = await placeOrder(request, laura.headers, mensual, norte)
  await signedIn(page)
  await page.goto('/inicio')
  await page.getByRole('link', { name: /por inscribir$/ }).click()

  const first = page.locator('tbody tr, ul[aria-label="Registrados en línea"] > li').locator('visible=true').first()
  await expect(first).toContainText(laura.name)
  await expect(first).toContainText('Mensual en Sede Norte')
  await expect(first).toContainText('130.000')
  await expect(first).toContainText('Documento sin revisar')
  const started = Date.now()
  await first.getByRole('link', { name: `Inscribir a ${laura.name}` }).click()
  await expect(page.getByRole('region', { name: 'Pedido hecho en la web' })).toContainText('Mensual en Sede Norte')
  await page.getByRole('button', { name: 'Ir a cobrar' }).click()
  await page.getByRole('radio', { name: 'Efectivo' }).check()
  await expect(page.getByRole('radio', { name: 'Pago en línea' })).toHaveCount(0)
  await page.getByRole('button', { name: /^Registrar pago/ }).click()
  await expect(page.getByRole('heading', { name: /^Recibo/ })).toBeVisible()
  expect(Date.now() - started).toBeLessThan(60_000)
  expect(await orderOf(request, laura.headers)).toMatchObject({ orderId: order.orderId, status: 'CLOSED' })

  await expect
    .poll(async () => {
      await page.goto('/clientes/en-linea')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      return page.getByText(laura.name).count()
    }, { timeout: 15_000 })
    .toBe(0)

  await page.goto(`/clientes/${laura.clientId}`)
  const online = page.getByRole('region', { name: 'Registro en línea' })
  await expect(online).toContainText('Se registró por su cuenta')
  await online.getByRole('button', { name: 'Marcar como revisado' }).click()
  await expect(online).toContainText('Documento revisado el')
  await expect(online.getByRole('button')).toHaveCount(0)

  await forget(page)
  await enterPortal(page, laura)
  await page.goto('/mi/inscribirme')
  await expect(page.getByRole('heading', { name: 'Tu inscripción se hizo en el gimnasio' })).toBeVisible()
  await page.goto('/mi')
  await expect(page.getByText('Sedes donde puedes entrenar')).toBeVisible()
})

test('the desk may sell something else, and an order dropped meanwhile does not stop the sale', async ({ page, request }) => {
  const { mensual, norte } = await billing(request)
  const sofia = await someoneOnline(request)
  await placeOrder(request, sofia.headers, mensual, norte)
  await signedIn(page)
  await page.goto(`/clientes/${sofia.clientId}/inscribir`)
  await page.getByRole('button', { name: 'Vender otra cosa' }).click()
  await page.getByRole('radio', { name: 'Sede Sur' }).click()
  await page.getByRole('radio', { name: /^Trimestral/ }).check()
  await expect(page.getByRole('region', { name: 'Resumen' })).toContainText('260.000')

  await page.goto(`/clientes/${sofia.clientId}/inscribir`)
  await expect(page.getByRole('region', { name: 'Pedido hecho en la web' })).toBeVisible()
  await request.delete('/billing/api/v1/me/order', { headers: sofia.headers })
  await page.getByRole('button', { name: 'Ir a cobrar' }).click()
  await expect(page.getByRole('alert')).toContainText('Su pedido de la web ya no está abierto')
  await page.getByRole('radio', { name: /^Mensual/ }).check()
  await page.getByRole('button', { name: 'Ir a cobrar' }).click()
  await expect(page.getByRole('button', { name: /^Registrar pago/ })).toBeVisible()
})

test('a false registration is deactivated and leaves the list; without clients.read there is no list', async ({ page, request }) => {
  const fake = await someoneOnline(request)
  await signedIn(page)
  await page.goto(`/clientes/${fake.clientId}/editar`)
  await page.getByRole('button', { name: 'Desactivar cliente' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Desactivar' }).click()
  await expect(page.getByText(/^Cliente inactivo/)).toBeVisible()
  await page.goto('/clientes/en-linea')
  await expect(page.getByRole('heading', { level: 1, name: 'Registrados en línea' })).toBeVisible()
  await expect(page.getByText(fake.name)).toHaveCount(0)

  const employee = await employeeWith(request, page, ['payments.read'])
  await signIn(page, employee.email, PASSWORD)
  await expect(page).not.toHaveURL(/\/g\//)
  await expect(page.getByRole('link', { name: /por inscribir$/ })).toHaveCount(0)
  await page.goto('/clientes/en-linea')
  await expect(page.getByRole('heading', { name: 'Registrados en línea' })).toHaveCount(0)
})
