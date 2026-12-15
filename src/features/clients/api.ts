import { api } from '@/lib/api'
import type { Page } from '@/lib/useMorePages'

// People clients and person fields, as the running service answers them.

export type Status = 'ACTIVE' | 'INACTIVE'

export interface ClientSummary {
  clientId: string
  userId: string
  displayName: string
  documentNumber: string
  email: string | null
  phone: string | null
  status: Status
  mainBranchId: string | null
}

export type { Page }

export interface ClientData {
  documentType: string
  documentNumber: string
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
  /** The gym's own fields by name; absent where People does not send them. */
  customFields?: Record<string, string>
}

export interface Client extends ClientData {
  clientId: string
  userId: string
  personStatus: Status
  status: Status
  mainBranchId: string | null
  registrationDate: string
}

export type FieldType = 'TEXT' | 'NUMBER' | 'DATE' | 'BOOLEAN' | 'SINGLE_CHOICE'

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

export const DOCUMENT_TYPES = [
  ['CC', 'Cédula de ciudadanía'],
  ['TI', 'Tarjeta de identidad'],
  ['CE', 'Cédula de extranjería'],
  ['PA', 'Pasaporte'],
] as const

export const GENDERS = [
  ['F', 'Femenino'],
  ['M', 'Masculino'],
  ['O', 'Otro'],
] as const

/**
 * What the search box holds, as People searches it: a document number exactly, an email exactly,
 * anything else as part of a name.
 */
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

/** The gym's active fields that are shown, in its order. */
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

export const setMainBranch = (clientId: string, branchId: string, ifMatch?: string) =>
  api('people', `/clients/${clientId}/main-branch`, { method: 'PUT', body: { branchId }, ifMatch })

export const setActive = (clientId: string, active: boolean, ifMatch?: string) =>
  api('people', `/clients/${clientId}/${active ? 'activate' : 'deactivate'}`, { method: 'POST', ifMatch })

/**
 * A Billing list page with its clients' names, which it carries only as ids. Someone without
 * `clients.read`, or a client People cannot find, gets no name.
 */
export async function withClientNames<T extends { clientId: string }>(page: Page<T>): Promise<Page<T & { clientName?: string }>> {
  // ponytail: one read per client on the page (at most a page of them); a batch read in People if lists grow.
  const ids = [...new Set(page.items.map((row) => row.clientId))]
  const names = new Map(
    await Promise.all(ids.map((id) => getClient(id).then(({ data }) => [id, `${data.firstName} ${data.lastName}`] as const, () => [id, undefined] as const))),
  )
  return { ...page, items: page.items.map((row) => ({ ...row, clientName: names.get(row.clientId) })) }
}

/** Auth's view of a client's portal access (013 contracts/staff-access.md). */
export type PortalState = 'NONE' | 'PENDING' | 'ACTIVE'
export interface PortalAccessState {
  state: PortalState
  since: string | null
  lastSignInAt: string | null
}

export const portalAccess = (clientId: string) => api<PortalAccessState>('auth', `/clients/${clientId}/portal-access`).then(({ data }) => data)
/** Gives access, or sends the link again: the earlier one stops working. */
export const givePortalAccess = (clientId: string) => api('auth', `/clients/${clientId}/portal-access`, { method: 'POST' })
/** Ends it: their sessions stop renewing, and a new access needs a new link and password (013 US5). */
export const withdrawPortalAccess = (clientId: string) => api('auth', `/clients/${clientId}/portal-access`, { method: 'DELETE' })
