import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { GYM, OWNER_EMAIL, PASSWORD, ownerApi, signIn } from './platform.ts'
import { PAGE, setPage } from './registration.ts'
import { leader } from './scheduling-sessions.ts'

test.skip(!OWNER_EMAIL || !process.env.E2E_TIMING, 'E2E_TIMING=1 and E2E_EMAIL measure')
test.beforeEach(({ browserName }, info) => test.skip(info.project.name !== 'built' || browserName !== 'chromium', 'the built client, on Chromium'))

const seconds = (since: number) => (performance.now() - since) / 1000

async function throttle(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 })
}

test('SC-004: sign-in to a usable /inicio on a throttled phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, baseURL: 'http://localhost:4173' })
  const page = await context.newPage()
  await throttle(page)
  let start = performance.now()
  await page.goto(`/g/${GYM}`)
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  const firstLoad = seconds(start)
  await page.getByLabel('Correo').fill(OWNER_EMAIL)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  start = performance.now()
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Clientes activos' })).toBeVisible({ timeout: 20_000 })
  const usable = seconds(start)
  console.log(`SC-004 sign-in page on a cold load ${firstLoad.toFixed(2)} s; Entrar to a usable /inicio ${usable.toFixed(2)} s`)
  expect(usable).toBeLessThanOrEqual(3)
  await context.close()
})

test('SC-003: search answers within a second in a gym of 10 000 clients', async ({ page }) => {
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
  await page.goto('/clientes')
  const main = page.getByRole('main')
  const search = main.getByRole('searchbox', { name: 'Buscar', exact: true })
  const times: string[] = []
  for (const [text, expected] of [
    ['garcia', /Garcia/i],
    ['restrepo ospina', /Restrepo Ospina/i],
    ['valentina', /Valentina/i],
  ] as const) {
    await search.fill('')
    const start = performance.now()
    await search.pressSequentially(text)
    const typed = performance.now()
    await expect(main.getByRole('row').filter({ hasText: expected }).first()).toBeVisible({ timeout: 3_000 })
    const answer = (performance.now() - typed) / 1000
    times.push(`"${text}" ${answer.toFixed(2)} s after the last key (${((performance.now() - start) / 1000).toFixed(2)} s with typing)`)
    expect(answer).toBeLessThanOrEqual(1)
  }
  console.log(`SC-003 ${times.join('; ')}`)
})

test('SC-001: register a client and enroll them with a payment (a machine walk)', async ({ page }) => {
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
  const tag = randomUUID().replace(/\D/g, '').slice(0, 6).padEnd(6, '1')
  const start = performance.now()
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Clientes', exact: true }).click()
  await page.getByRole('link', { name: 'Registrar cliente' }).click()
  await page.getByLabel('Número de documento (obligatorio)').fill(`3${tag}${Date.now() % 1000}`)
  await page.getByLabel('Nombres (obligatorio)').fill('Tiempo')
  await page.getByLabel('Apellidos (obligatorio)').fill(`Prueba${tag}`)
  await page.getByLabel('Tipo de sangre (obligatorio)').selectOption('O+')
  await page.getByRole('button', { name: 'Registrar cliente' }).click()
  await page.getByRole('link', { name: 'Inscribir' }).click()
  await page.getByRole('radio', { name: 'Sede Norte' }).click()
  await expect(page.getByRole('radio', { name: 'Sede Norte' })).toBeChecked()
  await page.getByRole('radio', { name: /^Mensual/ }).check()
  await page.getByRole('button', { name: 'Ir a cobrar' }).click()
  await page.getByRole('radio', { name: 'Efectivo' }).check()
  await page.getByRole('button', { name: /^Registrar pago/ }).click()
  await expect(page).toHaveURL(/\/pagos\/[^/]+\/recibo$/)
  console.log(`SC-001 register and enroll with payment: ${seconds(start).toFixed(1)} s of screens (no human time)`)
})

test('015 SC-002: the largest paint of the site on a throttled phone', async ({ browser }) => {
  for (const path of ['/', '/registro']) {
    const context = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, baseURL: 'http://localhost:4173' })
    const page = await context.newPage()
    await throttle(page)
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const largest = await page.evaluate<number>(
      "new Promise((resolve) => new PerformanceObserver((list) => resolve(list.getEntries().at(-1).startTime)).observe({ type: 'largest-contentful-paint', buffered: true }))",
    )
    console.log(`SC-002 ${path}: largest paint ${(largest / 1000).toFixed(2)} s`)
    expect(largest).toBeLessThan(2_500)
    await context.close()
  }
})

test('017 SC-006: the largest paint of a gym with 30 plans and a full week, on a throttled phone', async ({ browser, request, baseURL }) => {
  test.setTimeout(240_000)
  await setPage(request)
  const call = await ownerApi(request)
  const branchIds = (await call<{ items: { branchId: string }[] }>('GET', '/organization/api/v1/branches?status=ACTIVE&limit=50')).items.map((branch) => branch.branchId)
  const shown = async () => (await (await request.get(`/catalog/public/v1/gyms/${GYM}/plans`)).json()).items.length as number
  const tag = randomUUID().slice(0, 6)
  const { staffId: leaderStaffId } = await leader(request, 'Marta')
  for (let i = await shown(); i < 30; i++) {
    const plan = { name: `Medido ${tag} ${i}`, description: 'Acceso a todas las salas y a las clases con cupo', durationValue: 1, durationUnit: 'MONTH', basePrice: 60000 + i * 1000, branchIds }
    await call('POST', '/catalog/api/v1/plans', plan)
  }
  const { activityId } = await call<{ activityId: string }>('POST', '/scheduling/api/v1/activities', { name: `Medida ${tag}`, kind: 'FREE' })
  const sessions: string[] = []
  for (let day = 1; day < 7; day++) {
    for (let hour = 6; hour < 16; hour++) {
      const at = (h: number) => `${String(h).padStart(2, '0')}:00`
      const localDate = new Date(Date.now() + day * 86_400_000).toISOString().slice(0, 10)
      const session = { activityId, branchId: branchIds[0], localDate, startTime: at(hour), endTime: at(hour + 1), leaderStaffId, capacity: 20 }
      sessions.push((await call<{ sessionId: string }>('POST', '/scheduling/api/v1/sessions', session)).sessionId)
    }
  }
  expect(await shown()).toBeGreaterThanOrEqual(30)
  try {
    const paints: number[] = []
    for (let round = 0; round < 3; round++) {
      const context = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, baseURL })
      const page = await context.newPage()
      await throttle(page)
      await page.goto(PAGE)
      await page.waitForLoadState('networkidle')
      paints.push(
        await page.evaluate<number>(
          "new Promise((resolve) => new PerformanceObserver((list) => resolve(list.getEntries().at(-1).startTime)).observe({ type: 'largest-contentful-paint', buffered: true }))",
        ),
      )
      await context.close()
    }
    console.log(`017 SC-006 largest paint: ${paints.map((paint) => (paint / 1000).toFixed(2)).join(', ')} s with ${await shown()} plans and ${sessions.length} classes`)
    expect(Math.max(...paints)).toBeLessThan(2_500)
  } finally {
    const { items } = await (await request.get(`/catalog/public/v1/gyms/${GYM}/plans`)).json()
    for (const { planId } of (items as { planId: string; name: string }[]).filter((plan) => plan.name.startsWith('Medido '))) {
      const { etag } = await call<{ etag: string }>('GET', `/catalog/api/v1/plans/${planId}`)
      await call('POST', `/catalog/api/v1/plans/${planId}/archive`, undefined, { 'If-Match': etag })
    }
  }
})
