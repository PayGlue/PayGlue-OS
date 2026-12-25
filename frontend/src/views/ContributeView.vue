// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import AppShell from '../components/AppShell.vue'
import UiButton from '../components/ui/UiButton.vue'
import { ideasHref, repoHref } from '../lib/shellLinks'

const HELPS = [
  {
    title: 'A new payment provider',
    text: 'An adapter checks that a webhook is real and translates its events into purchase, renewal and cancellation. The Polar adapter is the one to copy. Tests and a short setup guide belong to it.',
  },
  {
    title: 'A bug fix',
    text: 'Small ones can go straight into a pull request. Best is a test that fails before your fix and passes after it.',
  },
  {
    title: 'Better documentation',
    text: 'You just went through the setup, so you know which sentence was missing. Write it down while you still remember.',
  },
  {
    title: 'A report from a real installation',
    text: 'What your provider really sends often differs from its documentation. An example with names and addresses removed helps to fix it for everybody.',
  },
]

const STEPS = [
  {
    title: 'Talk about it first',
    text: 'For anything bigger than a small fix, open an issue and describe what you want to change. That way nobody builds the same thing twice, and you know early whether it fits.',
  },
  {
    title: 'Make the change',
    text: 'Fork the repository and work on a branch. Keep to one topic, add a test when the behavior changes, and run the tests before you push.',
  },
  {
    title: 'Open a pull request',
    text: 'Say what changes for somebody who runs PayGlue OS and link the issue. The tests run by themselves, and we read every pull request.',
  },
]

const CARD = 'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900'
const HEADING = 'text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100'
const SUBHEADING = 'text-base font-semibold text-slate-900 dark:text-slate-100'
const TEXT = 'max-w-prose text-sm leading-relaxed text-slate-600 dark:text-slate-400'
const LINK = 'font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400'
</script>

<template>
  <AppShell>
    <div class="space-y-6">
      <section :class="CARD">
        <div class="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <div class="min-w-0 flex-1 basis-80">
            <h1 class="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">Help to build and shape PayGlue OS</h1>
            <p class="mt-2 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
              PayGlue OS is developed in the open on GitHub. You do not have to be a regular, one good fix is enough.
            </p>
          </div>
          <UiButton variant="primary" :href="repoHref" target="_blank" rel="noopener">Open the repository</UiButton>
        </div>
      </section>

      <section :class="CARD">
        <h2 :class="HEADING">What helps most</h2>
        <ul class="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-2">
          <li v-for="help in HELPS" :key="help.title">
            <h3 :class="SUBHEADING">{{ help.title }}</h3>
            <p class="mt-1.5" :class="TEXT">{{ help.text }}</p>
          </li>
        </ul>
        <p class="mt-8 border-t border-slate-200 pt-5 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
          Looking for something to work on? The
          <a :class="LINK" :href="ideasHref" target="_blank" rel="noopener">ideas board</a>
          shows what people ask for, the
          <a :class="LINK" :href="`${repoHref}/issues`" target="_blank" rel="noopener">open issues</a>
          show what is broken.
        </p>
      </section>

      <section :class="CARD">
        <h2 :class="HEADING">How it works</h2>
        <ol class="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-3">
          <li v-for="(step, i) in STEPS" :key="step.title">
            <span class="grid h-9 w-9 place-items-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" aria-hidden="true">{{ i + 1 }}</span>
            <h3 class="mt-3" :class="SUBHEADING">{{ step.title }}</h3>
            <p class="mt-1.5" :class="TEXT">{{ step.text }}</p>
          </li>
        </ol>
      </section>

      <section :class="CARD">
        <h2 :class="HEADING">Your code stays yours</h2>
        <div class="mt-3 grid gap-x-10 gap-y-4 text-sm leading-relaxed text-slate-600 md:grid-cols-2 dark:text-slate-400">
          <p>
            With your first pull request, a bot asks you to sign the contributor agreement by leaving a comment. You do that once.
            It allows us to use your contribution in every version of PayGlue, the hosted one included. You keep the copyright.
          </p>
          <p>
            In return, every version of PayGlue OS is published under the Business Source License and becomes Apache 2.0 four years
            after its release.
          </p>
        </div>
      </section>
    </div>
  </AppShell>
</template>
