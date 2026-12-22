import { useState } from 'react'
import { Link, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { FormDialog } from '@/components/FormDialog'
import { PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import type { Messages, Outcome } from '@/lib/forms'
import { authorOf } from '../authors'
import { History } from '../History'
import { refused } from '../refusals'
import { Fact, Facts, Said, Section } from '../Section'
import { useSession } from '../session'
import { When } from '../values'
import { deactivateOperator, getOperator, restartOperator, type Operator, type OperatorDetail } from './api'
import { operatorNames } from './names'
import { OperatorState } from './OperatorState'

// `/operadores/:operatorId`: someone's access to the console. Never deleted, and never one's own.

export async function loader({ params }: LoaderFunctionArgs) {
  const [operator, names] = await Promise.all([getOperator(params.operatorId ?? ''), operatorNames()])
  return { operator, names }
}

const MESSAGES: Messages = {
  types: {
    'not-yourself': 'Solo otro operador puede cambiar tu acceso.',
    'already-deactivated': 'Otra persona ya lo desactivó.',
  },
}

export async function action({ request, params }: ActionFunctionArgs): Promise<Outcome> {
  const id = params.operatorId ?? ''
  try {
    if ((await request.formData()).get('intent') === 'deactivate') {
      await deactivateOperator(id)
      return { ok: true, said: 'Acceso desactivado. Ya no puede entrar.' }
    }
    await restartOperator(id)
    return { ok: true, said: 'Le enviamos un enlace nuevo a su correo. Sirve una vez, durante 72 horas.' }
  } catch (error) {
    return refused(error, MESSAGES)
  }
}

const KINDS: Record<OperatorDetail['actions'][number]['kind'], string> = {
  INVITED: 'Se envió la invitación',
  RESTARTED: 'Se reinició el acceso y se envió otra invitación',
  DEACTIVATED: 'Se desactivó el acceso',
  ACCESS_SET: 'Creó su contraseña y vinculó su teléfono',
  PASSWORD_CHANGED: 'Cambió su contraseña',
}

/** The same restart, said as what it means to someone in each state. */
const RESTART: Record<Operator['state'], { label: string; effect: string }> = {
  ACTIVE: { label: 'Reiniciar acceso', effect: 'Sale de la consola en menos de un minuto. Su contraseña y su teléfono dejan de servir, y le llega un enlace nuevo para crearlos otra vez.' },
  INVITED: { label: 'Enviar otro enlace', effect: 'El enlace anterior deja de servir y le llega uno nuevo.' },
  DEACTIVATED: { label: 'Volver a invitar', effect: 'Le llega un enlace para crear una contraseña nueva y vincular su teléfono. Cuando lo haga, podrá entrar otra vez.' },
}

export function Component() {
  const { operator, names } = useLoaderData<typeof loader>()
  const own = useSession().operator?.id === operator.id
  const [asking, setAsking] = useState<'restart' | 'deactivate'>()
  const [said, setSaid] = useState<string>()
  const ask = (what: 'restart' | 'deactivate') => () => {
    setSaid(undefined)
    setAsking(what)
  }
  const { label, effect } = RESTART[operator.state]

  return (
    <>
      <PageHeader
        title={operator.name}
        description={<OperatorState state={operator.state} />}
        actions={
          own ? undefined : (
            <>
              <Button variant="outline" onClick={ask('restart')}>
                {label}
              </Button>
              {operator.state !== 'DEACTIVATED' && (
                <Button variant="outline" onClick={ask('deactivate')}>
                  Desactivar
                </Button>
              )}
            </>
          )
        }
      />
      <Said>{said}</Said>
      <Section title="Datos">
        <Facts>
          <Fact label="Correo">{operator.email}</Fact>
          <Fact label="Última entrada">{operator.lastEnteredAt ? <When value={operator.lastEnteredAt} /> : 'Nunca'}</Fact>
          <Fact label="Quién le invitó">{authorOf(operator.invitedBy, names)}</Fact>
          <Fact label="Desde">
            <When value={operator.createdAt} />
          </Fact>
        </Facts>
        {own && (
          <p className="text-sm text-muted-ink">
            Este es tu acceso. Solo otro operador puede reiniciarlo o desactivarlo; tu contraseña la cambias en <Link to="/cuenta">tu cuenta</Link>.
          </p>
        )}
      </Section>
      <Section title="Historia">
        <History entries={operator.actions.map(({ kind, actor, occurredAt }) => ({ key: `${kind} ${occurredAt}`, what: KINDS[kind], who: authorOf(actor, names), when: occurredAt }))} />
      </Section>
      {asking && (
        <FormDialog
          title={asking === 'restart' ? `${label}: ${operator.name}` : `Desactivar a ${operator.name}`}
          submitLabel={asking === 'restart' ? label : 'Desactivar'}
          destructive={asking === 'deactivate'}
          onClose={(done) => {
            setAsking(undefined)
            setSaid(done)
          }}
        >
          {() => (
            <>
              <input type="hidden" name="intent" value={asking} />
              <p className="text-muted-ink">
                {asking === 'restart' ? effect : 'Sale de la consola en menos de un minuto y no puede volver a entrar. Lo que hizo conserva su nombre. Si hace falta, después se le puede volver a invitar.'}
              </p>
            </>
          )}
        </FormDialog>
      )}
    </>
  )
}
