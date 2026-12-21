import { useEffect, useState } from 'react'
import { Link, replace, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { AuthHeading, AuthLayout } from '@/components/AuthLayout'
import { FormMessage } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { formRefusal } from '@/lib/forms'
import { Refusal } from '@/lib/problem'
import { call } from '@/site/api'
import { CONTACT_EMAIL } from '@/site/contact'

// `/signup/confirm?gym=…&c=…`: where the sign-up's email points (010); it must not move. As on
// set-password, the token leaves the address at once and lives only in memory. Opening the page creates
// nothing (mail scanners open links): the button does. An open session is left as it is.

let link: { token: string; gym: string } | null = null

type Status = 'PENDING' | 'SETTING_UP' | 'DONE' | 'FAILED'
interface State {
  status: Status | 'INVALID' | 'UNREAD'
  gymName?: string
}

async function readState(token: string, signal?: AbortSignal): Promise<State> {
  try {
    return await call<State>('/signups/state', { body: { token }, signal })
  } catch (error) {
    if (error instanceof Refusal) return { status: error.status === 410 ? 'INVALID' : 'UNREAD' }
    throw error
  }
}

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url)
  const token = url.searchParams.get('c')
  if (token) {
    link = { token, gym: url.searchParams.get('gym') ?? '' }
    throw replace(url.pathname)
  }
  return link && { ...link, state: await readState(link.token) }
}

const EVERY = 3_000
const LATER = 15_000

/** Follows the set-up: every 3 s for two minutes, then every 15. An answer that does not come is asked again. */
function useSetUp(token: string, running: boolean, onState: (state: State) => void) {
  const [long, setLong] = useState(false)
  useEffect(() => {
    if (!running) return
    const abort = new AbortController()
    const began = Date.now()
    let timer: ReturnType<typeof setTimeout>
    const next = () => {
      timer = setTimeout(
        () => {
          void readState(token, abort.signal).then((state) => {
            if (abort.signal.aborted) return
            setLong(Date.now() - began > 30_000)
            if (state.status === 'UNREAD' || state.status === 'SETTING_UP') next()
            else onState(state)
          })
        },
        Date.now() - began < 120_000 ? EVERY : LATER,
      )
    }
    next()
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [token, running, onState])
  return long
}

function Confirmation({ token, gym, initial }: { token: string; gym: string; initial: State }) {
  const [state, setState] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  const long = useSetUp(token, state.status === 'SETTING_UP', setState)
  const name = <strong className="font-semibold wrap-anywhere text-ink">{state.gymName ?? initial.gymName ?? gym}</strong>

  async function confirm() {
    setBusy(true)
    setMessage(undefined)
    try {
      const { status } = await call<{ status: Status }>('/signups/confirm', { body: { token } })
      setState((now) => ({ ...now, status }))
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      if (error.status === 410) setState({ status: 'INVALID' })
      else if (error.type === 'no-answer') setMessage('No recibimos respuesta. Puedes confirmar otra vez: el gimnasio no se crea dos veces.')
      else setMessage(formRefusal(error).form)
    } finally {
      setBusy(false)
    }
  }

  async function readAgain() {
    setBusy(true)
    setState(await readState(token))
    setBusy(false)
  }

  switch (state.status) {
    case 'PENDING':
      return (
        <>
          <AuthHeading title="Confirma tu registro">Al confirmar creamos {name} en Virtue. Antes de eso no existe nada.</AuthHeading>
          <FormMessage message={message} />
          <Button disabled={busy} onClick={() => void confirm()}>
            {busy ? <Loader label="Confirmando" tone="button" /> : 'Crear mi gimnasio'}
          </Button>
        </>
      )
    case 'SETTING_UP':
      return (
        <>
          <AuthHeading title="Estamos creando tu gimnasio">
            {long ? <>Está tardando más de lo normal. Sigue solo: puedes cerrar esta página y te llegará un correo cuando {name} esté listo.</> : <>Preparamos {name}. Toma unos segundos.</>}
          </AuthHeading>
          <Loader label="Creando el gimnasio" />
        </>
      )
    case 'DONE':
      return (
        <>
          <AuthHeading title="Tu gimnasio está listo">
            Te enviamos otro correo para que elijas tu contraseña. Ábrelo y entrarás a {name}.
          </AuthHeading>
          {gym && (
            <p className="text-sm text-muted-ink">
              ¿Ya tienes contraseña? <Link to={`/g/${gym}`}>Entra a tu gimnasio</Link>
            </p>
          )}
        </>
      )
    case 'FAILED':
      return (
        <AuthHeading title="No pudimos terminar de crear tu gimnasio">
          El registro de {name} quedó guardado y el equipo de Virtue ya lo ve para resolverlo. No hace falta que te registres otra vez.
          {CONTACT_EMAIL && (
            <>
              {' '}
              Si quieres preguntar, escribe a <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </>
          )}
        </AuthHeading>
      )
    case 'INVALID':
      return (
        <>
          <AuthHeading title="Este enlace ya no sirve">
            Puede que hayan pasado las 24 horas o que hayas pedido otro mensaje después: usa el último que te llegó. Si no lo tienes, registra tu
            gimnasio otra vez.
          </AuthHeading>
          <a href="/registro">Registrar mi gimnasio</a>
        </>
      )
    case 'UNREAD':
      return (
        <>
          <AuthHeading title="No pudimos leer tu registro">No perdiste nada. Intenta de nuevo en un momento.</AuthHeading>
          <Button variant="outline" disabled={busy} onClick={() => void readAgain()}>
            Intentar de nuevo
          </Button>
        </>
      )
  }
}

export function Component() {
  const data = useLoaderData<typeof loader>()
  return (
    <AuthLayout>
      {data ? (
        <div aria-live="polite" className="flex flex-col gap-6">
          <Confirmation token={data.token} gym={data.gym} initial={data.state} />
        </div>
      ) : (
        <AuthHeading title="Abre de nuevo el enlace de tu correo">
          Por seguridad, el enlace no se queda en la dirección del navegador. Ábrelo otra vez desde el correo para confirmar tu gimnasio.
        </AuthHeading>
      )}
    </AuthLayout>
  )
}
