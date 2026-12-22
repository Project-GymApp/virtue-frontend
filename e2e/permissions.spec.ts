import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { OWNER_EMAIL, PASSWORD, employeeWith, navigation, signIn } from './platform.ts'

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

const FRONT_DESK = ['clients.read', 'clients.create', 'clients.update', 'user_fields.read']

test('US4-1 to US4-4: only its screens, the rest refused, another gym unseen, a new permission without signing in again', async ({ page, request }) => {
  const employee = await employeeWith(request, page, FRONT_DESK)
  await page.clock.install()
  await signIn(page, employee.email, PASSWORD)
  await expect(page).toHaveURL(/\/(inicio|clientes)$/)

  const nav = await navigation(page)
  await expect(nav.getByRole('link')).toHaveText(['Inicio', 'Clientes', 'Exportaciones', 'Ajustes'])

  await page.goto('/roles')
  await expect(page.getByRole('heading', { name: 'No tienes permiso para ver esto' })).toBeVisible()

  await page.goto(`/clientes/${randomUUID()}`)
  await expect(page.getByRole('heading', { name: 'No encontramos este registro' })).toBeVisible()

  await page.getByRole('link', { name: 'Ir al inicio' }).click()
  await employee.setPermissions([...FRONT_DESK, 'memberships.read'])
  const menu = await navigation(page)
  await expect(menu.getByRole('link', { name: 'Membresías' })).toBeHidden()
  await page.clock.fastForward('11:00')
  await expect(menu.getByRole('link', { name: 'Membresías' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Vuelve a entrar' })).toBeHidden()
})
