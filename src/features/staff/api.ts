import { api } from '@/lib/api'
import { Refusal } from '@/lib/problem'
import type { Page } from '@/lib/useMorePages'
import { searchParams } from '@/features/clients/api'

// People (003) employees and Auth (004) access: who works at the gym, and what they may do in Virtue.

export type Status = 'ACTIVE' | 'INACTIVE'

export interface Employee {
  staffId: string
  userId: string
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  positionId: string | null
  positionName: string | null
  hireDate: string | null
  personStatus: Status
  status: Status
  mainBranchId: string | null
}

export interface StaffFilters {
  text: string
  status?: Status
  branchId?: string
  cursor?: string
}

export async function findStaff({ text, status, branchId, cursor }: StaffFilters, signal?: AbortSignal) {
  const params = searchParams(text)
  if (status) params.set('status', status)
  if (branchId) params.set('branchId', branchId)
  if (cursor) params.set('cursor', cursor)
  params.set('limit', '20')
  return (await api<Page<Employee>>('people', `/staff?${params}`, { signal })).data
}

export const getEmployee = async (id: string) => (await api<Employee>('people', `/staff/${id}`)).data

export interface NewEmployee {
  documentType: string
  documentNumber: string
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  positionId: string
  hireDate: string | null
  mainBranchId: string | null
}

export const registerEmployee = async (body: NewEmployee) => (await api<{ staffId: string }>('people', '/staff', { body })).data
export const updateEmployee = (id: string, body: { positionId: string; hireDate: string | null }) => api('people', `/staff/${id}`, { method: 'PATCH', body })
export const setEmployeeBranch = (id: string, branchId: string) => api('people', `/staff/${id}/main-branch`, { method: 'PUT', body: { branchId } })
export const setEmployeeActive = (id: string, active: boolean) => api('people', `/staff/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' })

export type Access = 'NONE' | 'PENDING' | 'ACTIVE'

export interface Authorization {
  access: Access
  fromRoles: { roleId: string; roleName: string; protected: boolean; permissions: string[] }[]
  direct: string[]
  effective: string[]
}

/** C12. Auth answers 404 for an employee it holds nothing about: no access, no roles (contract). */
export async function authorization(staffId: string): Promise<Authorization> {
  try {
    return (await api<Authorization>('auth', `/staff/${staffId}/authorization`)).data
  } catch (error) {
    if (error instanceof Refusal && error.status === 404) return { access: 'NONE', fromRoles: [], direct: [], effective: [] }
    throw error
  }
}

export const giveAccess = (staffId: string, email: string, displayName: string) => api<{ access: Access }>('auth', `/staff/${staffId}/access`, { body: { email, displayName } })
export const assignRole = (staffId: string, roleId: string, on: boolean) => api('auth', `/staff/${staffId}/roles/${roleId}`, { method: on ? 'PUT' : 'DELETE' })
export const grantPermission = (staffId: string, code: string, on: boolean) =>
  api('auth', `/staff/${staffId}/permissions/${encodeURIComponent(code)}`, { method: on ? 'PUT' : 'DELETE' })
