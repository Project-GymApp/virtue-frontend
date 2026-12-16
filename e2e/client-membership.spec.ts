import { expect, test } from '@playwright/test'
import { signedInClient } from './client.ts'
import { OWNER_EMAIL } from './platform.ts'

// 013 US2, quickstart §3: what the client sees is what the staff record says; a Billing outage is
// shown as unavailable, never as nothing.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

interface Memberships {
  active: { plan: { name: string }; startsAt: string; endsAt: string } | null
}

test('quickstart §3: plan, dates and branches equal the staff view; a renewal on account shows as a pending charge with its due date', async ({ page, request }) => {
  test.slow()
  const client = await signedInClient(request, page)
  const staff = (await client.call<Memberships>('GET', `/billing/api/v1/clients/${client.clientId}/memberships`)).active
  if (!staff) throw new Error('the staff record shows no active membership')

  const membership = page.getByRole('region', { name: 'Tu membresía' })
  await expect(membership.getByText(staff.plan.name, { exact: true })).toBeVisible()
  await expect(membership.locator(`time[datetime="${staff.endsAt}"]`)).toBeVisible()
  await expect(membership.locator(`time[datetime="${staff.startsAt}"]`)).toBeVisible()
  await expect(membership.getByText('Sede Norte')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Cobros pendientes' })).toContainText('Estás al día.')

  const { chargeId } = await client.renewOnAccount(client.clientId, client.mensual)
  const owed = (await client.chargesOf(client.clientId)).find((charge) => charge.chargeId === chargeId)
  expect(owed?.status).toBe('PENDING')
  await page.reload()
  const charges = page.getByRole('region', { name: 'Cobros pendientes' })
  await expect(charges.getByRole('listitem')).toHaveCount(1)
  await expect(charges).toContainText('Vence')
  await expect(charges).toContainText('Se pagan en el gimnasio.')
})

test('a Billing outage shows each section unavailable, never "no membership" or "up to date"', async ({ page, request }) => {
  test.slow()
  await signedInClient(request, page)
  await page.route('**/billing/api/v1/**', (route) => route.abort('connectionrefused'))
  await page.reload()

  await expect(page.getByText('Tu membresía: no disponible ahora')).toBeVisible()
  await expect(page.getByText('Tus cobros: no disponible ahora')).toBeVisible()
  await expect(page.getByText('No tienes una membresía vigente')).toHaveCount(0)
  await expect(page.getByText('Estás al día.')).toHaveCount(0)
})
