/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type Rolldown } from 'vite'
import { contentSecurityPolicy, FRAMING } from './vite/policy.ts'
import { pages } from './vite/pages.ts'

/** Each service on its own port; the browser only ever calls this origin. */
const SERVICES: Record<string, number> = {
  organization: 8081,
  people: 8082,
  auth: 8083,
  catalog: 8086,
  billing: 8087,
  reporting: 8088,
  subscription: 8089,
  scheduling: 8090,
}

// The trailing slash keeps `/catalog/` from taking the client's own `/catalogo` screens.
const proxy = Object.fromEntries(
  Object.entries(SERVICES).map(([prefix, port]) => [
    `/${prefix}/`,
    {
      target: `http://localhost:${port}`,
      // The service counts by the visitor's address, not by this server's.
      xfwd: true,
      rewrite: (path: string) => path.slice(prefix.length + 1),
    },
  ]),
)

/** The client's own files a service worker keeps for an installed client. */
const STATIC_FILES = ['/offline.html', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png']

/** Everything the build wrote but what only the site loads: the public site is not part of the installed client. */
function clientFiles(bundle: Rolldown.OutputBundle): string[] {
  const loadedBy = (page: string) => {
    const seen = new Set<string>()
    const visit = (file: string) => {
      const item = bundle[file]
      if (seen.has(file) || !item) return
      seen.add(file)
      if (item.type !== 'chunk') return
      const { importedCss, importedAssets } = item.viteMetadata ?? {}
      for (const next of [...item.imports, ...item.dynamicImports, ...(importedCss ?? []), ...(importedAssets ?? [])]) visit(next)
    }
    for (const item of Object.values(bundle)) if (item.type === 'chunk' && item.facadeModuleId?.endsWith(page)) visit(item.fileName)
    if (seen.size === 0) throw new Error(`no entry of the build is ${page}`)
    return seen
  }
  const client = loadedBy('/app.html')
  const site = loadedBy('/index.html')
  return Object.keys(bundle).filter((file) => !file.endsWith('.html') && (client.has(file) || !site.has(file)))
}

/**
 * `sw.js` in the built client, its version and file list taken from the build: a new build is a new
 * worker, which the browser offers as an update.
 */
function serviceWorker(): Plugin {
  return {
    name: 'virtue-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const built = clientFiles(bundle).map((file) => `/${file}`)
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
  plugins: [react(), tailwindcss(), pages(Object.keys(SERVICES)), contentSecurityPolicy(), serviceWorker()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { rolldownOptions: { input: ['index.html', 'app.html'] } },
  server: { proxy },
  preview: { proxy, headers: FRAMING },
  // Logic only: no DOM environment.
  test: { include: ['{src,vite,console/src}/**/*.test.ts'], passWithNoTests: true },
})
