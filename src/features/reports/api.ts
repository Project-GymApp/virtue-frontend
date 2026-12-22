import { api } from '@/lib/api'

// Reporting: the dashboard, four reports and their exports.

export interface Amount {
  currency: string
  total: number
}

type Scope = 'branch' | 'gym'
/** A card the session may see: `available: false` carries no value - never shown as 0. */
type Card<T> = ({ available: true } & T & { scope: Scope }) | { available: false; scope: Scope }

export interface Dashboard {
  period: { from: string; to: string; timezone: string }
  branchId: string | null
  /** A card the session may not see is absent. */
  cards: Partial<{
    activeClients: Card<{ value: number }>
    endingSoon: Card<{ items: { clientId: string; clientName: string | null; membershipId: string; endsAt: string }[] }>
    revenue: Card<{ totals: Amount[] }>
    newEnrollments: Card<{ value: number }>
    recentActivity: Card<{ items: { occurredAt: string; action: string; description: string; actorType: 'STAFF' | 'CLIENT' | 'VIRTUE' | 'SYSTEM'; staffName: string | null }[] }>
  }>
}

export interface Filters {
  from?: string
  to?: string
  branchId?: string
  status?: 'ACTIVE' | 'INACTIVE'
  mainBranchId?: string
}

const query = (filters: Filters & { cursor?: string; limit?: number }) => {
  const search = new URLSearchParams()
  for (const [name, value] of Object.entries(filters)) if (value !== undefined && value !== '') search.set(name, String(value))
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const dashboard = async (filters: Filters) => (await api<Dashboard>('reporting', `/dashboard${query(filters)}`)).data

export type ReportKind = 'PAYMENTS' | 'MEMBERSHIPS' | 'CLIENTS' | 'BRANCHES'

export interface PaymentLine {
  paidAt: string
  receiptNumber: number
  clientId: string
  clientName: string | null
  amount: number
  currency: string
  paymentMethodName: string
  branchName: string | null
  staffName: string | null
}
export interface PlanLine {
  planName: string
  enrollments: number
  renewals: number
  ended: number
  expired: number
}
export interface ClientLine {
  clientId: string
  name: string | null
  status: 'ACTIVE' | 'INACTIVE'
  mainBranchName: string | null
  registrationDate: string
  activeMembership: { planName: string; endsAt: string } | null
}
export interface BranchLine {
  branchId: string | null
  name: string | null
  status: string
  activeClients: number
  newEnrollments: number
  revenue: Amount[]
}

export interface Report<Row> {
  rows: Row[]
  nextCursor?: string | null
  /** False when People could not answer: identifiers stand in for names. */
  namesAvailable?: boolean
  period: { from: string; to: string; timezone: string } | null
  totals?: { all: Amount[]; byMethod?: (Amount & { key: string })[] }
  endingSoon?: { clientId: string; clientName: string | null; membershipId: string; endsAt: string }[]
}

const PATHS: Record<ReportKind, string> = { PAYMENTS: 'payments', MEMBERSHIPS: 'memberships', CLIENTS: 'clients', BRANCHES: 'branches' }

export const report = async <Row>(kind: ReportKind, filters: Filters, cursor?: string) =>
  (await api<Report<Row>>('reporting', `/reports/${PATHS[kind]}${query({ ...filters, cursor, limit: kind === 'PAYMENTS' || kind === 'CLIENTS' ? 50 : undefined })}`)).data

export type ExportState = 'PENDING' | 'RUNNING' | 'READY' | 'FAILED' | 'EXPIRED'

export interface Export {
  exportId: string
  report: ReportKind
  format: 'XLSX' | 'PDF'
  state: ExportState
  failure: string | null
  requestedAt: string
  completedAt: string | null
  rowCount: number | null
}

export const requestExport = (kind: ReportKind, format: Export['format'], filters: Filters) =>
  api<{ exportId: string }>('reporting', '/exports', { body: { report: kind, format, filters } })

export const exportsList = async (cursor?: string) => (await api<{ items: Export[]; nextCursor: string | null }>('reporting', `/exports${query({ cursor, limit: 50 })}`)).data

export const exportFile = (exportId: string) => api<Blob>('reporting', `/exports/${exportId}/file`, { file: true })
