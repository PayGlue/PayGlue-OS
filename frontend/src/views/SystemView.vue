// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppShell from '../components/AppShell.vue'
import FormMessage from '../components/setup/FormMessage.vue'
import MailForm from '../components/setup/MailForm.vue'
import NoticesForm from '../components/setup/NoticesForm.vue'
import PlaceForm from '../components/setup/PlaceForm.vue'
import PageHeader from '../components/ui/PageHeader.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiCard from '../components/ui/UiCard.vue'
import { formErrors, getSystem, saveSystem } from '../lib/api'
import { useInstallationStore } from '../stores/installation'
import { useSessionStore } from '../stores/session'
import type { SystemState } from '../types/api'

const session = useSessionStore()
const installation = useInstallationStore()
const state = ref<SystemState | null>(null)
const loadError = ref('')

type Part = 'place' | 'mail' | 'notices'
const saving = ref<Part | null>(null)
const saved = ref<Part | null>(null)
const failed = ref<{ part: Part; errors: Record<string, string> } | null>(null)
const errorsOf = (part: Part) => (failed.value?.part === part ? failed.value.errors : undefined)
// A saved mail form starts again from what the server knows, with the password as dots.
const mailVersion = ref(0)

const save = async <P extends Part>(part: P, value: Parameters<typeof saveSystem>[1][P] | null) => {
  if (saving.value || !session.idToken) return
  saved.value = null
  failed.value = null
  if (value === null) {
    saved.value = part
    return
  }
  saving.value = part
  try {
    state.value = await saveSystem(session.idToken, { [part]: value })
    saved.value = part
    if (part === 'mail') mailVersion.value++
    // Whether other editions are offered depends on where this runs.
    if (part === 'place') await installation.load(session.idToken)
  } catch (error) {
    failed.value = { part, errors: formErrors(error) }
  } finally {
    saving.value = null
  }
}

onMounted(async () => {
  try {
    state.value = await getSystem(session.idToken!)
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : 'Could not load the settings.'
  }
})
</script>

<template>
  <AppShell>
    <div class="mx-auto w-full max-w-3xl space-y-5">
      <PageHeader title="System" description="These settings apply to the whole installation, not only to this publication." />
      <FormMessage v-if="loadError" tone="bad">{{ loadError }}</FormMessage>
      <p v-else-if="!state" class="text-sm text-slate-500 dark:text-slate-400">Loading…</p>

      <template v-else>
        <UiCard title="Address" description="PayGlue OS uses it for the links in its emails.">
          <PlaceForm :initial="state.place.mode ? { mode: state.place.mode, address: state.place.address } : null" :errors="errorsOf('place')" @save="save('place', $event)">
            <div class="flex items-center gap-3">
              <UiButton type="submit" variant="primary" :disabled="saving !== null">{{ saving === 'place' ? 'Saving…' : 'Save address' }}</UiButton>
              <span role="status" class="text-sm text-emerald-700 dark:text-emerald-300">{{ saved === 'place' ? 'Saved.' : '' }}</span>
            </div>
          </PlaceForm>
        </UiCard>

        <UiCard title="Email" description="For password resets, invitations and notices. Your readers never get email from PayGlue OS, Ghost sends theirs.">
          <MailForm :key="mailVersion" :state="state" :errors="errorsOf('mail')" @save="save('mail', $event)">
            <div class="flex items-center gap-3">
              <UiButton type="submit" variant="primary" :disabled="saving !== null">{{ saving === 'mail' ? 'Saving…' : 'Save email settings' }}</UiButton>
              <span role="status" class="text-sm text-emerald-700 dark:text-emerald-300">{{ saved === 'mail' ? 'Saved.' : '' }}</span>
            </div>
          </MailForm>
        </UiCard>

        <UiCard title="Notices" description="The owner of a publication hears at once when purchases stop reaching Ghost. This address gets the overview of the whole installation.">
          <NoticesForm :state="state" :own-email="session.user?.email ?? ''" :errors="errorsOf('notices')" @save="save('notices', $event)">
            <div class="flex items-center gap-3">
              <UiButton type="submit" variant="primary" :disabled="saving !== null">{{ saving === 'notices' ? 'Saving…' : 'Save notices' }}</UiButton>
              <span role="status" class="text-sm text-emerald-700 dark:text-emerald-300">{{ saved === 'notices' ? 'Saved.' : '' }}</span>
            </div>
          </NoticesForm>
        </UiCard>
      </template>
    </div>
  </AppShell>
</template>
