import { api } from '@/lib/api'
import { WRITE_MESSAGES as WRITE_MESSAGES_BASE } from './messages'
import { addDays } from '@/lib/format'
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
  startsAt: string
  detached: boolean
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
/** Sessions ahead whose leader was deactivated: soonest first. */
export const leaderlessSessions = async (cursor?: string) =>
  (await api<Page<Session>>('scheduling', `/sessions${query({ leaderInactive: 'true', cursor, limit: '100' })}`)).data
export const schedulingSettings = () => api<{ bookingHorizonDays: number }>('scheduling', '/scheduling/settings')
export const saveSchedulingSettings = (bookingHorizonDays: number, ifMatch: string) =>
  api('scheduling', '/scheduling/settings', { method: 'PUT', body: { bookingHorizonDays }, ifMatch })
export const scheduleSession = async (body: SessionFields) => (await api<Session & { warnings: Warning[] }>('scheduling', '/sessions', { body })).data
export const createSeries = async (body: SeriesFields) =>
  (await api<{ series: { seriesId: string }; generated: number; warnings: Warning[] }>('scheduling', '/series', { body })).data

/** The Monday of `date`'s week. */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((day + 6) % 7))
}


export { addDays, dayLabel, todayIn } from '@/lib/format'

export interface Attendee {
  bookingId: string
  clientId: string
  clientName: string | null
  bookedAt: string
  bookedByType: 'CLIENT' | 'STAFF'
  bookedByStaffName: string | null
  endedAt?: string
  endedAs?: 'CLIENT' | 'GYM'
}

export interface ClientBooking {
  bookingId: string
  status: 'ACTIVE' | 'CANCELLED_BY_CLIENT' | 'CANCELLED_BY_GYM'
  activityName: string
  branchName: string | null
  localDate: string
  startTime: string
  endTime: string
  endedAs: null | 'CLIENT' | 'GYM'
}

export const scheduledSession = (id: string) => api<Session>('scheduling', `/sessions/${id}`)
export const attendees = async (id: string) => (await api<{ active: Attendee[]; cancelled: Attendee[] }>('scheduling', `/sessions/${id}/bookings`)).data
export const bookForClient = (sessionId: string, clientId: string) => api('scheduling', `/sessions/${sessionId}/bookings`, { body: { clientId } })
export const cancelForClient = (bookingId: string) => api('scheduling', `/bookings/${bookingId}/cancel`, { method: 'POST' })
export const clientBookings = async (clientId: string, scope: 'upcoming' | 'past') =>
  (await api<{ items: ClientBooking[] }>('scheduling', `/clients/${clientId}/bookings?scope=${scope}`)).data.items

/** The booking refusals (contracts/client-api.md), as the front desk reads them. */
export const BOOKING_MESSAGES = {
  types: {
    'client-inactive': 'El cliente está inactivo.',
    'no-active-membership': 'El cliente no tiene una membresía vigente.',
    'branch-not-authorized': 'Su membresía no incluye esta sede.',
    'activity-not-included': 'Su plan no incluye esta actividad.',
    'session-cancelled': 'La sesión fue cancelada.',
    'session-started': 'La sesión ya empezó.',
    'outside-horizon': 'Aún no se puede reservar esta sesión.',
    full: 'No quedan cupos.',
    'already-booked': 'Ese cliente ya tiene cupo en esta sesión.',
    'eligibility-unavailable': 'No pudimos confirmar su membresía. No se reservó nada; intenta en un momento.',
  },
} as const

export interface SeriesRecord {
  seriesId: string
  activityId: string
  branchId: string
  rule: Rule
  startTime: string
  endTime: string
  leaderStaffId: string
  capacity: number
  firstDate: string
  lastDate: string | null
  status: 'ACTIVE' | 'ENDED'
  previousSeriesId: string | null
}

export type SessionChange = Partial<Pick<SessionFields, 'localDate' | 'startTime' | 'endTime' | 'leaderStaffId' | 'capacity'>>
export type SeriesChange = Partial<Pick<SeriesFields, 'startTime' | 'endTime' | 'leaderStaffId' | 'capacity' | 'lastDate'>> & { fromDate: string }

export const changeSession = async (id: string, body: SessionChange, ifMatch: string) =>
  (await api<Session & { warnings: Warning[] }>('scheduling', `/sessions/${id}`, { method: 'PATCH', body, ifMatch })).data
export const cancelSession = (id: string, ifMatch: string) => api('scheduling', `/sessions/${id}/cancel`, { method: 'POST', ifMatch })
export const getSeries = (id: string) => api<SeriesRecord>('scheduling', `/series/${id}`)
export const changeSeries = async (id: string, body: SeriesChange, ifMatch: string) =>
  (await api<{ series: SeriesRecord; updated: number; cancelled: number; generated: number; warnings: Warning[] }>('scheduling', `/series/${id}/change`, { body, ifMatch })).data
export const endSeries = (id: string, lastDate: string, ifMatch: string) => api('scheduling', `/series/${id}/end`, { body: { lastDate }, ifMatch })

/** Change and cancel refusals (contracts/staff-api.md, US5). */
export const CHANGE_MESSAGES = {
  ...WRITE_MESSAGES_BASE,
  types: {
    'below-booked': 'Hay más reservas que ese cupo. Sube el cupo o cancela reservas primero.',
    'session-started': 'La sesión ya empezó; ya no se puede cambiar.',
    'session-cancelled': 'La sesión está cancelada.',
    'series-ended': 'La serie termina antes de esa fecha.',
  },
} as const
