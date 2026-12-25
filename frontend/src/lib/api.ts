// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import axios, { AxiosError } from 'axios'
import type {
  AuditEvent,
  AuthSessionResponse,
  InstallationState,
  IntegrationConfig,
  IntegrationCredentialWriteResult,
  IntegrationHealthStatus,
  MailPayload,
  NoticesPayload,
  PlacePayload,
  PlanKey,
  PricingTableData,
  PricingTierData,
  ProductMapping,
  DeliveryHealthSummary,
  ReleasesResponse,
  ReplayWebhookEventResult,
  SystemState,
  TeamMember,
  TenantCreateResponse,
  TenantMembership,
  WebhookEvent,
} from '../types/api'

const baseURL = import.meta.env.VITE_API_BASE_URL ?? ''

export const api = axios.create({
  baseURL,
  timeout: 15000,
  withCredentials: false,
})

let onAuthError: (() => void) | null = null

export const setAuthErrorHandler = (handler: (() => void) | null) => {
  onAuthError = handler
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const status = error.response?.status
    // A wrong password on the sign-in page is a 401 as well, but no session
    // ended there.
    if (status === 401 && !error.config?.url?.endsWith('/auth/local/token')) {
      onAuthError?.()
    }
    return Promise.reject(error)
  },
)

export class ApiHttpError extends Error {
  status: number
  /** Raw JSON error body, when the backend returned one (e.g. `{ upgrade_required, plan }` on a 402). */
  data?: Record<string, unknown>

  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message)
    this.status = status
    this.data = data
  }
}

const extractApiError = (error: unknown): ApiHttpError => {
  if (error instanceof AxiosError) {
    const status = error.response?.status ?? 500
    const payload = error.response?.data as
      | { detail?: unknown; [key: string]: unknown }
      | undefined
    let detail = error.message
    if (typeof payload?.detail === 'string') {
      detail = payload.detail
    } else if (payload && typeof payload === 'object') {
      const flattened = Object.entries(payload)
        .flatMap(([key, value]) => {
          if (Array.isArray(value)) {
            return value.map((item) => `${key}: ${String(item)}`)
          }
          if (typeof value === 'string') {
            return [`${key}: ${value}`]
          }
          return []
        })
        .join('; ')
      if (flattened) {
        detail = flattened
      }
    }
    return new ApiHttpError(detail, status, payload && typeof payload === 'object' ? payload : undefined)
  }
  return new ApiHttpError('Unexpected API error', 500)
}

const isLikelyNetworkError = (error: AxiosError): boolean => {
  return (
    error.code === AxiosError.ERR_NETWORK ||
    (error.message === 'Network Error' && error.response == null)
  )
}

export const toActionableApiError = (error: unknown): ApiHttpError => {
  if (error instanceof AxiosError && isLikelyNetworkError(error)) {
    return new ApiHttpError(
      'Unable to reach backend API from frontend. Check VITE_API_BASE_URL/proxy and backend availability.',
      0,
    )
  }
  return extractApiError(error)
}

