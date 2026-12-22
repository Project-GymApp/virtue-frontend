import type { Cause, GymStatus, Period } from './api'

export const STATUS: Record<GymStatus, readonly ['positive' | 'warning' | 'neutral', string]> = {
  PROVISIONING: ['neutral', 'En preparación'],
  ACTIVE: ['positive', 'Activo'],
  SUSPENDED: ['warning', 'Suspendido'],
}
export const CAUSE: Record<Cause, string> = { OPERATOR: 'Virtue lo suspendió', SUBSCRIPTION: 'Canceló su suscripción' }
export const PERIOD: Record<Period, string> = { MONTHLY: 'mensual', YEARLY: 'anual' }
