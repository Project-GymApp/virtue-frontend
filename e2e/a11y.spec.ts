import AxeBuilder from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { accessToken, signedInClient } from './client.ts'
import { connect, enterPortal, pay, placeOrder, someoneOnline } from './online.ts'
import { billing } from './billing.ts'
import { GYM, OWNER_EMAIL, PASSWORD, forget, ownerApi, signIn } from './platform.ts'
import { PAGE, newPerson, registerByApi, registrationLinks, sendRegistration, setPage } from './registration.ts'
import { CONSOLE, createOperator, fillEntrance, freshCode, setUpAccess, someSource } from './operators.ts'
import { leader, sessionLedBy } from './scheduling-sessions.ts'
import { confirmationLinks, fillSignup, newGym, send } from './signup.ts'
import { CONSOLE_BUILT, SITE } from './site.ts'

declare const window: { cspViolations: string[]; innerWidth: number }
declare const document: { activeElement: unknown; documentElement: { scrollWidth: number }; addEventListener(type: string, listener: (event: { violatedDirective: string; blockedURI: string }) => void): void }

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function check(page: Page, path: string, heading?: Locator) {
  await page.goto(path)
  return checkHere(page, path, heading)
}

async function checkHere(page: Page, path: string, heading = page.getByRole('heading', { level: 1 }).first()) {
  await expect(heading, path).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('progressbar').or(page.getByText(/^Cargando/))).toHaveCount(0, { timeout: 10_000 })
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const found = violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  const csp = await page.evaluate(() => window.cspViolations)
  return [...found.map((f) => `${path} axe ${f}`), ...csp.map((c) => `${path} csp ${c}`)]
}

test.beforeEach(async ({ page }, info) => {
  test.skip(!['chromium', 'built'].includes(info.project.name) && !/^(Virtue|017):/.test(info.title), 'chromium and the built client')
  await page.addInitScript(() => {
    window.cspViolations = []
    document.addEventListener('securitypolicyviolation', (event) => window.cspViolations.push(`${event.violatedDirective} ${event.blockedURI}`))
  })
})

test('the public routes', async ({ page }) => {
  const problems: string[] = []
  for (const path of ['/entrar', `/g/${GYM}`, `/g/${GYM}/recuperar`, `/g/${GYM}/set-password?c=sin-valor`]) problems.push(...(await check(page, path)))
  expect(problems).toEqual([])
})

