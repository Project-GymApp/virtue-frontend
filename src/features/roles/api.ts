import { api } from '@/lib/api'
import type { Page } from '@/lib/useMorePages'

// Auth (004): the permission catalog and the gym's roles.

export interface CatalogPermission {
  code: string
  module: string
  name: string
  description: string
}

export interface Role {
  roleId: string
  name: string
  description: string | null
  protected: boolean
  status: 'ACTIVE' | 'INACTIVE'
  permissions: string[]
}

export type RoleFields = Pick<Role, 'name' | 'description' | 'permissions'>

export const permissionCatalog = async () => (await api<{ items: CatalogPermission[] }>('auth', '/permissions')).data.items

export async function roles(cursor?: string) {
  const params = new URLSearchParams({ limit: '50' })
  if (cursor) params.set('cursor', cursor)
  return (await api<Page<Role>>('auth', `/roles?${params}`)).data
}

/** Roles one can still be given, for a picker: every page, since a missing role could not be given. */
export async function activeRoles() {
  // ponytail: up to 1000 roles (5 pages of Auth's maximum); a gym with more needs a searchable picker.
  const all: Role[] = []
  let cursor: string | null = null
  for (let page = 0; page < 5; page++) {
    const params = new URLSearchParams({ limit: '200' })
    if (cursor) params.set('cursor', cursor)
    const { data }: { data: Page<Role> } = await api<Page<Role>>('auth', `/roles?${params}`)
    all.push(...data.items)
    cursor = data.nextCursor
    if (!cursor) break
  }
  return all.filter((role) => role.status === 'ACTIVE').toSorted((a, b) => a.name.localeCompare(b.name, 'es'))
}

export const getRole = async (id: string) => (await api<Role>('auth', `/roles/${id}`)).data
export const createRole = async (body: RoleFields) => (await api<Role>('auth', '/roles', { body })).data
export const renameRole = (id: string, body: Pick<Role, 'name' | 'description'>) => api('auth', `/roles/${id}`, { method: 'PATCH', body })
export const recomposeRole = (id: string, permissions: string[]) => api('auth', `/roles/${id}/permissions`, { method: 'PUT', body: { permissions } })
export const setRoleActive = (id: string, active: boolean) => api('auth', `/roles/${id}/${active ? 'reactivate' : 'deactivate'}`, { method: 'POST' })
