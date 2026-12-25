// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import FormField from '../ui/FormField.vue'
import FormMessage from './FormMessage.vue'
import RadioChoice from './RadioChoice.vue'
import type { PlacePayload } from '../../types/api'

const props = defineProps<{ initial?: PlacePayload | null; errors?: Record<string, string> }>()
const emit = defineEmits<{ save: [place: PlacePayload] }>()

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/
const origin = window.location.origin
const openedLocally = LOCAL.test(window.location.hostname)

const mode = ref<PlacePayload['mode']>(props.initial?.mode ?? (openedLocally ? 'local' : 'server'))
// On a computer the address of a server is not known yet.
const suggestion = () => (mode.value === 'server' && openedLocally ? '' : origin)
const address = ref(props.initial?.address || suggestion())
const own = ref('')

watch(mode, () => {
  if ([origin, ''].includes(address.value)) address.value = suggestion()
})
watch(address, () => { own.value = '' })

const parsed = computed(() => {
  try {
    const url = new URL(address.value.trim())
    return /^https?:$/.test(url.protocol) && url.hostname ? url : null
  } catch {
    return null
  }
})
const hint = computed(() => {
  if (!parsed.value) return 'With https:// in front and nothing after the domain.'
  if (parsed.value.origin === origin) return 'You are opening PayGlue OS at this address right now, so it works.'
  return 'Make sure this address leads to this installation. Otherwise the links in emails do not work.'
})
const needsHttps = computed(() => mode.value === 'server' && parsed.value?.protocol === 'http:')

const submit = () => {
  if (!parsed.value) {
    own.value = 'Enter the whole address, for example https://pay.your-domain.com.'
    return
  }
  emit('save', { mode: mode.value, address: address.value.trim() })
}
const id = useId()
</script>

<template>
  <form novalidate class="space-y-5" @submit.prevent="submit">
    <RadioChoice
      v-model="mode"
      legend="Where PayGlue OS runs"
      hide-legend
      :options="[
        { value: 'local', label: 'On this computer, to try it out', text: 'Payment providers can only reach it through a tunnel, for example Cloudflare Tunnel.' },
        { value: 'server', label: 'On a server, for real readers', text: 'Needs a domain with HTTPS. Your payment providers send their webhooks there.' },
      ]"
    />
    <FormField label="Address of this dashboard" :input-id="id" :hint="hint" :error="own || errors?.address">
      <input :id="id" v-model="address" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://pay.your-domain.com" class="pg-input" />
    </FormField>
    <FormMessage v-if="needsHttps" tone="plain">Payment providers need an address with https. Set up a certificate before you connect one.</FormMessage>
    <FormMessage v-if="errors?.form || errors?.mode" tone="bad">{{ errors.form || errors.mode }}</FormMessage>
    <slot />
  </form>
</template>
