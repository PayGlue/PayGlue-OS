// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { describe, expect, it, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import ProviderWarningsBanner from '../ProviderWarningsBanner.vue'
import type { ProviderWarning } from '../../types/api'

const polar: ProviderWarning = {
  code: 'polar_webhook_api_version_retiring',
  provider: 'polar',
  api_version: '2026-04',
  retires_on: '2027-01-11',
  switch_to: '2026-10',
}

afterEach(() => vi.useRealTimers())

describe('ProviderWarningsBanner', () => {
  it('stays empty without warnings', () => {
    expect(mount(ProviderWarningsBanner).find('[data-testid="polar-api-version-banner"]').exists()).toBe(false)
    expect(
      mount(ProviderWarningsBanner, { props: { warnings: [] } }).find('[data-testid="polar-api-version-banner"]').exists(),
    ).toBe(false)
  })

  it('names the old version, the date and the version to switch to', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-12T12:00:00'))
    const text = mount(ProviderWarningsBanner, { props: { warnings: [polar] } }).text()
    expect(text).toContain('API version 2026-04')
    expect(text).toContain('Polar retires it on January 11, 2027')
    expect(text).toContain('set the API version to 2026-10')
  })

  it('says retired once the date has passed', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-12T12:00:00'))
    expect(mount(ProviderWarningsBanner, { props: { warnings: [polar] } }).text()).toContain('Polar retired it on')
  })

  it('links to the Polar setup guide', () => {
    const link = mount(ProviderWarningsBanner, { props: { warnings: [polar] } }).find('a')
    expect(link.attributes('href')).toContain('polar')
    expect(link.attributes('target')).toBe('_blank')
  })
})
