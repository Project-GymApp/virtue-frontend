import type { Icon } from '@phosphor-icons/react'
import {
  CalendarDotsIcon,
  ChartBarIcon,
  CurrencyCircleDollarIcon,
  DownloadSimpleIcon,
  HouseIcon,
  IdentificationCardIcon,
  MapPinIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  TagIcon,
  UserCircleIcon,
  UsersIcon,
} from '@phosphor-icons/react'
import { matchPath, redirect, type MiddlewareFunction, type RouteObject } from 'react-router'
import { clientRoutes } from '@/client/routes'
import { Refusal } from '@/lib/problem'
import { can, type Needs } from '@/session/can'
import { getSession, gymSlug, ready } from '@/session/session'
import { AppShell, FirstLoad } from '@/shell/AppShell'
import { Pending, PageNotFound, RouteError, ShellError } from '@/shell/errors'
import { gymContextIsStale, shellLoader } from '@/shell/gymContext'

// The route table. Navigation, actions and direct addresses
// all read it: one place to check what a session may reach.

export interface Screen {
  path: string
  title: string
  needs?: Needs
  /** The screen's module; screens of later stories show `Pending` until theirs exists. */
  lazy?: RouteObject['lazy']
}

const REPORT_PERMS = ['payments.read', 'memberships.read', 'clients.read', 'branches.read']

