import { findStaff, type Employee } from '@/features/staff/api'

/** Active staff who may lead a session: every page of People's list (a gym's staff fits in a few). */
export async function activeLeaders(): Promise<Employee[]> {
  const all: Employee[] = []
  let cursor: string | undefined
  for (let pages = 0; pages < 20; pages++) {
    const page = await findStaff({ text: '', status: 'ACTIVE', cursor })
    all.push(...page.items)
    if (!page.nextCursor) break
    cursor = page.nextCursor
  }
  return all
}

export const leaderName = (e: Employee) => `${e.firstName} ${e.lastName}`
