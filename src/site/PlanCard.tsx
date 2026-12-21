import type { ReactNode } from 'react'
import { price } from './price'

/** What the site and the sign-up show of a plan of Virtue's. */
export interface OfferedPlan {
  name: string
  description: string
  monthlyPrice: string
  yearlyPrice: string
  currency: string
}

/** A plan as gyms see it, on the site and in the console's preview (015 FR-025). */
export function PlanCard({ plan, children }: { plan: OfferedPlan; children?: ReactNode }) {
  const { monthlyPrice, yearlyPrice, currency } = plan
  const free = Number(monthlyPrice) === 0 && Number(yearlyPrice) === 0
  return (
    <article className="flex h-full flex-col gap-3 rounded-xl border border-line bg-surface p-6">
      <h3 className="text-lg wrap-anywhere">{plan.name}</h3>
      <p>
        <span className="figures text-3xl font-semibold tracking-[-0.02em]">{price(monthlyPrice, currency)}</span>
        {!free && <span className="text-muted-ink"> al mes</span>}
      </p>
      {!free && <p className="figures text-sm text-muted-ink">o {price(yearlyPrice, currency)} al año</p>}
      {plan.description && <p className="whitespace-pre-line text-muted-ink wrap-anywhere">{plan.description}</p>}
      {children && <div className="mt-auto pt-2">{children}</div>}
    </article>
  )
}
