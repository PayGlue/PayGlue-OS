// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { render, screen, waitFor } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as api from '../../lib/api'
import { useSessionStore } from '../../stores/session'
import DashboardView from '../DashboardView.vue'

vi.mock('../../components/AppShell.vue', () => ({
  default: { template: '<div><slot /></div>' },
}))

const NOTICE = /some dashboard modules failed/i

const open = async (cmsError: Error) => {
  vi.spyOn(api, 'listWebhookEvents').mockResolvedValue([])
  vi.spyOn(api, 'getDeliveryHealth').mockResolvedValue({ providers: [], needs_you: [] } as never)
  const mappings = vi.spyOn(api, 'listMappings').mockResolvedValue([])
  vi.spyOn(api, 'getIntegrationConfig').mockRejectedValue(cmsError)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:rest(.*)*', component: DashboardView }],
  })
  await router.push('/t/first-pub/dashboard')
  render(DashboardView, { global: { plugins: [router] } })
  await waitFor(() => expect(mappings).toHaveBeenCalled())
}

describe('DashboardView', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    setActivePinia(createPinia())
    const session = useSessionStore()
    session.$patch({ accessToken: 'token' })
    session.activeTenantSlug = 'first-pub'
  })

  it('does not report a fault while nothing is connected yet', async () => {
    await open(new api.ApiHttpError('Not found', 404))
    await waitFor(() => expect(screen.getByText(/connect your ghost site/i)).toBeInTheDocument())
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument()
  })

  it('says so when a part really fails', async () => {
    await open(new api.ApiHttpError('Server error', 500))
    expect(await screen.findByText(NOTICE)).toBeInTheDocument()
  })
})