test('every staff route, as the owner', async ({ page, request }) => {
  test.slow()
  const call = await ownerApi(request)
  const first = async <T>(path: string, key: keyof T) => (await call<{ items: T[] }>('GET', path)).items[0]?.[key] as string
  const ids = {
    client: await first<{ clientId: string }>('/people/api/v1/clients?limit=1', 'clientId'),
    membership: await first<{ membershipId: string }>('/billing/api/v1/memberships?endingFrom=2026-01-01&endingTo=2028-12-31&limit=1', 'membershipId'),
    payment: await first<{ paymentId: string }>('/billing/api/v1/payments?limit=1', 'paymentId'),
    plan: await first<{ planId: string }>('/catalog/api/v1/plans?limit=1', 'planId'),
    promotion: await first<{ promotionId: string }>('/catalog/api/v1/promotions?limit=1', 'promotionId'),
    branch: await first<{ branchId: string }>('/organization/api/v1/branches?limit=1', 'branchId'),
    staff: await first<{ staffId: string }>('/people/api/v1/staff?status=ACTIVE&limit=1', 'staffId'),
    role: await first<{ roleId: string }>('/auth/api/v1/roles?limit=1', 'roleId'),
    activity: await first<{ activityId: string }>('/scheduling/api/v1/activities?status=ACTIVE&limit=1', 'activityId'),
    session: await first<{ sessionId: string }>('/scheduling/api/v1/sessions?status=SCHEDULED&limit=1', 'sessionId'),
    series: await first<{ seriesId: string }>('/scheduling/api/v1/series?limit=1', 'seriesId'),
  }
  for (const [name, id] of Object.entries(ids)) expect(id, `a ${name} to open`).toBeTruthy()

  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
  const routes = [
    '/inicio',
    '/clientes',
    '/clientes/nuevo',
    `/clientes/${ids.client}`,
    `/clientes/${ids.client}/editar`,
    `/clientes/${ids.client}/inscribir`,
    `/clientes/${ids.client}/renovar`,
    `/clientes/${ids.client}/cobrar`,
    '/membresias',
    `/membresias/${ids.membership}`,
    '/cobros',
    '/pagos',
    `/pagos/${ids.payment}/recibo`,
    '/reportes/pagos',
    '/reportes/membresias',
    '/reportes/clientes',
    '/reportes/sedes',
    '/exportaciones',
    '/catalogo/planes',
    '/catalogo/planes/nuevo',
    `/catalogo/planes/${ids.plan}`,
    '/catalogo/promociones',
    '/catalogo/promociones/nueva',
    `/catalogo/promociones/${ids.promotion}`,
    '/horario',
    '/horario/sesiones/nueva',
    `/horario/sesiones/${ids.session}`,
    '/horario/series/nueva',
    `/horario/series/${ids.series}`,
    '/horario/actividades',
    '/horario/actividades/nueva',
    `/horario/actividades/${ids.activity}`,
    '/horario/sin-instructor',
    '/horario/ajustes',
    '/sedes',
    '/sedes/nueva',
    `/sedes/${ids.branch}`,
    '/personal',
    '/personal/nuevo',
    `/personal/${ids.staff}`,
    `/personal/${ids.staff}/acceso`,
    '/roles',
    '/roles/nuevo',
    `/roles/${ids.role}`,
    '/ajustes/gimnasio',
    '/ajustes/pagina',
    '/clientes/en-linea',
    '/pagos/sin-venta',
    '/ajustes/metodos-de-pago',
    '/ajustes/cargos',
    '/ajustes/campos',
    '/ajustes/suscripcion',
    '/cuenta',
  ]
  const problems: string[] = []
  for (const path of routes) problems.push(...(await check(page, path, page.getByRole('main').getByRole('heading', { level: 1 }))))
  expect(problems).toEqual([])
})

test('every client route, with a class to book and one booked', async ({ page, request }) => {
  test.slow()
  const client = await signedInClient(request, page)
  const mine = await sessionLedBy(request, (await leader(request, 'Laura')).staffId, '11:00')
  await sessionLedBy(request, (await leader(request, 'Laura')).staffId, '12:00')
  const headers = { authorization: `Bearer ${await accessToken(request, client.email)}` }
  expect((await request.post('/scheduling/api/v1/me/bookings', { headers, data: { sessionId: mine.sessionId } })).status()).toBe(201)
  const problems: string[] = []
  for (const path of ['/mi', '/mi/horario', '/mi/reservas', '/mi/historial', '/mi/perfil']) problems.push(...(await check(page, path, page.getByRole('main').getByRole('heading', { level: 1 }))))
  expect(problems).toEqual([])
})

