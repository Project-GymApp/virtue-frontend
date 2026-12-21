import { expect, test, type Page } from '@playwright/test'
import { someSource } from './operators.ts'
import { GYM, OWNER_EMAIL } from './platform.ts'
import { confirmationLinks, fillSignup, newGym, send } from './signup.ts'
import { SITE } from './site.ts'

// A gym owner signs their gym up (015 US2, quickstart §4.1-§4.4), on the built site.
test.use({ baseURL: SITE })
test.beforeEach(({ page }) => page.setExtraHTTPHeaders(someSource()))

const stateOf = async (page: Page, link: string) =>
  (await page.request.post('/subscription/public/v1/signups/state', { data: { token: new URL(link).searchParams.get('c') } })).status()

test('the plan comes chosen, the code is proposed, and its availability says one of three things', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /^Registrar mi gimnasio con/ }).first().click()
  await expect(page.getByRole('radio').first()).toBeChecked()
  await expect(page.getByLabel('Período')).toHaveValue('MONTHLY')

  const code = page.getByLabel('Código corto')
  await page.getByLabel('Nombre del gimnasio').fill('Gimnasio Énergía & Más')
  await expect(code).toHaveValue('gimnasio-energia-mas')
  await page.getByLabel('Nombre del gimnasio').fill('健身房')
  await expect(code).toHaveValue('')

  await code.fill(newGym().slug)
  await expect(page.getByText('Disponible.', { exact: true })).toBeVisible()
  await code.fill(GYM)
  await expect(page.getByText('Ese código no está disponible.', { exact: false })).toBeVisible()
  await code.fill('a b')
  await expect(page.getByText('Usa entre 3 y 40 letras', { exact: false })).toBeVisible()
  await page.route('**/availability', (route) => route.fulfill({ status: 503, body: '' }))
  await code.fill(newGym().slug)
  await expect(page.getByText('No pudimos comprobar si está disponible', { exact: false })).toBeVisible()
  // A code written by hand is no longer replaced by the name's.
  const written = await code.inputValue()
  await page.getByLabel('Nombre del gimnasio').fill('Otro nombre')
  await expect(code).toHaveValue(written)
})

test('what is missing shows beside its field, and neither box comes ticked', async ({ page }) => {
  await page.goto('/registro')
  await expect(page.getByLabel('Acepto los términos del servicio')).not.toBeChecked()
  await expect(page.getByLabel('Autorizo el tratamiento de mis datos personales')).not.toBeChecked()
  await send(page)
  await expect(page.getByLabel('Nombre del gimnasio')).toHaveAccessibleDescription(/Escribe el nombre del gimnasio/)
  await expect(page.getByLabel('Correo', { exact: true })).toHaveAccessibleDescription(/Escribe tu correo/)
  await expect(page.getByLabel('Acepto los términos del servicio')).toHaveAccessibleDescription(/aceptar los términos/)
  await expect(page.getByLabel('Autorizo el tratamiento de mis datos personales')).toHaveAccessibleDescription(/autorizar/)
})

test('a wrong email is corrected: the new message arrives, the first link stops, and too many say when', async ({ page }) => {
  test.slow()
  const wrong = newGym()
  const right = newGym()
  await page.goto('/registro')
  await fillSignup(page, wrong)
  await send(page)
  await expect(page.getByRole('heading', { name: 'Mira tu correo' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText(wrong.email)
  const [first] = await confirmationLinks(wrong.email)
  expect(await stateOf(page, first)).toBe(200)

  await page.reload() // the page survives it
  await page.getByLabel('Correo correcto').fill(right.email)
  await page.getByRole('button', { name: 'Enviar a este correo' }).click()
  await expect(page.getByText(`Enviamos un enlace nuevo a ${right.email}`, { exact: false })).toBeVisible()
  const [second] = await confirmationLinks(right.email)
  expect(await stateOf(page, first)).toBe(410)
  expect(await stateOf(page, second)).toBe(200)

  const again = page.getByRole('button', { name: 'Enviar otra vez' })
  const limited = page.getByText(/Puedes pedir otro a las \d/)
  for (let i = 0; i < 12 && !(await limited.isVisible()); i++) {
    const answered = page.waitForResponse('**/signups/correction')
    await again.click()
    await answered
    await expect(again).toBeEnabled()
  }
  await expect(limited).toBeVisible()
})

test("an email that already owns a gym sees exactly what anyone else's does", async ({ page }, info) => {
  test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
  test.skip(info.project.name !== 'chromium', 'an address takes a few sign-ups an hour, and the answer is the same on each')
  const shown = []
  for (const email of [undefined, OWNER_EMAIL]) {
    await page.setExtraHTTPHeaders(someSource())
    const gym = { ...newGym(), ...(email ? { email } : {}) }
    await page.goto('/registro')
    await page.evaluate(() => sessionStorage.clear())
    await page.reload()
    await fillSignup(page, gym)
    await send(page)
    await expect(page.getByRole('heading', { name: 'Mira tu correo' })).toBeVisible()
    const text = await page.getByRole('main').innerText()
    shown.push(text.replaceAll(gym.email, 'CORREO').replaceAll(gym.name, 'GIMNASIO').replace(/hasta el [^.]+\. ?m\./, 'hasta el DÍA'))
  }
  expect(shown[1]).toBe(shown[0])
})

test('a refusal shows beside its cause and keeps the rest', async ({ page }) => {
  const gym = newGym()
  const refuse = (type: string, status = 422) =>
    page.route('**/public/v1/signups', (route) =>
      route.fulfill({ status, contentType: 'application/problem+json', body: JSON.stringify({ type: `https://virtue.app/errors/${type}`, title: type, status }) }),
    )
  await page.goto('/registro')
  await fillSignup(page, gym)

  await refuse('slug-taken', 409)
  await send(page)
  await expect(page.getByLabel('Código corto')).toHaveAccessibleDescription(/no está disponible/)

  await refuse('plan-not-offered')
  await send(page)
  await expect(page.getByText('Ese plan ya no se ofrece', { exact: false })).toBeVisible()
  await page.getByRole('radio').first().check()

  await refuse('terms-version-stale')
  await send(page)
  const terms = page.getByLabel('Acepto los términos del servicio')
  await expect(terms).toHaveAccessibleDescription(/Este texto cambió/)
  await expect(terms).not.toBeChecked()
  await page.getByRole('button', { name: 'Cargar los textos actuales' }).click()
  await expect(terms).not.toBeChecked()
  await expect(page.getByLabel('Nombre del gimnasio')).toHaveValue(gym.name)
  await expect(page.getByLabel('Código corto')).toHaveValue(gym.slug)
  await expect(page.getByLabel('Correo', { exact: true })).toHaveValue(gym.email)
  await expect(page.getByLabel('Número de documento')).toHaveValue(gym.document)

  await page.route('**/public/v1/signups', (route) => route.abort())
  await page.getByLabel('Acepto los términos del servicio').check()
  await page.getByLabel('Autorizo el tratamiento de mis datos personales').check()
  await send(page)
  await expect(page.getByText('Mira tu correo antes de repetir', { exact: false })).toBeVisible()
})

test('with no plan on offer, sign-up says it is not open', async ({ page }) => {
  await page.route('**/signup-options', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), plans: [] } })
  })
  for (const path of ['/', '/registro']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'El registro todavía no está abierto' })).toBeVisible()
  }
})
