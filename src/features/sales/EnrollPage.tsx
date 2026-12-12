import { Link, useLoaderData } from 'react-router'
import { PageHeader } from '@/components/page'
import { SaleForm } from './SaleForm'
import { saleLoader } from './saleLoader'

// `/clientes/:clientId/inscribir` (US3-1 to US3-4, US3-7).

export const loader = saleLoader

export function Component() {
  const { client, branchId, plans, methods } = useLoaderData<typeof loader>()
  const name = `${client.firstName} ${client.lastName}`
  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to={`/clientes/${client.clientId}`}>{name}</Link> / Inscribir
      </nav>
      <PageHeader title="Inscribir en un plan" />
      {/* A new branch is a new sale: nothing chosen at the last one carries over. */}
      <SaleForm key={branchId} kind="ENROLLMENT" client={client} branchId={branchId} plans={plans} methods={methods} />
    </>
  )
}
