// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed } from 'vue'
import AppShell from '../components/AppShell.vue'
import UiButton from '../components/ui/UiButton.vue'
import { supportEmail } from '../lib/publicUrls'
import { docsHref, helpHref, ideasHref, repoHref, teamEmail } from '../lib/shellLinks'
import { useInstallationStore } from '../stores/installation'

const contactEmail = supportEmail()
const installation = useInstallationStore()

// The form asks for the setup. The version is the one thing known here, and the
// only thing about this installation that goes into the link.
const bugHref = computed(() => {
  const version = installation.state?.version
  const setup = version ? `&environment=${encodeURIComponent(`PayGlue-OS: v${version}\nGhost: \nDeployment: `)}` : ''
  return `${repoHref}/issues/new?template=bug_report.yml${setup}`
})

const ways = computed(() => [
  {
    title: 'You are stuck with the setup',
    text: 'Write to us in the support area. Only you and our team see the conversation. You need a free account there.',
    label: 'Ask for help',
    href: helpHref,
  },
  {
    title: 'A payment provider or a feature is missing',
    text: 'Look on the ideas board whether somebody asked for it already, and vote for it. If not, add it. For a provider, a link to its webhook documentation helps most.',
    label: 'Open the ideas board',
    href: ideasHref,
  },
  {
    title: 'Something is broken',
    text: 'A purchase did not arrive, access is wrong, or a page does not do what it says. Report it on GitHub: what you expected, what happened and how to repeat it.',
    label: 'Report a bug',
    href: bugHref.value,
  },
])

const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900'
const HEADING = 'text-lg font-semibold text-slate-900 dark:text-slate-100'
const TEXT = 'mt-1 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400'
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <section :class="CARD">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="min-w-0 flex-1 basis-72">
            <h1 :class="HEADING">Find an answer</h1>
            <p :class="TEXT">
              The documentation covers running PayGlue OS yourself: setup, settings, editions and updates, plus a guide for every payment provider.
              <template v-if="contactEmail">
                Questions about this installation go to
                <a class="font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400" :href="`mailto:${contactEmail}`">{{ contactEmail }}</a>.
              </template>
            </p>
          </div>
          <UiButton :href="docsHref" target="_blank" rel="noopener">Open the docs</UiButton>
        </div>
      </section>

      <section :class="CARD">
        <h2 :class="HEADING">Get in touch</h2>
        <p :class="TEXT">Three places, so your message reaches the right people.</p>
        <ul class="mt-4 divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          <li v-for="way in ways" :key="way.title" class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
            <div class="min-w-0 flex-1 basis-72">
              <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">{{ way.title }}</h3>
              <p :class="TEXT">{{ way.text }}</p>
            </div>
            <UiButton :href="way.href" target="_blank" rel="noopener">{{ way.label }}</UiButton>
          </li>
        </ul>
        <p class="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
          <strong class="font-semibold text-slate-900 dark:text-slate-100">The ideas board and GitHub are public.</strong>
          Leave out API keys, webhook secrets, and the names and email addresses of your readers.
          <a :href="`${repoHref}/issues`" target="_blank" rel="noopener" class="font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400">See which bugs are already reported</a>
        </p>
      </section>

      <section class="rounded-2xl border border-rose-200 bg-rose-50 p-5 shadow-sm sm:p-6 dark:border-rose-500/30 dark:bg-rose-500/10">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="min-w-0 flex-1 basis-72">
            <h2 class="text-lg font-semibold text-rose-900 dark:text-rose-100">Found a security problem?</h2>
            <p class="mt-1 max-w-2xl text-sm leading-relaxed text-rose-900/80 dark:text-rose-100/80">
              Please do not open a public issue, so nobody can use it before there is a fix. A private report on GitHub is only
              visible to you and us. Describe the problem, how to reproduce it and what somebody could do with it. Without a GitHub
              account, write to
              <a :href="`mailto:${teamEmail}`" class="font-medium underline underline-offset-2">{{ teamEmail }}</a>.
              We aim to answer within 24 hours.
            </p>
            <p class="mt-3 max-w-2xl text-sm leading-relaxed text-rose-900/80 dark:text-rose-100/80">
              As soon as a fix is out, we publish what the problem was, which version fixes it and who found it.
              <a :href="`${repoHref}/security/advisories`" target="_blank" rel="noopener" class="font-medium underline underline-offset-2">See the published security advisories</a>
            </p>
          </div>
          <UiButton variant="danger" :href="`${repoHref}/security/advisories/new`" target="_blank" rel="noopener">Report it privately</UiButton>
        </div>
      </section>
    </div>
  </AppShell>
</template>
