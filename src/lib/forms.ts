import { Refusal } from './problem'

export interface FormRefusal {
  fields: Record<string, string>
  form?: string
  reloadedAt?: number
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

export interface Messages {
  types?: Record<string, string>
  fields?: Record<string, string>
  rules?: Record<string, readonly [string, string]>
}

export function formRefusal(refusal: Refusal, messages: Messages = {}): FormRefusal {
  const rule = refusal.type ? messages.rules?.[refusal.type] : undefined
  if (rule) return { fields: { [rule[0]]: rule[1] } }
  const fields: Record<string, string> = {}
  for (const { field } of refusal.errors) fields[field] = messages.fields?.[field] ?? FIELD_FALLBACK

  if (refusal.status === 412) return { fields, form: BY_STATUS[412], reloadedAt: Date.now() }
  const known = refusal.type && (messages.types?.[refusal.type] ?? BY_TYPE[refusal.type])
  const form =
    known ||
    BY_STATUS[refusal.status] ||
    (refusal.errors.length > 0
      ? undefined
      : `Algo salió mal.${refusal.correlationId ? ` Referencia: ${refusal.correlationId}` : ''}`)
  return { fields, form }
}

export function refusedOr(error: unknown, messages?: Messages): FormRefusal {
  if (error instanceof Refusal) return formRefusal(error, messages)
  throw error
}

export type Outcome = { ok: true; said?: string } | FormRefusal

export const refusalOf = (data: Outcome | undefined) => (data && !('ok' in data) ? data : undefined)

export async function outcome(work: () => Promise<unknown>, messages?: Messages): Promise<Outcome> {
  try {
    await work()
    return { ok: true }
  } catch (error) {
    return refusedOr(error, messages)
  }
}

export const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim()
export const optional = (form: FormData, name: string) => text(form, name) || null
