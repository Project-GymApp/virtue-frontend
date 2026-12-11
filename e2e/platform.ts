import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, type Page } from '@playwright/test'

// The walk runs against the running platform (quickstart Prerequisites): a gym signed up and confirmed,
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

export async function signIn(page: Page, email = OWNER_EMAIL, password = PASSWORD, gym = GYM) {
  await page.goto(`/g/${gym}`)
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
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
