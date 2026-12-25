// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import FormField from '../ui/FormField.vue'
import UiButton from '../ui/UiButton.vue'
import FormMessage from './FormMessage.vue'
import RadioChoice from './RadioChoice.vue'
import { formErrors, sendTestMail } from '../../lib/api'
import { useSessionStore } from '../../stores/session'
import type { MailPayload, MailSecurity, MailService, SystemState } from '../../types/api'

const props = defineProps<{ state: SystemState; errors?: Record<string, string> }>()
/** null: what is set in the environment stays in charge. */
const emit = defineEmits<{ save: [mail: MailPayload | null] }>()

const session = useSessionStore()
const saved = props.state.mail
const fromEnvironment = saved.service === null && saved.in_environment

type Choice = MailService | 'environment'
const service = ref<Choice>(
  saved.service ?? (fromEnvironment ? 'environment' : props.state.place.mode === 'local' ? 'log' : 'smtp'),
)
const options: { value: Choice; label: string }[] = [
  ...(fromEnvironment ? [{ value: 'environment' as const, label: 'Keep the .env settings' }] : []),
  { value: 'smtp', label: 'SMTP' },
  { value: 'resend', label: 'Resend' },
  { value: 'brevo', label: 'Brevo' },
  { value: 'log', label: 'Not now' },
]

const host = ref(saved.host)
const port = ref<number | string>(saved.port ?? 587)
const security = ref<MailSecurity>(saved.security ?? 'starttls')
const user = ref(saved.user)
const secret = ref('')
const sender = ref(saved.sender)

// The usual pair, until somebody picks the encryption by hand.
let securityPicked = saved.security !== null
watch(port, (value) => {
  if (!securityPicked) security.value = Number(value) === 465 ? 'tls' : 'starttls'
})

// A stored password is shown as dots and never comes back from the server. It
// belongs to the service and the server it was entered for.
const changing = ref(false)
const secretKept = computed(
  () =>
    saved.secret_stored && !changing.value && service.value === saved.service &&
    (service.value !== 'smtp' ||
      (host.value.trim() === saved.host && Number(port.value) === saved.port && user.value.trim() === saved.user)),
)

const payload = (): MailPayload | null => {
  if (service.value === 'environment') return null
  if (service.value === 'log') return { service: 'log' }
  return {
    service: service.value,
    ...(service.value === 'smtp'
      ? { host: host.value.trim(), port: Number(port.value) || 0, security: security.value, user: user.value.trim() }
      : {}),
    ...(secretKept.value ? {} : { secret: secret.value }),
    sender: sender.value.trim(),
  }
}

// ---- Test mail ---------------------------------------------------------------
const testing = ref(false)
const sentTo = ref('')
const testErrors = ref<Record<string, string>>({})
const shown = computed(() => (Object.keys(testErrors.value).length > 0 ? testErrors.value : props.errors ?? {}))
// An answer about settings that have changed since then says nothing.
let attempt = 0
watch([service, host, port, security, user, secret, sender], () => {
  attempt++
  testing.value = false
  sentTo.value = ''
  testErrors.value = {}
})
watch(() => props.errors, () => { testErrors.value = {} })

const test = async () => {
  const mail = payload()
  if (!mail || !session.idToken) return
  const mine = ++attempt
  testing.value = true
  sentTo.value = ''
  testErrors.value = {}
  try {
    const answer = await sendTestMail(session.idToken, mail)
    if (mine === attempt) sentTo.value = answer.sent_to
  } catch (error) {
    if (mine === attempt) testErrors.value = formErrors(error)
  }
  if (mine === attempt) testing.value = false
}

const id = useId()
</script>

<template>
  <form novalidate class="space-y-5" @submit.prevent="emit('save', payload())">
    <RadioChoice v-model="service" legend="Mail service" hide-legend :options="options" />

    <FormMessage v-if="service === 'environment'" tone="plain">
      Mail is already set up in the .env file of this installation. Pick a service here if you want to replace it.
    </FormMessage>
    <FormMessage v-else-if="service === 'log'" tone="plain">
      Emails are written to the log and not sent. That is fine for trying PayGlue OS out, but nobody can reset a password or be invited by email.
    </FormMessage>

    <template v-else>
      <template v-if="service === 'smtp'">
        <div class="grid gap-4 sm:grid-cols-[1fr_6rem_9rem]">
          <FormField label="Server" :input-id="`${id}-host`" :error="shown.host">
            <input :id="`${id}-host`" v-model="host" autocomplete="off" spellcheck="false" placeholder="smtp.your-domain.com" class="pg-input" />
          </FormField>
          <FormField label="Port" :input-id="`${id}-port`" :error="shown.port">
            <input :id="`${id}-port`" v-model="port" inputmode="numeric" autocomplete="off" class="pg-input" />
          </FormField>
          <FormField label="Encryption" :input-id="`${id}-security`" :error="shown.security">
            <select :id="`${id}-security`" v-model="security" class="pg-input" @change="securityPicked = true">
              <option value="starttls">STARTTLS</option>
              <option value="tls">TLS</option>
              <option value="none">None</option>
            </select>
          </FormField>
        </div>
        <FormField label="User" :input-id="`${id}-user`" :error="shown.user">
          <input :id="`${id}-user`" v-model="user" autocomplete="off" spellcheck="false" placeholder="payglue@your-domain.com" class="pg-input" />
        </FormField>
      </template>

      <FormField
        :label="service === 'smtp' ? 'Password' : 'API key'"
        :input-id="`${id}-secret`"
        :error="shown.secret"
        :hint="service === 'resend' ? 'Stored encrypted. The domain of the sender has to be verified in Resend.' : service === 'brevo' ? 'Stored encrypted. The sender has to be verified in Brevo.' : 'Stored encrypted.'"
      >
        <div v-if="secretKept" class="flex items-center gap-3">
          <input :id="`${id}-secret`" value="••••••••••••" disabled class="pg-input" />
          <UiButton @click="changing = true">Change</UiButton>
        </div>
        <input v-else :id="`${id}-secret`" v-model="secret" type="password" autocomplete="new-password" class="pg-input" />
      </FormField>

      <FormField label="Sender" :input-id="`${id}-sender`" :error="shown.sender" hint="The address the emails come from. A name in front is optional.">
        <input :id="`${id}-sender`" v-model="sender" autocomplete="off" spellcheck="false" placeholder="PayGlue OS <payglue@your-domain.com>" class="pg-input" />
      </FormField>

      <UiButton :disabled="testing" @click="test">{{ testing ? 'Sending…' : 'Send a test email' }}</UiButton>
      <FormMessage v-if="sentTo" tone="good">
        <strong class="font-semibold">Test email sent to {{ sentTo }}.</strong> If it does not arrive within a few minutes, look in the spam folder.
      </FormMessage>
    </template>

    <FormMessage v-if="shown.form || shown.service" tone="bad">{{ shown.form || shown.service }}</FormMessage>
    <slot />
  </form>
</template>
