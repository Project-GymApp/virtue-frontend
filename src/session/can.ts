import { useSession } from './session'

/** What a route or action needs: every permission in `all`, at least one in `any`. */
export interface Needs {
  all?: readonly string[]
  any?: readonly string[]
}

/** The one permission check: navigation, actions and the route guard all use it (research R-803). */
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
