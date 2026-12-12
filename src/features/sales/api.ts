import { api } from '@/lib/api'

// Membership & Billing (008) selling and collecting, as the sale screens use it (contracts/service-usage.md).

export type Kind = 'ENROLLMENT' | 'RENEWAL'

export interface Plan {
  planId: string
  name: string
  basePrice: number
  durationValue: number
  durationUnit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'
}

export interface PaymentMethod {
  paymentMethodId: string
  name: string
}

/** What was chosen: the preview and the quote both take it. */
export interface Sale {
  kind: Kind
  clientId: string
  branchId: string
  planId: string
  code?: string
}

/** Billing's figures; the screen shows these and never computes its own (FR-012). */
export interface Figures {
  basePrice: number
  discountAmount: number
  finalPrice: number
  enrollmentFee: number
  total: number
  currency: string
  promotion: { name: string; code: string; discountType: 'PERCENTAGE' | 'FIXED'; discountValue: number } | null
}

export interface Quote extends Figures {
  quoteId: string
  expiresAt: string
}

export interface PaymentPart {
  paymentMethodId: string
  amount: number
  reference?: string
  notes?: string
}

/** What a payment leaves: its receipt. */
export interface Paid {
  paymentId: string
  receiptNumber: number
}

export interface Receipt {
  receiptNumber: number
  gymName: string
  clientId: string
  clientName: string
  paidAt: string
  method: string
  staffName: string
  reference: string | null
  lines: { description: string; amount: number }[]
  total: number
  currency: string
}

export const branchPlans = async (branchId: string) =>
  (await api<{ items: Plan[] }>('billing', `/branches/${branchId}/plans?limit=100`)).data.items

export const paymentMethods = async () =>
  (await api<{ items: PaymentMethod[] }>('billing', '/payment-methods?status=ACTIVE')).data.items

export const preview = async (sale: Sale, signal?: AbortSignal) =>
  (await api<Figures>('billing', '/quotes/preview', { body: sale, signal })).data

export const quote = async (sale: Sale) => (await api<Quote>('billing', '/quotes', { body: sale })).data

export const enroll = async (body: { quoteId: string } & PaymentPart, key: string) =>
  (await api<Paid & { membershipId: string }>('billing', '/enrollments', { body, idempotencyKey: key })).data

export type RenewBody = { quoteId: string } & ({ payNow: PaymentPart } | { onAccount: Record<string, never> })

export const renew = async (body: RenewBody, key: string) =>
  (await api<Partial<Paid> & { chargeId: string }>('billing', '/renewals', { body, idempotencyKey: key })).data

export const pay = async (body: { clientId: string; chargeIds: string[] } & PaymentPart, key: string) =>
  (await api<Paid>('billing', '/payments', { body, idempotencyKey: key })).data

export const receipt = async (paymentId: string) => (await api<Receipt>('billing', `/payments/${paymentId}/receipt`)).data

/** The payment part of a sale from the form: method, reference and notes, empty ones left out. */
export function paymentFrom(form: FormData) {
  const text = (name: string) => String(form.get(name) ?? '').trim() || undefined
  return { paymentMethodId: String(form.get('paymentMethodId') ?? ''), reference: text('reference'), notes: text('notes') }
}

