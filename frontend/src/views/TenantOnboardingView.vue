// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useSessionStore } from '../stores/session'
import { getSession } from '../lib/authProvider'
import { api, createTenant, updateIntegrationConfig, setIntegrationCredentials } from '../lib/api'
import { isPlanLimitError } from '../lib/planUpgrade'
import { useInstallationStore } from '../stores/installation'
import AppShell from '../components/AppShell.vue'
import PayGlueLogo from '../components/PayGlueLogo.vue'
import { appDisplayHost } from '../lib/publicUrls'
import { PROVIDER_BRAND } from '../lib/providers'
import { onboardingProviderPath } from '../lib/connectionProviders'

const appHost = appDisplayHost()
const session = useSessionStore()
const router = useRouter()
const route = useRoute()

// The first publication is part of the setup and stands on its own. Every
// further one is added from inside the dashboard, with the navigation around
// it. Decided once on arrival: creating the first one must not swap the page
// halfway through.
const inDashboard = session.memberships.length > 0

const initialStep = Number(route.query.step) as 1 | 2 | 3
const step = ref<1 | 2 | 3>([1, 2, 3].includes(initialStep) ? initialStep : 1)

// Step 1: Publication
const orgName = ref('')
const slugAvailable = ref<boolean | null>(null)
const checkingSlug = ref(false)
const isCreating = ref(false)
const createError = ref<string | null>(null)

// One publication more than the edition covers leads to the editions, and before a
// name was typed. Whoever has no publication yet has no dashboard to be sent
// to, so they are told here.
const installation = useInstallationStore()
const limitReached = ref(false)
const goToPlans = async () => {
  if (!inDashboard || !session.activeTenantSlug) {
    limitReached.value = true
    return
  }
  await router.replace(`/t/${session.activeTenantSlug}/editions?add=1`)
}
onMounted(async () => {
  if (step.value !== 1 || !session.idToken) return
  await installation.load(session.idToken, true)
  if (installation.isFull && step.value === 1) await goToPlans()
})

const slug = computed(() =>
  orgName.value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, ''),
)

const slugValid = computed(() => slug.value.length >= 3)

let checkTimeout: ReturnType<typeof setTimeout> | null = null

watch(slug, (val) => {
  slugAvailable.value = null
  if (!val || val.length < 3) return
  if (checkTimeout) clearTimeout(checkTimeout)
  checkingSlug.value = true
  checkTimeout = setTimeout(async () => {
    try {
      const { data } = await api.get<{ available: boolean }>(
        `/api/v1/tenants/slug-check?slug=${encodeURIComponent(val)}`,
        { headers: { Authorization: `Bearer ${session.idToken}` } },
      )
      slugAvailable.value = data.available
    } catch {
      slugAvailable.value = null
    }
    checkingSlug.value = false
  }, 400)
})

const canProceed = computed(() => slugValid.value && slugAvailable.value === true)

const createOrg = async () => {
  if (!canProceed.value || isCreating.value) return
  isCreating.value = true
  createError.value = null

  const authSession = await getSession()
  if (!authSession) {
    createError.value = 'Not authenticated.'
    isCreating.value = false
    return
  }

  try {
    await createTenant(authSession.accessToken, { slug: slug.value })
  } catch (err) {
    const isAlreadyExists =
      err instanceof Error && err.message.toLowerCase().includes('already exists')
    if (!isAlreadyExists) {
      isCreating.value = false
      if (isPlanLimitError(err)) {
        await goToPlans()
      } else {
        createError.value = err instanceof Error ? err.message : 'Could not create the publication.'
      }
      return
    }
  }

  await session.bootstrap()
  session.setActiveTenant(slug.value)
  step.value = 2
  isCreating.value = false
}

// Step 2: Connect Ghost
const ghostUrl = ref('')
const contentKey = ref('')
const adminKey = ref('')
const isSavingGhost = ref(false)
const ghostError = ref<string | null>(null)
const ghostSaved = ref(false)

const canSaveGhost = computed(() =>
  ghostUrl.value.trim().startsWith('http') &&
  contentKey.value.trim().length > 10 &&
  adminKey.value.trim().includes(':'),
)

