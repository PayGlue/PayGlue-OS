// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppShell from '../components/AppShell.vue'
import PageHeader from '../components/ui/PageHeader.vue'
import StatusPill from '../components/ui/StatusPill.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiCard from '../components/ui/UiCard.vue'
import {
  ApiHttpError,
  claimLicence,
  enterLicenceKey,
  openBillingPortal,
  removeLicence,
  startLicenceCheckout,
} from '../lib/api'
import { EDITIONS, formatDay } from '../lib/editions'
import { teamEmail } from '../lib/shellLinks'
import { useInstallationStore } from '../stores/installation'
import { useSessionStore } from '../stores/session'
import type { InstallationState, PlanKey } from '../types/api'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const installation = useInstallationStore()

const loading = ref(true)
const state = computed(() => installation.state)
const licence = computed(() => state.value?.licence ?? null)
const active = computed(() => licence.value?.active === true)
const ended = computed(() => (licence.value && !licence.value.active ? licence.value : null))
const used = computed(() => state.value?.publications.used ?? 0)
const free = computed(() => state.value?.publications.free ?? 3)
const publications = (n: number) => `${n} ${n === 1 ? 'publication' : 'publications'}`

const lead = computed(() => {
  const limit = state.value?.publications.limit ?? null
  if (active.value) {
    return limit === null ? `${publications(used.value)} in use, no limit.` : `${used.value} of ${limit} publications in use.`
  }
  if (used.value > free.value) return `${publications(used.value)} running. Community covers ${free.value}.`
  if (route.query.add && used.value === free.value) {
    return `You use ${used.value} of ${free.value} free publications. Pick an edition to add another one.`
  }
  return `${used.value} of ${free.value} free publications in use.`
})

// ---- Buying ---------------------------------------------------------------
const PLAN_KEYS: PlanKey[] = ['growth', 'agency']
const plan = ref<PlanKey>('growth')
const billing = ref<'monthly' | 'yearly'>('monthly')
const buying = ref(false)
const buyError = ref('')
const buyLabel = computed(() =>
  ended.value && ended.value.reason !== 'released' ? `Renew ${EDITIONS[plan.value].name}` : `Upgrade to ${EDITIONS[plan.value].name}`,
)

async function buy() {
  buying.value = true
  buyError.value = ''
  try {
    const { url } = await startLicenceCheckout(session.idToken!, plan.value, billing.value)
    window.location.assign(url)
  } catch (error) {
    buyError.value = messageOf(error)
    buying.value = false
  }
}
// Coming back with the browser's back button shows the page as it was left.
const onPageShow = () => { buying.value = false }

// ---- Back from the checkout -----------------------------------------------
const arrival = ref<'' | 'fetching' | 'late' | 'done'>('')
let gone = false

async function fetchPurchase(checkoutId: string) {
  arrival.value = 'fetching'
  // Payment and licence arrive a few seconds after the buyer does.
  for (let attempt = 0; attempt < 12 && !gone; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 2500))
    try {
      const answer = await claimLicence(session.idToken!, checkoutId)
      if ('pending' in answer) continue
      take(answer)
      arrival.value = 'done'
      break
    } catch (error) {
      // An unreachable service is worth another try, a refusal is not.
      if (error instanceof ApiHttpError && error.status < 500) break
    }
  }
  if (gone) return
  if (arrival.value !== 'done') arrival.value = 'late'
  await router.replace({ query: {} })
}

// ---- Key entered by hand ----------------------------------------------------
const key = ref('')
const checkingKey = ref(false)
const keyError = ref('')
const usedElsewhere = ref(false)
// Taking a key away from another installation needs the buyer's email as well.
const buyerEmail = ref('')
const moveError = ref('')
watch(key, () => { usedElsewhere.value = false; keyError.value = '' })
watch([usedElsewhere, buyerEmail], () => { moveError.value = '' })

async function submitKey(move = false) {
  if (!key.value.trim()) {
    keyError.value = 'Enter the key from your receipt.'
    return
  }
  if (move && !buyerEmail.value.trim()) {
    moveError.value = 'Enter the email address from your receipt.'
    return
  }
  checkingKey.value = true
  keyError.value = ''
  moveError.value = ''
  try {
    take(await enterLicenceKey(session.idToken!, key.value.trim(), move ? buyerEmail.value.trim() : undefined))
    key.value = ''
    buyerEmail.value = ''
    arrival.value = 'done'
  } catch (error) {
    if (move) moveError.value = messageOf(error)
    else if (error instanceof ApiHttpError && error.data?.code === 'in_use') usedElsewhere.value = true
    else keyError.value = messageOf(error)
  } finally {
    checkingKey.value = false
  }
}

