// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts" generic="T extends string">
// One of a few options. With a text each they stack, without they sit in a row.
import { useId } from 'vue'

defineProps<{
  legend: string
  /** Read out only, where the heading above says the same. */
  hideLegend?: boolean
  options: { value: T; label: string; text?: string }[]
}>()
const chosen = defineModel<T>({ required: true })
const name = useId()
</script>

<template>
  <fieldset class="min-w-0 dark:[color-scheme:dark]">
    <legend
      :class="hideLegend ? 'sr-only' : 'mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400'"
    >{{ legend }}</legend>
    <div :class="options.some((o) => o.text) ? 'grid gap-3' : 'flex flex-wrap gap-2'">
      <label
        v-for="option in options"
        :key="option.value"
        class="flex cursor-pointer gap-2.5 rounded-xl border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500"
        :class="[
          option.text ? 'items-start p-4' : 'items-center px-3.5 py-2',
          chosen === option.value
            ? 'border-indigo-500 bg-indigo-50/60 dark:border-indigo-400 dark:bg-indigo-500/10'
            : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600',
        ]"
      >
        <input v-model="chosen" type="radio" :name="name" :value="option.value" class="h-4 w-4 shrink-0 accent-indigo-600" :class="option.text ? 'mt-0.5' : ''" />
        <span class="min-w-0">
          <span class="block text-sm font-semibold text-slate-900 dark:text-slate-100">{{ option.label }}</span>
          <span v-if="option.text" class="mt-0.5 block text-sm text-slate-500 dark:text-slate-400">{{ option.text }}</span>
        </span>
      </label>
    </div>
  </fieldset>
</template>
