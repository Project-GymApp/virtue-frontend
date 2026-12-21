import { api } from '../api'

/** Operators' names by id, for histories. Auth not answering leaves them unnamed; it hides no history. */
export async function operatorNames(): Promise<Record<string, string>> {
  try {
    const { data } = await api<{ items: { id: string; name: string }[] }>('auth', '/operators')
    return Object.fromEntries(data.items.map(({ id, name }) => [id, name]))
  } catch {
    return {}
  }
}