// ---- The licence that is there ----------------------------------------------
const confirmRemove = ref(false)
const removing = ref(false)
const licenceError = ref('')

// The edition may be another one when somebody comes back from there.
let sawBilling = false
const onFocus = () => {
  if (sawBilling && session.idToken) void installation.load(session.idToken, true)
}

async function openBilling() {
  licenceError.value = ''
  sawBilling = true
  // Opened before the answer is there, or the browser takes it for a pop-up.
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  try {
    const { url } = await openBillingPortal(session.idToken!)
    if (tab) tab.location.href = url
    else window.location.assign(url)
  } catch (error) {
    tab?.close()
    licenceError.value = messageOf(error)
  }
}

async function remove() {
  removing.value = true
  licenceError.value = ''
  try {
    take(await removeLicence(session.idToken!))
    confirmRemove.value = false
    arrival.value = ''
  } catch (error) {
    licenceError.value = messageOf(error)
  } finally {
    removing.value = false
  }
}

const endedTitle = computed(() => {
  const old = ended.value
  if (!old) return ''
  const name = EDITIONS[old.plan].name
  if (old.reason === 'disabled') return `Your ${name} licence was switched off.`
  if (old.reason === 'released') return `Your ${name} key is no longer active on this installation.`
  return old.expires_at ? `Your ${name} licence ended on ${formatDay(old.expires_at)}.` : `Your ${name} licence has ended.`
})

// The end of the key is enough to find the purchase. The key itself is not sent.
const billingMail = computed(() => {
  const end = licence.value?.key_end
  const body = end ? `Licence key ending in ${end}\n\n` : ''
  return `mailto:${teamEmail}?subject=${encodeURIComponent('PayGlue OS billing')}&body=${encodeURIComponent(body)}`
})

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Please try again.')
const take = (answer: InstallationState) => { installation.state = answer }

onMounted(async () => {
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('focus', onFocus)
  if (session.idToken) await installation.load(session.idToken, true)
  loading.value = false
  if (ended.value) {
    plan.value = ended.value.plan
    billing.value = ended.value.billing
  }
  const checkoutId = route.query.checkout_id
  if (typeof checkoutId === 'string' && checkoutId) await fetchPurchase(checkoutId)
})
onUnmounted(() => {
  gone = true
  window.removeEventListener('pageshow', onPageShow)
  window.removeEventListener('focus', onFocus)
})
</script>

