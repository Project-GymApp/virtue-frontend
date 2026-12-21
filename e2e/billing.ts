import { randomUUID } from 'node:crypto'
import { expect, type APIRequestContext } from '@playwright/test'
import { ownerApi } from './platform.ts'

// What a sales walk sets up through the owner's API. The gym needs "Sede Norte"
// selling "Mensual", an enrollment fee, ENERO10 running and "Efectivo" active.

type Call = Awaited<ReturnType<typeof ownerApi>>

export async function billing(request: APIRequestContext) {
  const call = await ownerApi(request)
  const branches = (await call<{ items: { branchId: string; name: string }[] }>('GET', '/organization/api/v1/branches?status=ACTIVE&limit=50')).items
  const norte = branches.find((b) => b.name === 'Sede Norte')?.branchId ?? ''
  const plans = (await call<{ items: { planId: string; name: string }[] }>('GET', `/billing/api/v1/branches/${norte}/plans`)).items
  const methods = (await call<{ items: { paymentMethodId: string; name: string }[] }>('GET', '/billing/api/v1/payment-methods?status=ACTIVE')).items
  const mensual = plans.find((p) => p.name === 'Mensual')?.planId ?? ''
  const cash = methods.find((m) => m.name === 'Efectivo')?.paymentMethodId ?? ''
  expect(norte && mensual && cash, 'Sede Norte, Mensual and Efectivo set up').toBeTruthy()
  return { call, norte, mensual, cash, ...helpers(call, norte, cash) }
}

function helpers(call: Call, norte: string, cash: string) {
  const quote = (kind: string, clientId: string, planId: string) =>
    call<{ quoteId: string; total: number }>('POST', '/billing/api/v1/quotes', { kind, clientId, branchId: norte, planId })
  const key = () => ({ 'Idempotency-Key': randomUUID() })

  return {
    /** A client no earlier run registered, with the gym's required field. */
    async newClient() {
      const tag = randomUUID().replace(/\D/g, '').slice(0, 7).padEnd(7, '3')
      const document = `5${tag}${Date.now() % 100}`
      const client = await call<{ clientId: string }>('POST', '/people/api/v1/clients', {
        documentType: 'CC',
        documentNumber: document,
        firstName: 'Venta',
        lastName: `Prueba${tag}`,
        mainBranchId: norte,
        customFields: { blood_type: 'O+' },
      })
      return { clientId: client.clientId, name: `Venta Prueba${tag}`, document }
    },
    async enroll(clientId: string, planId: string) {
      const q = await quote('ENROLLMENT', clientId, planId)
      return call<{ membershipId: string; paymentId: string }>('POST', '/billing/api/v1/enrollments', { quoteId: q.quoteId, paymentMethodId: cash, amount: q.total }, key())
    },
    async renewOnAccount(clientId: string, planId: string) {
      const q = await quote('RENEWAL', clientId, planId)
      return call<{ chargeId: string }>('POST', '/billing/api/v1/renewals', { quoteId: q.quoteId, onAccount: {} }, key())
    },
    async endMembership(membershipId: string) {
      const { etag } = await call<{ etag: string }>('GET', `/billing/api/v1/memberships/${membershipId}`)
      await call('POST', `/billing/api/v1/memberships/${membershipId}/end`, { reason: 'e2e' }, { 'If-Match': etag })
    },
    /** Every payment recorded for the client: what "exactly one" counts. */
    async paymentsOf(clientId: string) {
      return (await call<{ items: { paymentId: string; amount: number; receiptNumber: number }[] }>('GET', `/billing/api/v1/payments?clientId=${clientId}`)).items
    },
    async chargesOf(clientId: string) {
      return (await call<{ items: { chargeId: string; status: string }[] }>('GET', `/billing/api/v1/clients/${clientId}/charges`)).items
    },
  }
}
