import type { SitePath } from './pages'
import { PrivacyPage } from './PrivacyPage'
import { SignupPage } from './SignupPage'
import { SitePage } from './SitePage'
import { TermsPage } from './TermsPage'

const PAGES = { '/': SitePage, '/registro': SignupPage, '/terminos': TermsPage, '/datos-personales': PrivacyPage }

/** One of the site's pages, by its address. */
export function SiteDocument({ path }: { path: SitePath }) {
  const Page = PAGES[path]
  return <Page />
}
