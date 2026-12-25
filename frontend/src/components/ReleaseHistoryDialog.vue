// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import InlineText from './InlineText.vue'
import UpgradeButton from './UpgradeButton.vue'
import UiButton from './ui/UiButton.vue'
import { parseMarkdown, type Block, type Inline } from '../lib/markdown'
import { formatDay } from '../lib/editions'
import { releasesHref } from '../lib/shellLinks'
import { useInstallationStore } from '../stores/installation'
import { useSessionStore } from '../stores/session'
import type { Release } from '../types/api'

const SHIELD = 'M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3zm-3 9l2 2 4-4'

const open = defineModel<boolean>('open', { required: true })

const installation = useInstallationStore()
const session = useSessionStore()

const dialog = ref<HTMLDialogElement | null>(null)
const selected = ref<string | null>(null)
const busy = ref(false)
const message = ref('')

const running = computed(() => (installation.state ? `v${installation.state.version}` : ''))
const available = computed(() => installation.state?.updates.available?.version ?? null)

// "v2.0.10" is newer than "v2.0.9".
const isNewer = (version: string) => version.localeCompare(running.value, 'en', { numeric: true }) > 0

const entries = computed<Release[]>(() => {
  const known = installation.releases
  if (!running.value || known.some((release) => release.version === running.value)) return known
  const own: Release = {
    version: running.value,
    title: `PayGlue-OS ${running.value}`,
    notes: known.length ? 'The notes of this version are not on GitHub yet.' : '',
    url: '',
    published_at: null,
    major: false,
    security: false,
  }
  // Below everything newer than what runs here.
  const at = known.filter((release) => isNewer(release.version)).length
  return [...known.slice(0, at), own, ...known.slice(at)]
})
const current = computed(
  () => entries.value.find((entry) => entry.version === selected.value) ?? entries.value[0] ?? null,
)
// Every section remembers whether it is about security, for the colour of its bullets.
const sections = computed(() => {
  const found: { security: boolean; blocks: Block[] }[] = [{ security: false, blocks: [] }]
  for (const block of parseMarkdown(current.value?.notes ?? '')) {
    if (block.type === 'heading') {
      found.push({ security: /^security/i.test(plainText(block.content)), blocks: [] })
    }
    found[found.length - 1].blocks.push(block)
  }
  return found.filter((section) => section.blocks.length)
})
const plainText = (parts: Inline[]): string =>
  parts.map((part) => (part.type === 'bold' ? plainText(part.content) : part.text)).join('')

const explanation = computed(() =>
  installation.state?.updates.enabled === false
    ? 'Automatic check is off. Use the button, or look at the releases on GitHub.'
    : 'Checks at most once a day, when you open the dashboard.',
)

watch(open, async (isOpen) => {
  await nextTick()
  if (!isOpen) {
    dialog.value?.close?.()
    return
  }
  dialog.value?.showModal?.()
  message.value = ''
  selected.value = available.value ?? running.value
  if (session.idToken && !installation.releases.length) {
    await installation.loadReleases(session.idToken).catch(() => {})
    selected.value = available.value ?? running.value
  }
})

async function check() {
  if (!session.idToken || busy.value) return
  busy.value = true
  const worked = await installation.checkNow(session.idToken).catch(() => false)
  busy.value = false
  if (!worked) {
    message.value = 'GitHub cannot be reached right now.'
  } else if (available.value) {
    message.value = `${available.value} is available${installation.state?.updates.available?.security ? ' and fixes a security problem' : ''}.`
    selected.value = available.value
  } else {
    message.value = 'You are running the newest version.'
  }
}

async function toggleAutomatic(event: Event) {
  const box = event.target as HTMLInputElement
  message.value = ''
  try {
    await installation.setAutomaticCheck(session.idToken!, box.checked)
  } catch (error) {
    box.checked = !box.checked
    message.value = error instanceof Error ? error.message : 'That could not be saved.'
  }
}

function onBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) open.value = false
}
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="release-history-title"
    class="m-auto h-[min(46rem,calc(100dvh-2rem))] w-[min(62rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-700 shadow-2xl backdrop:bg-slate-950/60 dark:[color-scheme:dark] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
    @close="open = false"
    @click="onBackdrop"
  >
    <div v-if="open" class="flex h-full flex-col">
      <header class="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <h2 id="release-history-title" class="text-base font-semibold text-slate-900 dark:text-slate-100">Release history</h2>
        <button
          type="button"
          class="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          aria-label="Close release history"
          @click="open = false"
        >
          <svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>

      <div class="flex min-h-0 flex-1 flex-col sm:flex-row">
        <ul class="max-h-44 shrink-0 space-y-0.5 overflow-y-auto border-b border-slate-200 p-2 sm:max-h-none sm:w-60 sm:border-b-0 sm:border-r dark:border-slate-800">
          <li v-for="entry in entries" :key="entry.version">
            <button
              type="button"
              class="w-full rounded-lg px-3 py-2 text-left transition-colors"
              :class="entry.version === current?.version ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'"
              :aria-pressed="entry.version === current?.version"
              @click="selected = entry.version"
            >
              <span class="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {{ entry.version }}
                <span v-if="entry.version === running" class="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Running</span>
                <span v-else-if="isNewer(entry.version)" class="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">New</span>
              </span>
              <span v-if="entry.security" class="mt-0.5 flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <svg class="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" :d="SHIELD" /></svg>
                Security fix
              </span>
              <span v-else-if="entry.major" class="mt-0.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Major version</span>
              <span v-if="entry.published_at" class="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{{ formatDay(entry.published_at) }}</span>
            </button>
          </li>
          <li class="px-3 pb-1 pt-2">
            <a :href="releasesHref" target="_blank" rel="noopener noreferrer" class="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">All releases on GitHub</a>
          </li>
        </ul>

        <article
          v-if="current"
          :key="current.version"
          tabindex="0"
          :aria-label="current.title"
          class="min-h-0 min-w-0 flex-1 overflow-y-auto px-5 py-5 text-sm leading-relaxed text-slate-600 focus:outline-none sm:px-7 sm:py-6 dark:text-slate-400"
        >
          <p v-if="current.published_at" class="mb-3 text-xs text-slate-500">{{ formatDay(current.published_at) }}</p>
          <div class="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold empty:hidden">
            <span v-if="current.version === running" class="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-400">Running</span>
            <span v-else-if="isNewer(current.version)" class="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-indigo-700 dark:text-indigo-300">New</span>
            <span v-if="current.security" class="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-rose-700 dark:text-rose-400">Security fix</span>
            <span v-if="current.major" class="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">Major version</span>
          </div>
          <h3 class="text-lg font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere] dark:text-white">{{ current.title }}</h3>

          <p v-if="current.security && isNewer(current.version)" class="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            <svg class="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" :d="SHIELD" /></svg>
            <span>This security fix is not installed here yet. Please update soon.</span>
          </p>
          <p v-else-if="isNewer(current.version)" class="mt-2">Your installation keeps running as it is until you update it yourself.</p>

          <section v-for="(section, s) in sections" :key="s" class="space-y-3 [overflow-wrap:anywhere]" :class="s ? 'mt-7' : 'mt-3'">
            <template v-for="(block, i) in section.blocks" :key="i">
              <h4 v-if="block.type === 'heading'" class="text-base font-semibold text-slate-900 dark:text-slate-100"><InlineText :parts="block.content" /></h4>
              <p v-else-if="block.type === 'paragraph'"><InlineText :parts="block.content" /></p>
              <pre v-else-if="block.type === 'code'" class="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-800 [overflow-wrap:normal] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"><code>{{ block.text }}</code></pre>
              <component :is="block.ordered ? 'ol' : 'ul'" v-else class="space-y-3">
                <li v-for="(item, n) in block.items" :key="n" class="flex items-start gap-3">
                  <span v-if="block.ordered" class="shrink-0 font-semibold text-slate-900 dark:text-slate-200">{{ n + 1 }}.</span>
                  <span v-else class="mt-[0.5em] h-1.5 w-1.5 shrink-0 rounded-full" :class="section.security ? 'bg-rose-500' : 'bg-emerald-500'" aria-hidden="true"></span>
                  <div class="min-w-0">
                    <InlineText :parts="item.content" />
                    <ul v-if="item.children.length" class="mt-2 space-y-2">
                      <li v-for="(child, c) in item.children" :key="c" class="flex items-start gap-3">
                        <span class="mt-[0.55em] h-1 w-1 shrink-0 rounded-full bg-slate-400 dark:bg-slate-600" aria-hidden="true"></span>
                        <span class="min-w-0"><InlineText :parts="child" /></span>
                      </li>
                    </ul>
                  </div>
                </li>
              </component>
            </template>
          </section>

          <p class="mt-7 border-t border-slate-200 pt-4 dark:border-slate-800">
            <a :href="current.url || releasesHref" target="_blank" rel="noopener noreferrer" class="font-medium text-indigo-600 underline underline-offset-2 hover:text-indigo-500 dark:text-indigo-400">{{ current.url ? 'This release on GitHub' : 'Releases on GitHub' }}</a>
          </p>
        </article>
      </div>

      <footer class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <div class="min-w-0 text-xs text-slate-500 dark:text-slate-400">
          <label v-if="installation.state?.can_manage" class="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            <input type="checkbox" class="h-4 w-4 accent-indigo-600" :checked="installation.state.updates.enabled" @change="toggleAutomatic" />
            Check automatically
          </label>
          <p class="mt-0.5" role="status">{{ message || explanation }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UiButton :disabled="busy" @click="check">{{ busy ? 'Checking…' : 'Check for updates' }}</UiButton>
          <UpgradeButton compact @click="open = false" />
        </div>
      </footer>
    </div>
  </dialog>
</template>
