// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
// Refers to itself for code and links inside bold text.
import type { Inline } from '../lib/markdown'

defineProps<{ parts: Inline[] }>()
</script>

<template>
  <template v-for="(part, i) in parts" :key="i">
    <strong v-if="part.type === 'bold'" class="font-semibold text-slate-900 dark:text-slate-100"><InlineText :parts="part.content" /></strong>
    <code v-else-if="part.type === 'code'" class="break-words rounded bg-slate-100 px-1 py-0.5 text-[0.85em] dark:bg-slate-800">{{ part.text }}</code>
    <a
      v-else-if="part.type === 'link'"
      :href="part.href"
      target="_blank"
      rel="noopener noreferrer"
      class="break-words font-medium text-indigo-600 underline underline-offset-2 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
    >{{ part.text }}</a>
    <template v-else>{{ part.text }}</template>
  </template>
</template>
