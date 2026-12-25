// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

// Version, release history and the way to the editions in the navigation.

import { fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppShell from '../AppShell.vue'
import { useSessionStore } from '../../stores/session'
import * as api from '../../lib/api'
import type { InstallationState, Release } from '../../types/api'

const state = (more: Partial<InstallationState> = {}): InstallationState => ({
  version: '2.0.0',
  local: false,
  can_manage: true,
  publications: { used: 3, limit: 3, free: 3 },
  licence: null,
  updates: { enabled: true, due: false, checked_at: null, available: null },
  ...more,
})
const release = (version: string, notes = 'Notes.', more: Partial<Release> = {}): Release => ({
  version,
  title: `PayGlue-OS ${version}: something changed`,
  notes,
  url: `https://github.com/PayGlue/PayGlue-OS/releases/tag/${version}`,
  published_at: '2027-01-02T10:00:00Z',
  major: false,
  security: false,
  ...more,
})

const mountShell = async (installation: InstallationState, releases: Release[] = []) => {
  vi.spyOn(api, 'getInstallation').mockResolvedValue(installation)
  const getReleases = vi.spyOn(api, 'getReleases').mockResolvedValue({ releases, worked: null, installation })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', component: { template: '<div />' } },
      { path: '/tenant/create', component: { template: '<div />' } },
      { path: '/t/:tenantSlug/dashboard', name: 'dashboard', component: { template: '<div />' } },
      { path: '/t/:tenantSlug/:page', component: { template: '<div />' } },
    ],
  })
  router.push('/t/tenant-a/dashboard')
  await router.isReady()
  render(AppShell, { global: { plugins: [router] } })
  await waitFor(() => expect(screen.getByText(/v2\.0\.0/)).toBeInTheDocument())
  return { getReleases }
}
const openHistory = () => fireEvent.click(screen.getByTitle('Release history'))

describe('AppShell: version and editions', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    setActivePinia(createPinia())
    const session = useSessionStore()
    session.$patch({
      user: { id: 'uid', email: 'owner@example.com' },
      accessToken: 'token',
      memberships: [{ tenant_id: '', tenant_slug: 'tenant-a', tenant_name: 'a', role: 'owner', status: 'active' }],
    })
    session.activeTenantSlug = 'tenant-a'
  })

  it('leads to the editions from the navigation and the button below it', async () => {
    await mountShell(state())
    const button = screen.getByRole('link', { name: /Upgrade/ })
    expect(button).toHaveAttribute('href', '/t/tenant-a/editions')
    expect(button).toHaveTextContent('3 of 3 free publications')
    expect(screen.getByRole('link', { name: 'Editions' })).toHaveAttribute('href', '/t/tenant-a/editions')
  })

  it.each([
    ['locally', { local: true }],
    ['for somebody who cannot buy', { can_manage: false }],
    ['with an active licence', { licence: { active: true } as any }],
  ])('has no upgrade button %s', async (_when, more) => {
    await mountShell(state(more))
    expect(screen.queryByRole('link', { name: /Upgrade/ })).toBeNull()
  })

  it('opens the release history from the logo', async () => {
    await mountShell(state(), [release('v1.0.9', 'Fixed **one** thing.')])
    await openHistory()

    await waitFor(() => expect(screen.getByText('v1.0.9')).toBeInTheDocument())
    // What runs here is listed even before its notes are out.
    expect(screen.getAllByText('Running').length).toBeGreaterThan(0)
    await fireEvent.click(screen.getByRole('button', { name: /v1\.0\.9/, hidden: true }))
    expect(screen.getByText('one').tagName).toBe('STRONG')
    expect(screen.getAllByRole('link', { name: /Upgrade/, hidden: true })).toHaveLength(2)
  })

  it('shows a newer version at the logo and opens its notes first', async () => {
    const updates = { enabled: true, due: true, checked_at: null, available: { version: 'v2.1.0', security: false } }
    const { getReleases } = await mountShell(state({ updates }), [release('v2.1.0'), release('v1.0.9')])
    expect(screen.getByText('Update available')).toBeInTheDocument()
    await waitFor(() => expect(getReleases).toHaveBeenCalledTimes(1))

    await openHistory()
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 3, hidden: true })).toHaveTextContent('PayGlue-OS v2.1.0: something changed'),
    )
  })

  it('makes a security update stand out', async () => {
    const updates = { enabled: true, due: false, checked_at: null, available: { version: 'v2.0.1', security: true } }
    await mountShell(state({ updates }), [
      release('v2.0.1', 'What was wrong.\n\n## Details\n\nLong story.', { security: true }),
      release('v1.0.0', 'First.', { major: true }),
    ])
    expect(screen.getByText('Security update')).toBeInTheDocument()
    expect(screen.queryByText('Update available')).toBeNull()

    await fireEvent.click(screen.getByText('See what it fixes'))
    await waitFor(() => expect(screen.getByText(/Please update soon/)).toBeInTheDocument())
    expect(screen.getByText('What was wrong.')).toBeInTheDocument()
    expect(screen.getByText('Long story.')).toBeInTheDocument()
    expect(screen.getByText('Major version')).toBeInTheDocument()
  })

  it('does not look for updates before a day has passed', async () => {
    const { getReleases } = await mountShell(state())
    expect(getReleases).not.toHaveBeenCalled()
  })

  it('says so when GitHub cannot be reached', async () => {
    await mountShell(state())
    vi.spyOn(api, 'checkForUpdates').mockResolvedValue({ releases: [], worked: false, installation: state() })
    await openHistory()
    await fireEvent.click(await screen.findByText('Check for updates'))
    await waitFor(() => expect(screen.getByText('GitHub cannot be reached right now.')).toBeInTheDocument())
  })
})
