import type { Period } from './api'

// What the sign-up itself keeps in this tab (FR-007): the sign-up just sent, so a reload can still correct
// it, and what was written, only while the page reloads to show a text that changed.

/** A sign-up waiting for its email. `correction` is the secret that corrects it, held by this tab alone. */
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

/** The sign-up this tab sent and that still waits, or none. */
export function sentHere(now = Date.now()): Sent | null {
  const sent = read<Sent>(SENT)
  if (sent && Date.parse(sent.expiresAt) > now) return sent
  forgetSent()
  return null
}
export const keepSent = (sent: Sent) => sessionStorage.setItem(SENT, JSON.stringify(sent))
export const forgetSent = () => sessionStorage.removeItem(SENT)

export const keepDraft = (draft: Draft) => sessionStorage.setItem(DRAFT, JSON.stringify(draft))
/** What was written before the page reloaded, read once. */
export function takeDraft(): Draft | null {
  const draft = read<Draft>(DRAFT)
  sessionStorage.removeItem(DRAFT)
  return draft
}
