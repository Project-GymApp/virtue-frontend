import type { LoaderFunctionArgs } from 'react-router'
import { getClient } from '@/features/clients/api'
import { workingBranch } from '@/shell/gymContext'
import { branchPlans, paymentMethods } from './api'

/** Enroll and renew: the client, the plans of the chosen branch (the working one first), the methods. */
export async function saleLoader({ params, request }: LoaderFunctionArgs) {
  const branchId = new URL(request.url).searchParams.get('sede') ?? workingBranch.get()
  const [{ data: client }, plans, methods] = await Promise.all([
    getClient(params.clientId ?? ''),
    branchId ? branchPlans(branchId) : Promise.resolve([]),
    paymentMethods(),
  ])
  return { client, branchId, plans, methods }
}
