import { redirect } from 'react-router'
import { ready } from './session'

/** A signed-in person opening a sign-in page goes home (contracts/ui-routes.md). */
export async function redirectIfSignedIn() {
  if (await ready().catch(() => false)) throw redirect('/inicio')
}

/** Where `?volver=` may send after sign-in: a path of this client, never another site. */
export function safeReturn(volver: string | null): string {
  if (!volver?.startsWith('/') || volver.startsWith('//') || volver.startsWith('/\\') || volver.startsWith('/g/')) return '/inicio'
  return volver
}
