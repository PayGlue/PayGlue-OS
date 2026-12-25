// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import resetNewHeroImage from '../assets/reset-new-hero.jpg'
import PayGlueLogo from '../components/PayGlueLogo.vue'
import { confirmPasswordReset } from '../lib/authProvider'
import { useSessionStore } from '../stores/session'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

// Both parts come from the link in the mail. They are taken out of the address
// right away, so the link does not stay behind in the browser history.
const id = String(route.query.id ?? '')
const token = String(route.query.token ?? '')
const hasLink = Boolean(id && token)
if (hasLink) window.history.replaceState(window.history.state, '', route.path)

const password = ref('')
const passwordConfirm = ref('')
const showPassword = ref(false)
const showConfirm = ref(false)
const isSaving = ref(false)
const error = ref<string | null>(
  hasLink ? null : 'This link is incomplete. Please request a new one.',
)

// The same rule the backend checks. It also turns down passwords that are all
// digits, too close to the email address or commonly used, and says so itself.
const MIN_LENGTH = 10
const hasLength = computed(() => password.value.length >= MIN_LENGTH)
const passwordsMatch = computed(
  () => password.value === passwordConfirm.value && passwordConfirm.value.length > 0,
)
const canSubmit = computed(() => hasLength.value && passwordsMatch.value)

const submit = async () => {
  if (!canSubmit.value || isSaving.value) return
  error.value = null
  isSaving.value = true
  try {
    await confirmPasswordReset(id, token, password.value)
    // Somebody else may have been signed in in this browser until now.
    session.clearSession()
    await session.bootstrap()
    await router.replace({ name: 'dashboard-entry' })
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
    isSaving.value = false
  }
}
</script>

<template>
  <main class="min-h-screen bg-white antialiased">
    <div class="grid min-h-screen md:grid-cols-2">

      <!-- Hero image side -->
      <aside
        class="relative hidden min-h-screen border-r border-slate-200 bg-cover bg-center md:block"
        :style="{ backgroundImage: `linear-gradient(rgba(12,18,36,0.18), rgba(12,18,36,0.18)), url(${resetNewHeroImage})` }"
        aria-hidden="true"
      >
        <p class="absolute bottom-3 left-3 rounded-lg bg-black/50 px-2 py-1 text-[10px] text-white/80">
          Photo by <a href="https://unsplash.com/@mahdi17" target="_blank" rel="noopener" class="underline">Md Mahdi</a> on Unsplash
        </p>
      </aside>

      <!-- Form side -->
      <section class="flex flex-col items-center justify-center px-6 pt-12 pb-12">
        <div class="w-full max-w-sm">

          <div class="mb-8">
            <a href="/"><PayGlueLogo size="lg" /></a>
          </div>

          <h1 class="text-3xl font-bold tracking-tight text-slate-900">New password</h1>
          <p class="mt-2 text-sm text-slate-500">
            Choose a new password for your account.
          </p>

          <form v-if="hasLink" class="mt-8 space-y-3" @submit.prevent="submit">
            <!-- Password field -->
            <div class="relative">
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="New password"
                aria-label="New password"
                autocomplete="new-password"
                class="w-full rounded-xl border border-slate-300 px-4 py-3 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                @click="showPassword = !showPassword"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
              >
                <svg v-if="showPassword" xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                </svg>
                <svg v-else xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              </button>
            </div>

            <p class="text-xs" :class="hasLength ? 'text-emerald-600' : 'text-slate-500'">
              At least {{ MIN_LENGTH }} characters. It also cannot be all digits, too close to your email address, or a commonly used password.
            </p>

            <!-- Confirm password field -->
            <div class="relative">
              <input
                v-model="passwordConfirm"
                :type="showConfirm ? 'text' : 'password'"
                placeholder="Confirm new password"
                aria-label="Confirm new password"
                autocomplete="new-password"
                class="w-full rounded-xl border border-slate-300 px-4 py-3 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                @click="showConfirm = !showConfirm"
                :aria-label="showConfirm ? 'Hide password' : 'Show password'"
              >
                <svg v-if="showConfirm" xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                </svg>
                <svg v-else xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              </button>
            </div>
            <p v-if="passwordConfirm && !passwordsMatch" class="text-xs text-rose-500">
              Passwords do not match.
            </p>

            <button
              type="submit"
              :disabled="!canSubmit || isSaving"
              class="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {{ isSaving ? 'Saving...' : 'Set new password' }}
            </button>
          </form>

          <p v-if="error" role="alert" class="mt-8 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {{ error }}
            <RouterLink to="/reset-password" class="mt-2 block font-semibold text-rose-800 hover:underline">Request a new link</RouterLink>
          </p>

        </div>
      </section>

    </div>
  </main>
</template>
