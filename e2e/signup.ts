import { randomUUID } from 'node:crypto'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { PASSWORD, latestSetPasswordLink, mailsTo } from './platform.ts'

/** A gym that signs up on the page: a name, a code and an email no other run uses. */
export function newGym() {
  const tag = randomUUID().slice(0, 8)
  return { name: `Gimnasio Énergía & Más ${tag}`, slug: `gimnasio-energia-mas-${tag}`, email: `marta-${tag}@example.test`, document: `5${randomUUID().replace(/\D/g, '').slice(0, 9)}` }
}

export async function fillSignup(page: Page, gym: ReturnType<typeof newGym>) {
  await page.getByRole('radio').first().check()
  await page.getByLabel('Nombre del gimnasio').fill(gym.name)
  await page.getByLabel('Nombre', { exact: true }).fill('Marta')
  await page.getByLabel('Apellido').fill('Cano')
  await page.getByLabel('Correo', { exact: true }).fill(gym.email)
  await page.getByLabel('Número de documento').fill(gym.document)
  await page.getByLabel('Acepto los términos del servicio').check()
  await page.getByLabel('Autorizo el tratamiento de mis datos personales').check()
}

export const send = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Registrar mi gimnasio' }).click()

/** The confirmation links sent to this address, oldest first, once there are this many. */
export async function confirmationLinks(email: string, atLeast = 1): Promise<string[]> {
  const links = () =>
    mailsTo(email).flatMap((mail) => /https?:\/\/[^\s"'<>]+\/signup\/confirm\?[^\s"'<>]+/.exec(`${mail.html ?? ''} ${mail.text ?? ''}`)?.[0].replaceAll('&amp;', '&') ?? [])
  await expect.poll(() => links().length, { timeout: 30_000 }).toBeGreaterThanOrEqual(atLeast)
  return links()
}

/** A new gym through the public sign-up, its owner's password chosen; returns how to sign in. */
export async function throwawayGym(request: APIRequestContext) {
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
      privacyVersion: options.privacy.version,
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

/** Its owner's password chosen from the emailed link; ends inside the gym. */
export async function enterNewGym(page: Page, { link, email }: { link: string; email: string }) {
  await page.goto(link)
  await page.getByLabel('Confirma tu correo').fill(email)
  await page.getByLabel('Contraseña nueva').fill(PASSWORD)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page).not.toHaveURL(/\/(g\/|set-password)/)
}
