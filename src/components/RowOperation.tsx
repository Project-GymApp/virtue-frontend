import type { ReactNode } from 'react'
import { useFetcher } from 'react-router'
import { Action } from '@/components/Action'
import { refusalOf, type Outcome } from '@/lib/forms'
import type { Needs } from '@/session/can'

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
