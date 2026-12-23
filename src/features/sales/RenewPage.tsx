import { Link, useLoaderData } from 'react-router'
import { PageHeader } from '@/components/page'
import { SaleForm } from './SaleForm'
import { saleLoader } from './saleLoader'

export const loader = saleLoader

export function Component() {
  const { client, branchId, plans, methods, order } = useLoaderData<typeof loader>()
  const name = `${client.firstName} ${client.lastName}`
  return (
    <>
      <nav aria-label="Ruta" className="text-sm text-muted-ink">
        <Link to={`/clientes/${client.clientId}`}>{name}</Link> / Renovar membresía
      </nav>
      <PageHeader title="Renovar membresía" />
      <SaleForm key={branchId} kind="RENEWAL" client={client} branchId={branchId} plans={plans} methods={methods} order={order} />
    </>
  )
}
