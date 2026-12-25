// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
// First run: a letter, then five steps. The first two are held here until the
// account exists, because before that nobody can be allowed to write anything.
// From then on every step is saved on its own, and somebody who comes back
// later continues where they stopped.
//
// Reachable only while the installation has no account, or while that first
// account has not finished. The backend decides both, never this file: an open
// registration on a machine that faces the internet is the easiest way to lose
// it.
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import FormMessage from '../components/setup/FormMessage.vue'
import MailForm from '../components/setup/MailForm.vue'
import NoticesForm from '../components/setup/NoticesForm.vue'
import PlaceForm from '../components/setup/PlaceForm.vue'
import PublicationForm from '../components/setup/PublicationForm.vue'
import PayGlueLogo from '../components/PayGlueLogo.vue'
import FormField from '../components/ui/FormField.vue'
import UiButton from '../components/ui/UiButton.vue'
import { formErrors, getSystem, saveSystem } from '../lib/api'
import { bootstrapFirstAccount, installationNeedsSetup, markSetupFinished } from '../lib/authProvider'
import { docsHref } from '../lib/shellLinks'
import { useSessionStore } from '../stores/session'
import type { MailPayload, NoticesPayload, PlacePayload, SystemState } from '../types/api'

const STEPS = 5
const HEADINGS: Record<number, { title: string; lead: string }> = {
  1: { title: 'Where does this run?', lead: 'PayGlue OS uses the address for the links in its emails.' },
  2: { title: 'Your account', lead: 'The first account is the administrator. Anyone else joins later by invitation only.' },
  3: {
    title: 'How should PayGlue OS send email?',
    lead: 'For password resets, invitations and the notices in the next step. Your readers never get email from PayGlue OS, Ghost sends theirs.',
  },
  4: {
    title: 'Who hears about problems?',
    lead: 'The owner of a publication hears at once when purchases stop reaching Ghost. This address gets the overview of the whole installation.',
  },
  5: {
    title: 'Connect your first publication',
    lead: 'In Ghost Admin, open Settings, Integrations. Add a custom integration named PayGlue and copy its Admin API key.',
  },
}

const router = useRouter()
const session = useSessionStore()

/** 0 is the letter, 6 the summary. */
const step = ref(0)
const system = ref<SystemState | null>(null)
const loading = ref(!installationNeedsSetup())
const loadError = ref('')
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const heading = ref<HTMLElement | null>(null)

watch(step, async () => {
  errors.value = {}
  window.scrollTo?.(0, 0)
  await nextTick()
  heading.value?.focus({ preventScroll: true })
})

const resume = async () => {
  loading.value = true
  loadError.value = ''
  try {
    system.value = await getSystem(session.idToken!)
    step.value = !system.value.mail.service ? 3 : !system.value.notices.saved ? 4 : 5
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : 'The setup could not be loaded.'
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  if (!installationNeedsSetup()) void resume()
})

// ---- 1 and 2: address and account ------------------------------------------
const place = ref<PlacePayload | null>(null)
const takePlace = (value: PlacePayload) => {
  place.value = value
  step.value = 2
}

const email = ref('')
const password = ref('')
const confirmation = ref('')

// The one rule that can honestly be shown live. Django also rejects passwords
// that are entirely numeric, too close to the email address, or among the
// twenty thousand most common, and none of those can be judged in the browser
// without shipping the list or guessing. Showing a green tick the server then
// overrules is worse than showing nothing, so the rest arrives as the server's
// own message.
const MIN_LENGTH = 10
const longEnough = computed(() => password.value.length >= MIN_LENGTH)
const matches = computed(() => confirmation.value.length > 0 && password.value === confirmation.value)
const canCreate = computed(
  () => email.value.trim().includes('@') && longEnough.value && matches.value && !busy.value,
)