const saveGhost = async () => {
  if (!canSaveGhost.value || isSavingGhost.value) return
  isSavingGhost.value = true
  ghostError.value = null
  try {
    const idToken = session.idToken
    if (!idToken) throw new Error('Not authenticated.')
    await updateIntegrationConfig(slug.value, idToken, 'cms', {
      enabled: true,
      provider_type: 'ghost',
      metadata: {},
    })
    await setIntegrationCredentials(slug.value, idToken, 'cms', {
      api_base_url: ghostUrl.value.trim(),
      content_api_key: contentKey.value.trim(),
      admin_api_key: adminKey.value.trim(),
    })
    localStorage.setItem(`payglue:ghost:${slug.value}`, JSON.stringify({ url: ghostUrl.value.trim() }))
    ghostSaved.value = true
    setTimeout(() => { step.value = 3 }, 600)
  } catch (err) {
    ghostError.value = err instanceof Error ? err.message : 'Failed to save Ghost credentials.'
  } finally {
    isSavingGhost.value = false
  }
}

const skipGhost = () => { step.value = 3 }

// Step 3: Payment provider
// 'planned' shows a provider greyed out with a badge; none is listed that way
// right now, the state stays for the next one.
type OnboardingProvider = {
  key: string
  name: string
  description: string
  status: 'available' | 'visible' | 'planned'
}
const providers: OnboardingProvider[] = [
  {
    key: 'polar',
    name: 'Polar',
    description: 'Modern payments for developers. Built-in subscriptions, one-time purchases, and license keys.',
    status: 'available',
  },
  {
    key: 'paypal',
    name: 'PayPal',
    description: 'Widely trusted payment platform, available in 200+ countries and markets.',
    status: 'available',
  },
  {
    key: 'paddle',
    name: 'Paddle',
    description: 'Merchant of record solution with built-in tax and compliance handling.',
    status: 'available',
  },
  {
    key: 'gumroad',
    name: 'Gumroad',
    description: 'Simple digital product sales for creators.',
    status: 'available',
  },
  {
    key: 'kofi',
    name: 'Ko-fi',
    description: 'Popular in the Ghost community for tips and memberships. No dashboard API to auto-fetch products.',
    status: 'available',
  },
  {
    key: 'patreon',
    name: 'Patreon',
    description: 'Membership platform for creators. Map your Patreon tiers to Ghost access levels.',
    status: 'available',
  },
  {
    key: 'creem',
    name: 'Creem',
    description: 'Modern checkout with built-in subscriptions and license keys.',
    status: 'available',
  },
  {
    key: 'dodo',
    name: 'Dodo Payments',
    description: 'Merchant of record for one-time payments and subscriptions, VAT handled.',
    status: 'available',
  },
  {
    key: 'digistore24',
    name: 'Digistore24',
    description: 'Reseller for digital products and memberships, VAT handled. Popular in German-speaking countries.',
    status: 'available',
  },
  {
    key: 'stripe',
    name: 'Stripe',
    description: 'The gold standard for online payments. Full control, maximum flexibility.',
    status: 'visible',
  },
]

const selectedProvider = ref<string | null>(null)

// PG-402: every provider goes on to its own connection page. Only Polar did,
// everyone else landed on the overview and had to find
// the provider they had just picked again.
const goToDashboard = () => {
  const provider = selectedProvider.value
  if (!provider) return
  localStorage.setItem(`payglue:provider:${slug.value}`, provider)
  router.push(onboardingProviderPath(slug.value, provider))
}

const skipProvider = () => router.push(`/t/${slug.value}/dashboard`)
</script>

