/** The site's own addresses, each written to a file of its own when it is built. Every other one is the gyms' client. */
export const SITE_PAGES = {
  '/': 'index.html',
  '/registro': 'registro.html',
  '/terminos': 'terminos.html',
  '/datos-personales': 'datos-personales.html',
} as const

export type SitePath = keyof typeof SITE_PAGES

export const isSitePath = (path: string): path is SitePath => Object.hasOwn(SITE_PAGES, path)
