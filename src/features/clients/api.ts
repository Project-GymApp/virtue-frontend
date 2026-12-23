import type { AnswerType } from '@/components/AnswerField'
import { api } from '@/lib/api'
import type { Page } from '@/lib/useMorePages'

export type Status = 'ACTIVE' | 'INACTIVE'

export interface ClientSummary {
  clientId: string
  userId: string
  displayName: string
  documentNumber: string | null
  email: string | null
  phone: string | null
  status: Status
  mainBranchId: string | null
}

export type { Page }

export interface ClientData {
  documentType: string | null
  documentNumber: string | null
  firstName: string
  lastName: string
  birthDate: string | null
  gender: string | null
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  emergencyContactName: string | null
  emergencyContactPhone: string | null
  notes: string | null
  customFields?: Record<string, string>
}

export interface Client extends ClientData {
  clientId: string
  userId: string
  personStatus: Status
  status: Status
  mainBranchId: string | null
  registrationDate: string
  registeredBy: 'STAFF' | 'SELF'
  registeredAt: string
  documentCheckedAt: string | null
  documentMatch: DocumentMatch | null
}

export interface DocumentMatch {
  userId: string
  clientId: string | null
  staffId: string | null
  displayName: string
}

export interface OnlineRegistrant {
  clientId: string
  displayName: string
  email: string | null
  phone: string | null
  registeredAt: string
  documentChecked: boolean
  documentMatch: DocumentMatch | null
}

export type FieldType = AnswerType

export interface PersonField {
  fieldId: string
  name: string
  label: string
  type: FieldType
  options: string[]
  required: boolean
  visible: boolean
  editable: boolean
  displayOrder: number
  status: Status
}

export const GENDERS = [
  ['F', 'Femenino'],
  ['M', 'Masculino'],
  ['O', 'Otro'],
] as const

export function searchParams(text: string): URLSearchParams {
  const params = new URLSearchParams()
  const typed = text.trim()
  if (!typed) return params
  const digits = typed.replace(/[\s.]/g, '')
  if (/^[0-9A-Za-z-]*[0-9][0-9A-Za-z-]*$/.test(digits) && /\d{4,}/.test(digits)) params.set('document', digits)
  else if (typed.includes('@')) params.set('email', typed)
  else params.set('q', typed)
  return params
}

export interface ClientFilters {
  text: string
  status?: Status
  branchId?: string
  cursor?: string
}

export async function findClients({ text, status, branchId, cursor }: ClientFilters, signal?: AbortSignal) {
  const params = searchParams(text)
  if (status) params.set('status', status)
  if (branchId) params.set('branchId', branchId)
  if (cursor) params.set('cursor', cursor)
  params.set('limit', '20')
  return (await api<Page<ClientSummary>>('people', `/clients?${params}`, { signal })).data
}

export const getClient = (clientId: string) => api<Client>('people', `/clients/${clientId}`)

export async function personFields(): Promise<PersonField[]> {
  const { data } = await api<PersonField[]>('people', '/person-fields?status=ACTIVE')
  return data.filter((field) => field.status === 'ACTIVE' && field.visible).sort((a, b) => a.displayOrder - b.displayOrder)
}

export type NewClient = Partial<ClientData> & Pick<ClientData, 'documentType' | 'documentNumber' | 'firstName' | 'lastName'> & {
  mainBranchId?: string
}

export const registerClient = (client: NewClient) =>
  api<{ clientId: string; userId: string }>('people', '/clients', { body: client })

export const updateClient = (clientId: string, changes: Partial<ClientData>, ifMatch?: string) =>
  api<Client>('people', `/clients/${clientId}`, { method: 'PATCH', body: changes, ifMatch })

export const documentOf = (client: Pick<ClientData, 'documentType' | 'documentNumber'>) =>
  client.documentNumber ? [client.documentType, client.documentNumber].filter(Boolean).join(' ') : 'Sin documento'

export const checkDocument = (clientId: string, ifMatch?: string) => api('people', `/clients/${clientId}/document-check`, { method: 'POST', ifMatch })

export const awaitingEnrollment = async (params: { limit: number; cursor?: string }) =>
  (
    await api<Page<OnlineRegistrant> & { total: number }>(
      'people',
      `/clients/awaiting-enrollment?${new URLSearchParams({ limit: String(params.limit), ...(params.cursor && { cursor: params.cursor }) })}`,
    )
  ).data

export const setMainBranch = (clientId: string, branchId: string, ifMatch?: string) =>
  api('people', `/clients/${clientId}/main-branch`, { method: 'PUT', body: { branchId }, ifMatch })

export const setActive = (clientId: string, active: boolean, ifMatch?: string) =>
  api('people', `/clients/${clientId}/${active ? 'activate' : 'deactivate'}`, { method: 'POST', ifMatch })

export async function withClientNames<T extends { clientId: string }>(page: Page<T>): Promise<Page<T & { clientName?: string }>> {
  const ids = [...new Set(page.items.map((row) => row.clientId))]
  const names = new Map(
    await Promise.all(ids.map((id) => getClient(id).then(({ data }) => [id, `${data.firstName} ${data.lastName}`] as const, () => [id, undefined] as const))),
  )
  return { ...page, items: page.items.map((row) => ({ ...row, clientName: names.get(row.clientId) })) }
}

export type PortalState = 'NONE' | 'PENDING' | 'ACTIVE'
export interface PortalAccessState {
  state: PortalState
  since: string | null
  lastSignInAt: string | null
}

export const portalAccess = (clientId: string) => api<PortalAccessState>('auth', `/clients/${clientId}/portal-access`).then(({ data }) => data)
export const givePortalAccess = (clientId: string) => api('auth', `/clients/${clientId}/portal-access`, { method: 'POST' })
export const withdrawPortalAccess = (clientId: string) => api('auth', `/clients/${clientId}/portal-access`, { method: 'DELETE' })
