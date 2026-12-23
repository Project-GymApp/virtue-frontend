export function kept<T>(key: string): T | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

export const keep = (key: string, value: unknown) => sessionStorage.setItem(key, JSON.stringify(value))

export const forget = (key: string) => sessionStorage.removeItem(key)

export function take<T>(key: string): T | null {
  const value = kept<T>(key)
  forget(key)
  return value
}

export function keptUntilExpiry<T extends { expiresAt: string }>(key: string, now = Date.now()): T | null {
  const value = kept<T>(key)
  if (value && Date.parse(value.expiresAt) > now) return value
  forget(key)
  return null
}
