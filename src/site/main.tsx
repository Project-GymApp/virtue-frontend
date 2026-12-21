import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { SiteDocument } from './SiteDocument'
import { isSitePath } from './pages'
import '../index.css'

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root')

const path = location.pathname
const app = (
  <StrictMode>
    <SiteDocument path={isSitePath(path) ? path : '/'} />
  </StrictMode>
)

// The built pages already hold their text; the dev server's one is empty.
if (root.firstElementChild) hydrateRoot(root, app)
else createRoot(root).render(app)
