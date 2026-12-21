import { Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { DataList, type Column } from '@/components/DataList'
import { EmptyState, PageHeader, StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { price } from '@/site/price'
import { listPlans, type Plan } from './api'

export const loader = ({ request }: LoaderFunctionArgs) => listPlans(request.signal)

const columns: Column<Plan>[] = [
  { header: 'Plan', cell: (plan) => plan.name },
  { header: 'Al mes', cell: (plan) => price(plan.monthlyPrice, plan.currency), figures: true },
  { header: 'Al año', cell: (plan) => price(plan.yearlyPrice, plan.currency), figures: true },
  { header: 'Gimnasios', cell: (plan) => plan.gyms, figures: true },
  {
    header: 'Estado',
    cell: (plan) => (plan.status === 'OFFERED' ? <StatusBadge tone="positive">Se ofrece</StatusBadge> : <StatusBadge tone="neutral">Retirado</StatusBadge>),
  },
]

const create = (
  <Button asChild>
    <Link to="/planes/nuevo" className="text-white no-underline hover:text-white">
      Nuevo plan
    </Link>
  </Button>
)

/** `/planes`: what Virtue sells to gyms. */
export function Component() {
  const plans = useLoaderData<typeof loader>()
  if (plans.length === 0) {
    return (
      <>
        <PageHeader title="Planes" />
        <EmptyState title="Aún no hay planes" text="Sin un plan que se ofrezca, ningún gimnasio puede registrarse. Crea el primero y aparecerá en el sitio." action={create} />
      </>
    )
  }
  return (
    <>
      <PageHeader title="Planes" description="Lo que Virtue ofrece a los gimnasios en el sitio y en el registro." actions={create} />
      <DataList label="Planes" rows={plans} columns={columns} rowKey={(plan) => plan.id} rowHref={(plan) => `/planes/${plan.id}`} />
    </>
  )
}
