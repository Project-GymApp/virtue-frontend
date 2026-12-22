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

function read<T>(key: string): T | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

export function sentHere(now = Date.now()): Sent | null {
  const sent = read<Sent>(SENT)
  if (sent && Date.parse(sent.expiresAt) > now) return sent
  forgetSent()
  return null
}
export const keepSent = (sent: Sent) => sessionStorage.setItem(SENT, JSON.stringify(sent))
export const forgetSent = () => sessionStorage.removeItem(SENT)

export const keepDraft = (draft: Draft) => sessionStorage.setItem(DRAFT, JSON.stringify(draft))
export function takeDraft(): Draft | null {
  const draft = read<Draft>(DRAFT)
  sessionStorage.removeItem(DRAFT)
  return draft
}
