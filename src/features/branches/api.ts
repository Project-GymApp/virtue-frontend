import { api } from '@/lib/api'
import type { Page } from '@/lib/useMorePages'

// Organization's branches and People's side of them (US6-3): who has a branch as main branch, and the
// move of those people elsewhere.

export interface Branch {
  branchId: string
  name: string
  address: string | null
  city: string | null
  email: string | null
  phone: string | null
  capacity: number | null
  status: 'ACTIVE' | 'INACTIVE'
  managerStaffId: string | null
}

export type BranchFields = Pick<Branch, 'name' | 'address' | 'city' | 'email' | 'phone' | 'capacity'>

export const branches = async (cursor?: string) => (await api<Page<Branch>>('organization', `/branches?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).data
export const getBranch = async (id: string) => (await api<Branch>('organization', `/branches/${id}`)).data
export const createBranch = async (body: BranchFields) => (await api<Branch>('organization', '/branches', { body })).data
export const updateBranch = (id: string, body: BranchFields) => api('organization', `/branches/${id}`, { method: 'PATCH', body })
export const setBranchActive = (id: string, active: boolean) => api('organization', `/branches/${id}/${active ? 'reactivate' : 'deactivate'}`, { method: 'POST' })
export const setManager = (id: string, staffId: string) => api('organization', `/branches/${id}/manager`, { method: 'PUT', body: { staffId } })

export interface StaffMember {
  staffId: string
  firstName: string
  lastName: string
}

// ponytail: the first 200 active employees (People's page maximum); a bigger gym needs a searchable picker.
export const activeStaff = async () =>
  (await api<{ items: StaffMember[] }>('people', '/staff?status=ACTIVE&limit=200')).data.items.toSorted((a, b) =>
    `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'es'),
  )

export interface Assignment {
  profileType: 'CLIENT' | 'STAFF'
  profileId: string
  displayName: string
}

/** Everyone, active or not, whose main branch this is; People answers for a closed branch too. */
export const assignedTo = async (branchId: string) => (await api<Assignment[]>('people', `/people?branchId=${branchId}`)).data

export const movePeople = async (targetBranchId: string, clientIds: string[], staffIds: string[]) =>
  (await api<{ moved: number; skipped: number }>('people', '/people/main-branch/move', { body: { targetBranchId, clientIds, staffIds } })).data
