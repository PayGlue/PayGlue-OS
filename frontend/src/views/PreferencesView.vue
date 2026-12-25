// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppShell from '../components/AppShell.vue'
import StepUpDialog from '../components/StepUpDialog.vue'
import { useSessionStore } from '../stores/session'
import { changePassword } from '../lib/authProvider'
import { deleteAccount as deleteAccountApi } from '../lib/api'

const session = useSessionStore()
const router = useRouter()

const userEmail = computed(() => session.user?.email ?? '')

// --- Password ---
const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const savingPassword = ref(false)
const passwordError = ref<string | null>(null)
const passwordSaved = ref(false)

// The same rule the backend checks, see the setup screen.
const MIN_LENGTH = 10
const canSavePassword = computed(
  () =>
    currentPassword.value.length > 0 &&
    newPassword.value.length >= MIN_LENGTH &&
    newPassword.value === confirmPassword.value,
)

const savePassword = async () => {
  if (!canSavePassword.value || savingPassword.value) return
  savingPassword.value = true
  passwordError.value = null
  passwordSaved.value = false
  try {
    await changePassword(currentPassword.value, newPassword.value)
    // The old token stopped working with the change, so take over the new one.
    await session.bootstrap()
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    passwordSaved.value = true
  } catch (e) {
    passwordError.value = e instanceof Error ? e.message : 'Could not change the password.'
  } finally {
    savingPassword.value = false
  }
}

// --- Danger Zone ---
const showDeleteDialog = ref(false)
const deleteConfirmInput = ref('')
const deleting = ref(false)
const deleteError = ref<string | null>(null)

const deleteConfirmMatch = computed(
  () => deleteConfirmInput.value.trim().toLowerCase() === userEmail.value.toLowerCase(),
)

// Typing the email address is the "did you mean this" gate. It is not proof of
// identity, so it hands over to the step-up dialog rather than deleting.
const showStepUp = ref(false)

const askForConfirmation = () => {
  if (!deleteConfirmMatch.value) return
  deleteError.value = null
  showDeleteDialog.value = false
  showStepUp.value = true
}

const performDelete = async (stepUpToken: string) => {
  showStepUp.value = false
  deleting.value = true
  deleteError.value = null
  try {
    await deleteAccountApi(session.idToken!, stepUpToken)
    await session.signOut()
    await router.replace({ name: 'login' })
  } catch (e) {
    deleteError.value = e instanceof Error ? e.message : 'Could not delete account.'
    deleting.value = false
    showDeleteDialog.value = true
  }
}
</script>

<template>
  <AppShell>
    <div class="space-y-6">

      <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 class="text-xl font-semibold text-slate-900 dark:text-slate-100">Preferences</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">Your account on this installation.</p>
      </section>

      <!-- Password -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 class="mb-1 text-base font-semibold text-slate-900 dark:text-slate-100">Password</h2>
        <p class="mb-4 text-sm text-slate-500 dark:text-slate-400">
          You sign in as <strong class="font-semibold text-slate-700 dark:text-slate-200">{{ userEmail }}</strong>. Changing the password signs you out everywhere else.
        </p>

        <form class="max-w-md space-y-3" @submit.prevent="savePassword">
          <label class="block text-sm text-slate-700 dark:text-slate-200">
            <span class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Current password</span>
            <input v-model="currentPassword" type="password" autocomplete="current-password" class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 dark:border-slate-700" />
          </label>
          <label class="block text-sm text-slate-700 dark:text-slate-200">
            <span class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">New password</span>
            <input v-model="newPassword" type="password" autocomplete="new-password" class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 dark:border-slate-700" />
          </label>
          <label class="block text-sm text-slate-700 dark:text-slate-200">
            <span class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Confirm new password</span>
            <input v-model="confirmPassword" type="password" autocomplete="new-password" class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 dark:border-slate-700" />
          </label>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            At least {{ MIN_LENGTH }} characters. It also cannot be all digits, too close to your email address, or a commonly used password.
          </p>
          <p v-if="confirmPassword && newPassword !== confirmPassword" class="text-xs text-rose-600 dark:text-rose-400">The two do not match.</p>
          <p v-if="passwordError" role="alert" class="text-sm text-rose-700 dark:text-rose-300">{{ passwordError }}</p>
          <p v-if="passwordSaved" role="status" class="text-sm text-emerald-700 dark:text-emerald-300">Password changed.</p>
          <button
            type="submit"
            class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            :disabled="!canSavePassword || savingPassword"
          >
            {{ savingPassword ? 'Saving...' : 'Change password' }}
          </button>
        </form>
      </section>

      <!-- Danger Zone -->
      <section class="rounded-2xl border border-rose-100 bg-white p-5 shadow-sm dark:border-rose-500/30 dark:bg-slate-900">
        <h2 class="mb-1 text-base font-semibold text-rose-700 dark:text-rose-300">Danger zone</h2>
        <p class="mb-4 text-sm text-slate-500 dark:text-slate-400">
          Irreversible actions. Deleting your account removes the publications only you own, with their webhook configurations, and event history permanently.
        </p>
        <button
          class="rounded-lg border border-rose-200 dark:border-rose-500/30 px-4 py-2 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50"
          @click="showDeleteDialog = true"
        >
          Delete account
        </button>
      </section>

      <!-- Delete confirmation dialog -->
      <Teleport to="body">
        <div
          v-if="showDeleteDialog"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          @click.self="showDeleteDialog = false"
        >
          <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 class="mb-2 text-base font-semibold text-slate-900 dark:text-slate-100">Delete account permanently?</h3>
            <p class="mb-4 text-sm text-slate-500 dark:text-slate-400">
              This removes the publications only you own, with their integrations, webhook events and product mappings. Publications with another owner stay.
            </p>
            <p class="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Type your email address to confirm:
              <span class="font-mono text-slate-800 dark:text-slate-100">{{ userEmail }}</span>
            </p>
            <input
              v-model="deleteConfirmInput"
              type="email"
              class="mb-4 w-full rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-300"
              placeholder="your@email.com"
            />
            <p v-if="deleteError" class="mb-3 text-sm text-rose-700 dark:text-rose-300">{{ deleteError }}</p>
            <div class="flex gap-3">
              <button
                class="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                @click="showDeleteDialog = false"
              >
                Cancel
              </button>
              <button
                class="flex-1 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
                :disabled="!deleteConfirmMatch || deleting"
                @click="askForConfirmation"
              >
                {{ deleting ? 'Deleting...' : 'Delete my account' }}
              </button>
            </div>
          </div>
        </div>
      </Teleport>

      <StepUpDialog
        :open="showStepUp"
        purpose="delete_account"
        title="Confirm it is you"
        description="Deleting your account removes the publications only you own, with their integrations and events, permanently. Confirm to continue."
        confirm-label="Delete my account"
        destructive
        @confirmed="performDelete"
        @close="showStepUp = false"
      />

    </div>
  </AppShell>
</template>