const createAccount = async () => {
  if (!canCreate.value || !place.value) return
  busy.value = true
  errors.value = {}
  try {
    await bootstrapFirstAccount(email.value.trim(), password.value, place.value)
  } catch (error) {
    errors.value = { form: error instanceof Error ? error.message : 'Could not create the account.' }
    busy.value = false
    return
  }
  // From here on there is an account, so a problem is one of the next step.
  await session.bootstrap()
  busy.value = false
  await resume()
}

// ---- 3 and 4: mail and notices ----------------------------------------------
const save = async (parts: Parameters<typeof saveSystem>[1], next: number) => {
  if (busy.value) return
  busy.value = true
  errors.value = {}
  try {
    system.value = await saveSystem(session.idToken!, parts)
    if (parts.setup_finished) markSetupFinished()
    step.value = next
  } catch (error) {
    errors.value = formErrors(error)
  } finally {
    busy.value = false
  }
}
const takeMail = (mail: MailPayload | null) => {
  if (mail) void save({ mail }, 4)
  else step.value = 4
}
const takeNotices = (notices: NoticesPayload) => save({ notices }, 5)

// ---- 5: publication -----------------------------------------------------------
const publication = ref<{ slug: string; name: string } | null>(null)
const ghostConnected = ref(false)
const finish = () => save({ setup_finished: true }, 6)
const connected = () => {
  ghostConnected.value = true
  return finish()
}

