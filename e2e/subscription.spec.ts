import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { OWNER_EMAIL, PASSWORD, latestSetPasswordLink, mailsTo, signIn } from './platform.ts'

// US8 and quickstart §5.4: the gym's plan with Virtue. Reading runs on the shared gym; changing
// plan and cancelling run on a gym made for the walk through the public sign-up (010), since
// cancelling suspends the gym for good (only Virtue restores it).

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

async function open(page: Page) {
  await page.goto('/ajustes/suscripcion')
  await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Suscripción' })).toBeVisible({ timeout: 15_000 })
}

/** A new gym through the public sign-up, its owner's password chosen; returns how to sign in. */
async function throwawayGym(request: APIRequestContext) {
  const slug = `e2e-${randomUUID().slice(0, 8)}`
  const email = `dueno-${slug}@example.test`
  const options = await (await request.get('/subscription/public/v1/signup-options')).json()
  const country = options.countrySettings[0]
  const signup = await request.post('/subscription/public/v1/signups', {
    data: {
      gymName: `Gimnasio ${slug}`,
      slug,
      currency: country.currency,
      timezone: country.timezone,
      owner: { firstName: 'Dueña', lastName: 'Prueba', email, documentType: 'CC', documentNumber: `9${randomUUID().replace(/\D/g, '').slice(0, 9)}` },
      planId: options.plans[0].id,
      period: 'MONTHLY',
      termsVersion: options.terms.version,
    },
  })
  expect(signup.status(), await signup.text()).toBe(202)

  let token = ''
  await expect
    .poll(
      () => {
        const mail = mailsTo(email).find((m) => /signup\/confirm/.test(`${m.html ?? ''}${m.text ?? ''}`))
        token = /[?&]c=([^\s"'<>&]+)/.exec(`${mail?.html ?? ''}${mail?.text ?? ''}`)?.[1] ?? ''
        return token
      },
      { timeout: 30_000 },
    )
    .toBeTruthy()
  await expect.poll(async () => (await (await request.post('/subscription/public/v1/signups/confirm', { data: { token } })).json()).status, { timeout: 60_000 }).toBe('DONE')
  let link: string | undefined
  await expect.poll(() => (link = latestSetPasswordLink(email)), { timeout: 30_000 }).toBeTruthy()
  return { slug, email, link: String(link), plans: options.plans as { name: string }[] }
}

test('US8-1: plan, payment period, state and start date, no renewal date', async ({ page }) => {
  await signIn(page)
  await expect(page).not.toHaveURL(/\/g\//)
  await open(page)
  const plan = page.getByRole('region', { name: 'Tu plan con Virtue' })
  await expect(plan.getByText('Activa', { exact: true })).toBeVisible()
  for (const term of ['Pago', 'Precio', 'Activa desde']) await expect(plan.locator('dt', { hasText: term })).toBeVisible()
  await expect(page.getByText(/renueva|renovación|próximo cobro/i)).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Cambiar de plan' })).toBeVisible()
})

test('quickstart §5.4, US8-2: change plan, then cancel with a second confirmation (a gym made for the walk)', async ({ page, request, browserName }, info) => {
  // One project: the sign-up allows ten an hour from one source, and the walk is the same on each.
  test.skip(info.project.name !== 'chromium' || browserName !== 'chromium', 'one throwaway gym per run')
  test.slow()
  const gym = await throwawayGym(request)
  test.skip(gym.plans.length < 2, 'Virtue offers a single plan: nothing to change to')
  const other = gym.plans[1].name

  await page.goto(gym.link)
  await page.getByLabel('Confirma tu correo').fill(gym.email)
  await page.getByLabel('Contraseña nueva').fill(PASSWORD)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('heading', { name: 'Contraseña creada' })).toBeVisible()
  await signIn(page, gym.email, PASSWORD, gym.slug)
  await expect(page).not.toHaveURL(/\/g\//)
  await open(page)

  // Change: yearly payment for the other plan; it applies at once.
  await page.getByRole('radio', { name: 'Anual' }).check({ force: true })
  await page.getByRole('button', { name: `Pasar a ${other} anual` }).click()
  await expect(page.getByText(`Listo: tu plan ya es ${other}, con pago anual.`)).toBeVisible()
  const plan = page.getByRole('region', { name: 'Tu plan con Virtue' })
  await expect(plan.getByText(other, { exact: true })).toBeVisible()
  await expect(plan.locator('dt', { hasText: 'Pago' }).locator('+ dd')).toHaveText('Anual')

  // Cancel: the dialog's button waits for the second confirmation.
  await page.getByRole('button', { name: 'Cancelar suscripción' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('En máximo 10 minutos nadie del gimnasio')
  const confirm = dialog.getByRole('button', { name: 'Cancelar suscripción' })
  await expect(confirm).toBeDisabled()
  await dialog.getByLabel('Entiendo que el gimnasio pierde el acceso a Virtue.').check()
  await confirm.click()
  await expect(page.getByText(/^Cancelada hoy, /)).toBeVisible()
  await expect(plan.getByText('Cancelada', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Cambiar de plan' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Cancelar suscripción' })).toHaveCount(0)
})
