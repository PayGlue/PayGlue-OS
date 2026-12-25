// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md
//
// Accounts and sessions. Accounts live in this installation, and the backend
// issues the token. The rest of the application asks this module and never
// touches the stored session itself.

import { api, toActionableApiError } from './api'
import type { PlacePayload } from '../types/api'

export interface AuthSession {
  accessToken: string
  userId: string
  email: string
}

const STORAGE_KEY = 'payglue.local.session'

let needsSetup = false
let setupFinished = true

/** True while this installation has no account, which is when the setup runs. */
export const installationNeedsSetup = (): boolean => needsSetup

/** True from the first account until the last step of the setup. */
export const installationSetupIsOpen = (): boolean => !needsSetup && !setupFinished

export const markSetupFinished = (): void => {
  setupFinished = true
}

/** Asks the backend whether there is an account yet. Called once at startup. */
export const loadInstallationStatus = async (): Promise<void> => {
  try {
    const { data } = await api.get<{ needs_setup: boolean; setup_finished: boolean }>('/api/v1/auth/local/status')
    needsSetup = Boolean(data?.needs_setup)
    setupFinished = data?.setup_finished !== false
  } catch {
    // Without an answer the sign-in page is the safe choice. It says itself
    // that the backend cannot be reached as soon as somebody tries to sign in.
    needsSetup = false
    setupFinished = true
  }
}

// -- stored session ----------------------------------------------------------

interface StoredSession extends AuthSession {
  expiresAt: number
}

const readStored = (): StoredSession | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredSession
    if (!parsed?.accessToken) return null
    // Expiry is checked here as well as at the backend, so an obviously dead
    // token never costs a round trip.
    if (parsed.expiresAt && parsed.expiresAt * 1000 < Date.now()) {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

interface TokenResponse {
  access_token: string
  expires_at: number
  user: { id: string; email: string }
}

const storeToken = (data: TokenResponse): AuthSession => {
  const session: StoredSession = {
    accessToken: data.access_token,
    userId: data.user.id,
    email: data.user.email,
    expiresAt: data.expires_at,
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  return { accessToken: session.accessToken, userId: session.userId, email: session.email }
}

/** The password rules answer with a list under the field, shown as it is. */
const readable = (error: unknown): Error => {
  const apiError = toActionableApiError(error)
  for (const field of ['password', 'new_password', 'email']) {
    const messages = apiError.data?.[field]
    if (Array.isArray(messages) && messages.length > 0) return new Error(String(messages[0]))
  }
  return apiError
}

const post = async <T>(path: string, body: unknown, token?: string): Promise<T> => {
  try {
    const { data } = await api.post<T>(
      `/api/v1/auth/local/${path}`,
      body,
      token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
    )
    return data
  } catch (error) {
    throw readable(error)
  }
}

// -- what the application uses -----------------------------------------------

export const getSession = async (): Promise<AuthSession | null> => {
  const stored = readStored()
  if (!stored) return null
  return { accessToken: stored.accessToken, userId: stored.userId, email: stored.email }
}

export const signOut = async (): Promise<void> => {
  // Nothing to call: the token is short-lived, and a stolen one stops working
  // once the password changes, which the backend checks.
  localStorage.removeItem(STORAGE_KEY)
}

export const signInWithPassword = async (email: string, password: string): Promise<AuthSession> =>
  storeToken(await post<TokenResponse>('token', { email, password }))

/** Creates the first account. Works only while there is none. */
export const bootstrapFirstAccount = async (
  email: string,
  password: string,
  place?: PlacePayload,
): Promise<AuthSession> => {
  const data = await post<TokenResponse>('bootstrap', { email, password, place })
  needsSetup = false
  setupFinished = false
  return storeToken(data)
}

export const requestPasswordReset = async (email: string): Promise<void> => {
  await post('password/reset', { email })
}

/** Also how somebody who was invited to a team sets their first password. */
export const confirmPasswordReset = async (
  id: string,
  token: string,
  newPassword: string,
): Promise<AuthSession> =>
  storeToken(
    await post<TokenResponse>('password/reset/confirm', { id, token, new_password: newPassword }),
  )

export const changePassword = async (
  currentPassword: string,
  newPassword: string,
): Promise<void> => {
  const session = readStored()
  // The backend retires every token issued before the change, including this
  // one, and hands back a fresh one. Storing it keeps the person signed in.
  storeToken(
    await post<TokenResponse>(
      'password',
      { current_password: currentPassword, new_password: newPassword },
      session?.accessToken,
    ),
  )
}
