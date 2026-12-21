import { useNavigate, useSearchParams } from 'react-router'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { EntranceForm } from './EntranceForm'
import { redirectIfIn, safeReturn } from './entrance'

export const loader = redirectIfIn

/** `/entrar`. */
export function Component() {
  const navigate = useNavigate()
  const [search] = useSearchParams()
  return (
    <AuthLayout>
      <title>Entrar · Consola de Virtue</title>
      <AuthHeading title="Consola de Virtue">Solo para quienes operan Virtue. Si trabajas en un gimnasio, entra desde la página de tu gimnasio.</AuthHeading>
      <EntranceForm recovery onEntered={() => void navigate(safeReturn(search.get('volver')), { replace: true })} />
    </AuthLayout>
  )
}
