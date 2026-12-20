import { api } from '@/lib/api'
import type { Page } from '@/lib/useMorePages'

// Scheduling: activities, sessions and series. Times are the gym's local time and are
// shown from the local fields as they come. Each record is versioned; its ETag is the If-Match of the next write.

export type ActivityKind = 'FREE' | 'INCLUDED'

export const KINDS: Record<ActivityKind, string> = { FREE: 'Libre', INCLUDED: 'Incluida en planes' }

export interface Activity {
  activityId: string
  name: string
  description: string | null
  kind: ActivityKind
  status: 'ACTIVE' | 'ARCHIVED'
}

export type ActivityFields = Pick<Activity, 'name' | 'description' | 'kind'>

export interface Session {
  sessionId: string
  activityId: string
  activityName: string
  branchId: string
  branchName: string | null
  leaderStaffId: string
  leaderName: string | null
  seriesId: string | null
  localDate: string
  startTime: string
  endTime: string
  capacity: number
  booked: number
  free: number
  status: 'SCHEDULED' | 'CANCELLED'
  leaderInactive: boolean
  overlapsLeader: boolean
}

export interface Overlap {
  sessionId: string
  activityName: string
  branchId: string
  localDate: string
  startTime: string
  endTime: string
}

export interface Warning {
  type: 'leader-overlap'
  sessions: Overlap[]
}

export type Rule =
  | { kind: 'WEEKLY'; interval: number; weekdays: number[] }
  | { kind: 'MONTHLY_DAY'; interval: number; monthDay: number }
  | { kind: 'MONTHLY_WEEKDAY'; interval: number; ordinal: number; weekday: number }

export interface SessionFields {
  activityId: string
  branchId: string
  localDate: string
  startTime: string
  endTime: string
  leaderStaffId: string
  capacity: number
}

export type SeriesFields = Omit<SessionFields, 'localDate'> & { rule: Rule; firstDate: string; lastDate?: string }

export const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const

const query = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])))
  return search.size > 0 ? `?${search}` : ''
}

export const activities = async (filters: { status?: string; kind?: string; q?: string; cursor?: string }) =>
  (await api<Page<Activity>>('scheduling', `/activities${query({ ...filters, limit: '100' })}`)).data
export const getActivity = (id: string) => api<Activity>('scheduling', `/activities/${id}`)
export const createActivity = async (body: ActivityFields) => (await api<Activity>('scheduling', '/activities', { body })).data
export const updateActivity = (id: string, body: ActivityFields, ifMatch: string) => api('scheduling', `/activities/${id}`, { method: 'PATCH', body, ifMatch })
export const setActivityArchived = (id: string, archived: boolean, ifMatch: string) =>
  api<{ cancelledSessions: number }>('scheduling', `/activities/${id}/${archived ? 'archive' : 'reactivate'}`, { method: 'POST', ifMatch })

export const sessions = async (filters: { from: string; to: string; branchId?: string; activityId?: string; leaderStaffId?: string; cursor?: string }) =>
  (await api<Page<Session>>('scheduling', `/sessions${query({ ...filters, limit: '500' })}`)).data
export const scheduleSession = async (body: SessionFields) => (await api<Session & { warnings: Warning[] }>('scheduling', '/sessions', { body })).data
export const createSeries = async (body: SeriesFields) =>
  (await api<{ series: { seriesId: string }; generated: number; warnings: Warning[] }>('scheduling', '/series', { body })).data

/** `YYYY-MM-DD` plus `days`, on the calendar alone. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** The Monday of `date`'s week. */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((day + 6) % 7))
}

/** "lunes 3 de marzo", from the calendar date alone, never shifted by the browser's zone. */
export const dayLabel = (date: string) =>
  new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

/** Today in the gym's timezone, `YYYY-MM-DD`. */
export const todayIn = (timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date())
