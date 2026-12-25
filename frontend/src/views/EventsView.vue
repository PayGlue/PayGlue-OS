// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppShell from '../components/AppShell.vue'
import { PageHeader, UiCard, UiButton } from '../components/ui'
import { listAuditEvents, listWebhookEvents, replayWebhookEvent } from '../lib/api'
import { DELIVERY_LABELS, DELIVERY_TONES, TONE_TAG, providerLabel } from '../lib/deliveryHealth'
import { buildEventsLogMarkdown } from '../lib/exportEventsLog'
import { useSessionStore } from '../stores/session'
import type { AuditEvent, DeliveryState, WebhookEvent } from '../types/api'
import { PRODUCT } from '../lib/product'

const session = useSessionStore()
const route = useRoute()
const router = useRouter()
const webhookEvents = ref<WebhookEvent[]>([])
const auditEvents = ref<AuditEvent[]>([])
const loading = ref(false)
const auditLoading = ref(false)
const replaying = ref<Record<number, boolean>>({})
const errorMessage = ref<string | null>(null)
const expandedIds = ref<Set<number>>(new Set())

const auditFilters = reactive({
  event_type: '',
  target_type: '',
  created_at_from: '',
  created_at_to: '',
})

const canReplay = computed(() => {
  const role = session.activeMembership?.role
  return role === 'owner' || role === 'admin'
})

const context = () => {
  if (!session.activeTenantSlug || !session.idToken) throw new Error('Tenant context is missing.')
  return { tenantSlug: session.activeTenantSlug, token: session.idToken }
}

const loadEvents = async () => {
  loading.value = true
  errorMessage.value = null
  try {
    const { tenantSlug, token } = context()
    webhookEvents.value = await listWebhookEvents(tenantSlug, token)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Unable to load events.'
  } finally {
    loading.value = false
  }
}

const buildAuditFilterPayload = () => {
  const payload: Record<string, string> = {}
  if (auditFilters.event_type.trim()) payload.event_type = auditFilters.event_type.trim()
  if (auditFilters.target_type.trim()) payload.target_type = auditFilters.target_type.trim()
  if (auditFilters.created_at_from) payload.created_at_from = new Date(auditFilters.created_at_from).toISOString()
  if (auditFilters.created_at_to) payload.created_at_to = new Date(auditFilters.created_at_to).toISOString()
  return payload
}

const loadAudit = async () => {
  auditLoading.value = true
  errorMessage.value = null
  try {
    const { tenantSlug, token } = context()
    auditEvents.value = await listAuditEvents(tenantSlug, token, buildAuditFilterPayload())
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Unable to load audit events.'
  } finally {
    auditLoading.value = false
  }
}

const canReplayEvent = (event: WebhookEvent) => {
  if (!canReplay.value) return false
  // PG-230: processed is here on purpose. An event whose product had no
  // mapping resolves to nothing and is still recorded as processed, and that
  // is exactly the case somebody wants to run again after adding the mapping.
  return event.status === 'failed' || event.status === 'dead_letter'
    || event.status === 'skipped' || event.status === 'processed'
}

// Replaying is safe but not obvious, so it asks first and says what to expect
// rather than firing on a single click.
const confirmingReplay = ref<WebhookEvent | null>(null)

const replay = async (event: WebhookEvent) => {
  if (!canReplayEvent(event)) return
  confirmingReplay.value = null
  replaying.value[event.id] = true
  errorMessage.value = null
  try {
    const { tenantSlug, token } = context()
    await replayWebhookEvent(tenantSlug, token, event.id)
    await loadEvents()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Unable to replay event.'
  } finally {
    replaying.value[event.id] = false
  }
}

const toggleExpand = (id: number) => {
  if (expandedIds.value.has(id)) expandedIds.value.delete(id)
  else expandedIds.value.add(id)
}

// PG-402: the filters are the delivery states the backend decides, the same
// the dashboard card counts. The card links here with ?state=needs_you.
type StatusFilter = 'all' | DeliveryState
const ALWAYS_SHOWN: StatusFilter[] = ['all', 'delivered', 'needs_you', 'retrying', 'skipped']
const SHOWN_WHEN_PRESENT: DeliveryState[] = ['in_flight', 'scheduled', 'rejected', 'test']
const isFilter = (value: unknown): value is StatusFilter =>
  typeof value === 'string' && (value === 'all' || value in DELIVERY_LABELS)

