import { Suspense, useId, useState } from 'react'
import { Await, useFetcher } from 'react-router'
import { Action } from '@/components/Action'
import { ConfirmDialog } from '@/components/Dialog'
import { FormMessage } from '@/components/fields'
import { Loader, Skeleton, StatusBadge, Unavailable } from '@/components/page'
import { DateText } from '@/components/values'
import type { Outcome } from '@/lib/forms'
import { useCan } from '@/session/can'
import type { PortalAccessState, PortalState } from './api'

const LABEL: Record<PortalState, { tone: 'positive' | 'warning' | 'neutral'; label: string }> = {
  ACTIVE: { tone: 'positive', label: 'Activo' },
  PENDING: { tone: 'warning', label: 'Correo enviado' },
  NONE: { tone: 'neutral', label: 'Sin acceso' },
}

/**
 * Whether the client can see their membership and payments from their phone (013 US1): given on
 * enrollment, or here by staff holding `client_access.write`. Loads on its own; Auth down leaves the
 * rest of the record usable.
 */
export function PortalAccess({ access, email, active }: { access: Promise<PortalAccessState>; email: string | null; active: boolean }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-5">
      <h2 id={id} className="text-lg">
        Acceso al portal
      </h2>
      <Suspense fallback={<Skeleton rows={1} label="Cargando acceso" />}>
        <Await resolve={access} errorElement={<Unavailable what="Acceso al portal" detail="El servicio de acceso no responde." />}>
          {(state) => <State state={state} email={email} active={active} />}
        </Await>
      </Suspense>
    </section>
  )
}

function State({ state, email, active }: { state: PortalAccessState; email: string | null; active: boolean }) {
  const fetcher = useFetcher<Outcome>()
  const busy = fetcher.state !== 'idle'
  const may = useCan()({ all: ['client_access.write'] })
  const writable = may && active
  const [confirming, setConfirming] = useState(false)
  const withdrew = fetcher.formData?.get('intent') === 'portal-withdraw' || (fetcher.data && 'ok' in fetcher.data && state.state === 'NONE')
  const shown = LABEL[state.state]
  const refusal = fetcher.data && 'fields' in fetcher.data ? fetcher.data.form : undefined

  return (
    <>
      <StatusBadge tone={shown.tone}>{shown.label}</StatusBadge>
      <p className="text-sm">
        {state.state === 'ACTIVE' ? (
          <>
            Ya creó su contraseña y entra desde su teléfono.
            {state.lastSignInAt && (
              <>
                {' '}
                Última entrada: <DateText value={state.lastSignInAt} />.
              </>
            )}
          </>
        ) : state.state === 'PENDING' ? (
          `Le enviamos el enlace a ${email ?? 'su correo'}, pero todavía no crea su contraseña. Si no lo encuentra, envíalo de nuevo: el anterior deja de servir.`
        ) : email ? (
          `Al darle acceso le llega un correo a ${email} para crear su contraseña y ver su membresía y sus pagos.`
        ) : (
          'Su ficha no tiene correo: sin correo no se le puede enviar el enlace. Agrégalo en Editar.'
        )}
      </p>
      {fetcher.data && 'ok' in fetcher.data && (
        <output className="text-sm text-tint-ink">{withdrew ? 'Acceso retirado.' : 'Correo enviado. El enlace vale 72 horas.'}</output>
      )}
      <FormMessage message={refusal} />
      {writable && state.state !== 'ACTIVE' && email && (
        <fetcher.Form method="post">
          <input type="hidden" name="intent" value="portal-access" />
          <Action type="submit" variant={state.state === 'NONE' ? 'default' : 'outline'} disabled={busy}>
            {busy ? <Loader label="Enviando" tone="button" /> : state.state === 'NONE' ? 'Dar acceso' : 'Enviar el enlace de nuevo'}
          </Action>
        </fetcher.Form>
      )}
      {may && state.state !== 'NONE' && (
        <Action type="button" variant="outline" disabled={busy} onClick={() => setConfirming(true)}>
          Retirar acceso
        </Action>
      )}
      <ConfirmDialog
        open={confirming}
        title="¿Retirar el acceso al portal?"
        confirmLabel="Retirar acceso"
        destructive
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          void fetcher.submit({ intent: 'portal-withdraw' }, { method: 'post' })
        }}
      >
        Deja de ver su membresía y sus pagos desde su teléfono en unos minutos. Si se lo vuelves a dar, recibe un enlace nuevo y crea otra
        contraseña.
      </ConfirmDialog>
    </>
  )
}
