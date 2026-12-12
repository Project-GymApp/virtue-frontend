import { Fragment, useEffect, useEffectEvent, type ReactNode } from 'react'
import { useFetcher } from 'react-router'
import { Action } from '@/components/Action'
import { Dialog } from '@/components/Dialog'
import { FormMessage } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import type { FormRefusal, Outcome } from '@/lib/forms'
import type { Needs } from '@/session/can'

const refusalOf = (data: Outcome | undefined) => (data && !('ok' in data) ? data : undefined)

interface FormDialogProps {
  title: string
  submitLabel: string
  /** Called once the route's action answered `{ ok: true }`; the screen's loader has run again. */
  onClose: () => void
  children: (refusal?: FormRefusal) => ReactNode
}

/**
 * A create or edit form in a dialog, posted to the screen's own action. Mount it per opening: a new
 * fetcher each time, so an earlier success does not close it at once.
 */
export function FormDialog({ title, submitLabel, onClose, children }: FormDialogProps) {
  const fetcher = useFetcher<Outcome>()
  const busy = fetcher.state !== 'idle'
  const finished = useEffectEvent(onClose)
  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data && 'ok' in fetcher.data) finished()
  }, [fetcher.state, fetcher.data])
  const refusal = refusalOf(fetcher.data)

  return (
    <Dialog open title={title} onDismiss={busy ? undefined : onClose}>
      <fetcher.Form method="post" className="flex flex-col gap-4" noValidate>
        {/* After a 412 the fields start over from the stored values the screen reloaded. */}
        <Fragment key={refusal?.reloadedAt}>{children(refusal)}</Fragment>
        <FormMessage message={refusal?.form} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? <Loader label="Guardando" tone="button" /> : submitLabel}
          </Button>
        </div>
      </fetcher.Form>
    </Dialog>
  )
}

/** One operation on one row (deactivate, reactivate), posted to the screen's action; a refusal shows beside it. */
export function RowOperation({ values, needs, children }: { values: Record<string, string>; needs?: Needs; children: ReactNode }) {
  const fetcher = useFetcher<Outcome>()
  const busy = fetcher.state !== 'idle'
  const message = refusalOf(fetcher.data)?.form
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Action variant="outline" needs={needs} disabled={busy} onClick={() => void fetcher.submit(values, { method: 'post' })}>
        {children}
      </Action>
      {message && (
        <span role="alert" className="text-sm text-refusal-ink">
          {message}
        </span>
      )}
    </span>
  )
}
