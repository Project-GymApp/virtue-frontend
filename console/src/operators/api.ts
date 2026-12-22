import { api } from '../api'
import type { Actor } from '../authors'

export interface Operator {
  id: string
  name: string
  email: string
  state: 'INVITED' | 'ACTIVE' | 'DEACTIVATED'
  invitedBy: Actor
  createdAt: string
  lastEnteredAt: string | null
}

export interface OperatorDetail extends Operator {
  actions: { kind: 'INVITED' | 'RESTARTED' | 'DEACTIVATED' | 'ACCESS_SET' | 'PASSWORD_CHANGED'; actor: Actor; occurredAt: string }[]
}

export const listOperators = async (signal?: AbortSignal) => (await api<{ items: Operator[] }>('auth', '/operators', { signal })).data.items
export const getOperator = async (id: string) => (await api<OperatorDetail>('auth', `/operators/${id}`)).data
export const inviteOperator = (person: { name: string; email: string }) => api('auth', '/operators', { body: person })
export const restartOperator = (id: string) => api('auth', `/operators/${id}/restart`, { method: 'POST' })
export const deactivateOperator = (id: string) => api('auth', `/operators/${id}/deactivate`, { method: 'POST' })
