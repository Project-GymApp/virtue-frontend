import { api } from '@/lib/api'
import { refusedOr, type FormRefusal } from '@/lib/forms'

export type RecoveryResult = { sentTo: string } | FormRefusal

/** Auth answers 202 whatever the email; so does this page (FR-003, US1-7). */
export async function requestRecovery(slug: string, email: string): Promise<RecoveryResult> {
  try {
    await api('auth', '/auth/recovery', { session: false, body: { tenantSlug: slug, email } })
    return { sentTo: email }
  } catch (error) {
    return refusedOr(error)
  }
}
