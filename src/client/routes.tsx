import { redirect, type MiddlewareFunction, type RouteObject } from 'react-router'
import { getSession, gymSlug, ready } from '@/session/session'
import { RouteError, ShellError } from '@/shell/errors'

// The client area (013 R-901): its own prefix, loaded only by a client session. It imports nothing
// from `src/features`, so a client's phone never downloads staff screens and the area can move to
// an application of its own later.

/** A client session only: none goes to this gym's sign-in, a staff session to the staff area. */
const requireClientSession: MiddlewareFunction = async ({ request }) => {
  if (!(await ready())) {
    const url = new URL(request.url)
    const slug = gymSlug.get()
    throw redirect(slug ? `/g/${slug}?volver=${encodeURIComponent(url.pathname + url.search)}` : '/entrar')
  }
  if (getSession().claims?.profile !== 'CLIENT') throw redirect('/inicio')
}

export const clientRoutes: RouteObject = {
  id: 'client',
  path: '/mi',
  middleware: [requireClientSession],
  lazy: () => import('./ClientShell'),
  ErrorBoundary: ShellError,
  children: [
    { index: true, lazy: () => import('./HomePage'), ErrorBoundary: RouteError },
    { path: 'horario', lazy: () => import('./TimetablePage'), ErrorBoundary: RouteError },
    { path: 'reservas', lazy: () => import('./BookingsPage'), ErrorBoundary: RouteError },
    { path: 'historial', lazy: () => import('./HistoryPage'), ErrorBoundary: RouteError },
    { path: 'perfil', lazy: () => import('./ProfilePage'), ErrorBoundary: RouteError },
  ],
}
