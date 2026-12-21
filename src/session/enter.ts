import { api } from '@/lib/api'
import { gymSlug, start, type Tokens } from './session'

/** Signs in to this gym and holds the session. Throws the refusal; `profile` answers `profile-choice-required`. */
export async function enter(slug: string, email: string, password: string, profile?: string) {
  const { data } = await api<Tokens>('auth', '/auth/sign-in', {
    session: false,
    body: { tenantSlug: slug, email, password, ...(profile ? { profile } : {}) },
  })
  start(data, email)
  gymSlug.set(slug)
}