const statusFilter = ref<StatusFilter>(isFilter(route.query.state) ? route.query.state : 'all')
const providerFilter = ref<string>(typeof route.query.provider === 'string' ? route.query.provider : 'all')
const eventTypeQuery = ref('')

watch(
  () => route.query.state,
  (value) => { statusFilter.value = isFilter(value) ? value : 'all' },
)
const setStatusFilter = (value: StatusFilter) => {
  statusFilter.value = value
  const query = { ...route.query }
  if (value === 'all') delete query.state
  else query.state = value
  router.replace({ query })
}

const countFor = (filter: StatusFilter) =>
  filter === 'all' ? webhookEvents.value.length : webhookEvents.value.filter(e => e.delivery_state === filter).length

const filterChips = computed(() => {
  const chips: StatusFilter[] = [...ALWAYS_SHOWN]
  for (const state of SHOWN_WHEN_PRESENT) {
    if (countFor(state) > 0 || statusFilter.value === state) chips.push(state)
  }
  return chips.map((value) => ({ value, label: value === 'all' ? 'All' : DELIVERY_LABELS[value], count: countFor(value) }))
})

const filterNotes: Partial<Record<StatusFilter, string>> = {
  needs_you: `${PRODUCT} will not try these again by itself. Fix the cause, then replay.`,
  retrying: `${PRODUCT} tries these again on its own. Nothing to do yet.`,
  skipped: 'Nothing had to change in Ghost. Open an event to see why.',
  scheduled: `Access that ends when a cancelled subscription runs out. ${PRODUCT} runs these on the day.`,
  rejected: 'The signature or token did not match. Check the webhook secret on the provider\'s connection page.',
  test: 'Test purchases that did not reach Ghost. Nothing a reader paid for is missing.',
}

const availableProviders = computed(() => {
  return Array.from(new Set(webhookEvents.value.map(e => e.provider))).sort()
})

// Newest first, whatever order the rows arrived in.
const sortedEvents = computed(() =>
  [...webhookEvents.value].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id),
)

const filteredWebhookEvents = computed(() => {
  let events = sortedEvents.value
  if (statusFilter.value !== 'all') events = events.filter(e => e.delivery_state === statusFilter.value)

  if (providerFilter.value !== 'all') events = events.filter(e => e.provider === providerFilter.value)

  const query = eventTypeQuery.value.trim().toLowerCase()
  if (query) {
    events = events.filter(e => {
      if (eventType(e).toLowerCase().includes(query)) return true
      try {
        return JSON.stringify(e.payload_snapshot ?? '').toLowerCase().includes(query)
      } catch {
        return false
      }
    })
  }

  return events
})

const stateTag = (event: WebhookEvent) => TONE_TAG[DELIVERY_TONES[event.delivery_state] ?? 'neutral']
const rowBorder = (event: WebhookEvent) => {
  const tone = DELIVERY_TONES[event.delivery_state]
  if (tone === 'bad') return 'border-rose-200 dark:border-rose-500/30'
  if (tone === 'warn') return 'border-amber-200 dark:border-amber-500/30'
  return 'border-slate-200 dark:border-slate-800'
}

// The browser's language, not a fixed German format in an English page.
const formatTs = (ts: string) => {
  try { return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) }
  catch { return ts }
}

// "order.paid" reads "Order paid", "on_payment" reads "On payment".
const readableType = (raw: string) => {
  const text = raw.replace(/[._]+/g, ' ').trim()
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : ''
}

// One sentence on what to do about the error, in the publisher's terms.
const nextStep = (event: WebhookEvent): string => {
  const error = event.last_error.toLowerCase()
  if (event.delivery_state === 'retrying') {
    return event.next_attempt_at
      ? `${PRODUCT} tries again at ${formatTs(event.next_attempt_at)}. Nothing to do yet.`
      : `${PRODUCT} tries again shortly. Nothing to do yet.`
  }
  if (error.includes('ghost')) {
    return `${PRODUCT} could not reach your Ghost site. Check the Ghost URL on Connections > Ghost CMS, then replay.`
  }
  if (error.includes('signature') || error.includes('secret') || error.includes('token')) {
    return `The delivery could not be verified. Check the webhook secret on Connections > ${providerLabel(event.provider)}, then have ${providerLabel(event.provider)} send it again.`
  }
  if (event.delivery_state === 'needs_you') return `${PRODUCT} will not try this again by itself. Fix the cause, then replay.`
  return ''
}

