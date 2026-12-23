import { api } from '@/lib/api'
import type { Page } from '@/lib/useMorePages'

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
  kind: 'STAFF' | 'ONLINE'
}

export interface PlanSale {
  kind: Kind
  clientId: string
  branchId: string
  planId: string
  code?: string
}

export type Sale = PlanSale | { kind: Kind; clientId: string; orderId: string }

export interface StaffOrder {
  orderId: string
  clientId: string
  planId: string
  planName: string
  branchId: string
  total: number
  currency: string
  holdsUntil: string
  status: 'OPEN' | 'PAYING' | 'COMPLETING'
}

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
  staffName: string | null
  online: boolean
  means: string | null
  reference: string | null
  lines: { description: string; amount: number }[]
  total: number
  currency: string
}

export const branchPlans = async (branchId: string) =>
  (await api<{ items: Plan[] }>('billing', `/branches/${branchId}/plans?limit=100`)).data.items

export const paymentMethods = async () =>
  (await api<{ items: PaymentMethod[] }>('billing', '/payment-methods?status=ACTIVE')).data.items

export const deskPaymentMethods = async () => (await paymentMethods()).filter((method) => method.kind !== 'ONLINE')

export const openOrders = async (clientIds: string[]) => (await api<{ items: StaffOrder[] }>('billing', `/orders?clientIds=${clientIds.join(',')}`)).data.items

export const preview = async (sale: PlanSale, signal?: AbortSignal) =>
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

export function paymentFrom(form: FormData) {
  const text = (name: string) => String(form.get(name) ?? '').trim() || undefined
  return { paymentMethodId: String(form.get('paymentMethodId') ?? ''), reference: text('reference'), notes: text('notes') }
}

export interface PaymentRow {
  paymentId: string
  clientId: string
  paymentMethodName: string
  receivedByStaffId: string | null
  online: boolean
  means: string | null
  amount: number
  currency: string
  paidAt: string
  receiptNumber: number
}

export interface ChargeRow {
  chargeId: string
  clientId: string
  description: string
  amount: number
  currency: string
  dueAt: string | null
  overdue: boolean
}

export interface MembershipRow {
  membershipId: string
  clientId: string
  plan: { planId: string; name: string }
  endsAt: string
  startsAt: string
  status: 'ACTIVE' | 'EXPIRED' | 'ENDED'
  finalPrice: number
  currency: string
  online: boolean
  authorizedBranchIds: string[]
}

const query = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams()
  for (const [name, value] of Object.entries(params)) if (value) search.set(name, value)
  return search.toString()
}

export const payments = async (params: { from?: string; to?: string; clientId?: string; paymentMethodId?: string; staffId?: string; cursor?: string }) =>
  (await api<Page<PaymentRow>>('billing', `/payments?${query({ ...params, limit: '50' })}`)).data

export type UnsoldReason = 'amount-mismatch' | 'already-sold' | 'sold-at-desk' | 'renewal-pending' | 'client-inactive' | 'order-closed'

export interface UnsoldPayment {
  onlinePaymentId: string
  clientId: string
  planName: string
  amount: number
  currency: string
  means: string | null
  reference: string
  approvedAt: string
  reason: UnsoldReason
  resolvedAt: string | null
  resolution: string | null
}

export const unsoldPayments = async (params: { resolved: boolean; limit: number; cursor?: string }) =>
  (
    await api<Page<UnsoldPayment> & { total: number }>(
      'billing',
      `/online-payments?${query({ resolved: String(params.resolved), limit: String(params.limit), cursor: params.cursor })}`,
    )
  ).data

export const resolveUnsold = (onlinePaymentId: string, resolution: string) => api('billing', `/online-payments/${onlinePaymentId}/resolve`, { body: { resolution } })

export const charges = async (params: { overdueOnly?: boolean; cursor?: string }) =>
  (await api<Page<ChargeRow>>('billing', `/charges?${query({ status: 'PENDING', overdueOnly: params.overdueOnly ? 'true' : undefined, cursor: params.cursor, limit: '50' })}`))
    .data

export const voidCharge = (chargeId: string, reason: string) => api('billing', `/charges/${chargeId}/void`, { body: { reason } })

export const membershipsEnding = async (params: { endingFrom: string; endingTo: string; branchId?: string; cursor?: string }) =>
  (await api<Page<MembershipRow>>('billing', `/memberships?${query({ ...params, limit: '50' })}`)).data

export const membership = (membershipId: string) => api<MembershipRow>('billing', `/memberships/${membershipId}`)

export const setMembershipBranches = (membershipId: string, branchIds: string[], ifMatch: string | undefined) =>
  api<MembershipRow>('billing', `/memberships/${membershipId}/branches`, { method: 'PUT', body: { branchIds }, ifMatch })

export const endMembership = (membershipId: string, reason: string | undefined, ifMatch: string | undefined) =>
  api<MembershipRow>('billing', `/memberships/${membershipId}/end`, { body: { reason }, ifMatch })
