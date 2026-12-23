import type { ReactNode } from 'react'
import { duration } from '@/lib/duration'
import { money } from '@/lib/format'
import type { GymOnPage, PagePlan } from '../api'
import type { Reading } from '../useRead'
import { Block } from './Block'

type Gym = Pick<GymOnPage, 'currency' | 'enrollmentFee' | 'branches'>

function soldAt(plan: PagePlan, { branches }: Gym) {
  if (branches.length < 2) return null
  if (branches.every(({ branchId }) => plan.branchIds.includes(branchId))) return 'En todas las sedes'
  return `En ${new Intl.ListFormat('es').format(branches.filter(({ branchId }) => plan.branchIds.includes(branchId)).map(({ name }) => name))}`
}

export function Plans({ title = 'Planes', gym, reading, branchId = '', fee = true, renderAction }: { title?: string; gym: Gym; reading: Reading<PagePlan[]>; branchId?: string; fee?: boolean; renderAction?: (plan: PagePlan) => ReactNode }) {
  const note = gym.enrollmentFee > 0 ? `La primera vez se suma una cuota de inscripción de ${money(gym.enrollmentFee, gym.currency)}.` : 'No hay cuota de inscripción: pagas solo el plan.'
  return (
    <Block title={title} what="los planes" reading={reading} note={fee ? note : undefined}>
      {(all) => {
        const plans = all.filter((plan) => !branchId || plan.branchIds.includes(branchId))
        if (plans.length === 0) return <p className="text-muted-ink">{all.length === 0 ? 'Por ahora no hay planes publicados.' : 'Esta sede no tiene planes publicados.'}</p>
        return (
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
            {plans.map((plan) => (
              <li key={plan.planId} className="grid gap-x-8 gap-y-3 p-5 sm:grid-cols-[1fr_auto]">
                <div className="flex min-w-0 flex-col gap-1">
                  <h3 className="text-lg wrap-anywhere">{plan.name}</h3>
                  {plan.description && <p className="max-w-prose whitespace-pre-line wrap-anywhere text-muted-ink">{plan.description}</p>}
                  {soldAt(plan, gym) && <p className="text-sm text-muted-ink">{soldAt(plan, gym)}</p>}
                </div>
                <p className="flex items-baseline gap-2 sm:flex-col sm:items-end sm:gap-0">
                  <span className="figures text-xl font-semibold">{money(plan.basePrice, gym.currency)}</span>
                  <span className="text-sm text-muted-ink">por {duration(plan.durationValue, plan.durationUnit)}</span>
                </p>
                {renderAction && <div className="flex flex-wrap gap-2 sm:col-span-2">{renderAction(plan)}</div>}
              </li>
            ))}
          </ul>
        )
      }}
    </Block>
  )
}
