/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Each service on its own port; the browser only ever calls this origin (research R-801). */
const SERVICES: Record<string, number> = {
  organization: 8081,
  people: 8082,
  auth: 8083,
  catalog: 8086,
  billing: 8087,
  reporting: 8088,
  subscription: 8089,
}

// The trailing slash keeps `/catalog/` from taking the client's own `/catalogo` screens.
const proxy = Object.fromEntries(
  Object.entries(SERVICES).map(([prefix, port]) => [
    `/${prefix}/`,
    {
      target: `http://localhost:${port}`,
      rewrite: (path: string) => path.slice(prefix.length + 1),
    },
  ]),
)

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data:",
  "style-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ')

/** A <meta> policy cannot forbid framing; only a header can, so whatever serves the client sends it. */
const FRAMING = { 'Content-Security-Policy': "frame-ancestors 'none'" }

/**
 * The policy goes into the built page only: the dev server injects an inline
 * React Refresh preamble and <style> elements, which this policy blocks (R-804).
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'virtue-csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
  }
}

/** The client's own files a service worker keeps for an installed client (R-815). */
const STATIC_FILES = ['/offline.html', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png']

/**
 * `sw.js` in the built client, its version and file list taken from the build: a new build is a new
 * worker, which the browser offers as an update.
 */
function serviceWorker(): Plugin {
  return {
    name: 'virtue-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter((file) => !file.endsWith('.html')).map((file) => `/${file}`)
      const files = [...STATIC_FILES, ...built]
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12)
      const source = readFileSync(fileURLToPath(new URL('./src/sw.js', import.meta.url)), 'utf8')
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace('[] // __PRECACHE__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy(), serviceWorker()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { proxy },
  preview: { proxy, headers: FRAMING },
  // Logic only: no DOM environment (research R-812).
  test: { include: ['src/**/*.test.ts'], passWithNoTests: true },
})
