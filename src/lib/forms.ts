import { Refusal } from './problem'

/** What a form shows after its action was refused: messages beside fields and one above the form. */
export interface FormRefusal {
  fields: Record<string, string>
  form?: string
}

const BY_STATUS: Record<number, string> = {
  403: 'No tienes permiso para esta acción.',
  404: 'No encontrado.',
  412: 'Alguien cambió este registro. Mostramos los datos actuales; revisa y vuelve a guardar.',
  503: 'Ese servicio no responde ahora; intenta de nuevo.',
}

const BY_TYPE: Record<string, string> = {
  'no-answer': 'No sabemos si se guardó. Recarga para ver el estado actual antes de intentarlo otra vez.',
  unreachable: 'No hay conexión con el servicio; intenta de nuevo.',
  'reauth-needed': 'Tu sesión terminó. Vuelve a entrar para continuar.',
}

const FIELD_FALLBACK = 'Revisa este dato.'

/**
 * Maps a refusal to the form (research R-806). `messages` gives each screen's Spanish text by problem
 * `type` and by field; services write their own messages in English, so those are never shown.
 */
export function formRefusal(
  refusal: Refusal,
  messages: { types?: Record<string, string>; fields?: Record<string, string> } = {},
): FormRefusal {
  const fields: Record<string, string> = {}
  for (const { field } of refusal.errors) fields[field] = messages.fields?.[field] ?? FIELD_FALLBACK

  const known = refusal.type && (messages.types?.[refusal.type] ?? BY_TYPE[refusal.type])
  const form =
    known ||
    BY_STATUS[refusal.status] ||
    (refusal.errors.length > 0
      ? undefined
      : `Algo salió mal.${refusal.correlationId ? ` Referencia: ${refusal.correlationId}` : ''}`)
  return { fields, form }
}

/** For React Router actions: a refusal becomes data for the form; anything else is rethrown. */
export function refusedOr(error: unknown, messages?: Parameters<typeof formRefusal>[1]): FormRefusal {
  if (error instanceof Refusal) return formRefusal(error, messages)
  throw error
}