<template>
  <component :is="inDashboard ? AppShell : 'div'" :class="inDashboard ? '' : 'flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-12'">
    <section class="w-full" :class="inDashboard ? 'mx-auto max-w-2xl' : 'max-w-lg'">

      <!-- Logo -->
      <div v-if="!inDashboard" class="mb-8 text-center">
        <a href="/"><PayGlueLogo size="lg" theme="auto" /></a>
      </div>

      <!-- Progress -->
      <div class="mb-8 flex items-center gap-2">
        <div class="flex items-center gap-2">
          <span class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold"
            :class="step >= 1 ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'">1</span>
          <span class="text-sm font-medium" :class="step >= 1 ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'">Publication</span>
        </div>
        <div class="h-px flex-1 bg-slate-200 dark:bg-slate-700"></div>
        <div class="flex items-center gap-2">
          <span class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold"
            :class="step >= 2 ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'">2</span>
          <span class="text-sm font-medium" :class="step >= 2 ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'">Ghost</span>
        </div>
        <div class="h-px flex-1 bg-slate-200 dark:bg-slate-700"></div>
        <div class="flex items-center gap-2">
          <span class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold"
            :class="step >= 3 ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'">3</span>
          <span class="text-sm font-medium" :class="step >= 3 ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'">Payment</span>
        </div>
      </div>

      <div v-if="limitReached" class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm">
        <h1 class="text-xl font-bold text-slate-900 dark:text-slate-100">No room for another publication</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          The edition of this installation covers no more publications. Ask its administrator to upgrade, or to invite you to an existing publication.
        </p>
      </div>

      <!-- Step 1 -->
      <div v-else-if="step === 1" class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm">
        <p class="text-xs font-semibold uppercase tracking-widest text-indigo-500 dark:text-indigo-400">Step 1 of 3</p>
        <h1 class="mt-2 text-xl font-bold text-slate-900 dark:text-slate-100">{{ inDashboard ? 'Add a publication' : 'Create your publication' }}</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          A publication groups your Ghost blog, team members, and payment mappings. You can have multiple.
        </p>

        <div class="mt-6">
          <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Publication name</label>
          <input
            v-model="orgName"
            type="text"
            placeholder="Acme Media"
            class="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />

          <div v-if="slug" class="mt-3 flex items-center justify-between rounded-lg border px-3 py-2"
            :class="checkingSlug ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40' : slugAvailable === true ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10' : slugAvailable === false ? 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10' : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40'">
            <span class="font-mono text-xs text-slate-500 dark:text-slate-400">{{ appHost }}/t/<strong class="text-slate-700 dark:text-slate-200">{{ slug }}</strong></span>
            <span v-if="checkingSlug" class="text-xs text-slate-400 dark:text-slate-500">Checking...</span>
            <span v-else-if="slugAvailable === true" class="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Available</span>
            <span v-else-if="slugAvailable === false" class="text-xs font-semibold text-rose-600 dark:text-rose-400">Taken</span>
          </div>
        </div>

        <p v-if="createError" class="mt-3 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-2 text-sm text-rose-700 dark:text-rose-300">{{ createError }}</p>

        <button
          class="mt-6 w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
          :disabled="!canProceed || isCreating"
          @click="createOrg"
        >
          {{ isCreating ? 'Creating...' : 'Continue' }}
        </button>
      </div>

      <!-- Step 2 -->
      <div v-else-if="step === 2" class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm">
        <p class="text-xs font-semibold uppercase tracking-widest text-indigo-500 dark:text-indigo-400">Step 2 of 3</p>
        <h1 class="mt-2 text-xl font-bold text-slate-900 dark:text-slate-100">Connect your Ghost blog</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          PayGlue needs API access to sync memberships. Follow these steps in your Ghost admin.
        </p>

        <div class="mt-6 space-y-4">
          <div class="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4">
            <p class="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Step 1</p>
            <p class="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">Open Ghost Settings</p>
            <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              In your Ghost admin, click <strong>Settings</strong> in the left sidebar.
            </p>
          </div>

          <div class="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4">
            <p class="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Step 2</p>
            <p class="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">Go to Advanced → Integrations</p>
            <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Scroll down to <strong>Advanced</strong>, then click <strong>Integrations</strong>.
            </p>
          </div>

          <div class="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4">
            <p class="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Step 3</p>
            <p class="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">Add custom integration</p>
            <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Click <strong>+ Add custom integration</strong>, name it <strong>PayGlue</strong>, and confirm.
              You will see a <strong>Content API key</strong> and an <strong>Admin API key</strong>. Copy both.
            </p>
          </div>
        </div>

        <div class="mt-6 space-y-3">
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Content API Key</label>
            <input
              v-model="contentKey"
              type="text"
              placeholder="acac4d839f6cfa04b907a04cf4..."
              autocomplete="off"
              class="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-3 font-mono text-sm bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 placeholder-slate-400 placeholder:font-sans focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Admin API Key</label>
            <input
              v-model="adminKey"
              type="text"
              placeholder="6a3145b0e72c430001fdcd39:f0533b2b..."
              autocomplete="off"
              class="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-3 font-mono text-sm bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 placeholder-slate-400 placeholder:font-sans focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <p class="mt-1 text-xs text-slate-400 dark:text-slate-500">Format: <code class="rounded bg-slate-100 dark:bg-slate-800 px-1">id:hex-secret</code></p>
          </div>
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Ghost URL</label>
            <input
              v-model="ghostUrl"
              type="text"
              placeholder="https://www.yourblog.com"
              class="mt-1.5 w-full rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <p v-if="ghostError" class="mt-3 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-2 text-sm text-rose-700 dark:text-rose-300">{{ ghostError }}</p>

        <div class="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 px-3 py-2">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 flex-shrink-0 text-slate-400 dark:text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <p class="text-xs text-slate-500 dark:text-slate-400">Your keys are stored encrypted on this installation and never leave it, except to talk to Ghost.</p>
        </div>

        <div class="mt-4 flex gap-3">
          <button
            class="flex-1 rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
            :disabled="!canSaveGhost || isSavingGhost || ghostSaved"
            @click="saveGhost"
          >
            {{ ghostSaved ? 'Connected!' : isSavingGhost ? 'Saving...' : 'Connect Ghost' }}
          </button>
          <button
            class="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 text-sm text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
            @click="skipGhost"
          >
            Skip for now
          </button>
        </div>
      </div>

      <!-- Step 3 -->
      <div v-else class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm">
        <p class="text-xs font-semibold uppercase tracking-widest text-indigo-500 dark:text-indigo-400">Step 3 of 3</p>
        <h1 class="mt-2 text-xl font-bold text-slate-900 dark:text-slate-100">Choose your payment provider</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Select the platform you use to sell memberships or products. You can change this later.
        </p>

        <div class="mt-6 space-y-3">
          <template v-for="provider in providers" :key="provider.key">
            <!-- Stripe hint above Stripe card -->
            <div v-if="provider.key === 'stripe'" class="rounded-xl border border-blue-100 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/10 px-4 py-3">
              <p class="text-xs font-medium text-blue-800 dark:text-blue-200">Stripe not required</p>
              <p class="mt-0.5 text-xs text-blue-700 dark:text-blue-300">
                PayGlue works without Stripe. If your Ghost blog is not connected to Stripe, it works in coexistence with your existing memberships.
              </p>
            </div>

            <button
              class="group relative w-full rounded-xl border px-4 py-4 text-left transition-all"
              :class="[
                provider.status === 'planned'
                  ? 'cursor-not-allowed border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 opacity-50'
                  : provider.status === 'visible'
                      ? 'cursor-default border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                      : selectedProvider === provider.key
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              ]"
              :disabled="provider.status !== 'available'"
              @click="provider.status === 'available' && (selectedProvider = provider.key)"
            >
              <div class="flex items-start gap-3">
                <span class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white">
                  <svg v-if="provider.key === 'polar'" class="h-5 w-5" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="10" cy="10" r="9" stroke="#111827" stroke-width="1.5"/>
                    <circle cx="10" cy="10" r="5" stroke="#111827" stroke-width="1.5"/>
                  </svg>
                  <svg v-else-if="provider.key === 'creem'" class="h-5 w-5" viewBox="0 0 24 24" role="img" aria-label="Creem"><path :d="PROVIDER_BRAND.creem.path" fill="#111827" /></svg>
                  <img v-else-if="provider.key === 'dodo'" src="https://cdn.simpleicons.org/dodopayments/111827" alt="Dodo Payments" class="h-5 w-5" />
                  <svg v-else-if="provider.key === 'digistore24'" class="h-5 w-5" viewBox="0 0 24 24" role="img" aria-label="Digistore24"><rect width="24" height="24" rx="2.4" fill="#000000" /><path :d="PROVIDER_BRAND.digistore24.path" fill="white" /></svg>
                  <img v-else :src="`https://cdn.simpleicons.org/${provider.key}/111827`" :alt="provider.name" class="h-5 w-5" />
                </span>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span class="text-sm font-semibold" :class="provider.status === 'available' || provider.status === 'visible' ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'">
                      {{ provider.name }}
                    </span>
                    <span v-if="provider.status === 'planned'" class="rounded-full bg-slate-200 dark:bg-slate-700 px-2 py-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">Planned</span>
                  </div>
                  <p class="mt-0.5 text-xs" :class="provider.status === 'available' || provider.status === 'visible' ? 'text-slate-500 dark:text-slate-400' : 'text-slate-400 dark:text-slate-500'">
                    {{ provider.description }}
                  </p>
                </div>
                <div v-if="provider.status === 'available'" class="flex-shrink-0 pt-0.5">
                  <div class="flex h-4 w-4 items-center justify-center rounded-full border-2 transition-all"
                    :class="selectedProvider === provider.key ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-700'">
                    <div v-if="selectedProvider === provider.key" class="h-1.5 w-1.5 rounded-full bg-white dark:bg-slate-900"></div>
                  </div>
                </div>
              </div>
            </button>
          </template>
        </div>

        <div class="mt-6 flex gap-3">
          <button
            class="flex-1 rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
            :disabled="!selectedProvider"
            @click="goToDashboard"
          >
            Set up {{ providers.find(p => p.key === selectedProvider)?.name ?? 'integration' }}
          </button>
          <button
            class="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 text-sm text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
            @click="skipProvider"
          >
            Skip for now
          </button>
        </div>
      </div>

    </section>
  </component>
</template>
