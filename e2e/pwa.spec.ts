import { expect, test } from '@playwright/test'
import { GYM, OWNER_EMAIL, navigation, signIn } from './platform.ts'

// The browser globals these checks read inside the page (the e2e build has no DOM types).
declare const navigator: { serviceWorker: { ready: Promise<unknown>; controller: unknown } }
declare const caches: { keys(): Promise<string[]>; open(name: string): Promise<{ keys(): Promise<{ url: string }[]> }> }

// FR-085, FR-086 and R-815 against the built client (`pnpm preview`): installable, offline says so,
// and the device keeps only the client's own files - never an answer of a service.

test('the manifest names Virtue, opens in its own window and its icons load', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ name: 'Virtue', display: 'standalone', start_url: '/inicio', lang: 'es' })
  for (const icon of manifest.icons as { src: string; sizes: string }[]) {
    const file = await request.get(icon.src)
    expect(file.headers()['content-type']).toBe('image/png')
  }
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
})

test('the worker takes over; offline, a page says there is no connection', async ({ page, context }) => {
  await page.goto(`/g/${GYM}`)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)

  await context.setOffline(true)
  await page.goto('/inicio')
  await expect(page.getByRole('heading', { name: 'No hay conexión a internet' })).toBeVisible()
  await context.setOffline(false)
  await page.getByRole('link', { name: 'Reintentar' }).click()
  await expect(page).not.toHaveURL(/offline/)
})

test('after a walk and sign-out, the device keeps no answer of any service', async ({ page }) => {
  test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')
  await page.goto(`/g/${GYM}`)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await signIn(page)
  await expect(page).toHaveURL('/inicio')
  for (const path of ['/clientes', '/pagos', '/reportes/pagos']) {
    await page.goto(path)
    await expect(page.getByRole('main')).toBeVisible()
  }
  await navigation(page)
  await page.getByRole('button', { name: /^Tu cuenta/ }).locator('visible=true').click()
  await page.getByRole('button', { name: 'Cerrar sesión' }).locator('visible=true').click()
  await expect(page).toHaveURL(`/g/${GYM}`)

  const kept = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) urls.push(new URL(request.url).pathname)
    return urls
  })
  expect(kept.length).toBeGreaterThan(0)
  expect(kept.filter((path) => /^\/[a-z]+\/api\//.test(path))).toEqual([])
})
