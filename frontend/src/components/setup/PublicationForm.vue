// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
// Creates the publication and connects Ghost to it. Those are two things: when
// only Ghost fails, the publication is there already and stays.
import { computed, ref, useId } from 'vue'
import FormField from '../ui/FormField.vue'
import FormMessage from './FormMessage.vue'
import { createTenant, runIntegrationHealthCheck, setIntegrationCredentials, updateIntegrationConfig } from '../../lib/api'
import { MIN_SLUG_LENGTH, usePublicationSlug } from '../../lib/publicationSlug'
import { useSessionStore } from '../../stores/session'

const emit = defineEmits<{ connected: [publication: { slug: string; name: string }] }>()
/** The publication exists, whether Ghost answered or not. */
const created = defineModel<{ slug: string; name: string } | null>('created', { default: null })
const busy = defineModel<boolean>('busy', { default: false })

const session = useSessionStore()
const name = ref(created.value?.name ?? '')
const ghostUrl = ref('')
const adminKey = ref('')
const errors = ref<Record<string, string>>({})
const { slug, available, checking } = usePublicationSlug(name, () => session.idToken)

const nameHint = computed(() => {
  if (created.value) return 'This publication is created. Only Ghost is missing.'
  if (!name.value.trim()) return 'As your readers know it.'
  if (slug.value.length < MIN_SLUG_LENGTH) return 'Use at least three letters or digits.'
  if (checking.value) return `Its address here: /t/${slug.value}`
  return available.value === false ? '' : `Its address here: /t/${slug.value}`
})
const nameError = computed(
  () => errors.value.name || (!created.value && available.value === false ? `/t/${slug.value} is taken. Pick another name.` : ''),
)

/** People copy the address from the admin area, and without the scheme. */
const ghostAddress = (raw: string): string | null => {
  const text = raw.trim()
  if (!text) return null
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    const path = url.pathname.replace(/\/ghost(\/.*)?$/, '').replace(/\/+$/, '')
    return url.origin + path
  } catch {
    return null
  }
}

const whatWentWrong = ({ code, message }: { code: string; message: string }): string => {
  if (code === 'transport_error' || code === 'http_404') return 'No Ghost answers at this address. Check the spelling.'
  if (code === 'http_401' || code === 'http_403') return 'Ghost did not accept the key. Copy the Admin API key again.'
  return message
}

const submit = async () => {
  if (busy.value) return
  const address = ghostAddress(ghostUrl.value)
  const key = adminKey.value.trim()
  const found: Record<string, string> = {}
  if (!created.value && slug.value.length < MIN_SLUG_LENGTH) found.name = 'Enter a name with at least three letters or digits.'
  if (!address) found.ghost = 'Enter the address of your Ghost site.'
  if (!key.includes(':')) {
    found.key = key ? 'This is not the Admin API key. That one has a colon in the middle.' : 'Enter the Admin API key.'
  }
  errors.value = found
  if (Object.keys(found).length > 0 || !address || (!created.value && available.value === false)) return

  busy.value = true
  let connected = false
  try {
    const token = session.idToken
    if (!token) throw new Error('You are signed out. Please sign in again.')
    if (!created.value) {
      const wanted = { slug: slug.value, name: name.value.trim() }
      await createTenant(token, { slug: wanted.slug })
      created.value = wanted
      await session.bootstrap()
      session.setActiveTenant(wanted.slug)
    }
    const { slug: tenant } = created.value
    await updateIntegrationConfig(tenant, token, 'cms', {
      enabled: true, provider_type: 'ghost', metadata: { api_base_url: address },
    })
    await setIntegrationCredentials(tenant, token, 'cms', { api_base_url: address, admin_api_key: key })
    localStorage.setItem(`payglue:ghost:${tenant}`, JSON.stringify({ url: address }))
    const health = await runIntegrationHealthCheck(tenant, token, 'cms')
    connected = health.ok
    if (!connected) errors.value = { form: whatWentWrong(health) }
  } catch (error) {
    errors.value = { form: error instanceof Error ? error.message : 'Something went wrong. Please try again.' }
  } finally {
    busy.value = false
  }
  if (connected && created.value) emit('connected', created.value)
}
const id = useId()
</script>

<template>
  <form novalidate class="space-y-5" @submit.prevent="submit">
    <FormField label="Name" :input-id="`${id}-name`" :hint="nameHint" :error="nameError">
      <input :id="`${id}-name`" v-model="name" autocomplete="off" :disabled="!!created" class="pg-input" />
    </FormField>
    <FormField label="Ghost address" :input-id="`${id}-ghost`" :error="errors.ghost">
      <input :id="`${id}-ghost`" v-model="ghostUrl" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://www.your-blog.com" class="pg-input" />
    </FormField>
    <FormField label="Admin API key" :input-id="`${id}-key`" :error="errors.key" hint="Stored encrypted. It never leaves this installation, except to talk to your Ghost.">
      <input :id="`${id}-key`" v-model="adminKey" type="password" autocomplete="new-password" class="pg-input" />
    </FormField>
    <FormMessage v-if="errors.form" tone="bad">{{ errors.form }}</FormMessage>
    <slot />
  </form>
</template>
