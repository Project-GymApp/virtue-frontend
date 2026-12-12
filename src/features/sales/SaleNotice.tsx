import { Link } from 'react-router'
import { ConfirmDialog } from '@/components/Dialog'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import type { useSaleAttempt } from './useSaleAttempt'

type Attempt = ReturnType<typeof useSaleAttempt<unknown, unknown>>

/** What the summary says while a confirmation is out or its answer was lost (US3-4, Venta-*). */
export function SaleProgress({ state, onRetry }: { state: Attempt['state']; onRetry: () => void }) {
  if (state.name === 'sending') {
    return (
      <output className="flex flex-col gap-1 rounded-lg bg-tint px-4 py-3 text-tint-ink">
        <span className="flex items-center gap-2 font-semibold">
          <Loader label="" tone="light" /> Confirmando el pago
        </span>
        {state.resending && <span className="text-sm">La conexión va lenta. Seguimos intentando; no cierres esta página.</span>}
      </output>
    )
  }
  if (state.name !== 'unknown') return null
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-lg bg-warning px-4 py-3 text-warning-ink">
      <p className="font-semibold">Todavía no está confirmado.</p>
      <p className="text-sm">La conexión falló tres veces. Reintenta cuando vuelva: si el pago ya quedó registrado, no se registra de nuevo.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onRetry}>Reintentar</Button>
        <Button asChild variant="outline">
          <Link to="/pagos">Ver pagos de hoy</Link>
        </Button>
      </div>
    </div>
  )
}

/** Leaving while it is not known whether the sale was recorded: asked first. */
export function LeaveUnsure({ blocker }: { blocker: Attempt['blocker'] }) {
  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      title="¿Salir sin saber si se cobró?"
      confirmLabel="Salir"
      destructive
      onConfirm={() => blocker.proceed?.()}
      onCancel={() => blocker.reset?.()}
    >
      La venta todavía no está confirmada. Si sales, revisa los pagos de hoy antes de cobrar otra vez.
    </ConfirmDialog>
  )
}
