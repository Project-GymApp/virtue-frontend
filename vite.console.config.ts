import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type ProxyOptions } from 'vite'
import { contentSecurityPolicy, FRAMING } from './vite/policy.ts'

/** The only operator ports reached from a browser, and only through this origin (015 R-1110). */
const OPERATOR_PORTS: Record<string, number> = { auth: 9083, organization: 9081, subscription: 9089 }

const proxy = Object.fromEntries(
  Object.entries(OPERATOR_PORTS).map(([service, port]): [string, ProxyOptions] => [
    `/${service}/operator/v1/`,
    {
      target: `http://localhost:${port}`,
      rewrite: (path) => path.slice(service.length + 1),
      xfwd: true,
      // The server's own credential never enters from a browser.
      configure: (edge) => void edge.on('proxyReq', (request) => request.removeHeader('X-Operator-Credential')),
    },
  ]),
)
const headers = { ...FRAMING, 'X-Robots-Tag': 'noindex' }

export default defineConfig({
  root: fileURLToPath(new URL('./console', import.meta.url)),
  // Its own: the client's server runs beside this one and would throw these away.
  cacheDir: fileURLToPath(new URL('./node_modules/.vite-console', import.meta.url)),
  publicDir: false,
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { outDir: '../dist-console', emptyOutDir: true },
  server: { proxy, headers, fs: { allow: [fileURLToPath(new URL('.', import.meta.url))] } },
  preview: { proxy, headers },
})
