/** A gym's short code: 3 to 40 letters, digits and inner hyphens, as Platform Subscription takes it. */
export const SHORT_CODE = /^[a-zA-Z0-9][a-zA-Z0-9-]{1,38}[a-zA-Z0-9]$/

/** A short code from the gym's name, or '' when none can be made of it. */
export function shortCodeFrom(name: string): string {
  const code = name
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 41)
    .replace(/^-|-$/g, '')
    .slice(0, 40)
    .replace(/-$/, '')
  return SHORT_CODE.test(code) ? code : ''
}
