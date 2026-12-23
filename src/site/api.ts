import { publicCall } from '@/lib/publicCall'
import type { OfferedPlan } from './PlanCard'

export type Period = 'MONTHLY' | 'YEARLY'

export interface SignupOptions {
  plans: (OfferedPlan & { id: string })[]
  countrySettings: { currency: string; timezone: string; label: string }[]
}

export const call = <T>(path: string, options?: Parameters<typeof publicCall>[2]) => publicCall<T>('subscription', path, options)

export const signupOptions = (signal?: AbortSignal) => call<SignupOptions>('/signup-options', { signal })
