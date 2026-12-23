import { Suspense, type ReactNode } from 'react'
import { Await, Link, useRevalidator } from 'react-router'
import { Skeleton } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Contact } from '@/gym/parts/Contact'
import { Plans } from '@/gym/parts/Plans'
import { Week } from '@/gym/parts/Week'
import type { OfferRead } from '@/lib/gymPage'
import { useClientGym } from './gym'

export function EnrollLink({ planId, children }: { planId: string; children: ReactNode }) {
  return (
    <Button asChild>
      <Link to={`/mi/inscribirme?${new URLSearchParams({ plan: planId })}`} className="text-white no-underline hover:text-white">
        {children}
      </Link>
    </Button>
  )
}

export function Offer({ data }: { data: Promise<OfferRead | null> }) {
  return (
    <Suspense fallback={<Skeleton rows={3} label="Cargando los planes" />}>
      <Await resolve={data} errorElement={null}>
        {(offer) => offer && <Shown offer={offer} />}
      </Await>
    </Suspense>
  )
}

function Shown({ offer }: { offer: OfferRead }) {
  const client = useClientGym()
  const { revalidate } = useRevalidator()
  const again = () => void revalidate()
  const gym = offer.gym.status === 'ready' ? offer.gym.data : { branches: [], currency: client.currency, enrollmentFee: 0 }
  return (
    <>
      <Plans
        gym={gym}
        fee={false}
        reading={{ read: offer.plans, again }}
        renderAction={(plan) =>
          plan.branchIds.length > 0 && (
            <>
              <EnrollLink planId={plan.planId}>
                Elegir<span className="sr-only"> el plan {plan.name}</span>
              </EnrollLink>
              <Contact gym={client} plan={plan.name} />
            </>
          )
        }
      />
      <Week gym={gym} reading={{ read: offer.week, again }} />
    </>
  )
}
