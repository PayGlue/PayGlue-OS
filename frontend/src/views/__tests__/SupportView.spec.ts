// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { render, screen } from '@testing-library/vue'
import { createPinia, setActivePinia } from 'pinia'
import { vi } from 'vitest'
import SupportView from '../SupportView.vue'
import { useInstallationStore } from '../../stores/installation'
import type { InstallationState } from '../../types/api'

vi.mock('../../components/AppShell.vue', () => ({ default: { template: '<div><slot /></div>' } }))

const href = (name: string) => new URL(screen.getByRole('link', { name }).getAttribute('href') ?? '')

describe('SupportView', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('opens the matching form with the version filled in, and nothing else', () => {
    useInstallationStore().state = { version: '2.0.0' } as InstallationState
    render(SupportView)

    const bug = href('Report a bug')
    expect(bug.pathname).toBe('/PayGlue/PayGlue-OS/issues/new')
    expect([...bug.searchParams.keys()]).toEqual(['template', 'environment'])
    expect(bug.searchParams.get('template')).toBe('bug_report.yml')
    expect(bug.searchParams.get('environment')).toBe('PayGlue-OS: v2.0.0\nGhost: \nDeployment: ')
  })

  it('sends questions and ideas to the hub, not into the issues', () => {
    render(SupportView)
    expect(href('Ask for help').href).toBe('https://hub.payglue.io/support')
    expect(href('Open the ideas board').href).toBe('https://hub.payglue.io/?board=ideas')
  })

  it('works before the version is known', () => {
    render(SupportView)
    expect([...href('Report a bug').searchParams.keys()]).toEqual(['template'])
  })

  it('keeps security problems out of the public issues', () => {
    render(SupportView)
    expect(href('Report it privately').pathname).toBe('/PayGlue/PayGlue-OS/security/advisories/new')
    expect(href('See the published security advisories').pathname).toBe('/PayGlue/PayGlue-OS/security/advisories')
  })
})
