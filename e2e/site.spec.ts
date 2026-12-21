import { expect, test } from '@playwright/test'
import { activate, clientSignIn, enrolledClient } from './client.ts'
import { CONSOLE_BUILT, SITE } from './site.ts'
import { GYM, OWNER_EMAIL, signIn } from './platform.ts'

// The public site as published (015 US1): the built client, where its pages are HTML of their own.
declare const window: { localStorage: object; sessionStorage: object; innerWidth: number }
declare const document: { documentElement: { scrollWidth: number }; cookie: string }

test.use({ baseURL: SITE })

test('what Virtue does, its plans, that nothing is charged, and the two ways in', async ({ page }) => {
  const { hostname } = new URL(SITE)
  const elsewhere: string[] = []
  const errors: string[] = []
  page.on('request', (request) => new URL(request.url()).hostname !== hostname && !request.url().startsWith('data:') && elsewhere.push(request.url()))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('El sistema para llevar tu gimnasio')
  await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible()
  await expect(page.getByText('Por ahora no se cobra').first()).toBeVisible()
  await expect(page.getByRole('link', { name: /^Registrar mi gimnasio con/ }).first()).toBeVisible()
  await expect(page.getByText('Contacto')).toBeVisible()
  for (const image of await page.getByRole('main').getByRole('img').all()) await expect(image).toHaveAttribute('alt', /\S/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

  await expect(page.getByRole('link', { name: 'Entrar a mi gimnasio' }).first()).toHaveAttribute('href', '/entrar')
  await page.getByRole('link', { name: /^Registrar mi gimnasio con/ }).first().click()
  await expect(page).toHaveURL(/\/registro\?plan=.+&periodo=MONTHLY$/)
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(1)

  // FR-007: a visit leaves nothing behind and calls nobody else.
  const kept = await page.evaluate(() => [Object.keys(window.localStorage), Object.keys(window.sessionStorage), document.cookie])
  expect(kept).toEqual([[], [], ''])
  expect(elsewhere).toEqual([])
  expect(errors).toEqual([])
})

test('the text and the tags are in the HTML, and only the site is offered to search engines', async ({ request }) => {
  const pages = { '/': 'Lo que haces con Virtue', '/registro': 'Registra tu gimnasio', '/terminos': 'Términos del servicio', '/datos-personales': 'datos personales' }
  const titles = new Set<string>()
  for (const [path, text] of Object.entries(pages)) {
    const html = await (await request.get(path)).text()
    expect(html.split('<div id="root">')[1], path).toContain(text)
    expect(html).toMatch(/<meta name="description" content="[^"]{30,}"/)
    expect(html).toMatch(/<meta property="og:image" content="https?:\/\/[^"]+\/site\/compartir\.jpg"/)
    expect(html).not.toContain('noindex')
    titles.add(/<title>([^<]+)</.exec(html)?.[1] ?? '')
  }
  expect(titles.size).toBe(4)
  expect((await request.get('/site/compartir.jpg')).headers()['content-type']).toBe('image/jpeg')
  expect(await (await request.get('/robots.txt')).text()).toContain('/sitemap.xml')
  expect((await (await request.get('/sitemap.xml')).text()).match(/<loc>/g)).toHaveLength(4)
  for (const address of ['/entrar', '/g/x', '/inicio', '/signup/confirm', `${CONSOLE_BUILT}/`, `${CONSOLE_BUILT}/entrar`]) {
    expect(await (await request.get(address, { headers: { accept: 'text/html' } })).text(), address).toContain('noindex')
  }
})

test('without the service of the plans, only the plans fail, and can be asked for again', async ({ page }) => {
  await page.route('**/signup-options', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByText('No pudimos leer los planes', { exact: false })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Lo que haces con Virtue' })).toBeVisible()
  await page.unroute('**/signup-options')
  await page.getByRole('button', { name: 'Intentar de nuevo' }).click()
  await expect(page.getByRole('link', { name: /^Registrar mi gimnasio con/ }).first()).toBeVisible()
})

test('whoever has a session goes to their own area', async ({ page, browser, request }) => {
  test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
  await signIn(page)
  await expect(page).toHaveURL('/inicio')
  await page.goto('/')
  await expect(page).toHaveURL('/inicio')

  const client = await enrolledClient(request)
  const theirs = await (await browser.newContext({ baseURL: SITE })).newPage()
  await activate(theirs, String(client.email))
  await clientSignIn(theirs, String(client.email))
  await theirs.goto('/')
  await expect(theirs).toHaveURL('/mi')
  await theirs.context().close()
})

test('every address that existed leads where it did', async ({ page }) => {
  await page.goto('/entrar')
  await expect(page.getByLabel(/[Cc]ódigo/)).toBeVisible()
  await page.goto(`/g/${GYM}`)
  await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible()
  await page.goto('/clientes')
  await expect(page).toHaveURL(/\/entrar|\/g\//)
})
