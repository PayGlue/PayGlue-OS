// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md
//
// First run of an installation. What matters is not that the forms submit, it
// is that they promise nothing the backend refuses, that nothing is written
// before there is an account, and that somebody who stops halfway gets back in
// at the right place.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/vue'
import { createRouter, createWebHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('../../lib/authProvider', () => ({
  bootstrapFirstAccount: vi.fn(),
  installationNeedsSetup: vi.fn(() => true),
  markSetupFinished: vi.fn(),
  getSession: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  getSystem: vi.fn(),
  saveSystem: vi.fn(),
  sendTestMail: vi.fn(),
  createTenant: vi.fn(),
  updateIntegrationConfig: vi.fn(),
  setIntegrationCredentials: vi.fn(),
  runIntegrationHealthCheck: vi.fn(),
}))

import { bootstrapFirstAccount, installationNeedsSetup, markSetupFinished } from '../../lib/authProvider'
import {
  ApiHttpError, api, createTenant, getSystem, runIntegrationHealthCheck, saveSystem, sendTestMail,
  setIntegrationCredentials,
} from '../../lib/api'
import { useSessionStore } from '../../stores/session'
import type { SystemState } from '../../types/api'
import SetupWizardView from '../SetupWizardView.vue'

const system = (over: { mail?: Partial<SystemState['mail']>; notices?: Partial<SystemState['notices']> } = {}): SystemState => ({
  place: { mode: 'server', address: 'https://pay.example.com' },
  mail: {
    service: null, in_environment: false, host: '', port: null, security: null, user: '',
    secret_stored: false, sender: '', ...over.mail,
  },
  notices: { email: '', digest: 'problems', saved: false, ...over.notices },
  setup_finished: false,
})
const MAILED = { service: 'log' as const }
const NOTICED = { email: 'owner@example.com', saved: true }

const stub = (text: string) => ({ template: `<div>${text}</div>` })
const open = async () => {
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      { path: '/setup', name: 'setup', component: SetupWizardView },
      { path: '/tenant/create', name: 'tenant-onboarding', component: stub('Publication') },
      { path: '/t/:slug/connections', component: stub('Connections') },
      { path: '/t/:slug/connection/ghost', component: stub('Ghost') },
      { path: '/t/:slug/dashboard', component: stub('Dashboard') },
    ],
  })
  router.push('/setup')
  await router.isReady()
  render(SetupWizardView, { global: { plugins: [router] } })
  return router
}
/** Somebody with an account, at the step the saved values lead to. */
const resumeAt = async (state: SystemState) => {
  vi.mocked(installationNeedsSetup).mockReturnValue(false)
  vi.mocked(getSystem).mockResolvedValue(state)
  return open()
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string | RegExp, value: string) => fireEvent.update(screen.getByLabelText(label), value)
const heading = (name: string) => screen.findByRole('heading', { name })

const toAccount = async () => {
  await click('Continue')
  await fireEvent.click(screen.getByLabelText(/On a server/))
  await type('Address of this dashboard', 'https://pay.example.com')
  await click('Continue')
  await heading('Your account')
}
const fillAccount = async (password = 'a-long-enough-one', again = password) => {
  await type(/^email$/i, 'owner@example.com')
  await type(/^password$/i, password)
  await type(/confirm password/i, again)
}

