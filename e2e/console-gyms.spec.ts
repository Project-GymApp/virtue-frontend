import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { CONSOLE, createOperator, createPlan, secondWindow, setUpAccess, someSource, withdrawPlan } from './operators.ts'
import { PASSWORD, signIn } from './platform.ts'
import { enterNewGym, throwawayGym } from './signup.ts'

// 015 quickstart §5: Virtue looks after the gyms, against the running platform with the thousand of
// platform/seed-gyms.mjs.

const CLIENT = 'http://localhost:5173'
test.use({ baseURL: CONSOLE, extraHTTPHeaders: someSource() })

const gyms = (page: Page) => page.getByRole('main')
const search = (page: Page) => page.getByLabel('Buscar')
const planFilter = (page: Page) => page.getByRole('combobox', { name: 'Plan' })
const subscription = (page: Page) => page.getByRole('region', { name: 'Suscripción' })
const history = (page: Page) => page.getByRole('region', { name: 'Historia con Virtue' })
const said = (page: Page, text: string | RegExp) => expect(page.getByRole('status').filter({ hasText: text })).toBeVisible()

/** Does something and waits for what it should bring, within the second SC-004 allows. */
async function withinASecond(page: Page, act: () => Promise<unknown>, brings: () => Promise<unknown>) {
  const answers: number[] = []
  const timed = (response: { url(): string; request(): { timing(): { responseEnd: number } } }) => {
    if (response.url().includes('/tenants/search')) answers.push(response.request().timing().responseEnd)
  }
  page.on('response', timed)
  await act()
  await brings()
  page.off('response', timed)
  expect(Math.max(...answers)).toBeLessThan(1000)
}

test('a gym is found among a thousand, and the filters stay in the address', async ({ page }) => {
  test.slow()
  await setUpAccess(page, createOperator())
  await page.goto('/gimnasios')
  const link = (name: RegExp) => gyms(page).getByRole('link', { name }).locator('visible=true').first()
  for (const [text, found] of [
    ['energia', /^Energía/],
    ['ÉNERG', /^Energía/],
    ['semilla-99', /semilla-99/],
  ] as const) {
    await withinASecond(page, () => search(page).fill(text), () => expect(link(found)).toBeVisible())
    await expect(page).toHaveURL(new RegExp(`buscar=${encodeURIComponent(text)}`))
  }

  await search(page).fill('semilla')
  await expect(page).toHaveURL(/buscar=semilla$/)
  await withinASecond(page, () => page.getByLabel('Estado').selectOption('Suspendidos'), () => expect(gyms(page).getByText('Virtue lo suspendió').locator('visible=true').first()).toBeVisible())
  await expect(gyms(page).getByText('Activo', { exact: true })).toHaveCount(0)
  await withinASecond(page, () => planFilter(page).selectOption({ label: 'Básico' }), () => expect(page).toHaveURL(/plan=/))
  await expect(gyms(page).getByText(/^Básico, /).locator('visible=true').first()).toBeVisible()
  await expect(gyms(page).getByText('Sin suscripción')).toHaveCount(0)

  // Kept on coming back; the next page adds to this one.
  await page.reload()
  await expect(search(page)).toHaveValue('semilla')
  await expect(page.getByLabel('Estado')).toHaveValue('suspendidos')
  const names = gyms(page).getByRole('link', { name: /semilla-/ }).locator('visible=true')
  await expect(names).toHaveCount(50)
  await page.getByRole('button', { name: 'Cargar más' }).click()
  await expect.poll(() => names.count()).toBeGreaterThan(50)

  await search(page).fill('no hay ninguno así')
  await expect(page.getByRole('heading', { name: 'Ningún gimnasio coincide con «no hay ninguno así»' })).toBeVisible()
  await page.getByRole('link', { name: 'Quitar filtros' }).click()
  await expect(page).toHaveURL('/gimnasios')
  await expect(search(page)).toHaveValue('')

  // Without Platform Subscription the gyms are still there, and a filter it answers says it cannot.
  await page.route('**/subscription/operator/v1/subscriptions?*', (route) => route.abort())
  await page.reload()
  await expect(gyms(page).getByText('Plan no disponible ahora').locator('visible=true').first()).toBeVisible()
  await page.route('**/subscription/operator/v1/plans/*/tenants', (route) => route.abort())
  await planFilter(page).selectOption({ label: 'Básico' })
  await expect(gyms(page)).toContainText('no podemos filtrar por él')
})

