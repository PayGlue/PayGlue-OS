// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import loginHeroImage from '../assets/login-hero.jpg'
import { signInWithPassword } from '../lib/authProvider'
import { useSessionStore } from '../stores/session'
import PayGlueLogo from '../components/PayGlueLogo.vue'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const email = ref('')
const password = ref('')
const submitting = ref(false)
const error = ref<string | null>(null)

const canSubmit = computed(() => email.value.trim().includes('@') && password.value.length > 0)

// Only paths of this dashboard. Anything else in the address could send
// somebody to a foreign page right after signing in.
const destination = (): string => {
  const wanted = route.query.redirect
  return typeof wanted === 'string' && /^\/(?![/\\])/.test(wanted) ? wanted : '/dashboard'
}

const submit = async () => {
  if (!canSubmit.value || submitting.value) return
  error.value = null
  submitting.value = true
  try {
    await signInWithPassword(email.value.trim(), password.value)
    if (!(await session.bootstrap())) {
      error.value = session.errorMessage ?? 'Could not sign in. Please try again.'
      return
    }
    await router.replace(destination())
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Email or password is incorrect.'
  } finally {
    submitting.value = false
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

          <h1 class="text-3xl font-bold tracking-tight text-slate-900">Sign in</h1>
          <p class="mt-2 text-sm text-slate-500">Sign in with your email and password.</p>

          <form class="mt-8 space-y-3" @submit.prevent="submit">
            <input
              v-model="email"
              type="email"
              placeholder="Email address"
              aria-label="Email address"
              autocomplete="username"
              class="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <input
              v-model="password"
              type="password"
              placeholder="Password"
              aria-label="Password"
              autocomplete="current-password"
              class="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="submit"
              :disabled="!canSubmit || submitting"
              class="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {{ submitting ? 'Signing in...' : 'Sign in' }}
            </button>
          </form>

          <p v-if="error" role="alert" class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{{ error }}</p>

          <p class="mt-6 text-sm text-slate-500">
            <RouterLink to="/reset-password" class="font-semibold text-slate-900 hover:underline">Forgot your password?</RouterLink>
          </p>
          <p class="mt-2 text-sm text-slate-500">
            No account yet? Ask somebody on the team to invite you.
          </p>
        </div>
      </section>

      <!-- Hero image side -->
      <aside
        class="relative hidden min-h-screen border-l border-slate-200 bg-cover bg-center md:block"
        :style="{ backgroundImage: `linear-gradient(rgba(12,18,36,0.18), rgba(12,18,36,0.18)), url(${loginHeroImage})` }"
        aria-hidden="true"
      >
        <p class="absolute bottom-3 right-3 rounded-lg bg-black/50 px-2 py-1 text-[10px] text-white/80">
          Photo by <a href="https://unsplash.com/@philharv3y" target="_blank" rel="noopener" class="underline">Phil Harvey</a> on Unsplash
        </p>
      </aside>

    </div>
  </main>
</template>
