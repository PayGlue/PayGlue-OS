// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { fireEvent, render, screen, waitFor } from '@testing-library/vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import EditionsView from '../EditionsView.vue'
import { useSessionStore } from '../../stores/session'
import type { InstallationLicence, InstallationState } from '../../types/api'

vi.mock('../../lib/api', async (original) => ({
  ApiHttpError: (await original<typeof import('../../lib/api')>()).ApiHttpError,
  getInstallation: vi.fn(),
  claimLicence: vi.fn(),
  enterLicenceKey: vi.fn(),
  openBillingPortal: vi.fn(),
  removeLicence: vi.fn(),
  startLicenceCheckout: vi.fn(),
}))
vi.mock('../../components/AppShell.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import { ApiHttpError, claimLicence, enterLicenceKey, getInstallation, openBillingPortal, removeLicence, startLicenceCheckout } from '../../lib/api'

const installation = (more: Partial<InstallationState> = {}, used = 3, limit: number | null = 3): InstallationState => ({
  version: '2.0.0',
  local: false,
  can_manage: true,
  publications: { used, limit, free: 3 },
  licence: null,
  updates: { enabled: true, due: false, checked_at: null, available: null },
  ...more,
})
const licence = (more: Partial<InstallationLicence> = {}): InstallationLicence => ({
  active: true,
  reason: null,
  plan: 'growth',
  billing: 'monthly',
  expires_at: '2027-02-25T10:00:00Z',
  key_end: 'UVWXY',
  ...more,
})

const open = async (state: InstallationState, path = '/t/first/editions') => {
  vi.mocked(getInstallation).mockResolvedValue(state)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/t/:tenantSlug/editions', name: 'editions', component: EditionsView },
      { path: '/tenant/create', component: { template: '<div />' } },
    ],
  })
  router.push(path)
  await router.isReady()
  render(EditionsView, { global: { plugins: [router] } })
  await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull())
  return router
}

