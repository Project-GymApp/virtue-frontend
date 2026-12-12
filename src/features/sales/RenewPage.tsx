import { Link, useLoaderData } from 'react-router'
import { PageHeader } from '@/components/page'
import { SaleForm } from './SaleForm'
import { saleLoader } from './saleLoader'

// `/clientes/:clientId/renovar` (US3-5).

export const loader = saleLoader

export function Component() {
  const { client, branchId, plans, methods } = useLoaderData<typeof loader>()
  const name = `${client.firstName} ${client.lastName}`
  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to={`/clientes/${client.clientId}`}>{name}</Link> / Renovar membresía
      </nav>
      <PageHeader title="Renovar membresía" />
      {/* A new branch is a new sale: nothing chosen at the last one carries over. */}
      <SaleForm key={branchId} kind="RENEWAL" client={client} branchId={branchId} plans={plans} methods={methods} />
    </>
  )
}