<template>
  <AppShell>
    <div class="mx-auto w-full max-w-3xl space-y-5">
      <PageHeader title="Editions" :description="state ? lead : undefined" />

      <p v-if="loading" class="text-sm text-slate-500 dark:text-slate-400">Loading…</p>
      <UiCard v-else-if="!state">
        <p class="text-sm text-slate-600 dark:text-slate-300">The edition of this installation could not be loaded. Please reload the page.</p>
      </UiCard>

      <template v-else>
        <div role="status" class="contents">
          <p v-if="arrival === 'fetching'" class="mb-5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
            Payment received. Fetching your licence…
          </p>
          <p v-else-if="arrival === 'late' && !active" class="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            Your licence has not arrived yet. Copy the key from your receipt and enter it below.
          </p>
          <p v-else-if="arrival === 'done' && active" class="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            Thank you. Your licence is active.
          </p>
        </div>

        <!-- A licence that has ended: nothing stops, and a friendly request. -->
        <UiCard v-if="ended">
          <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">{{ endedTitle }}</h2>
          <div class="mt-2 space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <p>
              Nothing has stopped: {{ used === 1 ? 'your publication keeps' : `all ${used} publications keep` }} running. We won't switch anything off.
              You just can't add a new one beyond the free {{ free }} until a licence is active again.
            </p>
            <p v-if="ended.reason !== 'released'">
              If PayGlue OS is part of how your business grows, please renew. Licences pay for its development, and they keep
              PayGlue OS free for everyone running up to {{ free }} publications.
            </p>
            <p v-else-if="state.can_manage">Enter the key again below to use it here.</p>
          </div>
        </UiCard>

        <!-- An active licence -->
        <UiCard v-if="licence && active">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">{{ EDITIONS[licence.plan].name }}</h2>
            <StatusPill tone="good" dot>Licence active</StatusPill>
          </div>
          <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{{ EDITIONS[licence.plan].covers }}</p>
          <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
            <template v-if="licence.key_end">
              <dt class="text-slate-500 dark:text-slate-400">Key</dt>
              <dd class="font-mono text-slate-900 dark:text-slate-100"><span aria-label="hidden">••••••••</span> {{ licence.key_end }}</dd>
            </template>
            <dt class="text-slate-500 dark:text-slate-400">Paid until</dt>
            <dd class="text-slate-900 dark:text-slate-100">{{ formatDay(licence.expires_at) || 'No end date' }}</dd>
          </dl>
          <template v-if="state.can_manage">
            <p class="mt-4 text-xs text-slate-500 dark:text-slate-400">
              The key is also in your receipt. The date moves on by itself while your subscription runs. If you cancel or pause it, your licence counts until that day, and your publications keep running after it.
            </p>
            <p class="mt-2 text-xs text-slate-500 dark:text-slate-400">
              We check the key at each renewal, before a new publication and when you open this page. That check sends only the key and a random installation id.
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <UiButton v-if="!installation.isFull" variant="primary" to="/tenant/create">Add publication</UiButton>
              <UiButton @click="openBilling">Change edition</UiButton>
              <UiButton @click="openBilling">Manage billing</UiButton>
              <UiButton v-if="!confirmRemove" variant="ghost" @click="confirmRemove = true">Remove from this installation</UiButton>
            </div>
            <div v-if="confirmRemove" class="mt-3 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-700">
              <p class="text-slate-700 dark:text-slate-200">
                Your publications keep running, and the key can be used on another installation. This does not cancel your subscription.
              </p>
              <div class="mt-3 flex flex-wrap gap-2">
                <UiButton variant="danger" size="sm" :disabled="removing" @click="remove">{{ removing ? 'Removing…' : 'Remove licence' }}</UiButton>
                <UiButton size="sm" @click="confirmRemove = false">Keep it</UiButton>
              </div>
            </div>
            <div class="mt-3 space-y-2 text-xs text-slate-500 dark:text-slate-400">
              <p>
                Both open your subscription at Creem, our payment provider. For another edition choose "Change plan" there. It applies
                right away, and your key stays the same. Creem charges or refunds the difference for the rest of the paid period at once. Between monthly and yearly a new period starts.
              </p>
              <p>Under Manage billing you change your card, download invoices or cancel. If Creem asks you to sign in, use the email address from your receipt and open the subscription.</p>
            </div>
            <p v-if="licenceError" role="alert" class="mt-3 text-sm text-rose-600 dark:text-rose-400">{{ licenceError }}</p>
          </template>
        </UiCard>

        <!-- Community, and what there is beyond it -->
        <UiCard v-if="!active">
          <div class="flex items-center justify-between gap-3">
            <div>
              <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">Community</h2>
              <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">0 €, up to {{ free }} publications</p>
            </div>
            <StatusPill v-if="!ended" tone="accent">Current edition</StatusPill>
          </div>

          <div v-if="state.local" class="mt-5 border-t border-slate-200 pt-4 text-sm dark:border-slate-800">
            <p class="font-medium text-slate-900 dark:text-slate-100">A local installation runs up to {{ free }} publications.</p>
            <p class="mt-1 text-slate-500 dark:text-slate-400">It is meant for trying PayGlue out and for development. To run more, install PayGlue on a server.</p>
          </div>

          <p v-else-if="!state.can_manage" class="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">
            To run more publications, ask the administrator of this installation to upgrade.
          </p>

          <div v-else class="mt-5 border-t border-slate-200 pt-5 dark:border-slate-800">
            <fieldset class="grid gap-3 sm:grid-cols-2 dark:[color-scheme:dark]">
              <legend class="sr-only">Edition</legend>
              <label
                v-for="name in PLAN_KEYS"
                :key="name"
                class="flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500"
                :class="plan === name ? 'border-indigo-500 bg-indigo-50/60 dark:border-indigo-400 dark:bg-indigo-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'"
              >
                <input v-model="plan" type="radio" name="plan" :value="name" class="mt-1 h-4 w-4 shrink-0 accent-indigo-600" />
                <span class="min-w-0">
                  <span class="block text-sm font-semibold text-slate-900 dark:text-slate-100">{{ EDITIONS[name].name }}</span>
                  <span class="block text-sm text-slate-500 dark:text-slate-400">{{ EDITIONS[name].covers }}</span>
                  <span class="mt-2 block text-slate-900 dark:text-slate-100">
                    <span class="text-xl font-semibold tracking-tight">{{ EDITIONS[name][billing] }}</span>
                    <span class="text-sm text-slate-500 dark:text-slate-400"> / {{ billing === 'yearly' ? 'year' : 'month' }}</span>
                  </span>
                </span>
              </label>
            </fieldset>

            <div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <div role="group" aria-label="Billing period" class="inline-flex rounded-xl border border-slate-200 p-0.5 dark:border-slate-700">
                <button
                  v-for="period in (['monthly', 'yearly'] as const)"
                  :key="period"
                  type="button"
                  class="rounded-[10px] px-3.5 py-1.5 text-sm font-medium transition-colors"
                  :class="billing === period ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'"
                  :aria-pressed="billing === period"
                  @click="billing = period"
                >
                  {{ period === 'monthly' ? 'Monthly' : 'Yearly' }}
                </button>
              </div>
              <span class="text-sm text-slate-500 dark:text-slate-400">Yearly: two months free</span>
            </div>

            <div class="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <UiButton variant="primary" :disabled="buying" @click="buy">{{ buying ? 'Opening checkout…' : buyLabel }}</UiButton>
              <span class="text-xs text-slate-500 dark:text-slate-400">Prices excl. VAT. Every edition has every feature.</span>
            </div>
            <p v-if="buyError" role="alert" class="mt-3 text-sm text-rose-600 dark:text-rose-400">{{ buyError }}</p>
          </div>
        </UiCard>

        <!-- A key by hand -->
        <UiCard v-if="state.can_manage && !state.local && !active">
          <form novalidate @submit.prevent="submitKey()">
            <label for="licence-key" class="block text-sm font-semibold text-slate-900 dark:text-slate-100">
              Already have a licence?
            </label>
            <p id="licence-key-hint" class="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Use your key here if you bought it for another installation or moved to a new server. You find it in your receipt.
            </p>
            <div class="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                id="licence-key"
                v-model="key"
                type="text"
                autocomplete="off"
                spellcheck="false"
                placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
                aria-describedby="licence-key-hint licence-key-error"
                :aria-invalid="!!keyError"
                class="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2 font-mono text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-600"
              />
              <UiButton type="submit" :disabled="checkingKey">{{ checkingKey ? 'Checking…' : 'Use this key' }}</UiButton>
            </div>
            <p id="licence-key-error" role="alert" class="mt-2 text-sm text-rose-600 empty:hidden dark:text-rose-400">{{ keyError }}</p>
          </form>
          <form v-if="usedElsewhere" novalidate class="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100" @submit.prevent="submitKey(true)">
            <p role="alert" class="font-semibold">This licence is used by another installation. Move it here?</p>
            <p class="mt-1">The publications of the other installation keep running. It just cannot add new ones beyond the free {{ free }}.</p>
            <label for="buyer-email" class="mt-4 block font-semibold">Email address of the purchase</label>
            <p id="buyer-email-hint" class="mt-1">The one your receipt was sent to. The key alone is not enough to move a licence.</p>
            <input
              id="buyer-email"
              v-model="buyerEmail"
              type="email"
              autocomplete="email"
              aria-describedby="buyer-email-hint buyer-email-error"
              :aria-invalid="!!moveError"
              class="mt-2 w-full max-w-sm rounded-xl border border-amber-300 bg-white px-4 py-2 text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-amber-500/40 dark:bg-slate-900 dark:text-slate-100"
            />
            <p id="buyer-email-error" role="alert" class="mt-2 text-rose-700 empty:hidden dark:text-rose-300">{{ moveError }}</p>
            <div class="mt-3 flex flex-wrap gap-2">
              <UiButton type="submit" variant="primary" size="sm" :disabled="checkingKey">{{ checkingKey ? 'Checking…' : 'Move it here' }}</UiButton>
              <UiButton size="sm" @click="usedElsewhere = false">Cancel</UiButton>
            </div>
          </form>
        </UiCard>

        <UiCard v-if="state.can_manage && !state.local">
          <div class="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <div class="min-w-0 flex-1 basis-72">
              <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Something wrong with your bill or licence?</h2>
              <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Write to <a :href="billingMail" class="font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400">{{ teamEmail }}</a>, best from the address you bought with. Please never send your whole key.
              </p>
            </div>
            <UiButton :href="billingMail">Write to us</UiButton>
          </div>
        </UiCard>
      </template>
    </div>
  </AppShell>
</template>
