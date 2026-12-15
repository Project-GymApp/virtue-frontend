import { redirect } from 'react-router'
import { getSession, ready } from './session'

/** Where a session starts: the client area for a client, the staff home for staff. */
export const homeOf = () => (getSession().claims?.profile === 'CLIENT' ? '/mi' : '/inicio')

/** A signed-in person opening a sign-in page goes home. */
export async function redirectIfSignedIn() {
  if (await ready().catch(() => false)) throw redirect(homeOf())
}

/** Where `?volver=` may send after sign-in: a path of this client, never another site. */
export function safeReturn(volver: string | null): string {
  if (!volver?.startsWith('/') || volver.startsWith('//') || volver.startsWith('/\\') || volver.startsWith('/g/')) return '/inicio'
  return volver
}