async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 80; i++) {
    if (await target.evaluate((element) => element === document.activeElement).catch(() => false)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Tab never reached ${target}`)
}

async function arrowTo(page: Page, group: Locator, choice: Locator) {
  await tabTo(page, group.locator('input[type=radio]:checked').or(group.locator('input[type=radio]').first()).first())
  if (!(await page.locator('input[type=radio]:focus').isChecked())) await page.keyboard.press('Space')
  for (let i = 0; i < 20 && !(await choice.isChecked()); i++) {
    await page.keyboard.press('ArrowDown')
    await expect(page.locator('input[type=radio]:focus')).toBeChecked()
  }
  await expect(choice).toBeChecked()
}

test('SC-008: sign in, register a client and enroll them with the keyboard only', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'one keyboard walk, on the dev server')
  test.slow()
  const tag = randomUUID().replace(/\D/g, '').slice(0, 6).padEnd(6, '3')

  await page.goto(`/g/${GYM}`)
  await tabTo(page, page.getByLabel('Correo'))
  await page.keyboard.type(OWNER_EMAIL)
  await tabTo(page, page.getByLabel('Contraseña', { exact: true }))
  await page.keyboard.type(PASSWORD)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/inicio$/)

  await tabTo(page, page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Clientes', exact: true }))
  await page.keyboard.press('Enter')
  await tabTo(page, page.getByRole('link', { name: 'Registrar cliente' }))
  await page.keyboard.press('Enter')
  for (const [label, value] of [
    ['Número de documento (obligatorio)', `6${tag}${Date.now() % 1000}`],
    ['Nombres (obligatorio)', 'Teclado'],
    ['Apellidos (obligatorio)', `Prueba${tag}`],
  ]) {
    await tabTo(page, page.getByLabel(label))
    await page.keyboard.type(value)
  }
  const bloodType = page.getByLabel('Tipo de sangre (obligatorio)')
  await tabTo(page, bloodType)
  for (let i = 0; i < 10 && (await bloodType.inputValue()) === ''; i++) await page.keyboard.press('ArrowDown')
  await tabTo(page, page.getByRole('button', { name: 'Registrar cliente' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: `Teclado Prueba${tag}` })).toBeVisible()

  await tabTo(page, page.getByRole('link', { name: 'Inscribir' }))
  await page.keyboard.press('Enter')
  const main = page.getByRole('main')
  await arrowTo(page, main.getByRole('group', { name: 'Sede' }), main.getByRole('radio', { name: 'Sede Norte' }))
  await arrowTo(page, main.getByRole('group', { name: 'Plan' }), main.getByRole('radio', { name: /^Mensual/ }))
  await tabTo(page, main.getByRole('button', { name: 'Ir a cobrar' }))
  await page.keyboard.press('Enter')
  await arrowTo(page, main.getByRole('group', { name: /Forma de pago|Cómo paga/ }), main.getByRole('radio', { name: 'Efectivo' }))
  await tabTo(page, main.getByRole('button', { name: /^Registrar pago/ }))
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/pagos\/[^/]+\/recibo$/)
  await expect(page.getByText(`Teclado Prueba${tag}`)).toBeVisible()
})

async function checkOwn(page: Page, path: string, open?: (page: Page) => Promise<unknown>) {
  const problems = await check(page, path)
  const name = open ? `${path} (dialog)` : path
  if (open) {
    await open(page)
    await expect(page.getByRole('dialog')).toBeVisible()
    problems.push(...(await checkHere(page, name, page.getByRole('dialog').getByRole('heading'))))
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  return over > 0 ? [...problems, `${name} is ${over} px too wide`] : problems
}

test('017: the page of a gym, its form, and the link that confirms', async ({ page, request }) => {
  test.slow()
  await setPage(request)
  const problems: string[] = []
  for (const path of [PAGE, `${PAGE}/registro`, '/gimnasio/nadie-tiene-este', `/g/${GYM}/confirm-registration#c=sin-valor`]) problems.push(...(await checkOwn(page, path)))
  await page.goto(`${PAGE}/registro`)
  await sendRegistration(page)
  await expect(page.locator('[aria-invalid=true]').first()).toBeVisible()
  problems.push(...(await checkHere(page, 'the form with errors')))

  const person = newPerson()
  await registerByApi(request, person)
  await page.goto('about:blank')
  problems.push(...(await checkOwn(page, (await registrationLinks(person.email))[0])))
  expect(problems).toEqual([])
})

test('017: ordering, paying and what the desk sees of it', async ({ page, request }) => {
  test.setTimeout(240_000)
  await setPage(request)
  await connect(request, true)
  const { mensual, norte } = await billing(request)
  const client = await someoneOnline(request)
  const problems: string[] = []
  await enterPortal(page, client)
  for (const path of ['/mi', '/mi/inscribirme', `/mi/inscribirme?plan=${mensual}&sede=${norte}`]) problems.push(...(await checkOwn(page, path)))
  const { orderId } = await placeOrder(request, client.headers, mensual, norte)
  problems.push(...(await checkOwn(page, '/mi/inscribirme')))
  await pay(request, orderId, 'reject')
  problems.push(...(await checkOwn(page, '/mi/inscribirme')))
  await forget(page)
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
  for (const path of ['/ajustes/pagina', '/clientes/en-linea', '/pagos/sin-venta', `/clientes/${client.clientId}`, `/clientes/${client.clientId}/inscribir`, '/inicio']) problems.push(...(await checkOwn(page, path)))
  await pay(request, orderId, 'approve')
  await connect(request, false)
  expect(problems).toEqual([])
})

