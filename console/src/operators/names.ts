import { listOperators } from './api'

/** Operators' names by id, for histories. Auth not answering leaves them unnamed; it hides no history. */
export async function operatorNames(): Promise<Record<string, string>> {
  const operators = await listOperators().catch(() => [])
  return Object.fromEntries(operators.map(({ id, name }) => [id, name]))
}