export const screens: Screen[] = [
  { path: '/inicio', title: 'Inicio', lazy: () => import('@/features/dashboard/DashboardPage') },
  { path: '/clientes', title: 'Clientes', needs: { all: ['clients.read'] }, lazy: () => import('@/features/clients/ClientsPage') },
  { path: '/clientes/nuevo', title: 'Registrar cliente', needs: { all: ['clients.create', 'user_fields.read'] }, lazy: () => import('@/features/clients/NewClientPage') },
  { path: '/clientes/:clientId', title: 'Cliente', needs: { all: ['clients.read'] }, lazy: () => import('@/features/clients/ClientPage') },
  { path: '/clientes/:clientId/editar', title: 'Editar cliente', needs: { all: ['clients.update', 'user_fields.read'] }, lazy: () => import('@/features/clients/EditClientPage') },
  {
    path: '/clientes/:clientId/inscribir',
    title: 'Inscribir',
    needs: { all: ['sales.write', 'branches.read', 'clients.read'] },
    lazy: () => import('@/features/sales/EnrollPage'),
  },
  { path: '/clientes/:clientId/renovar', title: 'Renovar', needs: { all: ['sales.write', 'branches.read', 'clients.read'] }, lazy: () => import('@/features/sales/RenewPage') },
  { path: '/clientes/:clientId/cobrar', title: 'Cobrar', needs: { all: ['sales.write', 'payments.read'] }, lazy: () => import('@/features/sales/SettlePage') },
  { path: '/membresias', title: 'Membresías', needs: { all: ['memberships.read'] }, lazy: () => import('@/features/memberships/MembershipsPage') },
  { path: '/membresias/:membershipId', title: 'Membresía', needs: { all: ['memberships.read'] }, lazy: () => import('@/features/memberships/MembershipPage') },
  { path: '/cobros', title: 'Cobros', needs: { all: ['payments.read'] }, lazy: () => import('@/features/charges/ChargesPage') },
  { path: '/pagos', title: 'Pagos', needs: { all: ['payments.read'] }, lazy: () => import('@/features/payments/PaymentsPage') },
  { path: '/pagos/:paymentId/recibo', title: 'Recibo', needs: { all: ['payments.read'] }, lazy: () => import('@/features/payments/ReceiptPage') },
  { path: '/reportes/pagos', title: 'Reporte de pagos', needs: { all: ['payments.read', 'clients.read'] }, lazy: () => import('@/features/reports/ReportPage') },
  { path: '/reportes/membresias', title: 'Reporte de membresías', needs: { all: ['memberships.read'] }, lazy: () => import('@/features/reports/ReportPage') },
  { path: '/reportes/clientes', title: 'Reporte de clientes', needs: { all: ['clients.read', 'memberships.read'] }, lazy: () => import('@/features/reports/ReportPage') },
  { path: '/reportes/sedes', title: 'Reporte de sedes', needs: { all: REPORT_PERMS }, lazy: () => import('@/features/reports/ReportPage') },
  { path: '/exportaciones', title: 'Exportaciones', needs: { any: REPORT_PERMS }, lazy: () => import('@/features/reports/ExportsPage') },
  { path: '/catalogo/planes', title: 'Planes', needs: { all: ['plans.read'] }, lazy: () => import('@/features/catalog/plans/PlansPage') },
  { path: '/catalogo/planes/nuevo', title: 'Nuevo plan', needs: { all: ['plans.write'] }, lazy: () => import('@/features/catalog/plans/PlanPage') },
  { path: '/catalogo/planes/:planId', title: 'Plan', needs: { all: ['plans.read'] }, lazy: () => import('@/features/catalog/plans/PlanPage') },
  { path: '/catalogo/promociones', title: 'Promociones', needs: { all: ['promotions.read'] }, lazy: () => import('@/features/catalog/promotions/PromotionsPage') },
  { path: '/catalogo/promociones/nueva', title: 'Nueva promoción', needs: { all: ['promotions.write'] }, lazy: () => import('@/features/catalog/promotions/PromotionPage') },
  { path: '/catalogo/promociones/:promotionId', title: 'Promoción', needs: { all: ['promotions.read'] }, lazy: () => import('@/features/catalog/promotions/PromotionPage') },
  { path: '/horario', title: 'Horario', needs: { any: ['sessions.read', 'sessions.read.own'] }, lazy: () => import('@/features/scheduling/TimetablePage') },
  { path: '/horario/sesiones/nueva', title: 'Sesión única', needs: { all: ['sessions.write', 'staff.read'] }, lazy: () => import('@/features/scheduling/SessionForm') },
  { path: '/horario/sesiones/:sessionId', title: 'Sesión', needs: { any: ['sessions.read', 'sessions.read.own'] }, lazy: () => import('@/features/scheduling/SessionPage') },
  { path: '/horario/series/:seriesId', title: 'Serie', needs: { any: ['sessions.read', 'sessions.read.own'] }, lazy: () => import('@/features/scheduling/SeriesPage') },
  { path: '/horario/series/nueva', title: 'Nueva serie', needs: { all: ['sessions.write', 'staff.read'] }, lazy: () => import('@/features/scheduling/SeriesForm') },
  {
    path: '/horario/actividades',
    title: 'Actividades',
    needs: { any: ['activities.write', 'sessions.write', 'sessions.read', 'sessions.read.own', 'plans.write'] },
    lazy: () => import('@/features/scheduling/ActivitiesPage'),
  },
  { path: '/horario/actividades/nueva', title: 'Nueva actividad', needs: { all: ['activities.write'] }, lazy: () => import('@/features/scheduling/ActivityPage') },
  {
    path: '/horario/actividades/:activityId',
    title: 'Actividad',
    needs: { any: ['activities.write', 'sessions.write', 'sessions.read', 'sessions.read.own', 'plans.write'] },
    lazy: () => import('@/features/scheduling/ActivityPage'),
  },
  { path: '/horario/sin-instructor', title: 'Necesitan instructor', needs: { all: ['sessions.write'], any: ['sessions.read', 'sessions.read.own'] }, lazy: () => import('@/features/scheduling/LeadersNeededPage') },
  { path: '/horario/ajustes', title: 'Ajustes del horario', needs: { all: ['sessions.write'] }, lazy: () => import('@/features/scheduling/SettingsPage') },
  { path: '/sedes', title: 'Sedes', needs: { all: ['branches.read'] }, lazy: () => import('@/features/branches/BranchesPage') },
  { path: '/sedes/nueva', title: 'Nueva sede', needs: { all: ['branches.create'] }, lazy: () => import('@/features/branches/BranchPage') },
  { path: '/sedes/:branchId', title: 'Sede', needs: { all: ['branches.read'] }, lazy: () => import('@/features/branches/BranchPage') },
  { path: '/personal', title: 'Personal', needs: { all: ['staff.read'] }, lazy: () => import('@/features/staff/StaffPage') },
  { path: '/personal/nuevo', title: 'Registrar empleado', needs: { all: ['staff.create'] }, lazy: () => import('@/features/staff/EmployeePage') },
  { path: '/personal/:staffId', title: 'Empleado', needs: { all: ['staff.read'] }, lazy: () => import('@/features/staff/EmployeePage') },
  { path: '/personal/:staffId/acceso', title: 'Acceso a Virtue', needs: { all: ['staff_authorization.read', 'staff.read'] }, lazy: () => import('@/features/staff/AccessPage') },
  { path: '/roles', title: 'Roles', needs: { all: ['roles.read'] }, lazy: () => import('@/features/roles/RolesPage') },
  { path: '/roles/nuevo', title: 'Nuevo rol', needs: { all: ['roles.write'] }, lazy: () => import('@/features/roles/RolePage') },
  { path: '/roles/:roleId', title: 'Rol', needs: { all: ['roles.read'] }, lazy: () => import('@/features/roles/RolePage') },
  { path: '/ajustes/gimnasio', title: 'Gimnasio', needs: { any: ['tenant.read', 'configuration.read'] }, lazy: () => import('@/features/settings/GymSettingsPage') },
  {
    path: '/ajustes/metodos-de-pago',
    title: 'Formas de pago',
    needs: { any: ['sales.write', 'payments.read', 'payment_methods.write'] },
    lazy: () => import('@/features/settings/PaymentMethodsPage'),
  },
  { path: '/ajustes/cargos', title: 'Cargos', needs: { all: ['positions.read'] }, lazy: () => import('@/features/settings/PositionsPage') },
  { path: '/ajustes/campos', title: 'Campos de las fichas', needs: { all: ['user_fields.read'] }, lazy: () => import('@/features/settings/PersonFieldsPage') },
  { path: '/ajustes/suscripcion', title: 'Suscripción', needs: { all: ['subscription.read'] }, lazy: () => import('@/features/settings/SubscriptionPage') },
  { path: '/cuenta', title: 'Mi cuenta', lazy: () => import('@/features/account/AccountPage') },
]

