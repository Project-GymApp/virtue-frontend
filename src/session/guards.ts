import { redirect } from 'react-router'
import { getSession, ready } from './session'

export const homeOf = () => (getSession().claims?.profile === 'CLIENT' ? '/mi' : '/inicio')

export async function redirectIfSignedIn() {
  if (await ready().catch(() => false)) throw redirect(homeOf())
}

export function safeReturn(volver: string | null): string {
  if (!volver?.startsWith('/') || volver.startsWith('//') || volver.startsWith('/\\') || volver.startsWith('/g/')) return '/inicio'
  return volver
}
