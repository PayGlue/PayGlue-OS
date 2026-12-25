// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
// First run: a word about the software, then the first account. After that
// the publication onboarding takes over.
//
// Reachable only while the installation has no account. The backend decides
// that by counting rows, never this file: an open registration on a machine
// that faces the internet is the easiest way to lose it.
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { bootstrapFirstAccount, installationNeedsSetup } from '../lib/authProvider'
import { useSessionStore } from '../stores/session'
import PayGlueLogo from '../components/PayGlueLogo.vue'

const router = useRouter()
const session = useSessionStore()

const step = ref<1 | 2>(1)
const email = ref('')
const password = ref('')
const confirmation = ref('')
const submitting = ref(false)
const error = ref<string | null>(null)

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
  () => email.value.trim().includes('@') && longEnough.value && matches.value && !submitting.value,
)

const createAccount = async () => {
  if (!canCreate.value) return
  submitting.value = true
  error.value = null
  try {
    await bootstrapFirstAccount(email.value.trim(), password.value)
    await session.bootstrap()
    // Straight into the publication step, which is the same screen every
    // account sees when it has no publication yet.
    router.replace({ name: 'tenant-onboarding' })
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not create the account.'
    submitting.value = false
  }
}

const stillNeedsSetup = computed(() => installationNeedsSetup())
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12 dark:bg-slate-950">
    <div class="w-full max-w-xl">
      <div class="mb-8 flex items-center gap-3">
        <PayGlueLogo size="lg" theme="auto" />
        <span
          class="ml-auto rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:text-slate-400"
        >
          Self-hosted
        </span>
      </div>

      <div class="mb-7 flex gap-1.5">
        <span class="h-[3px] flex-1 rounded bg-indigo-600"></span>
        <span
          class="h-[3px] flex-1 rounded"
          :class="step === 2 ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-800'"
        ></span>
      </div>

      <div
        class="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <!-- Step 1: what this is -->
        <template v-if="step === 1">
          <p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Step 1 of 2
          </p>
          <h1 class="mb-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            Welcome to PayGlue OS
          </h1>
          <p class="mb-6 max-w-prose text-sm text-slate-500 dark:text-slate-400">
            Next you create your account and connect your first publication. That takes a few minutes.
          </p>

          <!-- The licence, as a note rather than a gate. -->
          <div
            class="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
          >
            <p class="mb-1 font-semibold">A word on the licence</p>
            <p>
              PayGlue is source-available under the Business Source License 1.1 and free for up to 3 publications. You may run it
              for your own purposes, including commercially inside your own business. You may not
              offer it to other people as a hosted or managed service. That needs a commercial
              licence.
            </p>
          </div>

          <!-- Signed by name on purpose. PG-239 took personal attribution out
               of code comments and seeded data, where it had no business being;
               a letter from the person who built the thing is the opposite
               case, and unsigned it would be worth nothing. -->
          <div class="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-4 text-[13px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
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
              <a href="https://docs.payglue.io" target="_blank" rel="noopener" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">documentation</a>.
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

          <div class="mt-7 flex">
            <button
              type="button"
              class="ml-auto rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-45"
              @click="step = 2"
            >
              Continue
            </button>
          </div>
        </template>

        <!-- Step 2: the first account -->
        <template v-else>
          <p class="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Step 2 of 2
          </p>
          <h1 class="mb-2 text-2xl font-bold text-slate-900 dark:text-slate-100">Your account</h1>
          <p class="mb-6 max-w-prose text-sm text-slate-500 dark:text-slate-400">
            The first account is the administrator. Anyone else joins later by invitation only.
          </p>

          <form class="space-y-4" @submit.prevent="createAccount">
            <div>
              <label for="setup-email" class="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                Email
              </label>
              <input
                id="setup-email"
                v-model="email"
                type="email"
                autocomplete="username"
                placeholder="you@yourdomain.com"
                class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <p class="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Also where a password reset link would be sent, which needs outgoing mail to be
                configured.
              </p>
            </div>

            <div>
              <label for="setup-password" class="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                Password
              </label>
              <input
                id="setup-password"
                v-model="password"
                type="password"
                autocomplete="new-password"
                class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <p
                class="mt-1.5 text-xs"
                :class="longEnough
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'"
              >
                At least {{ MIN_LENGTH }} characters. It also cannot be all digits, too close to
                your email address, or a commonly used password.
              </p>
            </div>

            <div>
              <label for="setup-confirm" class="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                Confirm password
              </label>
              <input
                id="setup-confirm"
                v-model="confirmation"
                type="password"
                autocomplete="new-password"
                class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <p
                v-if="confirmation.length > 0 && !matches"
                class="mt-1.5 text-xs text-rose-600 dark:text-rose-400"
              >
                The two do not match.
              </p>
            </div>

            <p
              v-if="error"
              class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {{ error }}
            </p>

            <div class="flex items-center gap-3 pt-1">
              <button
                type="button"
                class="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300"
                @click="step = 1"
              >
                Back
              </button>
              <button
                type="submit"
                class="ml-auto rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-45"
                :disabled="!canCreate"
              >
                {{ submitting ? 'Creating...' : 'Create account' }}
              </button>
            </div>
          </form>
        </template>
      </div>

      <p
        v-if="!stillNeedsSetup"
        class="mt-6 text-center text-sm text-slate-500 dark:text-slate-400"
      >
        This installation already has an account.
        <RouterLink to="/login" class="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          Sign in
        </RouterLink>
      </p>
    </div>
  </main>
</template>
