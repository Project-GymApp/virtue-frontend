import { randomUUID } from 'node:crypto'
import type { APIRequestContext } from '@playwright/test'
import { ownerApi } from './platform.ts'

/** A FREE activity and a session at Sede Norte in two days, led by `leaderStaffId`, through the owner's API. */
export async function sessionLedBy(request: APIRequestContext, leaderStaffId: string, startTime = '07:00') {
  const call = await ownerApi(request)
  const branches = (await call<{ items: { branchId: string; name: string }[] }>('GET', '/organization/api/v1/branches?status=ACTIVE&limit=50')).items
  const name = `Clase ${randomUUID().slice(0, 6)}`
  const { activityId } = await call<{ activityId: string }>('POST', '/scheduling/api/v1/activities', { name, kind: 'FREE' })
  const { sessionId } = await call<{ sessionId: string }>('POST', '/scheduling/api/v1/sessions', {
    activityId,
    branchId: branches.find((b) => b.name === 'Sede Norte')?.branchId,
    localDate: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
    startTime,
    endTime: `${String(Number(startTime.slice(0, 2)) + 1).padStart(2, '0')}${startTime.slice(2)}`,
    leaderStaffId,
    capacity: 5,
  })
  return { name, sessionId, call }
}

/** A leader on the staff list, no sign-in. */
export async function leader(request: APIRequestContext, firstName: string) {
  const call = await ownerApi(request)
  const positions = await call<{ positionId: string; status: string }[]>('GET', '/people/api/v1/positions')
  return call<{ staffId: string }>('POST', '/people/api/v1/staff', {
    documentType: 'CC',
    documentNumber: `8${randomUUID().replace(/\D/g, '').slice(0, 9)}`,
    firstName,
    lastName: randomUUID().slice(0, 6),
    positionId: positions.find((p) => p.status === 'ACTIVE')?.positionId,
  })
}
