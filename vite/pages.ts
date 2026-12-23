import type { IncomingMessage } from 'node:http'
import type { Connect, Plugin } from 'vite'
import { SITE_PAGES, isSitePath } from '../src/site/pages.ts'

export function pageFor(path: string, services: string[], built: boolean): string | undefined {
  if (isSitePath(path)) return `/${built ? SITE_PAGES[path] : 'index.html'}`
  if (path.startsWith('/gimnasio/')) return '/gym.html'
  if (path.startsWith('/@') || /\.[^/]+$/.test(path) || services.some((service) => path.startsWith(`/${service}/`))) return undefined
  return '/app.html'
}

export function pages(services: string[]): Plugin {
  const middleware =
    (built: boolean): Connect.NextHandleFunction =>
    (request: IncomingMessage, _response, next) => {
      if (request.method === 'GET' && request.headers.accept?.includes('text/html')) {
        const [path, query] = (request.url ?? '/').split(/\?(.*)/s)
        const page = pageFor(path, services, built)
        if (page) request.url = query ? `${page}?${query}` : page
      }
      next()
    }
  return {
    name: 'virtue-pages',
    configureServer: (server) => void server.middlewares.use(middleware(false)),
    configurePreviewServer: (server) => void server.middlewares.use(middleware(true)),
  }
}
