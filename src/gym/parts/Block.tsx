import { useId, type ReactNode } from 'react'
import { Skeleton, Unavailable } from '@/components/page'
import { Button } from '@/components/ui/button'
import type { Reading } from '../useRead'

export function Block<T>({ title, note, what, reading, children }: { title: string; note?: ReactNode; what: string; reading: Reading<T>; children: (data: T) => ReactNode }) {
  const id = useId()
  const { read, again } = reading
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-2xl">
          {title}
        </h2>
        {note && <p className="max-w-prose text-muted-ink">{note}</p>}
      </div>
      {read.status === 'loading' && <Skeleton rows={3} label={`Cargando ${what}`} />}
      {read.status === 'failed' && (
        <div className="flex flex-col items-start gap-3">
          <Unavailable what={title} detail={`No pudimos traer ${what}. No significa que no haya nada.`} />
          <Button variant="outline" onClick={again}>
            Intentar de nuevo
          </Button>
        </div>
      )}
      {read.status === 'ready' && children(read.data)}
    </section>
  )
}
