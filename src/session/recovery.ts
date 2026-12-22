import { api } from '@/lib/api'
import { refusedOr, type FormRefusal } from '@/lib/forms'

export type RecoveryResult = { sentTo: string } | FormRefusal

export async function requestRecovery(slug: string, email: string): Promise<RecoveryResult> {
  try {
    await api('auth', '/auth/recovery', { session: false, body: { tenantSlug: slug, email } })
    return { sentTo: email }
  } catch (error) {
    return refusedOr(error)
  }
}
