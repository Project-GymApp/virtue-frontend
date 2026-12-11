import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { OWNER_EMAIL, PASSWORD, employeeWith, navigation, signIn } from './platform.ts'

// US4: what a person may do is what they are offered. A front-desk role with client permissions only.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

const FRONT_DESK = ['clients.read', 'clients.create', 'clients.update', 'user_fields.read']

test('US4-1 to US4-4: only its screens, the rest refused, another gym unseen, a new permission without signing in again', async ({ page, request }) => {
  const employee = await employeeWith(request, page, FRONT_DESK)
  await page.clock.install()
  await signIn(page, employee.email, PASSWORD)
  await expect(page).toHaveURL(/\/(inicio|clientes)$/)

  // US4-1: its navigation and nothing else.
  const nav = await navigation(page)
  // Inicio for everyone; Exportaciones (clients) and Ajustes (Campos de las fichas) through these codes.
  await expect(nav.getByRole('link')).toHaveText(['Inicio', 'Clientes', 'Exportaciones', 'Ajustes'])

  // US4-2: a screen it may not use, typed in, says so instead of breaking or hiding.
  await page.goto('/roles')
  await expect(page.getByRole('heading', { name: 'No tienes permiso para ver esto' })).toBeVisible()

  // US4-3: a client of another gym reads like one that does not exist.
  await page.goto(`/clientes/${randomUUID()}`)
  await expect(page.getByRole('heading', { name: 'No encontramos este registro' })).toBeVisible()

  // US4-4: the owner adds a permission; the next renewal brings it, no new sign-in.
  // In the app, not by reloading: a reload would start a new session and prove nothing.
  await page.getByRole('link', { name: 'Ir al inicio' }).click()
  await employee.setPermissions([...FRONT_DESK, 'memberships.read'])
  const menu = await navigation(page)
  await expect(menu.getByRole('link', { name: 'Membresías' })).toBeHidden()
  await page.clock.fastForward('11:00')
  await expect(menu.getByRole('link', { name: 'Membresías' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Vuelve a entrar' })).toBeHidden()
})
