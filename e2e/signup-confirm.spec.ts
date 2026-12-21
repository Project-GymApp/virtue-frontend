import { expect, test } from '@playwright/test'
import { someSource } from './operators.ts'
import { OWNER_EMAIL, PASSWORD, signedIn, latestSetPasswordLink } from './platform.ts'
import { confirmationLinks, fillSignup, newGym, send } from './signup.ts'
import { SITE } from './site.ts'

// The owner confirms and gets into the new gym (015 US3, quickstart §4.5-§4.8), from the real emails.
test.beforeEach(({ page }) => page.setExtraHTTPHeaders(someSource()))

test('from the site to the inside of the gym: opening the link creates nothing, confirming does, once', async ({ page }) => {
  test.slow()
  const began = Date.now()
  const gym = newGym()
  await page.goto(`${SITE}/`)
  await page.getByRole('link', { name: /^Registrar mi gimnasio con/ }).first().click()
  await fillSignup(page, gym)
  await send(page)
  await expect(page.getByRole('heading', { name: 'Mira tu correo' })).toBeVisible()
  const [link] = await confirmationLinks(gym.email)

  const create = page.getByRole('button', { name: 'Crear mi gimnasio' })
  for (let i = 0; i < 3; i++) {
    await page.goto(link)
    await expect(page).toHaveURL('/signup/confirm') // the token left the address
    await expect(create).toBeVisible()
  }
  await expect(page.getByRole('main')).toContainText(gym.name)
  const available = await page.request.get(`/organization/api/v1/gyms/${gym.slug}`)
  expect(available.ok()).toBe(false)
  expect(latestSetPasswordLink(gym.email)).toBeUndefined()

  // Losing some answers on the way changes nothing.
  let asked = 0
  await page.route('**/signups/state', (route) => (asked++ === 0 ? route.abort() : route.continue()))
  await create.click()
  await expect(page.getByRole('heading', { name: 'Tu gimnasio está listo' })).toBeVisible({ timeout: 60_000 })
  await page.unroute('**/signups/state')
  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'Tu gimnasio está listo' })).toBeVisible()

  let password: string | undefined
  await expect.poll(() => (password = latestSetPasswordLink(gym.email)), { timeout: 30_000 }).toBeTruthy()
  await page.goto(String(password))
  await page.getByLabel('Confirma tu correo').fill(gym.email)
  await page.getByLabel('Contraseña nueva').fill(PASSWORD)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page).toHaveURL('/inicio')
  await expect(page.getByText(gym.name).locator('visible=true').first()).toBeVisible()
  expect(Date.now() - began).toBeLessThan(5 * 60_000) // SC-001
})

test('each state says what comes next', async ({ page }) => {
  await page.clock.install()
  let status = 'SETTING_UP'
  await page.route('**/signups/state', (route) =>
    status === 'INVALID'
      ? route.fulfill({ status: 410, contentType: 'application/problem+json', body: JSON.stringify({ type: 'https://virtue.app/errors/confirmation-invalid', status: 410 }) })
      : status === 'DOWN'
        ? route.abort()
        : route.fulfill({ json: { status, gymName: 'Gimnasio Laureles' } }),
  )
  const heading = page.getByRole('heading', { level: 1 })
  await page.goto('/signup/confirm?gym=laureles&c=algo')
  await expect(heading).toHaveText('Estamos creando tu gimnasio')
  await expect(page.getByText('Está tardando más de lo normal', { exact: false })).toHaveCount(0)
  await expect(async () => {
    await page.clock.runFor(3_100)
    await expect(page.getByText('puedes cerrar esta página', { exact: false })).toBeVisible({ timeout: 100 })
  }).toPass({ timeout: 20_000 })

  for (const [next, title] of [
    ['FAILED', 'No pudimos terminar de crear tu gimnasio'],
    ['INVALID', 'Este enlace ya no sirve'],
    ['DOWN', 'No pudimos leer tu registro'],
  ]) {
    status = next
    await page.goto('/signup/confirm?gym=laureles&c=algo')
    await expect(heading).toHaveText(title)
  }
  await page.goto('/signup/confirm')
  await expect(heading).toHaveText('Abre de nuevo el enlace de tu correo')
})

test('an open session is left as it is', async ({ page }) => {
  test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
  await page.route('**/signups/state', (route) => route.fulfill({ json: { status: 'PENDING', gymName: 'Gimnasio Laureles' } }))
  await signedIn(page)
  await page.goto('/signup/confirm?gym=laureles&c=algo')
  await expect(page.getByRole('button', { name: 'Crear mi gimnasio' })).toBeVisible()
  await page.goto('/')
  await expect(page).toHaveURL('/inicio')
})
