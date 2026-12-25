// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TenantOnboardingView from '../TenantOnboardingView.vue'
import { onboardingProviderPath } from '../../lib/connectionProviders'
import { useSessionStore } from '../../stores/session'

vi.mock('../../lib/api', async (original) => ({
  ApiHttpError: (await original<typeof import('../../lib/api')>()).ApiHttpError,
  api: { get: vi.fn() },
  createTenant: vi.fn(),
  getInstallation: vi.fn().mockRejectedValue(new Error('offline')),
}))

vi.mock('../../lib/authProvider', () => ({
  getSession: vi.fn().mockResolvedValue({
    accessToken: 'local-token',
    userId: 'local:1',
    email: 'owner@example.com',
  }),
}))

vi.mock('../../components/AppShell.vue', () => ({
  default: { template: '<div data-testid="shell"><slot /></div>' },
}))

import { ApiHttpError, api, createTenant, getInstallation } from '../../lib/api'

const buildRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/tenant/create', name: 'tenant-onboarding', component: TenantOnboardingView },
      { path: '/t/:tenantSlug/editions', name: 'editions', component: { template: '<div>Editions</div>' } },
      { path: '/t/:tenantSlug/mappings', name: 'mappings', component: { template: '<div>Mappings</div>' } },
      { path: '/tenant/select', name: 'tenant-select', component: { template: '<div>Select</div>' } },
    ],
  })

describe('TenantOnboardingView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({ data: { available: true } } as any)

    const session = useSessionStore()
    session.$patch({
      user: { id: 'test-uid', email: 'owner@example.com' } as any,
      accessToken: 'fake-access-token',
      memberships: [],
    })
    session.activeTenantSlug = null
  })

  // PG-402: step 3 used to send only Polar to its connection page. Every
  // provider a publisher can pick goes to its own page now.
  const PICKABLE = [
    ['polar', 'Polar'],
    ['paypal', 'PayPal'],
    ['gumroad', 'Gumroad'],
    ['paddle', 'Paddle'],
    ['kofi', 'Ko-fi'],
    ['creem', 'Creem'],
    ['patreon', 'Patreon'],
    ['dodo', 'Dodo Payments'],
    ['digistore24', 'Digistore24'],
  ] as const

  it('knows a connection page for every provider step 3 offers', () => {
    for (const [key] of PICKABLE) {
      expect(onboardingProviderPath('acme', key)).toBe(`/t/acme/connection/${key}`)
    }
    expect(onboardingProviderPath('acme', 'stripe')).toBe('/t/acme/connections')
  })

  it.each(PICKABLE)('step 3 sends %s to its own connection page', async (key, name) => {
    const router = buildRouter()
    router.push('/tenant/create?step=3')
    await router.isReady()
    const push = vi.spyOn(router, 'push').mockResolvedValue(undefined)

    render(TenantOnboardingView, { global: { plugins: [router] } })

    const card = screen.getAllByText(name).map((el) => el.closest('button')).find(Boolean)
    if (!card) throw new Error(`no card for ${name}`)
    await fireEvent.click(card)
    await fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Set up ${name}$`) }))

    expect(push).toHaveBeenCalledTimes(1)
    expect(push.mock.calls[0][0]).toMatch(new RegExp(`/connection/${key}$`))
  })

  it('creates an organization and moves to the Ghost connection step', async () => {
    vi.mocked(createTenant).mockResolvedValue({ tenant_slug: 'acme-corp' } as any)
    const session = useSessionStore()
    const bootstrapMock = vi.fn(async () => {
      session.memberships = [{ tenant_id: 'tid-1', tenant_slug: 'acme-corp', tenant_name: 'Acme Corp', role: 'owner', status: 'active' }]
      return true
    })
    session.bootstrap = bootstrapMock

    const router = buildRouter()
    router.push('/tenant/create')
    await router.isReady()

    render(TenantOnboardingView, {
      global: {
        plugins: [router],
      },
    })

    await fireEvent.update(screen.getByPlaceholderText('Acme Media'), 'Acme Corp')

    await waitFor(() => {
      expect(screen.getByText('Available')).toBeInTheDocument()
    })

    await fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    await waitFor(() => {
      expect(createTenant).toHaveBeenCalledWith('local-token', { slug: 'acme-corp' })
      expect(bootstrapMock).toHaveBeenCalledTimes(1)
    })
    await waitFor(() => {
      expect(session.activeTenantSlug).toBe('acme-corp')
      expect(screen.getByText(/connect your ghost blog/i)).toBeInTheDocument()
    })
  })

  it('says there is no room to somebody without a publication of their own', async () => {
    vi.mocked(createTenant).mockRejectedValue(
      new ApiHttpError('This installation can run up to 3 publications.', 402, {
        upgrade_required: true,
      }),
    )

    const router = buildRouter()
    router.push('/tenant/create')
    await router.isReady()

    render(TenantOnboardingView, {
      global: {
        plugins: [router],
      },
    })

    await fireEvent.update(screen.getByPlaceholderText('Acme Media'), 'Acme Corp')

    await waitFor(() => {
      expect(screen.getByText('Available')).toBeInTheDocument()
    })

    await fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    await waitFor(() => {
      expect(screen.getByText(/covers no more publications/i)).toBeInTheDocument()
    })
    expect(screen.queryByText(/connect your ghost blog/i)).not.toBeInTheDocument()
  })

  it.each([
    ['on its own for the first publication', [], false],
    ['inside the dashboard for every further one', ['first-pub'], true],
  ] as const)('opens %s', async (_name, slugs, inShell) => {
    useSessionStore().memberships = slugs.map((slug) => ({
      tenant_id: '', tenant_slug: slug, tenant_name: slug, role: 'owner', status: 'active',
    }))
    const router = buildRouter()
    router.push('/tenant/create')
    await router.isReady()

    render(TenantOnboardingView, { global: { plugins: [router] } })

    expect(screen.queryByTestId('shell') !== null).toBe(inShell)
    expect(
      screen.getByText(inShell ? 'Add a publication' : 'Create your publication'),
    ).toBeInTheDocument()
  })

  describe('without room for one more', () => {
    const full = { publications: { used: 3, limit: 3, free: 3 } } as any
    const withDashboard = () => {
      const session = useSessionStore()
      session.$patch({
        memberships: [{ tenant_id: '', tenant_slug: 'first', tenant_name: 'first', role: 'owner', status: 'active' }],
      })
      session.activeTenantSlug = 'first'
    }
    const open = async () => {
      const router = buildRouter()
      router.push('/tenant/create')
      await router.isReady()
      render(TenantOnboardingView, { global: { plugins: [router] } })
      return router
    }

    it('leads to the editions before a name is typed', async () => {
      withDashboard()
      vi.mocked(getInstallation).mockResolvedValue(full)

      const router = await open()

      await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/t/first/editions?add=1'))
      expect(createTenant).not.toHaveBeenCalled()
    })

    it('leads to the editions when the backend says so only at the end', async () => {
      withDashboard()
      vi.mocked(getInstallation).mockRejectedValue(new Error('offline'))
      vi.mocked(createTenant).mockRejectedValue(new ApiHttpError('full', 402, { upgrade_required: true }))

      const router = await open()
      await fireEvent.update(screen.getByPlaceholderText('Acme Media'), 'The fourth')
      await waitFor(() => expect(screen.getByRole('button', { name: /continue/i })).toBeEnabled())
      await fireEvent.click(screen.getByRole('button', { name: /continue/i }))

      await waitFor(() => expect(router.currentRoute.value.name).toBe('editions'))
    })
  })
})
