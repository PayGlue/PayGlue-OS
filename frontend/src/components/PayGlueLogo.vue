// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">

// `theme` decides the colour of the "Glue" half of the wordmark. "Pay" is the
// brand indigo on every ground and never changes.
//
//   light  the default, for the marketing and auth pages, which stay light
//          whatever the dark mode toggle says
//   dark   for a permanently dark surface, such as the footer or the sidebar
//   auto   follows the toggle, for screens that carry `dark:` utilities
//
// The default is deliberately not "auto": a page without `dark:` utilities
// keeps its white background when the toggle is on, and an auto wordmark would
// turn white on white and leave the logo reading "Pay".
withDefaults(
  defineProps<{ size?: 'sm' | 'md' | 'lg'; theme?: 'light' | 'dark' | 'auto' }>(),
  { size: 'md', theme: 'light' },
)

const GLUE_CLASS = {
  light: 'text-slate-900',
  dark: 'text-white',
  auto: 'text-slate-900 dark:text-white',
} as const

// "Pay" lightens on a dark ground too: indigo-600 is tuned for contrast on
// white and reads muddy on slate-900.
const PAY_CLASS = {
  light: 'text-indigo-600',
  dark: 'text-indigo-400',
  auto: 'text-indigo-600 dark:text-indigo-400',
} as const

const OS_CLASS = {
  light: 'text-slate-500',
  dark: 'text-slate-400',
  auto: 'text-slate-500 dark:text-slate-400',
} as const
</script>

<template>
  <!-- At md the mark is as tall as the name and the line below it together. -->
  <span class="inline-flex items-center gap-2.5">
    <span class="relative flex-shrink-0" :class="size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-10 w-10' : 'h-9 w-9'">
      <!-- The light tile is the mark of PayGlue OS, on every ground. The name is
           next to it, so the picture itself says nothing. -->
      <img src="/favicon.svg" alt="" class="h-full w-full rounded-[22%] ring-1 ring-slate-900/10" />
    </span>
    <span class="flex flex-col">
      <span class="font-extrabold tracking-tight" :class="size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-2xl' : 'text-base leading-5'">
        <span :class="PAY_CLASS[theme]">Pay</span><span :class="GLUE_CLASS[theme]">Glue</span><span class="ml-1 font-semibold" :class="OS_CLASS[theme]">OS</span>
      </span>
      <slot name="below" />
    </span>
  </span>
</template>
