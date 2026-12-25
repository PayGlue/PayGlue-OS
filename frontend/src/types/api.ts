// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

export interface SessionUser {
  id: number
  firebase_uid: string
  email: string
}

export interface TenantMembership {
  tenant_slug: string
  role: 'owner' | 'admin' | 'billing_admin' | 'support_readonly'
  status: 'active' | 'suspended' | 'disabled' | 'paused'
}

export interface AuthSessionResponse {
  user: SessionUser
  memberships: TenantMembership[]
}

export interface TenantCreateResponse {
  tenant_slug: string
}

export interface ProductMappingMetadata {
  ghost_subscribed?: boolean
  ghost_email_types?: Array<'signup' | 'signin' | 'subscribe'>
  ghost_email_type?: 'signup' | 'signin' | 'subscribe' | null
  ghost_labels?: string[]
  source_type?: string
  source_name?: string
  source_tier?: string
}

export interface ProductMapping {
  id: number
  payment_provider: string
  event_type: string
  external_product_id: string
  entitlement_key: string
  action: 'grant' | 'revoke'
  quantity: number
  is_active: boolean
  metadata: ProductMappingMetadata
  /**
   * Every widget currently offering this product, worked out by the server from
   * the widgets themselves. Read-only, and absent on responses to a write.
   */
  used_in?: string[]
}

export interface TeamMember {
  id: number
  email: string
  firebase_uid: string
  role: TenantMembership['role']
  created_at: string
  updated_at: string
  /** True when adding this member provisioned a brand-new PayGlue account and sent them a sign-in email. */
  invited_new_account?: boolean
}

export interface PricingPlan {
  id: string
  name: string
  price: string
  description: string
  features: string[]
  ctaLabel: string
  entitlementKey: string
}

export type PricingFeatureIcon = 'check' | 'dot' | 'dash' | 'cross' | 'none'

export interface PricingFeature {
  text: string
  icon: PricingFeatureIcon
}

export interface PricingTierData {
  id?: string
  position?: number
  name: string
  description: string
  price_monthly: string
  price_yearly: string
  trial_days: number | null
  highlight: boolean
  ribbon_text: string
  cta_type: 'custom_url' | 'free_signup' | 'one_time' | 'subscription'
  cta_label: string
  cta_url: string
  cta_url_yearly?: string
  features: PricingFeature[]
  product_provider?: string
  product_id?: string
  product_id_yearly?: string
}

export interface PricingTableData {
  id: string
  name: string
  template: 'classic' | 'minimal' | 'bold'
  show_toggle: boolean
  accent_color: string
  currency: string
  tiers: PricingTierData[]
  created_at: string
  updated_at: string
}

export interface IntegrationConfig {
  provider_key: 'polar' | 'lemonsqueezy' | 'paypal' | 'gumroad' | 'paddle' | 'kofi' | 'creem' | 'patreon' | 'dodo' | 'digistore24' | 'cms'
  enabled: boolean
  provider_type: string
  metadata: Record<string, unknown>
}

export interface IntegrationCredentialWriteResult {
  provider_key: 'polar' | 'lemonsqueezy' | 'paypal' | 'gumroad' | 'paddle' | 'kofi' | 'creem' | 'patreon' | 'dodo' | 'digistore24' | 'cms'
  provider_type: string
  credential_ref: {
    backend: string
    masked_keys: string[]
    updated_at?: string
  }
  webhook_registration?: {
    registered: string[]
    failed: string[]
    /** The provider's own error message, when it gave one (Digistore24). */
    detail?: string
  }
}

export interface IntegrationHealthStatus {
  ok: boolean
  code: string
  message: string
  checked_at: string
}

/**
 * PG-402: what happened to a delivery, decided once by the backend
 * (webhooks/delivery_state.py). Every page reads this instead of `status`.
 */
export type DeliveryState =
  | 'delivered'
  | 'skipped'
  | 'scheduled'
  | 'in_flight'
  | 'retrying'
  | 'rejected'
  | 'test'
  | 'needs_you'

