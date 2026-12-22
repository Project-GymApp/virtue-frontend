export const SHORT_CODE = /^[a-zA-Z0-9][a-zA-Z0-9-]{1,38}[a-zA-Z0-9]$/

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
