import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const fail = (message) => {
  console.error(`check-bundle: ${message}`)
  process.exit(1)
}

function firstLoad(dist, page) {
  const html = readFileSync(join(dist, page), 'utf8')
  const files = new Set([...html.matchAll(/<(?:script[^>]+src|link[^>]+rel="modulepreload"[^>]+href)="\/([^"]+\.js)"/g)].map((m) => m[1]))
  if (files.size === 0) fail(`no entry script found in ${page}`)
  for (const file of files) {
    for (const [, name] of readFileSync(join(dist, file), 'utf8').matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)) files.add(`assets/${name}`)
  }
  return [...files]
}

function budget(dist, page, limitKb) {
  const files = firstLoad(dist, page)
  const kb = files.reduce((sum, file) => sum + gzipSync(readFileSync(join(dist, file))).length, 0) / 1024
  const verdict = `${page} loads ${kb.toFixed(1)} KB gzip of JS, budget ${limitKb} KB`
  if (kb > limitKb) fail(verdict)
  console.log(`check-bundle: ${verdict}`)
  return files
}

const folder = (name) => fileURLToPath(new URL(`../${name}/`, import.meta.url))

if (process.argv[2] === 'console') {
  budget(folder('dist-console'), 'index.html', 200)
} else {
  const dist = folder('dist')
  const client = budget(dist, 'app.html', 200)
  const open = [...budget(dist, 'index.html', 120), ...budget(dist, 'gym.html', 120)]

  const texts = readdirSync(dist, { recursive: true }).filter((file) => /\.(js|html|css)$/.test(file))
  const leaking = texts.filter((file) => readFileSync(join(dist, file), 'utf8').includes('operator/v1'))
  if (leaking.length > 0) fail(`operator addresses in the gyms' build: ${leaking.join(', ')}`)

  const holding = (files) => files.filter((file) => readFileSync(join(dist, file), 'utf8').includes('/refresh`'))
  if (holding(client).length === 0) fail('the mark of the client is not in its own files: this check sees nothing')
  if (holding(open).length > 0) fail(`the client's session in the files of a page without one: ${holding(open).join(', ')}`)
}
