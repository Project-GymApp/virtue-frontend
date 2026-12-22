import { redirect, type LoaderFunctionArgs } from 'react-router'
import { formRefusal, type Messages } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { hasStoredSession, ready, signOut } from '../session'

export function safeReturn(volver: string | null): string {
  if (!volver) return '/'
  const url = new URL(volver, 'http://console.invalid')
  return url.origin === 'http://console.invalid' ? url.pathname + url.search : '/'
}

export async function redirectIfIn({ request }: LoaderFunctionArgs) {
  if (await ready().catch(() => false)) throw redirect(safeReturn(new URL(request.url).searchParams.get('volver')))
  return null
}

export async function requireSession({ request }: LoaderFunctionArgs) {
  if (await ready()) return null
  const { pathname, search } = new URL(request.url)
  throw redirect(pathname === '/' ? '/entrar' : `/entrar?volver=${encodeURIComponent(pathname + search)}`)
}

export async function endOpenSession() {
  if (hasStoredSession()) await signOut()
}

export const CODE = /^\d{6}$/
export const CODE_SHAPE = 'El código son los seis números que muestra tu teléfono.'
export const PASSWORD_LENGTH = 'Usa entre 12 y 128 caracteres.'

export const messages: Messages = {
  types: { 'too-many-attempts': 'Hubo demasiados intentos desde esta conexión. Espera unos minutos y vuelve a intentar.' },
  rules: {
    'secret-out-of-bounds': ['password', PASSWORD_LENGTH],
    'code-not-valid': ['code', 'Ese código no es el que corresponde. Espera a que cambie en tu teléfono y escribe el nuevo; revisa que la hora del teléfono sea automática.'],
  },
}

export const REFUSED =
  'Los datos no coinciden. Revisa el correo, la contraseña y el código: cada código sirve una sola vez. Tras cinco intentos fallidos la entrada se bloquea 15 minutos, incluso con los datos correctos.'

export const entranceRefusal = (error: Refusal) => (error.status === 401 ? { fields: {}, form: REFUSED } : formRefusal(error, messages))

export const typedCode = (form: FormData) => String(form.get('code') ?? '').replace(/\s/g, '')
