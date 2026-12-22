import { Fragment, useEffect, useEffectEvent, type ReactNode } from 'react'
import { useFetcher } from 'react-router'
import { Dialog } from '@/components/Dialog'
import { FormMessage } from '@/components/fields'
import { Loader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { refusalOf, type FormRefusal, type Outcome } from '@/lib/forms'

interface FormDialogProps {
  title: string
  submitLabel: string
  destructive?: boolean
  ready?: boolean
  onClose: (said?: string) => void
  children: (refusal?: FormRefusal) => ReactNode
}

export function FormDialog({ title, submitLabel, destructive, ready = true, onClose, children }: FormDialogProps) {
  const fetcher = useFetcher<Outcome>()
  const busy = fetcher.state !== 'idle'
  const finished = useEffectEvent(onClose)
  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data && 'ok' in fetcher.data) finished(fetcher.data.said)
  }, [fetcher.state, fetcher.data])
  const refusal = refusalOf(fetcher.data)

  return (
    <Dialog open title={title} onDismiss={busy ? undefined : () => onClose()}>
      <fetcher.Form method="post" className="flex flex-col gap-4" noValidate>
        <Fragment key={refusal?.reloadedAt}>{children(refusal)}</Fragment>
        <FormMessage message={refusal?.form} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => onClose()}>
            Cancelar
          </Button>
          <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={busy || !ready}>
            {busy ? <Loader label="Guardando" tone="button" /> : submitLabel}
          </Button>
        </div>
      </fetcher.Form>
    </Dialog>
  )
}
