// Writes the site's pages into the build as HTML with their text and tags (015 R-1111): a shared link's
// preview and a search engine read them without running anything. Run by `pnpm build`, after Vite.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer, loadEnv } from 'vite'
import { SITE_PAGES } from '../src/site/pages.ts'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const configured = loadEnv('production', fileURLToPath(new URL('..', import.meta.url))).VITE_SITE_ORIGIN
const origin = configured ?? 'http://localhost:4173'
if (!configured) console.warn(`prerender: VITE_SITE_ORIGIN is not set, so the pages say they live at ${origin}: not a build to publish`)

const template = readFileSync(`${dist}index.html`, 'utf8')
const fill = (html, mark, content) => {
  if (html.split(mark).length !== 2) throw new Error(`prerender: index.html must hold ${mark} once`)
  return html.replace(mark, () => content)
}

// A cache of its own: sharing it breaks a `pnpm dev` that is running.
const vite = await createServer({ cacheDir: 'node_modules/.vite-prerender', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
try {
  const { render } = await vite.ssrLoadModule('/src/site/render.tsx')
  for (const [path, file] of Object.entries(SITE_PAGES)) {
    const { head, body } = render(path, origin)
    // The content policy refuses a style written in the HTML.
    if (/\sstyle="/.test(body)) throw new Error(`prerender: ${path} has a style attribute, which the content policy blocks`)
    writeFileSync(`${dist}${file}`, fill(fill(template, '<title>Virtue</title>', head), '<div id="root"></div>', `<div id="root">${body}</div>`))
  }
} finally {
  await vite.close()
}

const addresses = Object.keys(SITE_PAGES).map((path) => `<url><loc>${new URL(path, origin).href}</loc></url>`)
writeFileSync(`${dist}sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${addresses.join('')}</urlset>\n`)
// Nothing is disallowed: a page a crawler may not read cannot tell it `noindex`, and the gyms' pages do.
writeFileSync(`${dist}robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${new URL('/sitemap.xml', origin).href}\n`)
console.log(`prerender: ${Object.values(SITE_PAGES).join(', ')}, sitemap.xml and robots.txt for ${origin}`)