const eventType = (event: WebhookEvent): string => {
  const snap = event.payload_snapshot as Record<string, unknown> | null
  if (!snap) return ''
  if (event.provider === 'lemonsqueezy') {
    const meta = snap.meta as Record<string, unknown> | undefined
    return (meta?.event_name as string) ?? ''
  }
  // Polar/PayPal/Paddle all carry the raw event name at the top level, just
  // under different keys -- Gumroad has no explicit type field at all.
  return (snap.type as string) ?? (snap.event_type as string) ?? (snap.event as string) ?? ''
}

const customerEmail = (event: WebhookEvent): string => {
  const snap = event.payload_snapshot as Record<string, unknown> | null
  if (!snap) return ''
  const data = snap.data as Record<string, unknown> | undefined
  if (!data) return ''
  const order = (data.order ?? data.subscription) as Record<string, unknown> | undefined
  const customer = order?.customer as Record<string, unknown> | undefined
  return (customer?.email as string) ?? ''
}

const logCopied = ref(false)

const copyEventsLog = async () => {
  const filterParts: string[] = []
  if (statusFilter.value !== 'all') filterParts.push(`state=${statusFilter.value}`)
  if (providerFilter.value !== 'all') filterParts.push(`provider=${providerFilter.value}`)
  if (eventTypeQuery.value.trim()) filterParts.push(`search="${eventTypeQuery.value.trim()}"`)

  const markdown = buildEventsLogMarkdown(filteredWebhookEvents.value, {
    tenantSlug: session.activeTenantSlug ?? '',
    filterSummary: filterParts.join(', '),
  })
  try {
    await navigator.clipboard.writeText(markdown)
    logCopied.value = true
    setTimeout(() => { logCopied.value = false }, 2000)
  } catch {
    // clipboard unavailable
  }
}

onMounted(async () => {
  await Promise.all([loadEvents(), loadAudit()])
})
</script>

