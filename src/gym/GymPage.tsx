import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { gymPage, gymPlans, gymWeek, type GymOnPage, type PagePlan } from './api'
import { GymFrame } from './GymFrame'
import { NotReady } from './NoPage'
import { BranchChoice } from './parts/BranchChoice'
import { Branches } from './parts/Branches'
import { Contact } from './parts/Contact'
import { Header } from './parts/Header'
import { Plans } from './parts/Plans'
import { Week } from './parts/Week'
import { useRead, type Reading } from './useRead'

const formOf = (gym: GymOnPage, plan?: PagePlan, branchId?: string) => {
  const query = new URLSearchParams()
  if (plan) query.set('plan', plan.planId)
  if (branchId) query.set('sede', branchId)
  return `/gimnasio/${gym.slug}/registro${query.size > 0 ? `?${query}` : ''}`
}

export function GymPage({ code }: { code: string }) {
  const page = useRead(useCallback((signal?: AbortSignal) => gymPage(code, signal), [code]))
  const plans = useRead(useCallback((signal?: AbortSignal) => gymPlans(code, signal), [code]))
  const week = useRead(useCallback((signal?: AbortSignal) => gymWeek(code, signal), [code]))
  if (page.read.status !== 'ready') return <NotReady reading={page} />
  return <Shown gym={page.read.data} plans={plans} week={week} />
}

function Shown({ gym, plans, week }: { gym: GymOnPage; plans: Reading<PagePlan[]>; week: Parameters<typeof Week>[0]['reading'] }) {
  const [branchId, setBranchId] = useState('')
  useEffect(() => {
    document.title = gym.name
  }, [gym.name])

  return (
    <GymFrame gym={gym}>
      <Header gym={gym}>
        <Button asChild className="bg-white text-pine hover:bg-mint-light">
          <a href={formOf(gym, undefined, branchId)} className="text-pine no-underline hover:text-pine">
            Registrarme
          </a>
        </Button>
      </Header>
      <div className="mx-auto flex max-w-[1120px] flex-col gap-12 px-5 py-12">
        <BranchChoice branches={gym.branches} branchId={branchId} onChange={setBranchId} />
        <Plans
          gym={gym}
          reading={plans}
          branchId={branchId}
          renderAction={(plan) => (
            <>
              <Button asChild>
                <a href={formOf(gym, plan, branchId)} className="text-white no-underline hover:text-white">
                  Registrarme<span className="sr-only"> con el plan {plan.name}</span>
                </a>
              </Button>
              <Contact gym={gym} plan={plan.name} />
            </>
          )}
        />
        <Week gym={gym} reading={week} branchId={branchId} />
        <Branches branches={gym.branches} />
      </div>
    </GymFrame>
  )
}
