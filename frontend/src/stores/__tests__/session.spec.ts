// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

import { api } from '../../lib/api'
import { useSessionStore } from '../session'

describe('session store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('returns false from bootstrap when no session exists', async () => {
    const store = useSessionStore()
    const result = await store.bootstrap()

    expect(result).toBe(false)
    expect(store.idToken).toBeNull()
    expect(store.isAuthenticated).toBe(false)
  })

  it('clears session state on clearSession', () => {
    const store = useSessionStore()
    store.$patch({ user: { id: 'uid-1', email: 'test@example.com' } as any })

    store.clearSession()

    expect(store.user).toBeNull()
    expect(store.idToken).toBeNull()
    expect(store.memberships).toEqual([])
  })

  const storeToken = () =>
    localStorage.setItem(
      'payglue.local.session',
      JSON.stringify({ accessToken: 't', userId: 'local:1', email: 'owner@example.com' }),
    )

  it('stays signed out after signing out', async () => {
    // Clearing only what is on screen is not enough: the next page load would
    // read the token again and be signed in without a password.
    storeToken()
    vi.spyOn(api, 'post').mockResolvedValue({ data: { user: {}, memberships: [] } })
    const store = useSessionStore()
    expect(await store.bootstrap()).toBe(true)

    await store.signOut()

    expect(await store.bootstrap()).toBe(false)
    expect(store.isAuthenticated).toBe(false)
  })

  it('forgets a token the backend refuses', async () => {
    storeToken()
    vi.spyOn(api, 'post').mockRejectedValue(new Error('no'))
    const store = useSessionStore()
    expect(await store.bootstrap()).toBe(false)
    expect(localStorage.getItem('payglue.local.session')).toBeNull()
  })
})
