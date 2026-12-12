// Each permission of Auth's catalog (004) in plain Spanish, and the area a screen groups it under
// (FR-051, FR-052). The catalog names them in English for operators; staff never see those names.

export const AREAS = ['Clientes', 'Ventas', 'Catálogo', 'Análisis', 'Sedes y gimnasio', 'Personal', 'Roles y acceso', 'Suscripción a Virtue'] as const
export type Area = (typeof AREAS)[number] | 'Otros'

const LABELS: Record<string, readonly [Area, string]> = {
  'clients.read': ['Clientes', 'Ver clientes y sus fichas'],
  'clients.create': ['Clientes', 'Registrar clientes'],
  'clients.update': ['Clientes', 'Editar, activar y desactivar clientes'],
  'users.read': ['Clientes', 'Ver quién tiene cada sede como principal'],
  'users.update': ['Clientes', 'Activar y desactivar personas'],
  'memberships.read': ['Ventas', 'Ver membresías'],
  'memberships.write': ['Ventas', 'Cambiar sedes de una membresía y terminarla'],
  'sales.write': ['Ventas', 'Inscribir, renovar y cobrar'],
  'payments.read': ['Ventas', 'Ver cobros, pagos y recibos'],
  'payment_methods.write': ['Ventas', 'Crear y editar formas de pago'],
  'plans.read': ['Catálogo', 'Ver planes'],
  'plans.write': ['Catálogo', 'Crear, editar y archivar planes'],
  'promotions.read': ['Catálogo', 'Ver promociones'],
  'promotions.write': ['Catálogo', 'Crear, editar y terminar promociones'],
  'activity.read': ['Análisis', 'Ver la actividad reciente'],
  'branches.read': ['Sedes y gimnasio', 'Ver sedes'],
  'branches.create': ['Sedes y gimnasio', 'Crear sedes'],
  'branches.update': ['Sedes y gimnasio', 'Editar y cerrar sedes'],
  'tenant.read': ['Sedes y gimnasio', 'Ver los datos del gimnasio'],
  'tenant.update': ['Sedes y gimnasio', 'Cambiar los datos del gimnasio'],
  'configuration.read': ['Sedes y gimnasio', 'Ver moneda, zona horaria e inscripción'],
  'configuration.update': ['Sedes y gimnasio', 'Cambiar moneda, zona horaria e inscripción'],
  'staff.read': ['Personal', 'Ver el personal'],
  'staff.create': ['Personal', 'Registrar empleados'],
  'staff.update': ['Personal', 'Editar y desactivar empleados'],
  'positions.read': ['Personal', 'Ver cargos'],
  'positions.write': ['Personal', 'Crear y editar cargos'],
  'user_fields.read': ['Personal', 'Ver los campos de las fichas'],
  'user_fields.write': ['Personal', 'Crear y editar los campos de las fichas'],
  'roles.read': ['Roles y acceso', 'Ver roles'],
  'roles.write': ['Roles y acceso', 'Crear y editar roles'],
  'staff_authorization.read': ['Roles y acceso', 'Ver qué puede hacer cada empleado'],
  'staff_authorization.write': ['Roles y acceso', 'Dar acceso, roles y permisos'],
  'subscription.read': ['Suscripción a Virtue', 'Ver la suscripción'],
  'subscription.manage': ['Suscripción a Virtue', 'Cambiar o cancelar la suscripción'],
}

/** A code the catalog gained after this client was built keeps the catalog's own name, under "Otros". */
export function permissionLabel(code: string, fallback?: string): { area: Area; label: string } {
  const known = LABELS[code]
  return known ? { area: known[0], label: known[1] } : { area: 'Otros', label: fallback ?? code }
}

/** Codes grouped by area in the screen's order, each area's codes in this file's order. */
export function byArea<T extends { code: string; name?: string }>(items: readonly T[]): { area: Area; items: (T & { label: string })[] }[] {
  const order = Object.keys(LABELS)
  const sorted = items.toSorted((a, b) => (order.indexOf(a.code) + 1 || order.length + 1) - (order.indexOf(b.code) + 1 || order.length + 1))
  return [...AREAS, 'Otros' as const]
    .map((area) => ({
      area,
      items: sorted.map((item) => ({ ...item, ...permissionLabel(item.code, item.name) })).filter((item) => item.area === area),
    }))
    .filter((group) => group.items.length > 0)
}
