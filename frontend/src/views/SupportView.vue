// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import AppShell from '../components/AppShell.vue'
import { supportEmail } from '../lib/publicUrls'

const contactEmail = supportEmail()

const LINKS = [
  {
    title: 'Documentation',
    text: 'Setup guides for every payment provider, the Ghost connection, paywalls and buy buttons.',
    label: 'Open the docs',
    href: 'https://docs.payglue.io',
  },
  {
    title: 'Something is broken',
    text: 'Look through the known issues or report a new one. Leave out keys and the addresses of your readers.',
    label: 'Issues on GitHub',
    href: 'https://github.com/PayGlue/PayGlue-OS/issues',
  },
  {
    title: 'Releases',
    text: 'What changed in each version, and how to update.',
    label: 'Release history',
    href: 'https://github.com/PayGlue/PayGlue-OS/releases',
  },
]
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 class="text-xl font-semibold text-slate-900 dark:text-slate-100">Support</h1>
        <p v-if="contactEmail" class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Questions about this installation go to
          <a class="text-indigo-600 hover:underline dark:text-indigo-400" :href="`mailto:${contactEmail}`">{{ contactEmail }}</a>.
        </p>

        <ul class="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
          <li v-for="link in LINKS" :key="link.href" class="flex flex-wrap items-center gap-x-6 gap-y-2 py-4">
            <div class="min-w-0 flex-1 basis-72">
              <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">{{ link.title }}</h2>
              <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ link.text }}</p>
            </div>
            <a
              :href="link.href"
              target="_blank"
              rel="noopener"
              class="text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {{ link.label }}
            </a>
          </li>
        </ul>
      </section>
    </div>
  </AppShell>
</template>