// ---- Summary ------------------------------------------------------------------
const MAILER = { smtp: 'SMTP', resend: 'Resend', brevo: 'Brevo', log: 'Not set up, emails go to the log' }
const DIGEST = { off: 'no daily summary', problems: 'summary on days with problems', daily: 'summary every day' }
const summary = computed(() => {
  const now = system.value
  if (!now) return []
  return [
    ['Address', now.place.address],
    ['Administrator', session.user?.email ?? ''],
    ['Email', now.mail.service ? MAILER[now.mail.service] : now.mail.in_environment ? 'Set in the .env file' : MAILER.log],
    ['Notices', `${now.notices.email}, ${DIGEST[now.notices.digest]}`],
    ['Publication', publication.value
      ? `${publication.value.name}, ${ghostConnected.value ? 'connected to Ghost' : 'not connected to Ghost yet'}`
      : 'None yet'],
    ['Edition', 'Community, 1 publication'],
  ]
})
const next = computed(() => {
  if (!publication.value) return { label: 'Connect a publication', to: { name: 'tenant-onboarding' } }
  const base = `/t/${publication.value.slug}`
  return ghostConnected.value
    ? { label: 'Connect a payment provider', to: `${base}/connections` }
    : { label: 'Connect Ghost', to: `${base}/connection/ghost` }
})
const leave = (to: string | Record<string, string>) => router.replace(to)
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 dark:bg-slate-950">
    <div class="w-full max-w-xl">
      <div class="mb-8 flex items-center gap-3">
        <PayGlueLogo size="lg" theme="auto" />
        <span
          class="ml-auto rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:text-slate-400"
        >
          Self-hosted
        </span>
      </div>

      <div v-if="step > 0" class="mb-7 flex gap-1.5" aria-hidden="true">
        <span
          v-for="n in STEPS"
          :key="n"
          class="h-[3px] flex-1 rounded"
          :class="n <= step ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-800'"
        ></span>
      </div>

      <div
        class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900"
      >
        <p v-if="loading" class="text-sm text-slate-500 dark:text-slate-400">Loading…</p>

        <div v-else-if="loadError" class="space-y-4">
          <FormMessage tone="bad">{{ loadError }}</FormMessage>
          <UiButton @click="resume">Try again</UiButton>
        </div>

        <!-- What this is -->
        <template v-else-if="step === 0">
          <h1 class="mb-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            Welcome to PayGlue OS
          </h1>
          <p class="mb-6 max-w-prose text-sm text-slate-500 dark:text-slate-400">
            Five short steps, then PayGlue OS is ready. Everything except your account can be changed later under Settings, System.
          </p>

          <!-- Signed by name on purpose. PG-239 took personal attribution out
               of code comments and seeded data, where it had no business being;
               a letter from the person who built the thing is the opposite
               case, and unsigned it would be worth nothing. -->
          <div class="rounded-xl border border-slate-200 bg-white px-4 py-4 text-[13px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            <p class="mb-2 font-semibold text-slate-900 dark:text-slate-100">A letter from the founder</p>
            <p class="mb-2">
              I run my own Ghost blogs and wanted to take payments through providers other than
              Stripe. Ghost said no. So I built the relay I wanted: your payment provider on one
              side, Ghost memberships on the other, and nobody asked to sign up twice in between.
            </p>
            <p class="mb-2">
              This is the core of it: everything between the purchase and the membership. It is
              public because a tool sitting between your readers and their money is one
              you should be able to read. What we hold ourselves to while handling it is written
              down as well:
              <a href="https://payglue.io/security" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">our security manifest</a>.
            </p>
            <p class="mb-2">
              If you want to know more:
              <a href="https://payglue.io" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">payglue.io</a>,
              the
              <a href="https://payglue.io/blog" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">blog</a>,
              where we write about what shipped and what we reconsidered, and the
              <a :href="docsHref" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">documentation</a>.
            </p>
            <p class="mb-2">
              The code lives at
              <a href="https://github.com/PayGlue/PayGlue-OS" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">github.com/PayGlue/PayGlue-OS</a>,
              with issues and pull requests open. CONTRIBUTING.md says what helps most, and a bug
              report from a real installation is worth as much as a patch.
            </p>
            <p class="mb-2">
              <span class="block font-semibold text-slate-900 dark:text-slate-100">Let&rsquo;s connect:</span>
              <a href="https://x.com/PayGlue_io" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">X</a>,
              <a href="https://www.threads.com/@payglue.io" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">Threads</a>,
              <a href="https://bsky.app/profile/payglue.bsky.social" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">Bluesky</a>,
              <a href="https://www.youtube.com/@payglue" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">YouTube</a>
              or find me on
              <a href="https://mastodon.social/@payglue" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">Mastodon</a>.
            </p>
            <p class="mb-2 font-semibold text-slate-500 dark:text-slate-400">#BuildInPublic</p>
            <p class="mt-3">
              Have fun exploring!<br />
              Cheers,<br />
              <em>André</em>
            </p>
          </div>

          <div class="mt-7 flex justify-end">
            <UiButton variant="primary" @click="step = 1">Continue</UiButton>
          </div>

          <!-- The licence, as a note rather than a gate. -->
          <div
            class="mt-10 rounded-xl bg-slate-50 px-4 py-3 text-[13px] text-slate-500 dark:bg-slate-800/50 dark:text-slate-400"
          >
            <p class="mb-1 font-semibold">A word on the licence</p>
            <p>
              PayGlue OS is source-available under the Business Source License 1.1 and free for one
              publication. You may run it for your own purposes, including commercially inside your
              own business. You may not offer it to other people as a hosted or managed service.
              That needs a commercial licence.
            </p>
          </div>
        </template>

        <!-- Done -->
        <template v-else-if="step > STEPS">
          <h1 ref="heading" tabindex="-1" class="mb-2 text-2xl font-bold text-slate-900 outline-none dark:text-slate-100">PayGlue OS is ready</h1>
          <p class="mb-6 max-w-prose text-sm text-slate-500 dark:text-slate-400">
            {{ ghostConnected
              ? 'Next, connect the payment provider you sell with and make a test purchase.'
              : 'Next, connect your Ghost site. After that comes your payment provider.' }}
          </p>
          <dl class="divide-y divide-slate-200 border-y border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
            <div v-for="[label, value] in summary" :key="label" class="flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-2.5">
              <dt class="text-slate-500 dark:text-slate-400">{{ label }}</dt>
              <dd class="min-w-0 break-words font-medium text-slate-900 dark:text-slate-100">{{ value }}</dd>
            </div>
          </dl>
          <div class="mt-7 flex flex-wrap justify-end gap-2">
            <UiButton v-if="publication" @click="leave(`/t/${publication.slug}/dashboard`)">Open dashboard</UiButton>
            <UiButton variant="primary" @click="leave(next.to)">{{ next.label }}</UiButton>
          </div>
        </template>

        <!-- The five steps -->
        <template v-else>
          <p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Step {{ step }} of {{ STEPS }}
          </p>
          <h1 ref="heading" tabindex="-1" class="mb-2 text-2xl font-bold text-slate-900 outline-none dark:text-slate-100">
            {{ HEADINGS[step]?.title }}
          </h1>
          <p class="mb-6 max-w-prose text-sm leading-relaxed text-slate-500 dark:text-slate-400">{{ HEADINGS[step]?.lead }}</p>

          <PlaceForm v-if="step === 1" :initial="place" @save="takePlace">
            <div class="flex justify-between gap-3 pt-1">
              <UiButton @click="step = 0">Back</UiButton>
              <UiButton type="submit" variant="primary">Continue</UiButton>
            </div>
          </PlaceForm>

          <form v-else-if="step === 2" class="space-y-5" @submit.prevent="createAccount">
            <FormField label="Email" input-id="setup-email" hint="You sign in with it, and links to reset your password go there.">
              <input id="setup-email" v-model="email" type="email" autocomplete="username" placeholder="you@your-domain.com" class="pg-input" />
            </FormField>
            <FormField
              label="Password"
              input-id="setup-password"
              :hint="`At least ${MIN_LENGTH} characters. It also cannot be all digits, too close to your email address, or a commonly used password.`"
            >
              <input id="setup-password" v-model="password" type="password" autocomplete="new-password" class="pg-input" />
            </FormField>
            <FormField label="Confirm password" input-id="setup-confirm" :error="confirmation && !matches ? 'The two do not match.' : null">
              <input id="setup-confirm" v-model="confirmation" type="password" autocomplete="new-password" class="pg-input" />
            </FormField>
            <FormMessage v-if="errors.form" tone="bad">{{ errors.form }}</FormMessage>

            <div class="flex justify-between gap-3 pt-1">
              <UiButton @click="step = 1">Back</UiButton>
              <UiButton type="submit" variant="primary" :disabled="!canCreate">{{ busy ? 'Creating…' : 'Create account' }}</UiButton>
            </div>
          </form>

          <MailForm v-else-if="step === 3 && system" :state="system" :errors="errors" @save="takeMail">
            <div class="flex justify-end pt-1">
              <UiButton type="submit" variant="primary" :disabled="busy">{{ busy ? 'Saving…' : 'Continue' }}</UiButton>
            </div>
          </MailForm>

          <NoticesForm v-else-if="step === 4 && system" :state="system" :own-email="session.user?.email ?? ''" :errors="errors" @save="takeNotices">
            <div class="flex justify-between gap-3 pt-1">
              <UiButton @click="step = 3">Back</UiButton>
              <UiButton type="submit" variant="primary" :disabled="busy">{{ busy ? 'Saving…' : 'Continue' }}</UiButton>
            </div>
          </NoticesForm>

          <template v-else-if="step === 5">
            <PublicationForm v-model:created="publication" v-model:busy="busy" @connected="connected">
              <FormMessage v-if="errors.form" tone="bad">{{ errors.form }}</FormMessage>
              <div class="flex flex-wrap items-center gap-3 pt-1">
                <UiButton :disabled="busy" @click="step = 4">Back</UiButton>
                <UiButton variant="ghost" class="ml-auto" :disabled="busy" @click="finish">{{ publication ? 'Connect Ghost later' : 'Skip for now' }}</UiButton>
                <UiButton type="submit" variant="primary" :disabled="busy">{{ busy ? 'Connecting…' : 'Connect' }}</UiButton>
              </div>
            </PublicationForm>
          </template>
        </template>
      </div>
    </div>
  </main>
</template>