export const postAuthSession = async (idToken: string): Promise<AuthSessionResponse> => {
  try {
    const { data } = await api.post<AuthSessionResponse>('/api/v1/auth/session', null, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

/** PG-203 step-up ("sudo mode"). `purpose` scopes the confirmation: a grant
 * earned for one action cannot be spent on another. */
export type StepUpPurpose = 'delete_account' | 'owner_transfer'

/** Sends a confirmation code to the account's own address. */
export const requestStepUp = async (
  idToken: string,
  purpose: StepUpPurpose,
): Promise<{ method: 'email' }> => {
  try {
    const { data } = await api.post<{ method: 'email' }>(
      '/api/v1/auth/step-up/request',
      { purpose },
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

/** Returns a single-use grant token to pass to the destructive call. */
export const verifyStepUp = async (
  idToken: string,
  purpose: StepUpPurpose,
  code: string,
): Promise<{ token: string }> => {
  try {
    const { data } = await api.post<{ token: string }>(
      '/api/v1/auth/step-up/verify',
      { purpose, code },
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

/** Really deletes the account: tenants, data and the auth user. Requires a
 * step-up grant, which the backend spends and refuses to reuse. */
export const deleteAccount = async (idToken: string, stepUpToken: string): Promise<void> => {
  try {
    await api.delete('/api/v1/auth/account', {
      headers: { Authorization: `Bearer ${idToken}`, 'X-Step-Up-Token': stepUpToken },
    })
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const createTenant = async (
  idToken: string,
  payload: { slug: string },
): Promise<TenantCreateResponse> => {
  try {
    const { data } = await api.post<TenantCreateResponse>('/api/v1/tenants', payload, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const updateTenant = async (
  tenantSlug: string,
  idToken: string,
  payload: { slug?: string },
): Promise<{ slug: string }> => {
  try {
    const { data } = await api.patch<{ slug: string }>(`/api/v1/tenants/${tenantSlug}`, payload, {
      headers: { Authorization: `Bearer ${idToken}` },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getTenantWebhookSecret = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ slug: string; webhook_secret: string }> => {
  try {
    const { data } = await api.get<{ slug: string; webhook_secret: string }>(
      `/api/v1/tenants/${tenantSlug}`,
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const deleteTenant = async (tenantSlug: string, idToken: string): Promise<void> => {
  try {
    await api.delete(`/api/v1/tenants/${tenantSlug}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    })
  } catch (error) {
    throw toActionableApiError(error)
  }
}

const tenantPath = (tenantSlug: string, suffix: string): string =>
  `/t/${tenantSlug}/api/v1/${suffix}`

export const listMappings = async (
  tenantSlug: string,
  idToken: string,
): Promise<ProductMapping[]> => {
  try {
    const { data } = await api.get<ProductMapping[]>(tenantPath(tenantSlug, 'mappings'), {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export type ProductMappingPayload = Omit<ProductMapping, 'id'> & { metadata?: ProductMapping['metadata'] }

export const createMapping = async (
  tenantSlug: string,
  idToken: string,
  payload: ProductMappingPayload,
): Promise<ProductMapping> => {
  try {
    const { data } = await api.post<ProductMapping>(tenantPath(tenantSlug, 'mappings'), payload, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export type TestMappingResult = {
  ok: boolean
  applied: number
  entitlements: { entitlement_key: string; action: string }[]
  error: string | null
}

export const testMapping = async (
  tenantSlug: string,
  idToken: string,
  mappingId: number,
  testEmail: string,
): Promise<TestMappingResult> => {
  try {
    const { data } = await api.post<TestMappingResult>(
      tenantPath(tenantSlug, `mappings/${mappingId}/test`),
      { test_email: testEmail },
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const updateMapping = async (
  tenantSlug: string,
  idToken: string,
  mappingId: number,
  payload: Partial<ProductMappingPayload>,
): Promise<ProductMapping> => {
  try {
    const { data } = await api.patch<ProductMapping>(
      tenantPath(tenantSlug, `mappings?mapping_id=${mappingId}`),
      payload,
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const deleteMapping = async (
  tenantSlug: string,
  idToken: string,
  mappingId: number,
): Promise<void> => {
  try {
    await api.delete(tenantPath(tenantSlug, `mappings?mapping_id=${mappingId}`), {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const listTeamMembers = async (
  tenantSlug: string,
  idToken: string,
): Promise<TeamMember[]> => {
  try {
    const { data } = await api.get<TeamMember[]>(tenantPath(tenantSlug, 'team'), {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const addTeamMember = async (
  tenantSlug: string,
  idToken: string,
  payload: { email?: string; firebase_uid?: string; role: TenantMembership['role'] },
): Promise<TeamMember> => {
  try {
    const { data } = await api.post<TeamMember>(tenantPath(tenantSlug, 'team'), payload, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const updateTeamMemberRole = async (
  tenantSlug: string,
  idToken: string,
  membershipId: number,
  role: TenantMembership['role'],
): Promise<TeamMember> => {
  try {
    const { data } = await api.patch<TeamMember>(
      tenantPath(tenantSlug, `team/${membershipId}`),
      { role },
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const removeTeamMember = async (
  tenantSlug: string,
  idToken: string,
  membershipId: number,
): Promise<void> => {
  try {
    await api.delete(tenantPath(tenantSlug, `team/${membershipId}`), {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
  } catch (error) {
    throw toActionableApiError(error)
  }
}

// PG-182: ownership transfer is a confirmed flow, not a direct role edit.
export interface OwnershipTransfer {
  id: number
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled'
  current_owner_email: string
  new_owner_email: string
  requested_by_email: string
  created_at: string
}

export const getOwnershipTransfer = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ pending: OwnershipTransfer | null }> => {
  try {
    const { data } = await api.get<{ pending: OwnershipTransfer | null }>(
      tenantPath(tenantSlug, 'team/ownership-transfer'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const requestOwnershipTransfer = async (
  tenantSlug: string,
  idToken: string,
  newOwnerMembershipId: number,
): Promise<OwnershipTransfer> => {
  try {
    const { data } = await api.post<OwnershipTransfer>(
      tenantPath(tenantSlug, 'team/ownership-transfer'),
      { new_owner_membership_id: newOwnerMembershipId },
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const ownershipTransferAction = async (
  tenantSlug: string,
  idToken: string,
  action: 'confirm' | 'reject' | 'cancel',
  /** PG-203: required for "confirm" only. Reject and cancel change nothing, so
   * the backend does not ask for a step-up there. */
  stepUpToken?: string,
): Promise<OwnershipTransfer> => {
  try {
    const { data } = await api.post<OwnershipTransfer>(
      tenantPath(tenantSlug, 'team/ownership-transfer/action'),
      { action },
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
          ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
        },
      },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getIntegrationConfig = async (
  tenantSlug: string,
  idToken: string,
  providerKey: 'polar' | 'lemonsqueezy' | 'paypal' | 'gumroad' | 'paddle' | 'kofi' | 'creem' | 'patreon' | 'dodo' | 'digistore24' | 'cms',
): Promise<IntegrationConfig> => {
  try {
    const { data } = await api.get<IntegrationConfig>(
      tenantPath(tenantSlug, `integrations/${providerKey}`),
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const updateIntegrationConfig = async (
  tenantSlug: string,
  idToken: string,
  providerKey: 'polar' | 'lemonsqueezy' | 'paypal' | 'gumroad' | 'paddle' | 'kofi' | 'creem' | 'patreon' | 'dodo' | 'digistore24' | 'cms',
  payload: Pick<IntegrationConfig, 'enabled' | 'provider_type' | 'metadata'>,
): Promise<IntegrationConfig> => {
  try {
    const { data } = await api.put<IntegrationConfig>(
      tenantPath(tenantSlug, `integrations/${providerKey}`),
      payload,
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

/** Disconnects a payment provider: deletes its stored credentials and the
 *  connection itself. Product mappings and embeds stay. */
export const disconnectIntegration = async (
  tenantSlug: string,
  idToken: string,
  providerKey: 'polar' | 'lemonsqueezy' | 'paypal' | 'gumroad' | 'paddle' | 'kofi' | 'creem' | 'patreon' | 'dodo' | 'digistore24',
): Promise<void> => {
  try {
    await api.delete(tenantPath(tenantSlug, `integrations/${providerKey}`), {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const setIntegrationCredentials = async (
  tenantSlug: string,
  idToken: string,
  providerKey: 'polar' | 'lemonsqueezy' | 'paypal' | 'gumroad' | 'paddle' | 'kofi' | 'creem' | 'patreon' | 'dodo' | 'digistore24' | 'cms',
  credentials: Record<string, string>,
): Promise<IntegrationCredentialWriteResult> => {
  try {
    const { data } = await api.put<IntegrationCredentialWriteResult>(
      tenantPath(tenantSlug, `integrations/${providerKey}/credentials`),
      { credentials },
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

/** Registers the provider's webhooks again with the stored credentials. */
export const registerIntegrationWebhooks = async (
  tenantSlug: string,
  idToken: string,
  providerKey: 'gumroad' | 'digistore24',
): Promise<Pick<IntegrationCredentialWriteResult, 'webhook_registration'>> => {
  try {
    const { data } = await api.post<Pick<IntegrationCredentialWriteResult, 'webhook_registration'>>(
      tenantPath(tenantSlug, `integrations/${providerKey}/credentials`),
      {},
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const runIntegrationHealthCheck = async (
  tenantSlug: string,
  idToken: string,
  providerKey: 'polar' | 'lemonsqueezy' | 'paypal' | 'gumroad' | 'paddle' | 'kofi' | 'creem' | 'patreon' | 'dodo' | 'digistore24' | 'cms',
): Promise<IntegrationHealthStatus> => {
  try {
    const { data } = await api.get<IntegrationHealthStatus>(
      tenantPath(tenantSlug, `integrations/${providerKey}/health`),
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getGhostStripeStatus = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ connected: boolean; display_name?: string | null; error?: string }> => {
  try {
    const { data } = await api.get(
      tenantPath(tenantSlug, 'integrations/cms/ghost-stripe-status'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const listWebhookEvents = async (
  tenantSlug: string,
  idToken: string,
): Promise<WebhookEvent[]> => {
  try {
    const { data } = await api.get<WebhookEvent[]>(tenantPath(tenantSlug, 'events'), {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

// PG-402: the counts the dashboard card, the connections overview and the
// sidebar show. Small on purpose, so the shell can load it on every page.
export const getDeliveryHealth = async (
  tenantSlug: string,
  idToken: string,
): Promise<DeliveryHealthSummary> => {
  try {
    const { data } = await api.get<DeliveryHealthSummary>(tenantPath(tenantSlug, 'events/health'), {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const replayWebhookEvent = async (
  tenantSlug: string,
  idToken: string,
  eventId: number,
): Promise<ReplayWebhookEventResult> => {
  try {
    const { data } = await api.post<ReplayWebhookEventResult>(
      tenantPath(tenantSlug, `events/${eventId}/replay`),
      null,
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export interface AuditEventFilters {
  event_type?: string
  target_type?: string
  created_at_from?: string
  created_at_to?: string
}

export const listAuditEvents = async (
  tenantSlug: string,
  idToken: string,
  filters?: AuditEventFilters,
): Promise<AuditEvent[]> => {
  try {
    const { data } = await api.get<AuditEvent[]>(tenantPath(tenantSlug, 'events/audit'), {
      params: filters,
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getPayPalProducts = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ products: { id: string; name: string }[]; has_token: boolean; error?: string }> => {
  try {
    const { data } = await api.get<{ products: { id: string; name: string }[]; has_token: boolean; error?: string }>(
      tenantPath(tenantSlug, 'billing/paypal-products'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getGumroadProducts = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }> => {
  try {
    const { data } = await api.get<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }>(
      tenantPath(tenantSlug, 'billing/gumroad-products'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getPaddleProducts = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }> => {
  try {
    const { data } = await api.get<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }>(
      tenantPath(tenantSlug, 'billing/paddle-products'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getDodoProducts = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }> => {
  try {
    const { data } = await api.get<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }>(
      tenantPath(tenantSlug, 'billing/dodo-products'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getDigistore24Products = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }> => {
  try {
    const { data } = await api.get<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }>(
      tenantPath(tenantSlug, 'billing/digistore24-products'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getCreemProducts = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }> => {
  try {
    const { data } = await api.get<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }>(
      tenantPath(tenantSlug, 'billing/creem-products'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getPatreonProducts = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }> => {
  try {
    const { data } = await api.get<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; error?: string }>(
      tenantPath(tenantSlug, 'billing/patreon-products'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const getPolarProducts = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; sandbox?: boolean; error?: string }> => {
  try {
    const { data } = await api.get<{ products: { id: string; name: string; checkout_url?: string }[]; has_token: boolean; sandbox?: boolean; error?: string }>(
      tenantPath(tenantSlug, 'billing/polar-products'),
      { headers: { Authorization: `Bearer ${idToken}` } },
    )
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export interface PaywallConfigData {
  id: string
  name: string
  product_id: string
  product_name: string
  headline: string
  body: string
  button_text: string
  button_url: string
  button_color: string
  text_color: string
  border_radius: 'none' | 'md' | 'full'
  width: 'auto' | 'full'
  alignment: 'left' | 'center' | 'right'
  created_at: string
  updated_at: string
}

export const listPaywallConfigs = async (tenantSlug: string, idToken: string): Promise<PaywallConfigData[]> => {
  const { data } = await api.get<PaywallConfigData[]>(tenantPath(tenantSlug, 'paywalls'), {
    headers: { Authorization: `Bearer ${idToken}` },
  })
  return data
}

export const createPaywallConfig = async (
  tenantSlug: string,
  idToken: string,
  payload: Omit<PaywallConfigData, 'id' | 'created_at' | 'updated_at'>,
): Promise<PaywallConfigData> => {
  try {
    const { data } = await api.post<PaywallConfigData>(tenantPath(tenantSlug, 'paywalls'), payload, {
      headers: { Authorization: `Bearer ${idToken}` },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const updatePaywallConfig = async (
  tenantSlug: string,
  idToken: string,
  id: string,
  payload: Partial<Omit<PaywallConfigData, 'id' | 'created_at' | 'updated_at'>>,
): Promise<PaywallConfigData> => {
  const { data } = await api.patch<PaywallConfigData>(tenantPath(tenantSlug, `paywalls/${id}`), payload, {
    headers: { Authorization: `Bearer ${idToken}` },
  })
  return data
}

export const deletePaywallConfig = async (tenantSlug: string, idToken: string, id: string): Promise<void> => {
  await api.delete(tenantPath(tenantSlug, `paywalls/${id}`), {
    headers: { Authorization: `Bearer ${idToken}` },
  })
}

export interface BuyButtonData {
  id: string
  name: string
  label: string
  description: string
  target_url: string
  target: '_blank' | '_self'
  bg_color: string
  text_color: string
  border_radius: 'none' | 'md' | 'full'
  width: 'auto' | 'full'
  alignment: 'left' | 'center' | 'right'
  product_provider: string
  product_id: string
  created_at: string
  updated_at: string
}

export const listBuyButtons = async (tenantSlug: string, idToken: string): Promise<BuyButtonData[]> => {
  const { data } = await api.get<BuyButtonData[]>(tenantPath(tenantSlug, 'buttons'), {
    headers: { Authorization: `Bearer ${idToken}` },
  })
  return data
}

export const createBuyButton = async (
  tenantSlug: string,
  idToken: string,
  payload: Omit<BuyButtonData, 'id' | 'created_at' | 'updated_at'>,
): Promise<BuyButtonData> => {
  try {
    const { data } = await api.post<BuyButtonData>(tenantPath(tenantSlug, 'buttons'), payload, {
      headers: { Authorization: `Bearer ${idToken}` },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const updateBuyButton = async (
  tenantSlug: string,
  idToken: string,
  id: string,
  payload: Partial<Omit<BuyButtonData, 'id' | 'created_at' | 'updated_at'>>,
): Promise<BuyButtonData> => {
  const { data } = await api.patch<BuyButtonData>(tenantPath(tenantSlug, `buttons/${id}`), payload, {
    headers: { Authorization: `Bearer ${idToken}` },
  })
  return data
}

export const deleteBuyButton = async (tenantSlug: string, idToken: string, id: string): Promise<void> => {
  await api.delete(tenantPath(tenantSlug, `buttons/${id}`), {
    headers: { Authorization: `Bearer ${idToken}` },
  })
}

export const listPricingTables = async (tenantSlug: string, idToken: string): Promise<PricingTableData[]> => {
  const { data } = await api.get<PricingTableData[]>(tenantPath(tenantSlug, 'pricing-tables'), {
    headers: { Authorization: `Bearer ${idToken}` },
  })
  return data
}

export const createPricingTable = async (
  tenantSlug: string,
  idToken: string,
  payload: { name: string; template: string; show_toggle: boolean; tiers: PricingTierData[] },
): Promise<PricingTableData> => {
  try {
    const { data } = await api.post<PricingTableData>(tenantPath(tenantSlug, 'pricing-tables'), payload, {
      headers: { Authorization: `Bearer ${idToken}` },
    })
    return data
  } catch (error) {
    throw toActionableApiError(error)
  }
}

export const updatePricingTable = async (
  tenantSlug: string,
  idToken: string,
  id: string,
  payload: { name?: string; template?: string; show_toggle?: boolean; tiers?: PricingTierData[] },
): Promise<PricingTableData> => {
  const { data } = await api.patch<PricingTableData>(tenantPath(tenantSlug, `pricing-tables/${id}`), payload, {
    headers: { Authorization: `Bearer ${idToken}` },
  })
  return data
}

export const deletePricingTable = async (tenantSlug: string, idToken: string, id: string): Promise<void> => {
  await api.delete(tenantPath(tenantSlug, `pricing-tables/${id}`), {
    headers: { Authorization: `Bearer ${idToken}` },
  })
}

export const checkHeaderScript = async (
  tenantSlug: string,
  idToken: string,
): Promise<{ installed: boolean; url: string | null; error: string | null }> => {
  const { data } = await api.get<{ installed: boolean; url: string | null; error: string | null }>(
    tenantPath(tenantSlug, 'installation/check-script'),
    { headers: { Authorization: `Bearer ${idToken}` } },
  )
  return data
}

const installationCall = async <T>(
  idToken: string,
  method: 'get' | 'post' | 'patch' | 'delete',
  path = '',
  data?: Record<string, unknown>,
): Promise<T> => {
  try {
    const response = await api.request<T>({
      method,
      url: `/api/v1/installation${path}`,
      data,
      headers: { Authorization: `Bearer ${idToken}` },
      // Some of these wait for a server outside this installation.
      timeout: 40000,
    })
    return response.data
  } catch (error) {
    throw extractApiError(error)
  }
}

/** `adding` when somebody wants one more publication: a licence that has ended is asked again then. */
export const getInstallation = (idToken: string, adding = false) =>
  installationCall<InstallationState>(idToken, 'get', adding ? '?adding=1' : '')

export const setUpdateCheck = (idToken: string, enabled: boolean) =>
  installationCall<InstallationState>(idToken, 'patch', '', { update_check: enabled })

/** The known releases. Reads them again when the daily check is due. */
export const getReleases = (idToken: string) =>
  installationCall<ReleasesResponse>(idToken, 'get', '/releases')

export const checkForUpdates = (idToken: string) =>
  installationCall<ReleasesResponse>(idToken, 'post', '/releases')

/** With the buyer's email the key is moved here from another installation. */
export const enterLicenceKey = (idToken: string, key: string, buyerEmail?: string) =>
  installationCall<InstallationState>(idToken, 'post', '/licence', buyerEmail ? { key, move: true, email: buyerEmail } : { key })

export const removeLicence = (idToken: string) =>
  installationCall<InstallationState>(idToken, 'delete', '/licence')

export const startLicenceCheckout = (idToken: string, plan: PlanKey, billing: 'monthly' | 'yearly') =>
  installationCall<{ url: string }>(idToken, 'post', '/licence/checkout', { plan, billing })

export const claimLicence = (idToken: string, checkoutId: string) =>
  installationCall<InstallationState | { pending: true }>(idToken, 'post', '/licence/claim', {
    checkout_id: checkoutId,
  })

export const openBillingPortal = (idToken: string) =>
  installationCall<{ url: string }>(idToken, 'post', '/licence/portal')

// -- setup and Settings, System ----------------------------------------------

export const getSystem = (idToken: string) => installationCall<SystemState>(idToken, 'get', '/system')

export const saveSystem = (
  idToken: string,
  parts: { place?: PlacePayload; mail?: MailPayload; notices?: NoticesPayload; setup_finished?: true },
) => installationCall<SystemState>(idToken, 'patch', '/system', parts)

/** Goes to the account that asks, with the settings from the form. */
export const sendTestMail = (idToken: string, mail: MailPayload) =>
  installationCall<{ sent_to: string }>(idToken, 'post', '/system/test-mail', { ...mail })

/** What a form shows: a message per field, or one for all of it under `form`. */
export const formErrors = (error: unknown): Record<string, string> => {
  if (error instanceof ApiHttpError && error.status === 400 && error.data) {
    const fields = Object.entries(error.data).filter(([, value]) => Array.isArray(value) && value.length > 0)
    if (fields.length > 0) return Object.fromEntries(fields.map(([field, value]) => [field, String((value as unknown[])[0])]))
  }
  return { form: error instanceof Error ? error.message : 'Something went wrong. Please try again.' }
}
