import { useEffect, useState } from 'react'
import { Link, useLoaderData, useRevalidator, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { CheckCircleIcon, CircleIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { FormDialog } from '@/components/FormDialog'
import { Loader, PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import type { Messages, Outcome } from '@/lib/forms'
import { authorOf } from '../authors'
import { PERIOD } from '../gyms/words'
import { History } from '../History'
import { operatorNames } from '../operators/names'
import { listPlans } from '../plans/api'
import { refused } from '../refusals'
import { Fact, Facts, Said, Section } from '../Section'
import { When } from '../values'
import { getSignup, resumeSignup, type SignupDetail } from './api'
import { REASON, STATE, STEPS, doing, why } from './words'

// `/registros/:signupId`: how far a sign-up got, why it stopped, and going on from there.

export async function loader({ params }: LoaderFunctionArgs) {
  const [signup, names, plans] = await Promise.all([getSignup(params.signupId ?? ''), operatorNames(), listPlans().catch(() => [])])
  return { signup, names, plan: plans.find(({ id }) => id === signup.planId)?.name }
}

const MESSAGES: Messages = {
  types: {
    'not-resumable': 'Este registro ya no se puede reanudar. Ya ves cómo está ahora.',
    'slug-taken': 'No puede seguir: el código corto ya lo tiene otro registro. Quien lo creó tiene que registrarse otra vez con otro código.',
  },
}

export async function action({ params }: ActionFunctionArgs): Promise<Outcome> {
  try {
    await resumeSignup(params.signupId ?? '')
    return { ok: true, said: 'Registro reanudado. Aquí ves cómo avanza.' }
  } catch (error) {
    return refused(error, MESSAGES)
  }
}

const REFRESH_MS = 3_000

/** While it advances, the page follows it; not while hidden, nor once it is stuck. */
function useProgress(moving: boolean) {
  const { revalidate } = useRevalidator()
  useEffect(() => {
    if (!moving) return
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void revalidate()
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [moving, revalidate])
}

function Progress({ signup }: { signup: SignupDetail }) {
  const at = signup.state === 'DONE' ? STEPS.length : STEPS.findIndex(([step]) => step === signup.step)
  const stopped = signup.state === 'FAILED' || signup.stuck
  return (
    <ol className="flex flex-col gap-3">
      {STEPS.map(([step, what], index) => (
        <li key={step} className="flex items-center gap-3" aria-current={index === at ? 'step' : undefined}>
          {index < at ? (
            <CheckCircleIcon aria-hidden="true" weight="fill" className="size-6 flex-none text-pine" />
          ) : index === at && stopped ? (
            <WarningCircleIcon aria-hidden="true" className="size-6 flex-none text-warning-ink" />
          ) : (
            <CircleIcon aria-hidden="true" className="size-6 flex-none text-muted-ink" />
          )}
          <span className={index > at ? 'text-muted-ink' : undefined}>{what}</span>
          <span className="ml-auto text-sm text-muted-ink">{index < at ? 'Hecho' : index > at ? 'Falta' : stopped ? 'Se detuvo aquí' : <Loader label="En curso" />}</span>
        </li>
      ))}
    </ol>
  )
}

export function Component() {
  const { signup, names, plan } = useLoaderData<typeof loader>()
  const [asking, setAsking] = useState(false)
  const [said, setSaid] = useState<string>()
  const started = signup.confirmedAt !== null
  const moving = signup.state === 'SETTING_UP' && !signup.stuck
  useProgress(moving)
  const reason = why(signup)
  const [tone, state] = STATE[signup.state]

  return (
    <>
      <PageHeader
        title={signup.gymName}
        description={<StatusBadge tone={signup.stuck ? 'warning' : tone}>{signup.stuck ? 'Atascado' : state}</StatusBadge>}
        actions={
          signup.state === 'DONE' && signup.tenantId ? (
            <Button asChild>
              <Link to={`/gimnasios/${signup.tenantId}`} className="text-white no-underline hover:text-white">
                Ver el gimnasio
              </Link>
            </Button>
          ) : signup.state === 'FAILED' || signup.stuck ? (
            <Button
              onClick={() => {
                setSaid(undefined)
                setAsking(true)
              }}
            >
              Reanudar
            </Button>
          ) : undefined
        }
      />
      <Said>{signup.state === 'DONE' && said ? 'El gimnasio quedó listo.' : said}</Said>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Avance">
          {started ? <Progress signup={signup} /> : <p className="text-muted-ink">{signup.state === 'LAPSED' ? 'Nadie confirmó el correo a tiempo, así que no se creó nada.' : 'Falta que la persona confirme su correo. Hasta entonces no se crea nada.'}</p>}
          {reason && <p className="rounded-md bg-warning px-4 py-3 text-sm text-warning-ink">{reason}</p>}
          {started && signup.state !== 'DONE' && <p className="text-sm text-muted-ink">Intentos en este paso: {signup.attempts}</p>}
        </Section>
        <Section title="Datos">
          <Facts>
            <Fact label="Código corto">{signup.slug}</Fact>
            <Fact label="Plan">
              {plan ?? 'No disponible ahora'}, {PERIOD[signup.period]}
            </Fact>
            <Fact label="Moneda">{signup.currency}</Fact>
            <Fact label="Zona horaria">{signup.timezone}</Fact>
            <Fact label="Se registró">
              <When value={signup.createdAt} />
            </Fact>
            {signup.confirmedAt ? (
              <Fact label="Confirmó su correo">
                <When value={signup.confirmedAt} />
              </Fact>
            ) : (
              <Fact label={signup.state === 'LAPSED' ? 'Venció' : 'Puede confirmar hasta'}>
                <When value={signup.expiresAt} />
              </Fact>
            )}
            {signup.owner && (
              <>
                <Fact label="Dueño">
                  {signup.owner.firstName} {signup.owner.lastName}
                </Fact>
                <Fact label="Correo">{signup.owner.email}</Fact>
              </>
            )}
          </Facts>
        </Section>
      </div>
      <Section title="Historia">
        <History
          entries={signup.actions.map(({ detail, actor, occurredAt }) => ({
            key: occurredAt,
            what: `Se reanudó desde «${doing(detail.step)}»`,
            detail: detail.reason && REASON[detail.reason],
            who: authorOf(actor, names),
            when: occurredAt,
          }))}
        />
      </Section>
      {asking && (
        <FormDialog
          title="Reanudar el registro"
          submitLabel="Reanudar"
          onClose={(done) => {
            setAsking(false)
            setSaid(done)
          }}
        >
          {() => <p className="text-muted-ink">Sigue desde «{doing(signup.step)}». Lo que ya está hecho no se repite. Antes, revisa que se haya resuelto lo que lo detuvo.</p>}
        </FormDialog>
      )}
    </>
  )
}
