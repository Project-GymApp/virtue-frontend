/** The changed fields only: an unchanged value is not sent. */
export function changed<T extends object, K extends keyof T & string>(form: FormData, now: T, names: readonly K[]): Partial<Pick<T, K>> {
  const out: Partial<Pick<T, K>> = {}
  for (const name of names) {
    const raw = form.get(name)
    if (raw === null) continue
    const value = (typeof now[name] === 'number' ? Number(raw) : String(raw)) as T[K]
    if (value !== now[name]) out[name] = value
  }
  return out
}
