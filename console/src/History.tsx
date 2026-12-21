import type { ReactNode } from 'react'
import { When } from './values'

export interface Entry {
  key: string
  what: ReactNode
  detail?: ReactNode
  who?: string
  when: string
}

/** What happened to something, newest first. */
export function History({ entries }: { entries: Entry[] }) {
  if (entries.length === 0) return <p className="text-muted-ink">Todavía no hay cambios.</p>
  return (
    <ol className="flex flex-col">
      {entries.map((entry) => (
        <li key={entry.key} className="flex flex-col gap-0.5 border-b border-line py-3 first:pt-0 last:border-b-0 last:pb-0">
          <span className="font-medium">{entry.what}</span>
          {entry.detail && <span className="text-sm wrap-anywhere">{entry.detail}</span>}
          <span className="text-sm text-muted-ink">
            {entry.who && `${entry.who} · `}
            <When value={entry.when} />
          </span>
        </li>
      ))}
    </ol>
  )
}
