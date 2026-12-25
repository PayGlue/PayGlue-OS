// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import { api } from '../api'
import {
  changePassword,
  confirmPasswordReset,
  getSession,
  installationNeedsSetup,
  loadInstallationStatus,
  markSetupFinished,
  installationSetupIsOpen,
  bootstrapFirstAccount,
  signInWithPassword,
  signOut,
} from '../authProvider'

const KEY = 'payglue.local.session'

const tokenResponse = (token: string) => ({
  data: {
    access_token: token,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'local:1', email: 'owner@example.com' },
  },
})

const refusal = (status: number, data: unknown) =>
  new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    data,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

const store = (expiresIn: number) =>
  localStorage.setItem(
    KEY,
    JSON.stringify({
      accessToken: 'stored-token',
      userId: 'local:1',
      email: 'owner@example.com',
      expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
    }),
  )

describe('accounts on this installation', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('needs the setup only while there is no account', async () => {
    const get = vi.spyOn(api, 'get')
    get.mockResolvedValue({ data: { needs_setup: true } })
    await loadInstallationStatus()
    expect(installationNeedsSetup()).toBe(true)

    get.mockResolvedValue({ data: { needs_setup: false } })
    await loadInstallationStatus()
    expect(installationNeedsSetup()).toBe(false)
  })

  it('keeps the setup open for the first account until the last step', async () => {
    const get = vi.spyOn(api, 'get')
    get.mockResolvedValue({ data: { needs_setup: true, setup_finished: false } })
    await loadInstallationStatus()
    expect(installationSetupIsOpen()).toBe(false)

    vi.spyOn(api, 'post').mockResolvedValue(tokenResponse('token-abc'))
    await bootstrapFirstAccount('owner@example.com', 'a-real-password')
    expect(installationSetupIsOpen()).toBe(true)
    markSetupFinished()
    expect(installationSetupIsOpen()).toBe(false)

    get.mockResolvedValue({ data: { needs_setup: false, setup_finished: false } })
    await loadInstallationStatus()
    expect(installationSetupIsOpen()).toBe(true)
  })

  it('shows the sign-in rather than the setup when the backend does not answer', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('down'))
    await loadInstallationStatus()
    expect(installationNeedsSetup()).toBe(false)
  })

  it('keeps the session it signed in with', async () => {
    vi.spyOn(api, 'post').mockResolvedValue(tokenResponse('token-abc'))
    await signInWithPassword('owner@example.com', 'a-real-password')
    expect(await getSession()).toEqual({
      accessToken: 'token-abc',
      userId: 'local:1',
      email: 'owner@example.com',
    })
  })

  it('passes on the reason the backend gives', async () => {
    const post = vi.spyOn(api, 'post')
    post.mockRejectedValue(refusal(401, { detail: 'Email or password is incorrect.' }))
    await expect(signInWithPassword('a@example.com', 'x')).rejects.toThrow(
      'Email or password is incorrect.',
    )

    post.mockRejectedValue(refusal(400, { new_password: ['This password is too common.'] }))
    await expect(confirmPasswordReset('id', 'token', 'password123')).rejects.toThrow(
      /^This password is too common\.$/,
    )
  })

  it('does not offer an expired token', async () => {
    store(-60)
    expect(await getSession()).toBeNull()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('treats rubbish in storage as no session', async () => {
    localStorage.setItem(KEY, 'not json')
    expect(await getSession()).toBeNull()
  })

  it('forgets the token on sign-out', async () => {
    store(3600)
    await signOut()
    expect(await getSession()).toBeNull()
  })

  it('changes the password as the signed-in account and keeps the new token', async () => {
    store(3600)
    const post = vi.spyOn(api, 'post').mockResolvedValue(tokenResponse('fresh-token'))
    await changePassword('old-password-1', 'new-password-1')
    expect(post).toHaveBeenCalledWith(
      '/api/v1/auth/local/password',
      { current_password: 'old-password-1', new_password: 'new-password-1' },
      { headers: { Authorization: 'Bearer stored-token' } },
    )
    expect((await getSession())?.accessToken).toBe('fresh-token')
  })
})
