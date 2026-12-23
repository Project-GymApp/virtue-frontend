export interface GymAddress {
  code: string
  form: boolean
}

export function gymAddress(path: string): GymAddress | undefined {
  const [, code, form] = /^\/gimnasio\/([a-zA-Z0-9-]{1,63})(\/registro)?\/?$/.exec(path) ?? []
  return code ? { code, form: form !== undefined } : undefined
}
