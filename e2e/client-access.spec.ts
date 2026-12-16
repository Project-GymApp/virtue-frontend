import { expect, test } from '@playwright/test'
import { activate, clientSignIn, enrolledClient } from './client.ts'
import { OWNER_EMAIL, mailsTo } from './platform.ts'

// 013 US1, quickstart §1: enrolling a client with an email gives them the portal by itself.

test.skip(!OWNER_EMAIL, 'E2E_EMAIL (the gym owner) is required')

test('quickstart §1.1-§1.4: enrolled with an email, the activation link sets a password and the client area shows the gym', async ({ page, request }) => {
  test.slow()
  const client = await enrolledClient(request)
  const email = String(client.email)
  const gym = await client.call<{ name: string }>('GET', '/organization/api/v1/tenant/context')

  await activate(page, email)
  expect(mailsTo(email)).toHaveLength(1)
  await clientSignIn(page, email)
  await expect(page.getByRole('banner')).toContainText(gym.name)
  await expect(page.getByRole('heading', { name: 'Tu cuenta' })).toBeVisible()
  expect((await client.call<{ state: string }>('GET', `/auth/api/v1/clients/${client.clientId}/portal-access`)).state).toBe('ACTIVE')
})

test('quickstart §1.5: enrolled without an email, no message and access NONE', async ({ request }) => {
  const client = await enrolledClient(request, { withEmail: false })
  expect((await client.call<{ state: string }>('GET', `/auth/api/v1/clients/${client.clientId}/portal-access`)).state).toBe('NONE')
})