describe('SetupWizardView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
    setActivePinia(createPinia())
    const session = useSessionStore()
    session.$patch({ user: { id: 'local:1', email: 'owner@example.com' }, accessToken: 'token' })
    session.bootstrap = vi.fn().mockResolvedValue(true)
    vi.mocked(installationNeedsSetup).mockReturnValue(true)
    vi.mocked(getSystem).mockResolvedValue(system())
    vi.spyOn(api, 'get').mockResolvedValue({ data: { available: true } })
  })

  it('states the licence boundary where it is read, without asking for consent', async () => {
    await open()
    // The permitted side and the excluded side both have to be there. Naming
    // only one of them is what turns a note into a misrepresentation.
    expect(screen.getByText(/commercially inside your own business/i)).toBeInTheDocument()
    expect(screen.getByText(/hosted or managed service/i)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('says that an address works only when it is the one it was opened at', async () => {
    await open()
    await click('Continue')
    expect(screen.getByLabelText('Address of this dashboard')).toHaveValue(window.location.origin)
    expect(screen.getByText(/so it works/)).toBeInTheDocument()

    await fireEvent.click(screen.getByLabelText(/On a server/))
    await type('Address of this dashboard', 'http://pay.example.com')
    expect(screen.queryByText(/so it works/)).toBeNull()
    expect(screen.getByText(/Make sure this address leads to this installation/)).toBeInTheDocument()
    expect(screen.getByText(/need an address with https/)).toBeInTheDocument()

    await type('Address of this dashboard', 'pay.example.com')
    await click('Continue')
    expect(screen.getByText(/Enter the whole address/)).toBeInTheDocument()
  })

  it('refuses a password that is too short or does not match', async () => {
    await open()
    await toAccount()
    expect(screen.getByText(/at least 10 characters/i)).toBeInTheDocument()
    await fillAccount('a-long-enough-one', 'something-else')
    expect(screen.getByText(/the two do not match/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled()
  })

  it('writes the address together with the account and nothing before', async () => {
    vi.mocked(bootstrapFirstAccount).mockResolvedValue({ accessToken: 't', userId: 'local:1', email: 'owner@example.com' })
    await open()
    await toAccount()
    expect(saveSystem).not.toHaveBeenCalled()
    await fillAccount()
    await click('Create account')
    await heading('How should PayGlue OS send email?')
    expect(bootstrapFirstAccount).toHaveBeenCalledWith('owner@example.com', 'a-long-enough-one', {
      mode: 'server', address: 'https://pay.example.com',
    })
  })

  it("shows the server's own reason when it rejects the password", async () => {
    vi.mocked(bootstrapFirstAccount).mockRejectedValue(new Error('This password is too common.'))
    await open()
    await toAccount()
    await fillAccount('password12345')
    await click('Create account')
    expect(await screen.findByText('This password is too common.')).toBeInTheDocument()
  })

  it('continues where somebody stopped', async () => {
    await resumeAt(system({ mail: MAILED }))
    await heading('Who hears about problems?')
    expect(screen.getByLabelText('Send notices to')).toHaveValue('owner@example.com')
  })

  it('tests the mail settings before they are saved and shows what is wrong at the field', async () => {
    await resumeAt(system())
    await heading('How should PayGlue OS send email?')
    await type('Server', 'smtp.example.com')
    await type('Port', '465')
    expect(screen.getByLabelText('Encryption')).toHaveValue('tls')
    await type('User', 'payglue')
    await type('Password', 'hunter2hunter2')
    await type('Sender', 'pay@example.com')

    vi.mocked(sendTestMail).mockRejectedValueOnce(new ApiHttpError('x', 400, { host: ['Enter the name of the mail server.'] }))
    await click('Send a test email')
    expect(await screen.findByText('Enter the name of the mail server.')).toBeInTheDocument()

    vi.mocked(sendTestMail).mockResolvedValueOnce({ sent_to: 'owner@example.com' })
    await click('Send a test email')
    expect(await screen.findByText('Test email sent to owner@example.com.')).toBeInTheDocument()
    expect(sendTestMail).toHaveBeenLastCalledWith('token', {
      service: 'smtp', host: 'smtp.example.com', port: 465, security: 'tls', user: 'payglue',
      secret: 'hunter2hunter2', sender: 'pay@example.com',
    })
    expect(saveSystem).not.toHaveBeenCalled()
  })

  it('drops the answer about settings that have changed since', async () => {
    await resumeAt(system())
    await heading('How should PayGlue OS send email?')
    await type('Server', 'smtp.wrong.example')
    let fail = (_: Error) => {}
    vi.mocked(sendTestMail).mockReturnValueOnce(new Promise((_, reject) => { fail = reject }))
    await click('Send a test email')
    await type('Server', 'smtp.example.com')
    expect(screen.getByRole('button', { name: 'Send a test email' })).toBeEnabled()
    fail(new ApiHttpError('There is no server at smtp.wrong.example.', 502))
    await new Promise((done) => setTimeout(done))
    expect(screen.queryByText(/smtp.wrong.example/)).not.toBeInTheDocument()
  })

  it('leaves mail alone that is set up in the environment', async () => {
    await resumeAt(system({ mail: { in_environment: true } }))
    await heading('How should PayGlue OS send email?')
    await click('Continue')
    await heading('Who hears about problems?')
    expect(saveSystem).not.toHaveBeenCalled()
  })

  it('connects a publication and finishes', async () => {
    vi.mocked(runIntegrationHealthCheck).mockResolvedValue({ ok: true, code: 'ok', message: '', checked_at: '' })
    vi.mocked(saveSystem).mockResolvedValue(system({ mail: MAILED, notices: NOTICED }))
    const router = await resumeAt(system({ mail: MAILED, notices: NOTICED }))
    await heading('Connect your first publication')
    await type('Name', 'Studio Notes')
    await type('Ghost address', 'notes.example.com/ghost/#/settings')
    await type('Admin API key', 'abc:def')
    await click('Connect')
    await heading('PayGlue OS is ready')
    expect(createTenant).toHaveBeenCalledWith('token', { slug: 'studio-notes' })
    expect(setIntegrationCredentials).toHaveBeenCalledWith('studio-notes', 'token', 'cms', {
      api_base_url: 'https://notes.example.com', admin_api_key: 'abc:def',
    })
    expect(saveSystem).toHaveBeenCalledWith('token', { setup_finished: true })
    expect(markSetupFinished).toHaveBeenCalled()
    await click('Connect a payment provider')
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/t/studio-notes/connections'))
  })

  it('keeps the publication when only Ghost says no', async () => {
    vi.mocked(runIntegrationHealthCheck).mockResolvedValue({ ok: false, code: 'x', message: 'Unknown key', checked_at: '' })
    vi.mocked(saveSystem).mockResolvedValue(system({ mail: MAILED, notices: NOTICED }))
    await resumeAt(system({ mail: MAILED, notices: NOTICED }))
    await heading('Connect your first publication')
    await type('Name', 'Studio Notes')
    await type('Ghost address', 'https://notes.example.com')
    await type('Admin API key', 'abc:def')
    await click('Connect')
    expect(await screen.findByText(/Unknown key/)).toBeInTheDocument()
    await click('Connect')
    await waitFor(() => expect(runIntegrationHealthCheck).toHaveBeenCalledTimes(2))
    expect(createTenant).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Connect Ghost later' })).toBeEnabled())
    await click('Connect Ghost later')
    await heading('PayGlue OS is ready')
    expect(screen.getByRole('button', { name: 'Connect Ghost' })).toBeInTheDocument()
  })

  it.each([
    ['transport_error', 'No Ghost answers at this address. Check the spelling.'],
    ['http_401', 'Ghost did not accept the key. Copy the Admin API key again.'],
    ['address_not_allowed', 'the reason of the server'],
  ])('says what to do about %s', async (code, text) => {
    vi.mocked(runIntegrationHealthCheck).mockResolvedValue({ ok: false, code, message: 'the reason of the server', checked_at: '' })
    await resumeAt(system({ mail: MAILED, notices: NOTICED }))
    await heading('Connect your first publication')
    await type('Name', 'Studio Notes')
    await type('Ghost address', 'https://notes.example.com')
    await type('Admin API key', 'abc:def')
    await click('Connect')
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('tells the two Ghost keys apart', async () => {
    await resumeAt(system({ mail: MAILED, notices: NOTICED }))
    await heading('Connect your first publication')
    await type('Name', 'Studio Notes')
    await type('Ghost address', 'https://notes.example.com')
    await type('Admin API key', 'acac4d839f6cfa04b907a04cf4')
    await click('Connect')
    expect(screen.getByText(/This is not the Admin API key/)).toBeInTheDocument()
    expect(createTenant).not.toHaveBeenCalled()
  })
})
