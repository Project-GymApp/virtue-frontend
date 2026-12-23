import type { AnswerType } from '@/components/AnswerField'
import type { DurationUnit } from '@/lib/duration'
import { publicCall } from '@/lib/publicCall'

export interface GymBranch {
  branchId: string
  name: string
  address: string | null
  city: string | null
  phone: string | null
}

export interface GymOnPage {
  slug: string
  name: string
  description: string | null
  whatsapp: string | null
  phone: string | null
  currency: string
  enrollmentFee: number
  branches: GymBranch[]
}

export interface PagePlan {
  planId: string
  name: string
  description: string | null
  durationValue: number
  durationUnit: DurationUnit
  basePrice: number
  branchIds: string[]
}

export interface PageClass {
  activityName: string
  branchId: string
  localDate: string
  startTime: string
  endTime: string
}

export interface RegistrationForm {
  fields: { name: string; label: string; type: AnswerType; options: string[] | null }[]
  privacyVersion: string
}

export const gymPage = (code: string, signal?: AbortSignal) => publicCall<GymOnPage>('organization', `/gyms/${code}/page`, { signal })
export const gymPlans = (code: string, signal?: AbortSignal) => publicCall<{ items: PagePlan[] }>('catalog', `/gyms/${code}/plans`, { signal }).then(({ items }) => items)
export const gymWeek = (code: string, signal?: AbortSignal) => publicCall<{ items: PageClass[] }>('scheduling', `/gyms/${code}/week`, { signal }).then(({ items }) => items)
export const registrationForm = (code: string, signal?: AbortSignal) => publicCall<RegistrationForm>('people', `/gyms/${code}/registration`, { signal })
export const register = (code: string, body: unknown) => publicCall<{ correction: string; expiresAt: string }>('people', `/gyms/${code}/registrations`, { body })
export const correctRegistration = (correction: string, email?: string) =>
  publicCall<{ expiresAt: string }>('people', '/registrations/correction', { body: { correction, email } })
