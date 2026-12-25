// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed } from 'vue'
import AppShell from '../components/AppShell.vue'
import UiButton from '../components/ui/UiButton.vue'
import { supportEmail } from '../lib/publicUrls'
import { repoHref } from '../lib/shellLinks'
import { useInstallationStore } from '../stores/installation'

const contactEmail = supportEmail()
const installation = useInstallationStore()

// The forms ask for the setup. The version is the one thing known here, and the
// only thing about this installation that goes into the link.
const issueLink = (template: string) => {
  const version = installation.state?.version
  const setup = version ? `&environment=${encodeURIComponent(`PayGlue-OS: v${version}\nGhost: \nDeployment: `)}` : ''
  return `${repoHref}/issues/new?template=${template}${setup}`
}

const reports = computed(() => [
  {
    title: 'Something is broken',
    text: 'A purchase did not arrive, access is wrong, or a page does not do what it says. Write what you expected, what happened and how to repeat it.',
    label: 'Report a bug',
    href: issueLink('bug_report.yml'),
  },
  {
    title: 'You are stuck with the setup',
    text: 'If the guides do not answer it, ask. A missing answer is a gap in the documentation that we want to close.',
    label: 'Ask a question',
    href: issueLink('question.yml'),
  },
  {
    title: 'A payment provider is missing',
    text: 'Tell us which one and link its webhook documentation. That is most of what is needed to build it.',
    label: 'Request a provider',
    href: `${repoHref}/issues/new?template=provider_request.yml`,
  },
])

const STEPS = [
  {
    title: 'Talk about it first',
    text: 'For anything bigger than a small fix, open an issue and describe what you want to change. That way nobody builds the same thing twice.',
  },
  {
    title: 'Make the change',
    text: 'Fork the repository, work on a branch and run the tests. Keep to one topic, and add a test when the behavior changes.',
  },
  {
    title: 'Open a pull request',
    text: 'With your first one, a bot asks you to sign the contributor agreement by leaving a comment. You do that once, and the copyright stays yours.',
  },
]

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
              The documentation covers the setup of every payment provider, the Ghost connection, paywalls and buy buttons.
              <template v-if="contactEmail">
                Questions about this installation go to
                <a class="font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400" :href="`mailto:${contactEmail}`">{{ contactEmail }}</a>.
              </template>
            </p>
          </div>
          <UiButton href="https://docs.payglue.io" target="_blank" rel="noopener">Open the docs</UiButton>
        </div>
      </section>

      <section :class="CARD">
        <h2 :class="HEADING">Report an issue</h2>
        <p :class="TEXT">
          PayGlue OS is developed in the open on GitHub. An issue there reaches the people who work on it, and others with the
          same problem find the answer. You need a free GitHub account.
        </p>
        <ul class="mt-4 divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          <li v-for="report in reports" :key="report.title" class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
            <div class="min-w-0 flex-1 basis-72">
              <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">{{ report.title }}</h3>
              <p :class="TEXT">{{ report.text }}</p>
            </div>
            <UiButton :href="report.href" target="_blank" rel="noopener">{{ report.label }}</UiButton>
          </li>
        </ul>
        <p class="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
          <strong class="font-semibold text-slate-900 dark:text-slate-100">Issues are public.</strong>
          Leave out API keys, webhook secrets, and the names and email addresses of your readers.
          <a :href="`${repoHref}/issues`" target="_blank" rel="noopener" class="font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400">See what is already reported</a>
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
              <a href="mailto:team@payglue.io" class="font-medium underline underline-offset-2">team@payglue.io</a>.
              We aim to answer within 24 hours.
            </p>
          </div>
          <UiButton variant="danger" :href="`${repoHref}/security/advisories/new`" target="_blank" rel="noopener">Report it privately</UiButton>
        </div>
      </section>

      <section :class="CARD">
        <h2 :class="HEADING">Contribute</h2>
        <p :class="TEXT">
          Bug fixes, new payment providers, better documentation and tests are all welcome. You do not have to be a regular, one
          good fix is enough.
        </p>
        <ol class="mt-5 grid gap-5 md:grid-cols-3">
          <li v-for="(step, i) in STEPS" :key="step.title">
            <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">{{ i + 1 }}. {{ step.title }}</h3>
            <p :class="TEXT">{{ step.text }}</p>
          </li>
        </ol>
        <div class="mt-5">
          <UiButton :href="repoHref" target="_blank" rel="noopener">Open the repository</UiButton>
        </div>
      </section>
    </div>
  </AppShell>
</template>
