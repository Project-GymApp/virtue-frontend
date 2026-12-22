import { execFileSync } from 'node:child_process'
import { randomInt, randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { mailsTo } from './platform.ts'
import { codeAt, stepAt } from './totp.ts'

// Operators as a walk needs them: made by the server's command, their access set up on the page from the
// emailed link, like a person would (015 quickstart §1).

export const CONSOLE = 'http://localhost:5174'
export const SECRET = 'una frase larga de operador'

export interface TestOperator {
  name: string
  email: string
  password: string
  key: string
  /** The last code used: each serves once. */
  lastStep: number
}

/** A source of its own, so one walk does not spend another's limit. The development proxy is trusted, as the edge is. */
export const someSource = () => ({ 'X-Forwarded-For': `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}` })

export function createOperator(): { name: string; email: string; output: string } {
  const tag = randomUUID().slice(0, 8)
  const [name, email] = [`Julián ${tag}`, `operador-${tag}@example.test`]
  const output = execFileSync('bash', ['-c', '. ./env.sh auth && cd ../services/auth-service && pnpm -s operator:create --name "$1" --email "$2"', 'create', name, email], {
    cwd: '../platform',
    encoding: 'utf8',
  })
  return { name, email, output }
}

/** The newest link to the console sent to this address, as a whole address. */
export async function consoleLink(email: string, path: string, sent = 1): Promise<string> {
  const links = () =>
    mailsTo(email).flatMap((mail) => new RegExp(`https?://[^\\s"'<>]+${path}\\?c=[^\\s"'<>&]+`).exec(`${mail.html ?? ''} ${mail.text ?? ''}`)?.[0] ?? [])
  await expect.poll(() => links().length, { timeout: 30_000 }).toBeGreaterThanOrEqual(sent)
  return String(links().at(-1))
}

/** A code not used yet, waiting for the next one when it must. */
export async function freshCode(operator: Pick<TestOperator, 'key' | 'lastStep'>) {
  operator.lastStep = Math.max(operator.lastStep + 1, stepAt())
  // Auth accepts the next code too, for phones that run a little ahead.
  while (operator.lastStep > stepAt() + 1) await new Promise((resolve) => setTimeout(resolve, 500))
  return codeAt(operator.key, operator.lastStep)
}

/** Opens the invitation, reads the key off the page and finishes; ends inside the console. */
export async function setUpAccess(page: Page, { name, email }: { name: string; email: string }, sent = 1): Promise<TestOperator> {
  await page.goto(await consoleLink(email, '/acceso', sent))
  const key = (await page.locator('code').innerText()).replace(/\s/g, '')
  const operator = { name, email, password: SECRET, key, lastStep: 0 }
  await page.getByLabel(/Crea tu contraseña/).fill(SECRET)
  await page.getByLabel('Código de tu teléfono').fill(await freshCode(operator))
  await page.getByRole('button', { name: 'Guardar y entrar' }).click()
  await expect(page).toHaveURL(`${CONSOLE}/`)
  return operator
}

export async function fillEntrance(page: Page, operator: Pick<TestOperator, 'email' | 'password'>, code: string) {
  await page.getByLabel('Correo').fill(operator.email)
  await page.getByLabel('Contraseña', { exact: true }).fill(operator.password)
  await page.getByLabel('Código de tu teléfono').fill(code)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

export async function enterConsole(page: Page, operator: TestOperator) {
  await page.goto(`${CONSOLE}/entrar`)
  await fillEntrance(page, operator, await freshCode(operator))
  await expect(page).toHaveURL(`${CONSOLE}/`)
}

export async function createPlan(page: Page, name: string, monthly: string, yearly: string) {
  await page.goto('/planes/nuevo')
  await page.getByLabel('Nombre').fill(name)
  await page.getByLabel('Descripción (opcional)').fill('Para empezar')
  await page.getByLabel('Precio al mes').fill(monthly)
  await page.getByLabel('Precio al año').fill(yearly)
  await page.getByRole('button', { name: 'Crear y ofrecer' }).click()
}

/** Left out of the site, which the walks' plans would crowd. The page is the plan's. */
export async function withdrawPlan(page: Page) {
  await page.getByRole('button', { name: 'Retirar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Retirar' }).click()
  await expect(page.getByText('El plan ya no se ofrece.')).toBeVisible()
}

/** A second window of the console, with the same session. */
export async function secondWindow(page: Page, address: string) {
  const second = await page.context().newPage()
  await second.goto(address)
  await second.evaluate((token) => sessionStorage.setItem('virtue.console.session', String(token)), await page.evaluate(() => sessionStorage.getItem('virtue.console.session')))
  await second.goto(address)
  return second
}
