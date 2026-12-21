import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { HEAD } from './head'
import { SiteDocument } from './SiteDocument'
import { isSitePath } from './pages'
import '../index.css'

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root')

const path = isSitePath(location.pathname) ? location.pathname : '/'
document.title = HEAD[path].title
const app = (
  <StrictMode>
    <SiteDocument path={path} />
  </StrictMode>
)

// The built pages already hold their text; the dev server's one is empty.
if (root.firstElementChild) hydrateRoot(root, app)
else createRoot(root).render(app)
