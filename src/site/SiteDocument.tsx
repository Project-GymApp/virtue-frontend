import { Logo } from '@/components/brand/Logo'
import type { SitePath } from './pages'

/** One of the site's pages, by its address. */
export function SiteDocument({ path }: { path: SitePath }) {
  return (
    <main data-page={path} className="p-8">
      <h1>
        <Logo />
      </h1>
    </main>
  )
}
