import { expect, test, type Browser } from '@playwright/test'
import { CONSOLE, SECRET, consoleLink, createOperator, enterConsole, fillEntrance, freshCode, setUpAccess, someSource, type TestOperator } from './operators.ts'
import { mailsTo, navigation, refusalText } from './platform.ts'
import { codeAt } from './totp.ts'

// 015 quickstart §1 and §8.2–§8.3: the console's door, against the running platform.

test.describe.configure({ mode: 'serial' })
test.use({ baseURL: CONSOLE, extraHTTPHeaders: someSource() })
test.slow() // codes serve once and change every 30 seconds

let operator: TestOperator

const anotherWindow = async (browser: Browser) => (await browser.newContext({ baseURL: CONSOLE, extraHTTPHeaders: someSource() })).newPage()

const signOut = async (page: Parameters<typeof navigation>[0]) => {
  await navigation(page)
  await page.getByRole('button', { name: 'Cerrar sesión' }).locator('visible=true').click()
  await expect(page).toHaveURL('/entrar')
}

test('1–2. the first operator sets up their access from the emailed link, once', async ({ page }) => {
  const created = createOperator()
  expect(created.output).not.toMatch(/https?:|[?&]c=/)
  const link = await consoleLink(created.email, '/acceso')
  expect(link).toMatch(new RegExp(`^${CONSOLE}/acceso\\?c=`))

  await page.goto(link)
  await expect(page).toHaveURL('/acceso') // the link left the address
  await expect(page.getByRole('img', { name: /Código QR/ })).toBeVisible()
  const key = (await page.locator('code').innerText()).replace(/\s/g, '')
  await page.getByLabel(/Crea tu contraseña/).fill(SECRET)
  await page.getByLabel('Código de tu teléfono').fill(codeAt(key, 1)) // a code of 1970
  await page.getByRole('button', { name: 'Guardar y entrar' }).click()
  await expect(page.getByText(/Ese código no es el que corresponde/)).toBeVisible()
  await expect(page.locator('code')).toHaveText(/[A-Z2-7]{4}/)

  operator = await setUpAccess(page, created)
  await expect(await navigation(page)).toContainText('Gimnasios')

  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible()
})

test('3. entering takes the three, and a code serves once', async ({ page, browser }) => {
  await page.goto('/planes')
  await expect(page).toHaveURL('/entrar?volver=%2Fplanes')
  const code = await freshCode(operator)
  await fillEntrance(page, operator, code)
  await expect(page).toHaveURL('/planes')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Planes' })).toBeVisible()

  const other = await anotherWindow(browser)
  await other.goto('/entrar')
  await fillEntrance(other, operator, code)
  await refusalText(other)
  await other.context().close()
  await signOut(page)
  await page.goBack()
  await expect(page).toHaveURL(/\/entrar/)
})

test('the session ending keeps what was being written', async ({ page }) => {
  await page.clock.install()
  await enterConsole(page, operator)
  await (await navigation(page)).getByRole('link', { name: 'Inicio' }).click()
  await page.goto('/cuenta')
  const next = 'otra frase larga de operador'
  await page.getByLabel('Contraseña actual').fill(operator.password)
  await page.getByLabel('Contraseña nueva').fill(next)
  await page.evaluate(async () => {
    const sessionToken = sessionStorage.getItem('virtue.console.session')
    await fetch('/auth/operator/v1/session/end', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionToken }) })
  })
  await page.clock.fastForward('01:00') // past one access token
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click()

  const dialog = page.getByRole('dialog', { name: 'Vuelve a entrar' })
  await expect(dialog.getByLabel('Correo')).toHaveValue(operator.email)
  await dialog.getByLabel('Contraseña', { exact: true }).fill(operator.password)
  await dialog.getByLabel('Código de tu teléfono').fill(await freshCode(operator))
  await dialog.getByRole('button', { name: 'Entrar' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Contraseña cambiada.')).toBeVisible() // the waiting call went on by itself
  operator.password = next
})

test('5. a recovered password still needs the code, and the change is notified', async ({ page }) => {
  const notices = mailsTo(operator.email).length
  await page.goto('/entrar')
  await page.getByRole('link', { name: '¿La olvidaste?' }).click()
  await expect(page).toHaveURL('/recuperar')
  await page.getByLabel('Correo').fill(operator.email)
  await page.getByRole('button', { name: 'Enviar enlace' }).click()
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()

  await page.goto(await consoleLink(operator.email, '/recuperar/nueva'))
  await expect(page).toHaveURL('/recuperar/nueva')
  await page.getByLabel('Contraseña nueva').fill(SECRET)
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('heading', { name: 'Contraseña cambiada' })).toBeVisible()
  await expect.poll(() => mailsTo(operator.email).length, { timeout: 30_000 }).toBe(notices + 2)

  operator.password = SECRET
  await page.getByRole('link', { name: 'Entrar' }).click()
  await expect(page).toHaveURL('/entrar')
  await page.getByLabel('Correo').fill(operator.email)
  await page.getByLabel('Contraseña', { exact: true }).fill(SECRET)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL('/entrar') // nothing without the code
  await enterConsole(page, operator)
})

test('4. every refusal reads the same, and five of them lock the right details out', async ({ page }) => {
  await page.goto('/entrar')
  const attempt = async (email: string, password: string, code: string) => {
    await fillEntrance(page, { email, password }, code)
    return refusalText(page)
  }
  const good = await freshCode(operator)
  const wrongPassword = await attempt(operator.email, 'no es la contraseña', good)
  const wrongCode = await attempt(operator.email, SECRET, codeAt(operator.key, 1))
  const unknownEmail = await attempt('nadie@example.test', SECRET, good)
  expect(new Set([wrongPassword, wrongCode, unknownEmail]).size).toBe(1)
  for (let i = 0; i < 3; i++) await attempt(operator.email, 'no es la contraseña', good)
  expect(await attempt(operator.email, SECRET, await freshCode(operator))).toBe(wrongPassword)
})

test('§8. neither the console nor a gym page opens a way around the door', async ({ request }) => {
  const credential = { 'X-Operator-Credential': 'local_dev_operator_credential_0123456789' }
  for (const path of ['/auth/operator/v1/me', '/subscription/operator/v1/plans', '/organization/operator/v1/tenants/search']) {
    const response = await request.fetch(CONSOLE + path, { method: path.endsWith('search') ? 'POST' : 'GET', headers: credential, data: path.endsWith('search') ? {} : undefined })
    expect(response.status(), path).toBe(401)
  }
  // Only the console's origin reaches an operator port: from here it is an address Auth does not have.
  const fromGyms = await request.get('http://localhost:5173/auth/operator/v1/me', { headers: credential })
  expect(fromGyms.status()).toBe(404)
})