export interface NavEntry {
  label: string
  icon: Icon
  /** Screens the entry leads to: shown when the session may open one, linking to the first it may. */
  to: string[]
}

export const navigation: { label?: string; entries: NavEntry[] }[] = [
  {
    entries: [
      { label: 'Inicio', icon: HouseIcon, to: ['/inicio'] },
      { label: 'Clientes', icon: UsersIcon, to: ['/clientes'] },
      { label: 'Membresías', icon: IdentificationCardIcon, to: ['/membresias'] },
      { label: 'Cobros', icon: ReceiptIcon, to: ['/cobros'] },
      { label: 'Pagos', icon: CurrencyCircleDollarIcon, to: ['/pagos'] },
    ],
  },
  {
    label: 'Análisis',
    entries: [
      { label: 'Reportes', icon: ChartBarIcon, to: ['/reportes/pagos', '/reportes/membresias', '/reportes/clientes', '/reportes/sedes'] },
      { label: 'Exportaciones', icon: DownloadSimpleIcon, to: ['/exportaciones'] },
    ],
  },
  {
    label: 'Gimnasio',
    entries: [
      { label: 'Horario', icon: CalendarDotsIcon, to: ['/horario', '/horario/actividades'] },
      { label: 'Catálogo', icon: TagIcon, to: ['/catalogo/planes', '/catalogo/promociones'] },
      { label: 'Sedes', icon: MapPinIcon, to: ['/sedes'] },
      { label: 'Personal', icon: UserCircleIcon, to: ['/personal'] },
      { label: 'Roles', icon: ShieldCheckIcon, to: ['/roles'] },
      {
        label: 'Ajustes',
        icon: SlidersHorizontalIcon,
        to: ['/ajustes/gimnasio', '/ajustes/metodos-de-pago', '/ajustes/cargos', '/ajustes/campos', '/ajustes/suscripcion'],
      },
    ],
  },
]

const byPath = new Map(screens.map((screen) => [screen.path, screen]))

/** The screen an address of the client leads to, for its permission. */
export function screenFor(to: string): Screen | undefined {
  const pathname = to.split(/[?#]/)[0]
  return byPath.get(pathname) ?? screens.find((screen) => matchPath(screen.path, pathname))
}

/** The first screen of the entry this session may open, or none. */
export function entryTarget(entry: NavEntry, perms: readonly string[]): string | undefined {
  return entry.to.find((path) => can(byPath.get(path)?.needs, perms))
}

/** No session in this tab: back to this gym's sign-in, returning here afterwards. */
const requireSession: MiddlewareFunction = async ({ request }) => {
  if (await ready()) {
    // A client session never reaches a staff screen (013 R-902): its own area instead.
    if (getSession().claims?.profile === 'CLIENT') throw redirect('/mi')
    return
  }
  const url = new URL(request.url)
  const slug = gymSlug.get()
  throw redirect(slug ? `/g/${slug}?volver=${encodeURIComponent(url.pathname + url.search)}` : '/entrar')
}

/** Before any loader of a screen the session may not open calls a service. */
const requirePermission =
  (needs: Needs | undefined): MiddlewareFunction =>
  () => {
    if (!can(needs, getSession().claims?.perms ?? [])) throw new Refusal({ status: 403, type: 'screen-not-permitted' })
  }

export const routes: RouteObject[] = [
  // Without a session. `set-password`, `confirm-email` and `signup/confirm` are fixed by Notification's emails: they must not move.
  { path: '/entrar', lazy: () => import('@/session/GymCodePage'), ErrorBoundary: ShellError, HydrateFallback: FirstLoad },
  { path: '/g/:slug', lazy: () => import('@/session/SignInPage'), ErrorBoundary: ShellError, HydrateFallback: FirstLoad },
  { path: '/g/:slug/recuperar', lazy: () => import('@/session/RecoverPage'), ErrorBoundary: ShellError, HydrateFallback: FirstLoad },
  { path: '/g/:slug/set-password', lazy: () => import('@/session/SetPasswordPage'), ErrorBoundary: ShellError, HydrateFallback: FirstLoad },
  { path: '/signup/confirm', lazy: () => import('@/session/SignupConfirmPage'), ErrorBoundary: ShellError, HydrateFallback: FirstLoad },
  { path: '/g/:slug/confirm-email', lazy: () => import('@/session/ConfirmEmailPage'), ErrorBoundary: ShellError, HydrateFallback: FirstLoad },
  {
    id: 'shell',
    middleware: [requireSession],
    loader: shellLoader,
    shouldRevalidate: gymContextIsStale,
    Component: AppShell,
    ErrorBoundary: ShellError,
    HydrateFallback: FirstLoad,
    children: screens.map(({ path, title, needs, lazy }) => ({
      path,
      handle: { title, needs },
      middleware: [requirePermission(needs)],
      ErrorBoundary: RouteError,
      ...(lazy ? { lazy } : { Component: Pending }),
    })),
  },
  clientRoutes,
  { path: '*', Component: PageNotFound },
]
