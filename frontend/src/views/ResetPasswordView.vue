// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import resetHeroImage from '../assets/reset-hero.jpg'
import PayGlueLogo from '../components/PayGlueLogo.vue'
import { requestPasswordReset } from '../lib/authProvider'

const email = ref('')
const isSending = ref(false)
const sent = ref(false)
const error = ref<string | null>(null)

const canSubmit = computed(() => email.value.trim().includes('@'))

const submit = async () => {
  if (!canSubmit.value || isSending.value) return
  error.value = null
  isSending.value = true
  try {
    // The answer is the same for a known and an unknown address.
    await requestPasswordReset(email.value.trim())
    sent.value = true
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Something went wrong. Please try again.'
  } finally {
    isSending.value = false
  }
}
</script>

<template>
  <main class="min-h-screen bg-white antialiased">
    <div class="grid min-h-screen md:grid-cols-2">

      <!-- Form side -->
      <section class="flex flex-col items-center justify-center px-6 pt-12 pb-12">
        <div class="w-full max-w-sm">

          <div class="mb-8">
            <a href="/"><PayGlueLogo size="lg" /></a>
          </div>

          <h1 class="text-3xl font-bold tracking-tight text-slate-900">Reset password</h1>

          <template v-if="!sent">
            <p class="mt-2 text-sm text-slate-500">Enter your email and we'll send you a link to set a new one.</p>
            <form class="mt-8 space-y-3" @submit.prevent="submit">
              <input
                v-model="email"
                type="email"
                placeholder="Email address"
                aria-label="Email address"
                autocomplete="username"
                class="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="submit"
                :disabled="!canSubmit || isSending"
                class="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {{ isSending ? 'Sending...' : 'Send link' }}
              </button>
            </form>
          </template>

          <div v-else role="status" class="mt-6 text-sm text-slate-500">
            <p>
              If <strong class="text-slate-900">{{ email }}</strong> has an account here, a link to set a new password is on its way.
            </p>
            <p class="mt-3">
              Nothing arrived? Then this installation may not send mail yet. Whoever runs the server can set a new password there with
              <code class="rounded bg-slate-100 px-1.5 py-0.5 text-[13px] text-slate-700">python manage.py set_account_password</code>.
            </p>
          </div>

          <p v-if="error" role="alert" class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{{ error }}</p>

          <p class="mt-8 text-sm text-slate-500">
            <RouterLink to="/login" class="font-semibold text-slate-900 hover:underline">Back to sign in</RouterLink>
          </p>
        </div>
      </section>

      <!-- Hero image side -->
      <aside
        class="relative hidden min-h-screen border-l border-slate-200 bg-cover bg-center md:block"
        :style="{ backgroundImage: `linear-gradient(rgba(12,18,36,0.18), rgba(12,18,36,0.18)), url(${resetHeroImage})` }"
        aria-hidden="true"
      >
        <p class="absolute bottom-3 right-3 rounded-lg bg-black/50 px-2 py-1 text-[10px] text-white/80">
          Photo by <a href="https://unsplash.com/@ujesh" target="_blank" rel="noopener" class="underline">Ujesh Krishnan</a> on Unsplash
        </p>
      </aside>

    </div>
  </main>
</template>
