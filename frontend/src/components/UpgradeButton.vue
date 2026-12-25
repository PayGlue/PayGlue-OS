// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed } from 'vue'
import { useInstallationStore } from '../stores/installation'
import { useSessionStore } from '../stores/session'

// The way to the editions, at the bottom of the navigation and in the release
// history. Only for whoever can buy, only where there is something to buy, and gone as
// soon as a licence is active.
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const installation = useInstallationStore()
const session = useSessionStore()

const state = computed(() => installation.state)
const visible = computed(
  () =>
    !!session.activeTenantSlug &&
    !!state.value?.can_manage &&
    !state.value.local &&
    !state.value.licence?.active,
)
const label = computed(() => (state.value?.licence ? 'Renew licence' : 'Upgrade'))
const usage = computed(() => {
  const publications = state.value?.publications
  if (!publications) return ''
  return publications.used > publications.free
    ? `${publications.used} publications, ${publications.free} free`
    : `${publications.used} of ${publications.free} free ${publications.free === 1 ? 'publication' : 'publications'}`
})
</script>

<template>
  <RouterLink
    v-if="visible"
    :to="`/t/${session.activeTenantSlug}/editions`"
    class="flex items-center gap-2.5 rounded-lg bg-indigo-600 text-white transition-colors hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
    :class="compact ? 'px-3.5 py-2' : 'px-3 py-2.5'"
  >
    <svg class="h-4 w-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
      <path stroke-linecap="round" stroke-linejoin="round" d="M12 19V5m0 0-6 6m6-6 6 6" />
    </svg>
    <span class="min-w-0">
      <span class="block text-[13px] font-semibold leading-tight">{{ label }}</span>
      <span v-if="!compact" class="mt-0.5 block text-[11px] leading-tight text-indigo-100">{{ usage }}</span>
    </span>
  </RouterLink>
</template>
