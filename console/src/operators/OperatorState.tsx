import { StatusBadge } from '@/components/page'
import type { Operator } from './api'

const STATE = { INVITED: ['warning', 'Invitación enviada'], ACTIVE: ['positive', 'Activo'], DEACTIVATED: ['neutral', 'Desactivado'] } as const

export const OperatorState = ({ state }: Pick<Operator, 'state'>) => <StatusBadge tone={STATE[state][0]}>{STATE[state][1]}</StatusBadge>
