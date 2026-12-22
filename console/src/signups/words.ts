import type { Reason, Signup, State, Step } from './api'

export const STATE: Record<State, readonly ['positive' | 'warning' | 'refusal' | 'neutral', string]> = {
  PENDING: ['neutral', 'Por confirmar'],
  SETTING_UP: ['neutral', 'Creándose'],
  DONE: ['positive', 'Listo'],
  FAILED: ['refusal', 'Falló'],
  LAPSED: ['neutral', 'Venció sin confirmar'],
}

/** What there is to do, in order, by the step already finished. */
export const STEPS: readonly (readonly [Step, string])[] = [
  ['NONE', 'Crear el gimnasio'],
  ['TENANT_CREATED', 'Crear a su dueño'],
  ['OWNER_CREATED', 'Darle acceso al dueño'],
  ['ACCESS_CREATED', 'Ponerlo en su plan'],
  ['SUBSCRIBED', 'Abrir el gimnasio'],
]
export const doing = (step: Step) => STEPS.find(([finished]) => finished === step)?.[1] ?? 'Terminado'

export const REASON: Record<Reason, string> = {
  SLUG_TAKEN: 'Otro gimnasio ya tiene ese código corto.',
  INVALID_SETTINGS: 'La moneda o la zona horaria no son válidas.',
  REFUSED: 'El servicio de este paso lo rechazó. El motivo exacto está en sus registros técnicos.',
}

/** Why it stopped, or null while it goes on. */
export function why({ failureReason, stuck }: Pick<Signup, 'failureReason' | 'stuck'>): string | null {
  if (failureReason) return REASON[failureReason]
  return stuck ? 'Lleva mucho tiempo sin avanzar: el servicio de este paso no responde. Virtue sigue intentando por su cuenta.' : null
}

export const attention = (count: number) => (count === 1 ? '1 registro necesita atención' : `${count} registros necesitan atención`)
