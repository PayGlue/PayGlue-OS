// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
defineProps<{ tone: 'good' | 'bad' | 'plain' }>()
const TONES = {
  good: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200',
  bad: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300',
  plain: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300',
}
</script>

<template>
  <p :role="tone === 'bad' ? 'alert' : 'status'" class="rounded-xl border px-4 py-3 text-sm leading-relaxed" :class="TONES[tone]"><slot /></p>
</template>
