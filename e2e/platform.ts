import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

// The walk runs against the running platform: a gym signed up and confirmed,
// its owner's ACTIVATION email in the mail catcher's file.

export const GYM = process.env.E2E_GYM ?? 'norte'
export const OWNER_EMAIL = process.env.E2E_EMAIL ?? ''
export const PASSWORD = process.env.E2E_PASSWORD ?? 'una frase larga de prueba'
const MAIL_FILE = resolve(process.env.E2E_MAIL_FILE ?? '../platform/.local/mail.jsonl')

interface Mail {
  to: string | string[]
  html?: string
  text?: string
}

export function mails(): Mail[] {
  return readFileSync(MAIL_FILE, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Mail)
}

declare const window: { sessionStorage: { clear(): void }; localStorage: { clear(): void } }

const recipients = (mail: Mail) => (Array.isArray(mail.to) ? mail.to : [mail.to])

export const mailsTo = (email: string) => mails().filter((mail) => recipients(mail).includes(email))

/** The newest set-password link sent to this address, as a path of the client. */
export function latestSetPasswordLink(email: string): string | undefined {
  for (const mail of mailsTo(email).reverse()) {
    const match = /https?:\/\/[^\s"'<>]+\/set-password\?c=[^\s"'<>&]+/.exec(`${mail.html ?? ''} ${mail.text ?? ''}`)
    if (match) return new URL(match[0]).pathname + new URL(match[0]).search
  }
  return undefined
}

/** Leaves the browser as if nobody had signed in: choosing a password goes in by itself (015), and the walks sign in on their own. */
export async function forget(page: Page) {
  await expect(page.getByRole('main')).toBeVisible()
  await page.evaluate(() => [window.sessionStorage, window.localStorage].forEach((storage) => storage.clear()))
}

export async function signIn(page: Page, email = OWNER_EMAIL, password = PASSWORD, gym = GYM) {
  await page.goto(`/g/${gym}`)
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

/** Signed in and in the shell: a page opened before that would cut the sign-in off. */
export async function signedIn(page: Page, email = OWNER_EMAIL, password = PASSWORD) {
  await signIn(page, email, password)
  await expect(page).not.toHaveURL(/\/g\//)
}

/** The side bar, or under 768 px the menu it lives in, opened. */
export async function navigation(page: Page) {
  const menuButton = page.getByRole('button', { name: 'Abrir menú' })
  const nav = page.getByRole('navigation', { name: 'Principal' }).locator('visible=true')
  await expect(menuButton.or(nav).first()).toBeVisible() // the shell is on screen, one way or the other
  if (await menuButton.isVisible()) await menuButton.click()
  await expect(nav).toBeVisible()
  return nav
}

export async function refusalText(page: Page) {
  const alert = page.getByRole('alert')
  await expect(alert).toBeVisible()
  return alert.innerText()
}

/** The owner's calls to the platform through the dev server's proxy, for what a walk needs set up. */
export async function ownerApi(request: APIRequestContext) {
  const session = await request.post('/auth/api/v1/auth/sign-in', { data: { tenantSlug: GYM, email: OWNER_EMAIL, password: PASSWORD } })
  expect(session.ok(), await session.text()).toBe(true)
  const headers = { Authorization: `Bearer ${(await session.json()).accessToken}` }
  return async <T = unknown>(method: string, path: string, data?: unknown, extra?: Record<string, string>): Promise<T> => {
    const response = await request.fetch(path, { method, headers: { ...headers, ...extra }, data })
    expect(response.ok(), `${method} ${path}: ${response.status()} ${await response.text()}`).toBe(true)
    if (response.status() === 204 || response.status() === 202) return undefined as T
    const body = await response.json()
    // A versioned record's ETag rides along, for the If-Match of its next write.
    return (response.headers().etag ? { ...body, etag: response.headers().etag } : body) as T
  }
}

/**
 * A new employee of the gym with a new role holding `permissions`, password chosen through the
 * activation email like a person would. Returns what the walk needs to sign in and change the role.
 */
export async function employeeWith(request: APIRequestContext, page: Page, permissions: string[]) {
  test.slow() // the activation email and a password set through it, before the walk itself
  const call = await ownerApi(request)
  const tag = randomUUID().slice(0, 8)
  const email = `e2e-${tag}@example.test`
  const positions = await call<{ positionId: string; name: string }[]>('GET', '/people/api/v1/positions')
  const positionId =
    positions.find((position) => position.name === 'Recepción')?.positionId ??
    (await call<{ positionId: string }>('POST', '/people/api/v1/positions', { name: 'Recepción' })).positionId
  const { staffId } = await call<{ staffId: string }>('POST', '/people/api/v1/staff', {
    documentType: 'CC',
    documentNumber: `9${randomUUID().replace(/\D/g, '').slice(0, 9)}`,
    firstName: 'Recepción',
    lastName: tag,
    email,
    positionId,
  })
  const { roleId } = await call<{ roleId: string }>('POST', '/auth/api/v1/roles', { name: `Recepción ${tag}`, permissions })
  await call('PUT', `/auth/api/v1/staff/${staffId}/roles/${roleId}`)
  await call('POST', `/auth/api/v1/staff/${staffId}/access`, { email, displayName: `Recepción ${tag}` })

  let link: string | undefined
  await expect.poll(() => (link = latestSetPasswordLink(email)), { timeout: 30_000 }).toBeTruthy()
  await page.goto(String(link))
  await page.getByLabel('Confirma tu correo').fill(email)
  await page.getByLabel('Contraseña nueva').fill(PASSWORD)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page).toHaveURL(/\/(inicio|clientes|cuenta)/)
  await forget(page)

  const setPermissions = (codes: string[]) => call('PUT', `/auth/api/v1/roles/${roleId}/permissions`, { permissions: codes })
  return { email, staffId, setPermissions }
}
