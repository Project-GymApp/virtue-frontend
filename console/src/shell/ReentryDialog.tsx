import { useNavigate } from 'react-router'
import { Dialog } from '@/components/Dialog'
import { Button } from '@/components/ui/button'
import { EntranceForm } from '../access/EntranceForm'
import { signOut, useSession } from '../session'

/** The entrance over the current screen: the same person goes on where they were; another starts at home. */
export function ReentryDialog() {
  const { status, operator } = useSession()
  const navigate = useNavigate()
  return (
    <Dialog open={status === 'reentering'} title="Vuelve a entrar">
      <p className="text-muted-ink">Tu sesión terminó. Entra de nuevo para seguir; lo que estabas haciendo sigue aquí.</p>
      <EntranceForm
        email={operator?.email}
        onEntered={(id) => {
          if (id !== operator?.id) void navigate('/', { replace: true })
        }}
      >
        <Button type="button" variant="outline" onClick={() => void signOut()}>
          Salir
        </Button>
      </EntranceForm>
    </Dialog>
  )
}
