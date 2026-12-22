import type { RouteObject } from 'react-router'
import { Loader } from '@/components/page'
import { requireSession } from './access/entrance'
import { ConsoleShell } from './shell/ConsoleShell'
import { BareError, RouteError } from './shell/errors'
import { PendingPage } from './shell/PendingPage'

interface Screen {
  path: string
  title: string
  lazy?: RouteObject['lazy']
}

const screens: Screen[] = [
  { path: '/', title: 'Inicio' },
  { path: '/gimnasios', title: 'Gimnasios', lazy: () => import('./gyms/GymsPage') },
  { path: '/gimnasios/:tenantId', title: 'Gimnasio', lazy: () => import('./gyms/GymPage') },
  { path: '/planes', title: 'Planes', lazy: () => import('./plans/PlansPage') },
  { path: '/planes/nuevo', title: 'Nuevo plan', lazy: () => import('./plans/PlanPage') },
  { path: '/planes/:planId', title: 'Plan', lazy: () => import('./plans/PlanPage') },
  { path: '/registros', title: 'Registros' },
  { path: '/operadores', title: 'Operadores' },
  { path: '/cuenta', title: 'Tu cuenta', lazy: () => import('./account/AccountPage') },
]

const loading = (
  <div className="grid min-h-dvh place-items-center text-muted-ink">
    <Loader label="Cargando" size={48} />
  </div>
)

export const routes: RouteObject[] = [
  {
    ErrorBoundary: BareError,
    hydrateFallbackElement: loading,
    children: [
      { path: '/entrar', lazy: () => import('./access/EntrancePage') },
      { path: '/acceso', lazy: () => import('./access/SetUpPage') },
      { path: '/recuperar', lazy: () => import('./access/RecoverPage') },
      { path: '/recuperar/nueva', lazy: () => import('./access/NewPasswordPage') },
      {
        loader: requireSession,
        Component: ConsoleShell,
        children: screens.map(({ path, title, lazy }) => ({
          path,
          handle: { title },
          ErrorBoundary: RouteError,
          ...(lazy ? { lazy } : { Component: PendingPage }),
        })),
      },
    ],
  },
]
