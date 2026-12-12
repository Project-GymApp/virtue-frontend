import { useSyncExternalStore } from 'react'
import { useRouteLoaderData } from 'react-router'
import { api } from '@/lib/api'
import { can } from '@/session/can'
import { getSession } from '@/session/session'

/** Organization's `GET /api/v1/tenant/context` (contracts/organization-gym-context.md). */
export interface GymContext {
  slug: string
  name: string
  logo: string | null
  currency: string
  timezone: string
}

export interface Branch {
  branchId: string
  name: string
}

export interface ShellData {
  gym: GymContext
  /** Open branches, when the session may read them: the working-branch choice. */
  branches: Branch[]
}

const FIVE_MINUTES = 5 * 60_000
let cached: { tenant: string; at: number; gym: GymContext } | null = null
/** Set when this client changed the gym: the browser's five-minute copy is stale too. */
let changed = false

/** A renamed gym shows its new name within five minutes, as the service's cache header says. */
export const gymContextIsStale = () => !cached || Date.now() - cached.at > FIVE_MINUTES

/** After the gym, its configuration or its branches change: the shell reads them again on the next navigation. */
export function forgetGymContext() {
  cached = null
  changed = true
}

/** The gym's name, currency and timezone, cached for five minutes; loaders read it too. */
export async function loadGymContext(): Promise<GymContext> {
  const tenant = getSession().claims?.tenant ?? ''
  if (cached && cached.tenant === tenant && !gymContextIsStale()) return cached.gym
  const { data } = await api<GymContext>('organization', '/tenant/context', changed ? { cache: 'no-cache' } : {})
  cached = { tenant, at: Date.now(), gym: data }
  changed = false
  return data
}

const BRANCH_KEY = 'virtue.branch'
const branchListeners = new Set<() => void>()

/** The branch this person works at, in this tab (data-model "Working branch"). Never a restriction. */
export const workingBranch = {
  get: () => sessionStorage.getItem(BRANCH_KEY),
  set(branchId: string) {
    sessionStorage.setItem(BRANCH_KEY, branchId)
    for (const listener of branchListeners) listener()
  },
}

export function useWorkingBranch(): string | null {
  return useSyncExternalStore((listener) => {
    branchListeners.add(listener)
    return () => {
      branchListeners.delete(listener)
    }
  }, workingBranch.get)
}

/** Defaults to the employee's main branch when the session may read it, else the first open branch. */
async function defaultBranch(branches: Branch[]): Promise<string | undefined> {
  const session = getSession()
  const perms = session.claims?.perms ?? []
  if (can({ all: ['staff.read'] }, perms)) {
    const mine = await api<{ mainBranchId?: string }>('people', `/staff/${session.claims?.staff}`).catch(() => null)
    const main = mine?.data.mainBranchId
    if (main && branches.some((branch) => branch.branchId === main)) return main
  }
  return branches[0]?.branchId
}

export async function shellLoader(): Promise<ShellData> {
  const perms = getSession().claims?.perms ?? []
  const [gym, branches] = await Promise.all([
    loadGymContext(),
    can({ all: ['branches.read'] }, perms)
      ? api<{ items: Branch[] }>('organization', '/branches?status=ACTIVE&limit=50').then(
          ({ data }) => data.items,
          () => [],
        )
      : Promise.resolve([]),
  ])
  const chosen = workingBranch.get()
  if (!chosen || !branches.some((branch) => branch.branchId === chosen)) {
    const fallback = await defaultBranch(branches)
    if (fallback) workingBranch.set(fallback)
  }
  return { gym, branches }
}

export function useShellData(): ShellData {
  const data = useRouteLoaderData('shell') as ShellData | undefined
  if (!data) throw new Error('useShellData used outside the signed-in shell')
  return data
}

export const useGym = () => useShellData().gym
