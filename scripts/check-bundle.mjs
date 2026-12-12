// Fails the build when the JavaScript a first visit downloads exceeds the budget (research R-814):
// the entry scripts and module preloads that dist/index.html names, gzipped. Lazy screens are not counted.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const BUDGET = 200 * 1024
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const files = [...html.matchAll(/<(?:script[^>]+src|link[^>]+rel="modulepreload"[^>]+href)="\/([^"]+\.js)"/g)].map((m) => m[1])
if (files.length === 0) throw new Error('check-bundle: no entry script found in dist/index.html')

let total = 0
for (const file of files) {
  const size = gzipSync(readFileSync(join(dist, file))).length
  total += size
  console.log(`  ${file}  ${(size / 1024).toFixed(1)} KB gzip`)
}
const verdict = `initial JS ${(total / 1024).toFixed(1)} KB gzip, budget ${BUDGET / 1024} KB`
if (total > BUDGET) {
  console.error(`check-bundle: ${verdict}`)
  process.exit(1)
}
console.log(`check-bundle: ${verdict}`)
