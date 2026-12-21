export interface Actor {
  type: 'OPERATOR' | 'SERVER' | 'GYM' | 'SIGNUP'
  id?: string
}

const OTHERS = { OPERATOR: 'Un operador', SERVER: 'Desde el servidor', GYM: 'El gimnasio', SIGNUP: 'Al registrarse' }

export const authorOf = (actor: Actor, names: Record<string, string>) => (actor.id && names[actor.id]) || OTHERS[actor.type]
