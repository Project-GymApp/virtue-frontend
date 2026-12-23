import { expect, test } from '@playwright/test'
import { GYM, OWNER_EMAIL, PASSWORD, ownerApi } from './platform.ts'
import { PAGE, WHATSAPP, fillRegistration, newPerson, registerByApi, registrationLinks, sendRegistration, setPage } from './registration.ts'

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
test.use({ serviceWorkers: 'block' })
test.beforeEach(({ request }) => setPage(request))

const clientsOf = async (request: Parameters<typeof ownerApi>[0], documentNumber: string) =>
  (await (await ownerApi(request))<{ items: unknown[] }>('GET', `/people/api/v1/clients?document=${documentNumber}&limit=5`)).items.length

test('quickstart §2: the page shows what it must and nothing else, with the gym in its tags', async ({ page, request }) => {
  await page.goto(PAGE)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  for (const name of ['Mensual', 'Trimestral', 'Anual', 'Sede Norte', 'Sede Sur', 'Clases de esta semana']) await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  await expect(page.getByText('80.000')).toBeVisible()
  await expect(page.getByText(/cuota de inscripción de/)).toContainText('50.000')
  await expect(page.getByText(/instructor|cupo/i)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', `/g/${GYM}`)

  const html = await (await request.get(PAGE)).text()
  expect(html).toContain('<meta property="og:title"')
  expect(html).not.toContain('noindex')
  await setPage(request, { published: false })
  const off = await (await request.get(PAGE)).text()
  expect(off).toContain('<title>Virtue</title>')
  expect(off).toContain('noindex')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Esta página no está disponible' })).toBeVisible()
})

test('a part that fails says so by itself, with a retry; without the gym, the page says it cannot be shown', async ({ page }) => {
  let down = true
  await page.route('**/catalog/public/**', (route) => (down ? route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{}' }) : route.continue()))
  await page.goto(PAGE)
  const plans = page.getByRole('region', { name: 'Planes' })
  await expect(plans.getByText(/No pudimos traer los planes/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sede Norte' })).toBeVisible()
  down = false
  await plans.getByRole('button', { name: 'Intentar de nuevo' }).click()
  await expect(plans.getByRole('heading', { name: 'Mensual' })).toBeVisible()

  await page.route('**/organization/public/**', (route) => route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{}' }))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'No podemos mostrar esta página ahora' })).toBeVisible()
})

test('writing by WhatsApp names the gym and the plan; without a number the phone takes its place; sign-in and page lead to each other', async ({ page, request }) => {
  await page.goto(PAGE)
  const number = WHATSAPP.slice(1)
  const general = new URL(String(await page.getByRole('link', { name: 'Escribir por WhatsApp', exact: true }).getAttribute('href')))
  expect(general.origin + general.pathname).toBe(`https://wa.me/${number}`)
  const about = new URL(String(await page.getByRole('link', { name: 'Escribir por WhatsApp sobre el plan Mensual' }).getAttribute('href')))
  expect(about.searchParams.get('text')).toContain('Me interesa el plan Mensual.')

  await setPage(request, { whatsapp: null })
  await page.reload()
  await expect(page.getByRole('link', { name: 'Llamar al 601 555 0100' }).first()).toHaveAttribute('href', 'tel:6015550100')
  await expect(page.getByRole('link', { name: /WhatsApp/ })).toHaveCount(0)

  await page.getByRole('link', { name: 'Entrar' }).click()
  await page.getByRole('link', { name: 'Conoce el gimnasio' }).click()
  await expect(page).toHaveURL(PAGE)
  await setPage(request, { published: false })
  await page.goto(`/g/${GYM}`)
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Conoce el gimnasio' })).toHaveCount(0)
})

test('quickstart §3: Laura registers from a plan, corrects her email, confirms and is inside with the plan chosen', async ({ page, request }) => {
  test.slow()
  const laura = newPerson()
  await page.goto(PAGE)
  await page.getByRole('link', { name: 'Registrarme con el plan Mensual' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /^Regístrate en / })).toBeVisible()
  await expect(page.getByText(/Te interesa Mensual/)).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /^Autorizo a / })).not.toBeChecked()

  await sendRegistration(page)
  await expect(page.getByLabel('Nombre', { exact: true })).toBeFocused()
  await expect(page.getByLabel('Tipo de sangre')).toHaveAccessibleDescription('Hace falta este dato.')

  let sent = 0
  page.on('request', (one) => {
    if (one.method() === 'POST' && one.url().includes('/registrations')) sent++
  })
  const wrong = { ...laura, email: laura.email.replace('laura', 'luara') }
  const seventeen = `${new Date().getFullYear() - 17}-01-01`
  await fillRegistration(page, { ...wrong, birthDate: seventeen })
  await sendRegistration(page)
  await expect(page.getByLabel('Fecha de nacimiento')).toHaveAccessibleDescription(/18 años o más.*persona adulta/)
  expect(sent).toBe(0)

  await page.getByLabel('Fecha de nacimiento').fill(laura.birthDate)
  await sendRegistration(page)
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
  const [first] = await registrationLinks(wrong.email)
  expect(await clientsOf(request, laura.documentNumber)).toBe(0)

  await page.getByLabel('Correo correcto').fill(laura.email)
  await page.getByRole('button', { name: 'Enviar a este correo' }).click()
  await expect(page.getByText(`Enviamos un enlace nuevo a ${laura.email}.`)).toBeVisible()
  const [good] = await registrationLinks(laura.email)

  await page.goto(first)
  await expect(page.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible()

  await page.goto('about:blank')
  await page.goto(good)
  await expect(page.getByRole('heading', { name: `Hola, Laura ${laura.lastName}` })).toBeVisible()
  await expect(page).toHaveURL(`/g/${GYM}/confirm-registration`)
  expect(await clientsOf(request, laura.documentNumber)).toBe(0)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Terminar mi registro' }).click()
  await expect(page).toHaveURL(/\/mi\/inscribirme\?plan=/)
  await expect(page.getByRole('heading', { name: 'Mensual' })).toBeVisible()
  expect(await clientsOf(request, laura.documentNumber)).toBe(1)

  await page.goto('/mi')
  await expect(page.getByText(/Elige un plan para entrenar/)).toBeVisible()
  await expect(page.getByText(/recepción/i)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Elegir el plan Mensual' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Escribir por WhatsApp sobre el plan Mensual' })).toHaveAttribute('href', /wa\.me/)
  await page.goto('/mi/horario')
  await expect(page.getByRole('heading', { name: 'Clases de esta semana' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reservar' })).toHaveCount(0)

  await page.goto('about:blank')
  await page.goto(good)
  await expect(page.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible()
})

test('a page turned off, a stale text and too many registrations keep what was written', async ({ page, request }) => {
  const laura = newPerson()
  await page.goto(`${PAGE}/registro`)
  await fillRegistration(page, laura)
  await setPage(request, { published: false })
  await sendRegistration(page)
  await expect(page.getByRole('alert')).toContainText('acaba de quitar su página')
  await expect(page.getByLabel('Apellido')).toHaveValue(laura.lastName)
  await setPage(request)

  await page.route('**/registrations', (route) => route.fulfill({ status: 429, headers: { 'Retry-After': '1800' }, contentType: 'application/problem+json', body: '{}' }))
  await sendRegistration(page)
  await expect(page.getByRole('alert')).toContainText(/Intenta de nuevo a las \d/)
  await page.unroute('**/registrations')

  await page.route('**/registrations', (route) =>
    route.fulfill({ status: 422, contentType: 'application/problem+json', body: JSON.stringify({ type: 'https://virtue.app/errors/privacy-version-stale', title: 'x', status: 422 }) }),
  )
  await sendRegistration(page)
  await page.getByRole('button', { name: 'Cargar el texto actual' }).click()
  await expect(page.getByLabel('Apellido')).toHaveValue(laura.lastName)
  await expect(page.getByLabel('Tipo de sangre')).toHaveValue('O+')
  await expect(page.getByRole('checkbox', { name: /^Autorizo a / })).not.toBeChecked()
})

test('the link stays good when the service does not answer, and pressing again ends in one client', async ({ page, request }) => {
  const laura = newPerson()
  await registerByApi(request, laura)
  const [link] = await registrationLinks(laura.email)
  await page.goto(link)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.route('**/auth/registration', (route) => route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{}' }), { times: 1 })
  await page.getByRole('button', { name: 'Terminar mi registro' }).click()
  await expect(page.getByRole('alert')).toContainText('no te registrarás dos veces')
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Terminar mi registro' }).click()
  await expect(page).toHaveURL('/mi/inscribirme')
  expect(await clientsOf(request, laura.documentNumber)).toBe(1)
})
