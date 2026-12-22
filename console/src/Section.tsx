import { useId, type ReactNode } from 'react'

/** One part of a record's page, named by its heading. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
      <h2 id={id} className="text-lg">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{children}</dl>
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-ink">{label}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  )
}

/** What an action just did, said out loud. */
export const Said = ({ children }: { children: ReactNode }) => (children ? <output className="block rounded-xl bg-tint px-5 py-4 font-medium text-tint-ink">{children}</output> : null)