export interface WebhookEvent {
  id: number
  tenant_slug: string
  provider: string
  status: 'received' | 'processing' | 'processed' | 'skipped' | 'failed' | 'dead_letter'
  delivery_state: DeliveryState
  attempts: number
  max_attempts?: number
  next_attempt_at: string | null
  last_error: string
  verification_failed?: boolean
  endpoint_path: string
  endpoint_metadata: Record<string, unknown>
  payload_snapshot: Record<string, unknown>
  headers_snapshot: Record<string, unknown>
  created_at: string
  updated_at: string
  dead_lettered_at: string | null
}

/** One group of deliveries that need a person, for the line under the card. */
export interface NeedsYouGroup {
  provider: string
  count: number
  /** Set when the group is a single event. */
  attempts: number | null
  max_attempts: number | null
  latest_at: string
}

/** GET events/health: counts per delivery state, all providers and each one. */
export interface DeliveryHealthSummary {
  counts: Record<DeliveryState, number>
  providers: Record<string, Record<DeliveryState, number>>
  needs_you: NeedsYouGroup[]
  /** Settings the tenant has to change on the provider's side before they break. */
  warnings?: ProviderWarning[]
}

/** Today one kind: the latest Polar webhook used an API version Polar is retiring. */
export interface ProviderWarning {
  code: 'polar_webhook_api_version_retiring'
  provider: string
  api_version: string
  /** ISO date, for example 2027-01-11. */
  retires_on: string
  /** The version to set instead. */
  switch_to: string
}

export interface ReplayWebhookEventResult {
  status: 'accepted'
  tracking_id: number
  reverify?: boolean
}

export interface AuditEvent {
  id: number
  event_type: string
  target_type: string
  target_id: string
  actor_membership_id: number | null
  metadata: Record<string, unknown>
  created_at: string
}

/** What this installation is, may run and knows about newer versions. */
export interface InstallationState {
  version: string
  /** Running on somebody's own computer. No other editions are offered there. */
  local: boolean
  /** Whether the signed-in person may change the licence and the update check. */
  can_manage: boolean
  publications: {
    used: number
    /** null for any number. */
    limit: number | null
    free: number
  }
  licence: InstallationLicence | null
  updates: {
    enabled: boolean
    /** The automatic check has not run for a day. */
    due: boolean
    checked_at: string | null
    /** The newest version, and whether anything up to it fixes a security problem. */
    available: { version: string; security: boolean } | null
  }
}

export interface InstallationLicence {
  active: boolean
  /** Why it is not active any more. */
  reason: 'expired' | 'disabled' | 'released' | null
  plan: PlanKey
  billing: 'monthly' | 'yearly'
  expires_at: string | null
  /** The last characters of the key. The key itself never comes back. */
  key_end: string
}

export type PlanKey = 'growth' | 'agency'

export interface Release {
  version: string
  title: string
  /** Markdown, as written on the release page. */
  notes: string
  url: string
  published_at: string | null
  major: boolean
  security: boolean
}

export interface ReleasesResponse {
  releases: Release[]
  /** Whether a check asked for just now went through, null if none was made. */
  worked: boolean | null
  installation: InstallationState
}

/** What the setup asks for and Settings, System shows again. */
export type MailService = 'smtp' | 'resend' | 'brevo' | 'log'
export type MailSecurity = 'starttls' | 'tls' | 'none'
export type Digest = 'off' | 'problems' | 'daily'

export interface PlacePayload {
  mode: 'local' | 'server'
  address: string
}

export interface MailPayload {
  service: MailService
  host?: string
  port?: number
  security?: MailSecurity
  user?: string
  /** Left out while the stored one stays. */
  secret?: string
  sender?: string
}

export interface NoticesPayload {
  email: string
  digest: Digest
}

export interface SystemState {
  place: { mode: PlacePayload['mode'] | null; address: string }
  mail: {
    /** null while nothing is saved and the environment decides. */
    service: MailService | null
    in_environment: boolean
    host: string
    port: number | null
    security: MailSecurity | null
    user: string
    secret_stored: boolean
    sender: string
  }
  notices: NoticesPayload & { saved: boolean }
  setup_finished: boolean
}
