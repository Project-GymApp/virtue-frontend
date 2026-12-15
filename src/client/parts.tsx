import { Suspense, useId, type ReactNode } from 'react'
import { Await } from 'react-router'
import { Skeleton, Unavailable } from '@/components/page'
import { date, money } from '@/lib/format'
import { useClientGym } from './gym'

export function Money({ amount, currency }: { amount: number | string; currency: string }) {
  return <span className="figures">{money(amount, currency)}</span>
}

export function DateText({ value }: { value: string }) {
  const { timezone } = useClientGym()
  return <time dateTime={value}>{date(value, timezone)}</time>
}

/** One part of the page: loading, failed alone (never shown as nothing), or shown. */
export function Part<T>({ title, what, data, children }: { title: string; what: string; data: Promise<T>; children: (value: T) => ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
      <h2 id={id} className="text-lg">
        {title}
      </h2>
      <Suspense fallback={<Skeleton rows={2} label={`Cargando ${what}`} />}>
        <Await resolve={data} errorElement={<Unavailable what={what} detail="No pudimos traerlo ahora. No significa que no haya nada; intenta en un momento." />}>
          {children}
        </Await>
      </Suspense>
    </section>
  )
}
