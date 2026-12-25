// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed } from 'vue'
import { CONNECTION_PROVIDERS } from '../lib/connectionProviders'
import { PRODUCT } from '../lib/product'
import type { ProviderWarning } from '../types/api'

// The delivery health summary carries these: settings on the provider's side
// that will break before long. Polar does not move an existing webhook
// endpoint to a newer API version, so the tenant has to switch it themselves.
const props = defineProps<{ warnings?: ProviderWarning[] | null }>()

const polarVersion = computed(() =>
  props.warnings?.find((w) => w.code === 'polar_webhook_api_version_retiring') ?? null,
)

const retiresOn = computed(() => {
  if (!polarVersion.value) return ''
  return new Date(`${polarVersion.value.retires_on}T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
})

const retired = computed(() =>
  polarVersion.value ? new Date(`${polarVersion.value.retires_on}T00:00:00`).getTime() <= Date.now() : false,
)

const guideUrl = CONNECTION_PROVIDERS.polar.docsUrl
</script>

<template>
  <div
    v-if="polarVersion"
    class="mb-4 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between"
    data-testid="polar-api-version-banner"
  >
    <p>
      <span class="font-semibold">Your Polar webhook still uses API version {{ polarVersion.api_version }}.</span>
      <template v-if="retired"> Polar retired it on {{ retiresOn }}.</template>
      <template v-else> Polar retires it on {{ retiresOn }}.</template>
      In Polar, open Settings, then Webhooks, open the endpoint that points to {{ PRODUCT }} and set the API version to {{ polarVersion.switch_to }}. The URL and the secret stay the same.
    </p>
    <a
      :href="guideUrl"
      target="_blank"
      rel="noopener"
      class="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 sm:self-auto"
    >
      Show me how →
    </a>
  </div>
</template>
