import { forget, keep, keptUntilExpiry, take } from '@/lib/kept'

export interface Sent {
  correction: string
  email: string
  expiresAt: string
}

const sent = (code: string) => `virtue.registration.${code.toLowerCase()}`
const draft = (code: string) => `${sent(code)}.draft`

export const sentHere = (code: string) => keptUntilExpiry<Sent>(sent(code))
export const keepSent = (code: string, value: Sent) => keep(sent(code), value)
export const forgetSent = (code: string) => forget(sent(code))

export const keepDraft = (code: string, value: Record<string, string>) => keep(draft(code), value)
export const takeDraft = (code: string) => take<Record<string, string>>(draft(code)) ?? {}