describe('EditionsView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    const session = useSessionStore()
    session.$patch({ user: { id: 'uid', email: 'owner@example.com' }, accessToken: 'token' })
    session.activeTenantSlug = 'first'
  })

  it('says why somebody ended up here at the fourth publication', async () => {
    await open(installation(), '/t/first/editions?add=1')
    expect(screen.getByText('You use 3 of 3 free publications. Pick an edition to add another one.')).toBeInTheDocument()
    expect(getInstallation).toHaveBeenCalledWith('token', true)
  })

  it('opens the checkout for the edition that was picked', async () => {
    vi.mocked(startLicenceCheckout).mockRejectedValue(new ApiHttpError('Not right now.', 502))
    await open(installation())

    await fireEvent.click(screen.getByRole('radio', { name: /Agency/ }))
    await fireEvent.click(screen.getByRole('button', { name: 'Yearly' }))
    expect(screen.getByText('390 €')).toBeInTheDocument()
    await fireEvent.click(screen.getByRole('button', { name: 'Upgrade to Agency' }))

    expect(startLicenceCheckout).toHaveBeenCalledWith('token', 'agency', 'yearly')
    await waitFor(() => expect(screen.getByText('Not right now.')).toBeInTheDocument())
  })

  it('fetches the licence after the purchase and tidies the address', async () => {
    vi.mocked(claimLicence).mockResolvedValue(installation({ licence: licence() }, 3, 20))

    const router = await open(installation(), '/t/first/editions?checkout_id=ch_1234')

    await waitFor(() => expect(screen.getByText('Thank you. Your licence is active.')).toBeInTheDocument())
    expect(claimLicence).toHaveBeenCalledWith('token', 'ch_1234')
    expect(screen.getByText('3 of 20 publications in use.')).toBeInTheDocument()
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/t/first/editions'))
  })

  it('points to the receipt when a purchase is not known here', async () => {
    vi.mocked(claimLicence).mockRejectedValue(new ApiHttpError('no', 400))
    await open(installation(), '/t/first/editions?checkout_id=ch_1234')
    await waitFor(() => expect(screen.getByText(/has not arrived yet/)).toBeInTheDocument())
    expect(claimLicence).toHaveBeenCalledTimes(1)
  })

  it('asks before it moves a key from another installation', async () => {
    vi.mocked(enterLicenceKey).mockRejectedValueOnce(new ApiHttpError('used', 409, { code: 'in_use' }))
    await open(installation())

    await fireEvent.update(screen.getByLabelText('Already have a licence?'), 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY')
    await fireEvent.click(screen.getByRole('button', { name: 'Use this key' }))
    await waitFor(() => expect(screen.getByText(/Move it here\?/)).toBeInTheDocument())

    // Not without the email address, and a wrong one can be corrected.
    await fireEvent.click(screen.getByRole('button', { name: 'Move it here' }))
    expect(enterLicenceKey).toHaveBeenCalledTimes(1)
    vi.mocked(enterLicenceKey).mockRejectedValueOnce(new ApiHttpError('Not that one.', 400, { code: 'wrong_email' }))
    await fireEvent.update(screen.getByLabelText('Email address of the purchase'), 'typo@example.com')
    await fireEvent.click(screen.getByRole('button', { name: 'Move it here' }))
    await waitFor(() => expect(screen.getByText('Not that one.')).toBeInTheDocument())

    vi.mocked(enterLicenceKey).mockResolvedValueOnce(installation({ licence: licence() }, 3, 20))
    await fireEvent.update(screen.getByLabelText('Email address of the purchase'), 'buyer@example.com')
    await fireEvent.click(screen.getByRole('button', { name: 'Move it here' }))
    expect(enterLicenceKey).toHaveBeenLastCalledWith('token', 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY', 'buyer@example.com')
    await waitFor(() => expect(screen.getByText('Licence active')).toBeInTheDocument())
  })

  it('removes a licence only after a second click', async () => {
    vi.mocked(removeLicence).mockResolvedValue(installation())
    await open(installation({ licence: licence() }, 3, 20))

    await fireEvent.click(screen.getByRole('button', { name: 'Remove from this installation' }))
    expect(removeLicence).not.toHaveBeenCalled()
    await fireEvent.click(screen.getByRole('button', { name: 'Remove licence' }))
    await waitFor(() => expect(screen.getByText('Current edition')).toBeInTheDocument())
  })

  it('asks for a key only where none is in use', async () => {
    await open(installation({ licence: licence() }, 3, 20))
    expect(screen.queryByLabelText('Already have a licence?')).toBeNull()
  })

  it('shows the new edition to somebody who comes back from billing', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    vi.mocked(openBillingPortal).mockRejectedValue(new Error('offline'))
    await open(installation({ licence: licence() }, 20, 20))
    window.dispatchEvent(new Event('focus'))
    expect(getInstallation).toHaveBeenCalledTimes(1)

    await fireEvent.click(screen.getByRole('button', { name: 'Manage billing' }))
    vi.mocked(getInstallation).mockResolvedValue(installation({ licence: licence({ plan: 'agency' }) }, 20, null))
    window.dispatchEvent(new Event('focus'))

    await waitFor(() => expect(screen.getByText('20 publications in use, no limit.')).toBeInTheDocument())
  })

  it('leads to another edition with a button of its own', async () => {
    const tab = { opener: window, location: { href: '' }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    vi.mocked(openBillingPortal).mockResolvedValue({ url: 'https://creem.test/sub_1' })
    await open(installation({ licence: licence() }, 3, 20))

    await fireEvent.click(screen.getByRole('button', { name: 'Change edition' }))

    await waitFor(() => expect(tab.location.href).toBe('https://creem.test/sub_1'))
    expect(screen.getByText(/your key stays the same/)).toBeInTheDocument()
  })

  it('gives an address for billing questions, with the end of the key and never more', async () => {
    await open(installation({ licence: licence() }, 3, 20))
    const href = decodeURIComponent(screen.getByRole('link', { name: 'Write to us' }).getAttribute('href')!)
    expect(href).toMatch(/^mailto:team@payglue\.io/)
    expect(href).toContain(`Licence key ending in ${licence().key_end}`)
  })

  it('says that nothing stops when a licence has ended', async () => {
    await open(installation({ licence: licence({ active: false, reason: 'expired', plan: 'agency' }) }, 14))
    expect(screen.getByText('Your Agency licence ended on 25 February 2027.')).toBeInTheDocument()
    expect(screen.getByText(/all 14 publications keep running/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Renew Agency' })).toBeInTheDocument()
  })

  it('offers nothing on a local installation, or to somebody who cannot buy', async () => {
    await open(installation({ local: true }))
    expect(screen.getByText('A local installation runs up to 3 publications.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('sends everybody else to the administrator', async () => {
    await open(installation({ can_manage: false }))
    expect(screen.getByText(/ask the administrator/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
