import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { CONSOLE, consoleLink, createOperator, fillEntrance, freshCode, setUpAccess, someSource } from './operators.ts'

// 015 quickstart §7.1–§7.4: operators look after who is one. Two shutting each other out at the same time
// is Auth's operators.spec.ts, 50 times.

test.use({ baseURL: CONSOLE, extraHTTPHeaders: someSource() })

/** Goes on using an open console, without reloading it, until it asks to enter again. */
async function outWithinAMinute(page: Page) {
  const began = Date.now()
  const nav = page.getByRole('navigation', { name: 'Principal' })
  const again = page.getByLabel('Código de tu teléfono')
  for (let i = 0; !(await again.isVisible()); i++) {
    expect(Date.now() - began).toBeLessThan(60_000)
    const menu = page.getByRole('button', { name: 'Abrir menú' })
    if (await menu.isVisible()) await menu.click()
    await nav.locator('visible=true').getByRole('link', { name: ['Planes', 'Gimnasios'][i % 2] }).click({ timeout: 5_000 }).catch(() => undefined)
    await page.waitForTimeout(1_500)
  }
}

test('an operator is invited, restarted and deactivated by another, and out within a minute', async ({ page, browser }) => {
  test.setTimeout(300_000)
  const julian = await setUpAccess(page, createOperator())
  const tag = randomUUID().slice(0, 8)
  const person = { name: `Sofía ${tag}`, email: `sofia-${tag}@example.test` }
  const dialog = page.getByRole('dialog')
  const invite = async () => {
    await page.goto('/operadores')
    await page.getByRole('button', { name: 'Invitar' }).click()
    await dialog.getByLabel('Nombre').fill(person.name)
    await dialog.getByLabel('Correo').fill(person.email)
    await dialog.getByRole('button', { name: 'Enviar invitación' }).click()
  }
  await invite()
  await expect(page.getByText(`Le enviamos un enlace a ${person.email}`)).toBeVisible()
  await invite()
  await expect(dialog.getByLabel('Correo')).toHaveAccessibleDescription(/Ya hay un operador con ese correo/)
  await dialog.getByRole('button', { name: 'Cancelar' }).click()

  const hers = await browser.newPage({ baseURL: CONSOLE, extraHTTPHeaders: someSource() })
  const sofia = await setUpAccess(hers, person)

  // Her access starts over while she has the console open.
  await page.getByRole('link', { name: person.name }).locator('visible=true').click()
  await expect(page.getByRole('heading', { name: person.name, level: 1 })).toBeVisible()
  await expect(page.getByText('Activo', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Reiniciar acceso' }).click()
  await dialog.getByRole('button', { name: 'Reiniciar acceso' }).click()
  await expect(page.getByText('Le enviamos un enlace nuevo a su correo')).toBeVisible()
  await expect(page.getByText('Invitación enviada')).toBeVisible()
  await outWithinAMinute(hers)
  await hers.goto('/entrar')
  await fillEntrance(hers, sofia, await freshCode(sofia))
  await expect(hers.getByRole('alert')).toBeVisible()
  await consoleLink(person.email, '/acceso', 2)
  const back = await setUpAccess(hers, person, 2)
  expect(back.key).not.toBe(sofia.key)

  // Something of hers, to see her name stay on it.
  await hers.goto('/operadores')
  await hers.getByRole('button', { name: 'Invitar' }).click()
  await hers.getByRole('dialog').getByLabel('Nombre').fill(`Laura ${tag}`)
  await hers.getByRole('dialog').getByLabel('Correo').fill(`laura-${tag}@example.test`)
  await hers.getByRole('dialog').getByRole('button', { name: 'Enviar invitación' }).click()
  await expect(hers.getByText('Le enviamos un enlace a')).toBeVisible()

  await page.getByRole('button', { name: 'Desactivar' }).click()
  await dialog.getByRole('button', { name: 'Desactivar' }).click()
  await expect(page.getByText('Acceso desactivado. Ya no puede entrar.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Volver a invitar' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Historia' })).toContainText(julian.name)
  await outWithinAMinute(hers)

  await page.goto('/operadores')
  await page.getByRole('link', { name: `Laura ${tag}` }).locator('visible=true').click()
  await expect(page.getByRole('region', { name: 'Datos' })).toContainText(person.name)
  await page.getByRole('button', { name: 'Desactivar' }).click()
  await dialog.getByRole('button', { name: 'Desactivar' }).click()
  await expect(page.getByText('Acceso desactivado. Ya no puede entrar.')).toBeVisible()

  // Never oneself.
  await page.goto('/operadores')
  await page.getByRole('main').getByRole('link', { name: julian.name }).locator('visible=true').click()
  await expect(page.getByText('Solo otro operador puede reiniciarlo')).toBeVisible()
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
})
