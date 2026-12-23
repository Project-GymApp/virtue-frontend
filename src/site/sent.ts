import { forget, keep, keptUntilExpiry, take } from '@/lib/kept'
import type { Period } from './api'

export interface Sent {
  correction: string
  email: string
  gymName: string
  expiresAt: string
}

export type Draft = Record<string, string> & { planId?: string; period?: Period }

const SENT = 'virtue.signup'
const DRAFT = 'virtue.signup.draft'

export const sentHere = () => keptUntilExpiry<Sent>(SENT)
export const keepSent = (sent: Sent) => keep(SENT, sent)
export const forgetSent = () => forget(SENT)

export const keepDraft = (draft: Draft) => keep(DRAFT, draft)
export const takeDraft = () => take<Draft>(DRAFT)