test('a gym is suspended, opened, moved and restored, and only Virtue knows who did it', async ({ page, browser }) => {
  test.setTimeout(240_000)
  const owner = await browser.newPage({ baseURL: CLIENT, extraHTTPHeaders: someSource() })
  const gym = await throwawayGym(owner.request)
  await enterNewGym(owner, gym)
  const canEnter = async () => (await owner.request.post('/auth/api/v1/auth/sign-in', { data: { tenantSlug: gym.slug, email: gym.email, password: PASSWORD } })).ok()

  const operator = await setUpAccess(page, createOperator())
  const plan = `Plata ${randomUUID().slice(0, 6)}`
  await createPlan(page, plan, '60000', '600000')
  await expect(page.getByRole('heading', { name: plan, level: 1 })).toBeVisible()
  const planAddress = page.url()

  await page.goto(`/gimnasios?buscar=${gym.slug.toUpperCase()}`)
  await gyms(page).getByRole('link', { name: `Gimnasio ${gym.slug}` }).locator('visible=true').click()
  await expect(page.getByRole('heading', { name: `Gimnasio ${gym.slug}`, level: 1 })).toBeVisible()
  const address = page.url()
  for (const text of [gym.slug, 'COP', 'America/Bogota']) await expect(page.getByRole('region', { name: 'Datos' })).toContainText(text)
  await expect(subscription(page)).toContainText('Activa')
  await expect(history(page)).toContainText('Empezó con')

  // Suspend: the reason and the short code first.
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Suspender' }).click()
  const suspend = dialog.getByRole('button', { name: 'Suspender' })
  await dialog.getByLabel('Motivo').fill('Incumplió los términos')
  await expect(suspend).toBeDisabled()
  await dialog.getByLabel(/para confirmar/).fill(gym.slug)
  // The answer is lost on the way: the page says so and shows what really happened.
  await page.route('**/suspend', async (route) => {
    await route.fetch()
    await route.abort()
  })
  await suspend.click()
  await expect(dialog.getByRole('alert')).toContainText('no sabemos si se guardó')
  await page.unroute('**/suspend')
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByText('Virtue lo suspendió')).toBeVisible()
  await expect(history(page)).toContainText('Motivo: Incumplió los términos')
  await expect(history(page)).toContainText(operator.name)
  await expect.poll(canEnter, { timeout: 30_000 }).toBe(false)

  await page.getByRole('button', { name: 'Levantar suspensión' }).click()
  await expect(dialog).toContainText('podrán entrar otra vez')
  await dialog.getByRole('button', { name: 'Levantar' }).click()
  await said(page, 'está abierto otra vez')
  await expect.poll(canEnter, { timeout: 30_000 }).toBe(true)

  // Two windows on one gym: the second is told, and sees what it has now.
  const second = await secondWindow(page, address)
  await second.getByRole('button', { name: 'Cambiar de plan' }).click()
  await page.getByRole('button', { name: 'Cambiar de plan' }).click()
  await expect(dialog.getByRole('button', { name: 'Cambiar' })).toBeDisabled()
  await dialog.getByRole('combobox', { name: 'Plan' }).selectOption({ label: plan })
  await expect(dialog).toContainText(/60\.000/)
  await dialog.getByRole('button', { name: 'Cambiar' }).click()
  await said(page, 'Plan cambiado.')
  await expect(history(page)).toContainText(`a ${plan}, mensual`)
  const other = second.getByRole('dialog')
  await other.getByLabel('Pago').selectOption('Anual')
  await other.getByRole('button', { name: 'Cambiar' }).click()
  await expect(other.getByRole('alert')).toBeVisible()
  await expect(other).toContainText(`Hoy tiene ${plan}, mensual.`)
  await second.close()

  // The gym sees that Virtue did it, and neither who nor why. Suspending it had ended every session.
  await signIn(owner, gym.email, PASSWORD, gym.slug)
  await expect(owner).toHaveURL('/inicio')
  await expect(async () => {
    await owner.reload()
    await expect(owner.getByText(/^Virtue · /).first()).toBeVisible({ timeout: 5_000 })
  }).toPass({ timeout: 60_000 })
  await expect(owner.getByRole('main')).not.toContainText(operator.name)
  await expect(owner.getByRole('main')).not.toContainText('Incumplió')

  // The gym cancels and Virtue suspends it too: lifting one leaves the other.
  await owner.goto('/ajustes/suscripcion')
  await owner.getByRole('button', { name: 'Cancelar suscripción' }).click()
  await owner.getByRole('dialog').getByLabel('Entiendo que el gimnasio pierde el acceso a Virtue.').check()
  await owner.getByRole('dialog').getByRole('button', { name: 'Cancelar suscripción' }).click()
  await expect(owner.getByText(/^Cancelada hoy, /)).toBeVisible()
  await expect(async () => {
    await page.goto(address)
    await expect(page.getByText('Canceló su suscripción')).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Suspender' }).click()
  await dialog.getByLabel('Motivo').fill('Otra vez')
  await dialog.getByLabel(/para confirmar/).fill(gym.slug)
  await suspend.click()
  await said(page, 'Gimnasio suspendido.')
  await page.getByRole('button', { name: 'Levantar suspensión' }).click()
  await expect(dialog).toContainText('Seguirá cerrado, porque su suscripción está cancelada')
  await dialog.getByRole('button', { name: 'Levantar' }).click()
  await said(page, 'Sigue cerrado porque su suscripción está cancelada')
  expect(await canEnter()).toBe(false)

  await page.getByRole('button', { name: 'Restaurar' }).click()
  await dialog.getByRole('combobox', { name: 'Plan' }).selectOption({ label: 'Básico' })
  await dialog.getByRole('button', { name: 'Restaurar' }).click()
  await said(page, 'Suscripción restaurada.')
  await expect(history(page)).toContainText('Se restauró la suscripción con Básico')
  await expect(history(page)).toContainText('El gimnasio')
  await expect.poll(canEnter, { timeout: 60_000 }).toBe(true)

  // One part down takes its own actions with it, and nothing else.
  await page.route('**/subscription/operator/v1/tenants/**', (route) => route.abort())
  await page.goto(address)
  await expect(subscription(page)).toContainText('tampoco se puede cambiar')
  await expect(subscription(page).getByRole('button')).toHaveCount(0)
  await expect(history(page)).toContainText('Virtue levantó la suspensión')
  await expect(page.getByRole('button', { name: 'Suspender' })).toBeEnabled()

  await page.goto(planAddress)
  await withdrawPlan(page)
})

test('a gym without a subscription is put on a plan, once', async ({ page }) => {
  test.slow()
  await setUpAccess(page, createOperator())
  await page.goto('/gimnasios?buscar=semilla')
  const without = gyms(page).getByRole('row', { name: /Sin suscripción/ }).or(gyms(page).getByRole('listitem').filter({ hasText: 'Sin suscripción' })).locator('visible=true').first()
  const more = page.getByRole('button', { name: 'Cargar más' })
  await expect(more).toBeVisible()
  while (!(await without.isVisible())) {
    const shown = await gyms(page).getByRole('link', { name: /semilla-/ }).locator('visible=true').count()
    await more.click()
    await expect.poll(() => gyms(page).getByRole('link', { name: /semilla-/ }).locator('visible=true').count()).toBeGreaterThan(shown)
  }
  await without.getByRole('link').first().click()
  await expect(subscription(page)).toContainText('no tiene suscripción')

  const second = await secondWindow(page, page.url())
  const attach = async (window: Page) => {
    await window.getByRole('button', { name: 'Poner en un plan' }).click()
    await window.getByRole('dialog').getByRole('combobox', { name: 'Plan' }).selectOption({ label: 'Básico' })
  }
  await attach(page)
  await attach(second)
  await page.getByRole('dialog').getByRole('button', { name: 'Poner en el plan' }).click()
  await said(page, 'El gimnasio ya tiene plan.')
  await second.getByRole('dialog').getByRole('button', { name: 'Poner en el plan' }).click()
  await said(second, 'ya tenía una suscripción')
  await expect(history(second).getByText(/^Empezó con/)).toHaveCount(1)
})
