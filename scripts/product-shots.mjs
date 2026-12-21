// Takes the product's pictures for the public site from the running client, with a sample gym it makes
// (015 FR-003: every picture is of something that exists). Everything in them is invented sample data.
// `node scripts/product-shots.mjs`, with the platform and `pnpm dev` running; writes public/site/.
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const CLIENT = 'http://localhost:5173'
const OUT = fileURLToPath(new URL('../public/site/', import.meta.url))
const MAIL = fileURLToPath(new URL('../../platform/.local/mail.jsonl', import.meta.url))
const PASSWORD = 'una frase larga de ejemplo'
const slug = `ejemplo-${randomUUID().slice(0, 6)}`
const owner = 'laura@example.test'
const member = 'sofia@example.test'

let token
async function call(method, path, body, headers = {}) {
  const response = await fetch(CLIENT + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body && JSON.stringify(body),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`)
  return text ? JSON.parse(text) : undefined
}

/** Asks until there is an answer: emails and set-ups take a few seconds. */
async function until(what, ask) {
  for (let i = 0; i < 60; i++) {
    const answer = await ask()
    if (answer) return answer
    await new Promise((done) => setTimeout(done, 500))
  }
  throw new Error(`no ${what} after 30 s`)
}

const linkFor = (to, page) =>
  until(`${page} link for ${to}`, () => {
    const link = new RegExp(`${page}[^\\s"'<>]*[?&](?:amp;)?c=([^\\s"'<>&]+)`)
    const mails = readFileSync(MAIL, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
    const mail = mails.findLast((m) => [m.to].flat().includes(to) && link.test(`${m.html} ${m.text}`))
    return mail && link.exec(`${mail.html} ${mail.text}`)?.[1]
  })

async function choosePassword(email) {
  await call('POST', '/auth/api/v1/auth/secret', { tenantSlug: slug, capability: await linkFor(email, `g/${slug}/set-password`), email, secret: PASSWORD })
}

async function makeGym() {
  const { plans, terms, privacy } = await call('GET', '/subscription/public/v1/signup-options')
  await call('POST', '/subscription/public/v1/signups', {
    gymName: 'Gimnasio Laureles',
    slug,
    currency: 'COP',
    timezone: 'America/Bogota',
    owner: { firstName: 'Laura', lastName: 'Mejía', email: owner, documentType: 'CC', documentNumber: '1010101010' },
    planId: plans[0].id,
    period: 'MONTHLY',
    termsVersion: terms.version,
    privacyVersion: privacy.version,
  })
  const confirmation = await linkFor(owner, `signup/confirm\\?gym=${slug}`)
  await until('gym', async () => (await call('POST', '/subscription/public/v1/signups/confirm', { token: confirmation })).status === 'DONE')
  await choosePassword(owner)
  token = (await call('POST', '/auth/api/v1/auth/sign-in', { tenantSlug: slug, email: owner, password: PASSWORD })).accessToken

  const { branchId } = await call('POST', '/organization/api/v1/branches', { name: 'Sede Laureles', city: 'Medellín' })
  const { activityId } = await call('POST', '/scheduling/api/v1/activities', { name: 'Yoga', kind: 'INCLUDED' })
  const spinning = await call('POST', '/scheduling/api/v1/activities', { name: 'Spinning', kind: 'FREE' })
  const plan = (name, durationValue, durationUnit, basePrice) =>
    call('POST', '/catalog/api/v1/plans', { name, durationValue, durationUnit, basePrice, branchIds: [branchId], includedActivityIds: [activityId] })
  const [monthly, weekly] = [await plan('Mensual', 1, 'MONTH', 90000), await plan('Semana', 5, 'DAY', 30000)]
  const { paymentMethodId } = await call('POST', '/billing/api/v1/payment-methods', { name: 'Efectivo' })

  const { staffId } = (await call('GET', '/people/api/v1/staff')).items.find((s) => s.firstName === 'Laura')
  const days = { [activityId]: [1, 3, 5], [spinning.activityId]: [2, 4, 6] }
  const firstDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
  for (const [id, weekdays] of Object.entries(days)) {
    const series = { activityId: id, branchId, rule: { kind: 'WEEKLY', interval: 1, weekdays }, firstDate, startTime: '18:00', endTime: '19:00', leaderStaffId: staffId, capacity: 20 }
    await call('POST', '/scheduling/api/v1/series', series)
  }

  const people = ['Sofía Restrepo', 'Julián Ospina', 'Marta Cano', 'Andrés Vélez', 'Camila Ríos', 'Pedro Zapata', 'Valentina Gil', 'Tomás Arango', 'Daniela Mesa']
  for (const [i, name] of people.entries()) {
    const [firstName, lastName] = name.split(' ')
    const { clientId } = await call('POST', '/people/api/v1/clients', {
      documentType: 'CC',
      documentNumber: `10203040${i}0`,
      firstName,
      lastName,
      ...(i === 0 ? { email: member } : {}),
      mainBranchId: branchId,
    })
    const quote = await call('POST', '/billing/api/v1/quotes', { kind: 'ENROLLMENT', clientId, branchId, planId: (i % 3 === 2 ? weekly : monthly).planId })
    await call('POST', '/billing/api/v1/enrollments', { quoteId: quote.quoteId, paymentMethodId, amount: quote.total }, { 'Idempotency-Key': randomUUID() })
    if (i === 0) await choosePassword(member)
  }
}

async function signIn(page, email) {
  await page.goto(`${CLIENT}/g/${slug}`)
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByRole('main').getByRole('heading', { level: 1 }).waitFor()
}

/** The picture at `width` pixels, as the browser itself writes it. */
const resized = (page, png, width, type) =>
  page.evaluate(
    async ([data, w, mime]) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = Math.round((image.height * w) / image.width)
      const context = canvas.getContext('2d')
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL(mime, 0.86).split(',')[1]
    },
    [png.toString('base64'), width, type],
  )

await makeGym()
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const tools = await browser.newPage()
const save = async (png, width, name, type) => writeFileSync(`${OUT}${name}`, Buffer.from(await resized(tools, png, width, type), 'base64'))

async function shoot(email, options, name, widths) {
  const page = await browser.newPage({ locale: 'es-CO', timezoneId: 'America/Bogota', reducedMotion: 'reduce', ...options })
  await signIn(page, email)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  if (await page.getByText('no disponible ahora').count()) throw new Error(`${email}: a part is unavailable; is every service running?`)
  const png = await page.screenshot()
  for (const width of widths) await save(png, width, `${name}-${width}.webp`, 'image/webp')
  await page.close()
  return png
}

const team = await shoot(owner, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }, 'equipo', [640, 1280])
await shoot(member, { viewport: { width: 360, height: 700 }, deviceScaleFactor: 2, isMobile: true }, 'cliente', [320, 640])

// What a shared link shows: the name, a sentence and the same picture.
const card = await browser.newPage({ viewport: { width: 1200, height: 630 } })
// The client's own page, for its typeface.
await card.goto(`${CLIENT}/entrar`)
await card.evaluate((html) => void (document.body.innerHTML = html), `<div style="position:fixed;inset:0;overflow:hidden;background:#1e5b4b;color:#fff;font:600 64px/1.1 'Schibsted Grotesk Variable'">
  <div style="position:absolute;left:64px;top:64px;font-size:44px;font-weight:700;letter-spacing:-.04em">virtue</div>
  <div style="position:absolute;left:64px;top:190px;width:430px;letter-spacing:-.03em">El sistema para llevar tu gimnasio</div>
  <img style="position:absolute;left:560px;top:120px;width:900px;border-radius:16px;border:1px solid #2f6f5d" src="data:image/png;base64,${team.toString('base64')}">
</div>`)
await card.waitForLoadState('networkidle')
await save(await card.screenshot(), 1200, 'compartir.jpg', 'image/jpeg')
await browser.close()
console.log(`product-shots: written to public/site/ from ${slug}`)
