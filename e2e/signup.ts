import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { mailsTo } from './platform.ts'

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
