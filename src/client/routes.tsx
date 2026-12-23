import { redirect, type MiddlewareFunction, type RouteObject } from 'react-router'
import { getSession, gymSlug, ready } from '@/session/session'
import { RouteError, ShellError } from '@/shell/errors'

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
    { path: 'inscribirme', lazy: () => import('./EnrollPage'), ErrorBoundary: RouteError },
    { path: 'perfil', lazy: () => import('./ProfilePage'), ErrorBoundary: RouteError },
  ],
}
