import { execFileSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { CONSOLE, createOperator, setUpAccess, someSource } from './operators.ts'
import { confirmationLinks, fillSignup, newGym, send } from './signup.ts'
import { SITE } from './site.ts'

// 015 quickstart §6: a sign-up that stopped is seen, understood and resumed.

test.use({ baseURL: CONSOLE, extraHTTPHeaders: someSource() })

const CLIENT = 'http://localhost:5173'
const compose = (...args: string[]) => execFileSync('docker', ['compose', ...args], { cwd: '../platform', encoding: 'utf8' })
const sql = (text: string) => compose('exec', '-T', 'subscription-db', 'psql', '-qtAX', '-U', 'subscription_owner', 'subscription', '-c', 'SET row_security = off', '-c', text).trim()

/** A sign-up sent and confirmed on the pages. `between` runs once it is sent and not yet confirmed. */
async function confirmed(page: Page, between: (gym: ReturnType<typeof newGym>) => unknown) {
  const gym = newGym()
  await page.goto(`${SITE}/registro`)
  await fillSignup(page, gym)
  await send(page)
  await expect(page.getByRole('heading', { name: 'Mira tu correo' })).toBeVisible()
  const [link] = await confirmationLinks(gym.email)
  await between(gym)
  await page.goto(link)
  await page.getByRole('button', { name: 'Crear mi gimnasio' }).click()
  return gym
}

test('a stopped sign-up is flagged on entering, explained, and finished where it was', async ({ page, browser }, info) => {
  // It stops People's database for a moment: once is enough, and other walks need it.
  test.skip(info.project.name !== 'chromium', 'one real outage per run')
  test.setTimeout(180_000)
  await setUpAccess(page, createOperator())
  const owner = await browser.newPage({ baseURL: CLIENT, extraHTTPHeaders: someSource() })
  let gym: ReturnType<typeof newGym>
  try {
    gym = await confirmed(owner, () => compose('pause', 'people-db'))
    await expect.poll(() => sql(`SELECT attempts FROM sign_ups WHERE slug = '${gym.slug}'`), { timeout: 60_000 }).not.toBe('0')
    // Quarter of an hour, without waiting for it.
    sql(`UPDATE sign_ups SET updated_at = now() - interval '20 minutes' WHERE slug = '${gym.slug}'`)

    await page.goto('/')
    await expect(page.getByText(/registros? necesitan? atención/)).toBeVisible()
    await page.getByRole('link', { name: 'Ver y resolver' }).click()
    await page.getByRole('link', { name: gym.name }).locator('visible=true').click()
    await expect(page.getByRole('heading', { name: gym.name, level: 1 })).toBeVisible()
    await expect(page.getByText('Atascado')).toBeVisible()
    const at = page.getByRole('listitem').filter({ hasText: 'Se detuvo aquí' })
    await expect(at).toContainText('Crear a su dueño')
    await expect(page.getByText('el servicio de este paso no responde')).toBeVisible()
    await expect(page.getByText(gym.email)).toBeVisible()
  } finally {
    compose('unpause', 'people-db')
  }

  await page.getByRole('button', { name: 'Reanudar' }).click()
  await expect(page.getByRole('dialog')).toContainText('Sigue desde «Crear a su dueño»')
  await page.getByRole('dialog').getByRole('button', { name: 'Reanudar' }).click()
  // The page follows it by itself to the end.
  await expect(page.getByText('El gimnasio quedó listo.')).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText('Hecho', { exact: true })).toHaveCount(5)
  await expect(page.getByText('Se reanudó desde «Crear a su dueño»')).toBeVisible()
  await expect(page.getByText(gym.email)).toHaveCount(0)
  await page.getByRole('link', { name: 'Ver el gimnasio' }).click()
  await expect(page.getByRole('heading', { name: gym.name, level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Historia con Virtue' }).getByText(/^Empezó con/)).toHaveCount(1)
  await expect(page.getByRole('region', { name: 'Suscripción' })).toContainText('Activa')
})

test('a short code taken meanwhile: it says so, and resuming does not pretend', async ({ page, browser }) => {
  test.slow()
  await setUpAccess(page, createOperator())
  const owner = await browser.newPage({ baseURL: CLIENT, extraHTTPHeaders: someSource() })
  // Someone at Virtue creates a gym by hand with the same code before it is confirmed.
  const gym = await confirmed(owner, async ({ slug }) => {
    const created = await page.request.post('http://localhost:9081/operator/v1/tenants', {
      headers: { 'X-Operator-Credential': 'local_dev_operator_credential_0123456789' },
      data: { slug, name: 'Hecho a mano', currency: 'COP', timezone: 'America/Bogota', enrollmentFee: '0' },
    })
    expect(created.ok(), await created.text()).toBe(true)
  })
  await expect(owner.getByRole('heading', { name: 'No pudimos terminar de crear tu gimnasio' })).toBeVisible({ timeout: 60_000 })

  await page.goto('/registros?ver=fallidos')
  await page.getByRole('link', { name: gym.name }).locator('visible=true').click()
  await expect(page.getByText('Otro gimnasio ya tiene ese código corto.')).toBeVisible()
  await page.getByRole('button', { name: 'Reanudar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reanudar' }).click()
  await expect(page.getByText('Se reanudó desde «Crear el gimnasio»')).toBeVisible()
  await expect(page.getByText('Falló')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Reanudar' })).toBeVisible()

  await page.route('**/signups/summary', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByText('No sabemos si alguno necesita atención')).toBeVisible()
})
