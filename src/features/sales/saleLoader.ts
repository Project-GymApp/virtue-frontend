import type { LoaderFunctionArgs } from 'react-router'
import { getClient } from '@/features/clients/api'
import { workingBranch } from '@/shell/gymContext'
import { branchPlans, deskPaymentMethods, openOrders } from './api'

export async function saleLoader({ params, request }: LoaderFunctionArgs) {
  const query = new URL(request.url).searchParams
  const clientId = params.clientId ?? ''
  const order = query.get('pedido') === 'no' ? undefined : (await openOrders([clientId]).catch(() => [])).at(0)
  const branchId = order?.branchId ?? query.get('sede') ?? workingBranch.get()
  const [{ data: client }, plans, methods] = await Promise.all([
    getClient(clientId),
    branchId ? branchPlans(branchId) : Promise.resolve([]),
    deskPaymentMethods(),
  ])
  return { client, branchId, plans, methods, order }
}