test('017: register from the page with the keyboard only', async ({ page, request }, info) => {
  test.skip(!['chromium', 'mobile'].includes(info.project.name), 'WebKit moves with Tab only where the system says so')
  await setPage(request)
  const person = newPerson()
  await page.goto(PAGE)
  await tabTo(page, page.getByRole('link', { name: 'Registrarme', exact: true }).first())
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/registro/)
  for (const [field, value] of [
    [page.getByLabel('Nombre', { exact: true }), person.firstName],
    [page.getByLabel('Apellido'), person.lastName],
    [page.getByLabel('Número de documento'), person.documentNumber],
    [page.getByLabel('Fecha de nacimiento'), '04121996'],
    [page.getByLabel('Correo', { exact: true }), person.email],
    [page.getByLabel('Teléfono'), person.phone],
  ] as const) {
    await tabTo(page, field)
    await page.keyboard.type(value)
  }
  const bloodType = page.getByLabel('Tipo de sangre')
  await tabTo(page, bloodType)
  for (let i = 0; i < 10 && (await bloodType.inputValue()) === ''; i++) await page.keyboard.press('ArrowDown')
  await tabTo(page, page.getByRole('checkbox', { name: /^Autorizo a / }))
  await page.keyboard.press('Space')
  await tabTo(page, page.getByRole('button', { name: 'Registrarme' }))
  await page.keyboard.press('Enter')
  await expect(page.getByText(person.email)).toBeVisible()
  expect(await registrationLinks(person.email)).toHaveLength(1)
})

test('Virtue: the site, the sign-up and its confirmation', async ({ page }) => {
  test.slow()
  await page.setExtraHTTPHeaders(someSource())
  const problems: string[] = []
  for (const path of ['/', '/registro', '/terminos', '/datos-personales', '/entrar']) problems.push(...(await checkOwn(page, SITE + path)))

  await page.goto(`${SITE}/registro`)
  await send(page)
  problems.push(...(await checkHere(page, '/registro with errors')))
  const gym = newGym()
  await page.goto(`${SITE}/registro`)
  await fillSignup(page, gym)
  await send(page)
  await expect(page.getByRole('heading', { name: 'Mira tu correo' })).toBeVisible()
  problems.push(...(await checkHere(page, 'after signing up')))
  const { pathname, search } = new URL((await confirmationLinks(gym.email))[0])
  problems.push(...(await checkOwn(page, SITE + pathname + search)))
  expect(problems).toEqual([])
})

test('Virtue: the console, without and with a session', async ({ page }, info) => {
  test.setTimeout(240_000)
  await page.setExtraHTTPHeaders(someSource())
  const base = info.project.name === 'built' ? CONSOLE_BUILT : CONSOLE
  const problems: string[] = []
  for (const path of ['/entrar', '/recuperar', '/recuperar/nueva?c=sin-valor', '/acceso?c=sin-valor']) problems.push(...(await checkOwn(page, base + path)))

  const operator = await setUpAccess(page, createOperator())
  if (base !== CONSOLE) {
    await page.goto(`${base}/entrar`)
    await fillEntrance(page, operator, await freshCode(operator))
    await expect(page).toHaveURL(`${base}/`)
  }
  const press = (name: string) => (on: Page) => on.getByRole('button', { name, exact: true }).click()
  for (const path of ['/', '/gimnasios', '/planes', '/planes/nuevo', '/registros', '/registros?ver=todos', '/cuenta']) problems.push(...(await checkOwn(page, base + path)))
  problems.push(...(await checkOwn(page, `${base}/operadores`, press('Invitar'))))

  const first = async (list: string) => {
    await page.goto(base + list)
    const row = page.getByRole('main').locator('table a, li a').locator('visible=true').first()
    return base + (await row.getAttribute('href'))
  }
  problems.push(...(await checkOwn(page, await first('/gimnasios?estado=activos&buscar=semilla'), press('Suspender'))))
  problems.push(...(await checkOwn(page, await first('/planes'))))
  problems.push(...(await checkOwn(page, await first('/registros?ver=listos'))))
  problems.push(...(await checkOwn(page, await first('/registros?ver=fallidos'), press('Reanudar'))))
  problems.push(...(await checkOwn(page, await first('/operadores'))))
  expect(problems).toEqual([])
})
