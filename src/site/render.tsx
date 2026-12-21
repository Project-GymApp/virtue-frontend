import { StrictMode } from 'react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { HEAD } from './head'
import type { SitePath } from './pages'
import { SiteDocument } from './SiteDocument'

/** One page of the site as HTML, for `scripts/prerender.mjs`. `origin` is where the site is published. */
export function render(path: SitePath, origin: string): { head: string; body: string } {
  const { title, description } = HEAD[path]
  const address = new URL(path, origin).href
  const image = new URL('/site/compartir.jpg', origin).href
  const head = renderToStaticMarkup(
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={address} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Virtue" />
      <meta property="og:locale" content="es_CO" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={address} />
      <meta property="og:image" content={image} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content="Virtue, el sistema para llevar tu gimnasio" />
      <meta name="twitter:card" content="summary_large_image" />
    </>,
  )
  const body = renderToString(
    <StrictMode>
      <SiteDocument path={path} />
    </StrictMode>,
  )
  return { head, body }
}