<template>
  <AppShell>
    <div class="space-y-5">
      <PageHeader title="Webhook events" description="Inbound delivery log. Click any row for full payload and error details.">
        <template #actions>
          <UiButton variant="default" size="sm" :disabled="filteredWebhookEvents.length === 0" @click="copyEventsLog">
            {{ logCopied ? 'Copied!' : 'Copy log' }}
          </UiButton>
          <UiButton variant="default" size="sm" @click="loadEvents">Refresh</UiButton>
        </template>
      </PageHeader>

      <!-- Webhook Events -->
      <UiCard>
        <p class="-mt-1 text-xs text-slate-400 dark:text-slate-500">For privacy (GDPR), events older than 90 days are deleted automatically.</p>
        <p v-if="!canReplay" class="mt-3 text-xs text-amber-600 dark:text-amber-400">Your role can inspect events but cannot trigger replays.</p>
        <p v-if="errorMessage" class="mt-3 text-sm text-rose-600 dark:text-rose-400">{{ errorMessage }}</p>

        <!-- Delivery state filter -->
        <div class="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by delivery state">
          <button
            v-for="f in filterChips"
            :key="f.value"
            type="button"
            class="rounded-full border px-3 py-1 text-xs font-medium transition-colors"
            :class="statusFilter === f.value ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'"
            :aria-pressed="statusFilter === f.value"
            @click="setStatusFilter(f.value)"
          >
            {{ f.label }}
            <span class="ml-1 opacity-70 tabular-nums">{{ f.count }}</span>
          </button>
        </div>
        <p v-if="filterNotes[statusFilter]" class="mt-2 text-xs text-slate-500 dark:text-slate-400">{{ filterNotes[statusFilter] }}</p>

        <!-- Provider + event type filter -->
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <select v-model="providerFilter" class="pg-input w-auto text-xs" aria-label="Provider">
            <option value="all">All providers</option>
            <option v-for="p in availableProviders" :key="p" :value="p">{{ providerLabel(p) }}</option>
          </select>
          <input
            v-model="eventTypeQuery"
            type="text"
            aria-label="Search event type or payload"
            placeholder="Search event type or payload, e.g. transaction.completed or a product ID"
            class="pg-input w-72 max-w-full text-xs"
          />
          <button
            v-if="providerFilter !== 'all' || eventTypeQuery"
            type="button"
            class="text-xs text-slate-500 underline hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            @click="providerFilter = 'all'; eventTypeQuery = ''"
          >
            Clear
          </button>
        </div>

        <p v-if="loading" class="mt-4 text-sm text-slate-500 dark:text-slate-400">Loading...</p>
        <div v-else-if="filteredWebhookEvents.length === 0" class="mt-4 rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:text-slate-500">
          {{ webhookEvents.length === 0 ? 'No events yet. Events appear here once a provider sends a webhook.' : 'No events match this filter.' }}
        </div>
        <ul v-else class="mt-4 space-y-2">
          <li
            v-for="event in filteredWebhookEvents"
            :key="event.id"
            class="overflow-hidden rounded-xl border"
            :class="rowBorder(event)"
          >
            <!-- Header row (always visible, clickable) -->
            <button
              type="button"
              class="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
              @click="toggleExpand(event.id)"
            >
              <span class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold" :class="stateTag(event)">
                {{ DELIVERY_LABELS[event.delivery_state] ?? event.status }}
              </span>
              <span class="text-sm font-medium text-slate-900 dark:text-slate-100">{{ providerLabel(event.provider) }}<span v-if="eventType(event)" class="text-slate-500 dark:text-slate-400"> · {{ readableType(eventType(event)) }}</span></span>
              <span v-if="customerEmail(event)" class="font-mono text-xs text-slate-500 dark:text-slate-400">{{ customerEmail(event) }}</span>
              <span class="ml-auto flex shrink-0 items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>{{ formatTs(event.created_at) }}</span>
                <span>{{ event.attempts }}x</span>
                <svg class="h-4 w-4 transition-transform" :class="expandedIds.has(event.id) ? 'rotate-180' : ''" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
                </svg>
              </span>
            </button>

            <!-- Expanded detail -->
            <div v-if="expandedIds.has(event.id)" class="space-y-4 border-t border-slate-100 bg-slate-50 px-4 py-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div v-if="event.last_error" class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-3 dark:border-rose-500/30 dark:bg-rose-500/10">
                <p class="mb-1 text-xs font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">Error</p>
                <pre class="whitespace-pre-wrap break-all font-mono text-xs text-rose-800 dark:text-rose-300">{{ event.last_error }}</pre>
                <p v-if="nextStep(event)" class="mt-2 text-sm text-rose-900 dark:text-rose-200">{{ nextStep(event) }}</p>
              </div>

              <div v-if="canReplayEvent(event)">
                <!-- Replay is recovery, not destruction: a normal button with an icon. -->
                <UiButton variant="default" size="sm" :disabled="replaying[event.id]" @click.stop="confirmingReplay = event">
                  <svg class="mr-1.5 h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  {{ replaying[event.id] ? 'Replaying...' : 'Replay event' }}
                </UiButton>
              </div>

              <div class="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
                <div><span class="text-slate-400 dark:text-slate-500">Event ID</span> <span class="font-mono text-slate-700 dark:text-slate-300">{{ event.id }}</span></div>
                <div><span class="text-slate-500 dark:text-slate-400">Attempts</span> <span class="text-slate-700 dark:text-slate-300">{{ event.max_attempts ? `${event.attempts} of ${event.max_attempts}` : event.attempts }}</span></div>
                <div v-if="event.next_attempt_at"><span class="text-slate-400 dark:text-slate-500">Next retry</span> <span class="text-slate-700 dark:text-slate-300">{{ formatTs(event.next_attempt_at) }}</span></div>
                <div v-if="event.dead_lettered_at"><span class="text-slate-400 dark:text-slate-500">Dead-lettered</span> <span class="text-slate-700 dark:text-slate-300">{{ formatTs(event.dead_lettered_at) }}</span></div>
                <div><span class="text-slate-400 dark:text-slate-500">Received</span> <span class="text-slate-700 dark:text-slate-300">{{ formatTs(event.created_at) }}</span></div>
                <div v-if="event.updated_at !== event.created_at"><span class="text-slate-400 dark:text-slate-500">Updated</span> <span class="text-slate-700 dark:text-slate-300">{{ formatTs(event.updated_at) }}</span></div>
              </div>

              <div>
                <p class="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Payload</p>
                <pre class="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">{{ JSON.stringify(event.payload_snapshot, null, 2) }}</pre>
              </div>
            </div>
          </li>
        </ul>
      </UiCard>

      <!-- Audit Events -->
      <UiCard title="Audit log" description="Configuration changes and team activity.">
        <form class="grid gap-3 md:grid-cols-4" @submit.prevent="loadAudit">
          <label>
            <span class="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Event type</span>
            <input v-model="auditFilters.event_type" class="pg-input" />
          </label>
          <label>
            <span class="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Target type</span>
            <input v-model="auditFilters.target_type" class="pg-input" />
          </label>
          <label>
            <span class="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">From</span>
            <input v-model="auditFilters.created_at_from" type="datetime-local" class="pg-input" />
          </label>
          <label>
            <span class="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">To</span>
            <input v-model="auditFilters.created_at_to" type="datetime-local" class="pg-input" />
          </label>
          <div class="md:col-span-4">
            <UiButton type="submit" variant="primary" :disabled="auditLoading">
              {{ auditLoading ? 'Loading...' : 'Apply filters' }}
            </UiButton>
          </div>
        </form>

        <ul v-if="!auditLoading && auditEvents.length" class="mt-4 space-y-2">
          <li v-for="event in auditEvents" :key="event.id" class="rounded-lg border border-slate-200 px-3 py-2.5 text-sm dark:border-slate-800">
            <div class="flex items-center justify-between gap-2">
              <span class="font-medium text-slate-900 dark:text-slate-100">{{ event.event_type }}</span>
              <span class="shrink-0 text-xs text-slate-400 dark:text-slate-500">{{ formatTs(event.created_at) }}</span>
            </div>
            <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{{ event.target_type }}<span v-if="event.target_id"> · {{ event.target_id }}</span></p>
          </li>
        </ul>
        <p v-else-if="!auditLoading" class="mt-4 text-sm text-slate-500 dark:text-slate-400">No audit events found.</p>
      </UiCard>
    </div>

    <!-- Replay confirmation. Not destructive, but it calls out to Ghost and to
         the provider's data again, so it says what will happen first. -->
    <div
      v-if="confirmingReplay"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      @click.self="confirmingReplay = null"
    >
      <div class="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">Replay this event?</h2>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {{ providerLabel(confirmingReplay.provider) }} · {{ readableType(eventType(confirmingReplay)) }} · event {{ confirmingReplay.id }}
        </p>

        <div class="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800/50">
          <p class="font-medium text-slate-800 dark:text-slate-100">What happens</p>
          <ul class="mt-2 list-inside list-disc space-y-1 text-slate-600 dark:text-slate-300">
            <li>The stored payload runs through again, as if it had just arrived.</li>
            <li>If the product is mapped, the member is created or updated in Ghost.</li>
            <li>If the member already has this access, nothing changes.</li>
          </ul>
          <p v-if="confirmingReplay.verification_failed" class="mt-3 font-medium text-amber-700 dark:text-amber-400">
            This event failed its signature check, so the check runs again and the
            event only goes through if it passes. If it fails again, fix the webhook
            secret and have your provider resend the event.
          </p>
          <p class="mt-3 text-slate-600 dark:text-slate-300">
            No payment is taken and nothing is charged again. Replay only re-runs what
            your provider already sent us.
          </p>
        </div>

        <p class="mt-4 text-sm text-slate-600 dark:text-slate-300">
          Afterwards, check the event status here and the member in Ghost Admin. If the
          event was processed but granted nothing, the usual cause is a missing product
          mapping, so add it before replaying.
        </p>

        <div class="mt-6 flex justify-end gap-3">
          <UiButton variant="ghost" size="sm" @click="confirmingReplay = null">Cancel</UiButton>
          <UiButton variant="primary" size="sm" @click="replay(confirmingReplay)">Replay event</UiButton>
        </div>
      </div>
    </div>
  </AppShell>
</template>
