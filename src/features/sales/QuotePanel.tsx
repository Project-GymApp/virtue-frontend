import type { ReactNode } from 'react'
import { Money } from '@/components/values'
import type { Figures } from './api'

interface Props {
  clientName: string
  document: string
  planName?: string
  /** Billing's figures, from a preview or a quote: nothing here is computed on the client (FR-012). */
  figures: Figures | null
  children?: ReactNode
}

function Line({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={strong ? 'flex items-baseline justify-between gap-3 border-t border-line pt-3 text-lg font-semibold' : 'flex items-baseline justify-between gap-3'}>
      <dt className={strong ? '' : 'text-muted-ink'}>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** "Resumen": what will be charged, line by line, as the service calculated it (US3-1). */
export function QuotePanel({ clientName, document, planName, figures, children }: Props) {
  const promotion = figures?.promotion
  return (
    <section aria-labelledby="resumen" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-6">
      <h2 id="resumen" className="text-lg">
        Resumen
      </h2>
      <p className="flex flex-col">
        <span className="font-semibold">{clientName}</span>
        <span className="figures text-sm text-muted-ink">{document}</span>
      </p>
      {figures && (
        <dl className="flex flex-col gap-2">
          <Line label={`Plan ${planName ?? ''}`.trim()}>
            <Money amount={figures.basePrice} currency={figures.currency} />
          </Line>
          {promotion && (
            <Line label={`${promotion.name}, ${promotion.discountType === 'PERCENTAGE' ? `${promotion.discountValue}%` : 'valor fijo'}`}>
              <span className="figures">−</span>
              <Money amount={figures.discountAmount} currency={figures.currency} />
            </Line>
          )}
          {figures.enrollmentFee > 0 && (
            <Line label="Cuota de inscripción">
              <Money amount={figures.enrollmentFee} currency={figures.currency} />
            </Line>
          )}
          <Line label="Total" strong>
            <Money amount={figures.total} currency={figures.currency} />
          </Line>
        </dl>
      )}
      {children}
    </section>
  )
}
