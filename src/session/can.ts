import { useSession } from './session'

export interface Needs {
  all?: readonly string[]
  any?: readonly string[]
}

export function can(needs: Needs | undefined, perms: readonly string[]): boolean {
  if (!needs) return true
  const held = new Set(perms)
  if (needs.all && !needs.all.every((perm) => held.has(perm))) return false
  if (needs.any && needs.any.length > 0 && !needs.any.some((perm) => held.has(perm))) return false
  return true
}

export function useCan(): (needs: Needs | undefined) => boolean {
  const perms = useSession().claims?.perms ?? []
  return (needs) => can(needs, perms)
}
