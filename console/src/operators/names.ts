import { listOperators } from './api'

export async function operatorNames(): Promise<Record<string, string>> {
  const operators = await listOperators().catch(() => [])
  return Object.fromEntries(operators.map(({ id, name }) => [id, name]))
}
