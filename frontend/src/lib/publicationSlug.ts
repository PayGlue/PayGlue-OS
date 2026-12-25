// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { computed, ref, watch, type Ref } from 'vue'
import { api } from './api'

/** The part of the address a publication gets from its name. */
export const slugOf = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')

export const MIN_SLUG_LENGTH = 3

/** Derives the slug while somebody types and asks whether it is still free. */
export const usePublicationSlug = (name: Ref<string>, idToken: () => string | null) => {
  const slug = computed(() => slugOf(name.value))
  const available = ref<boolean | null>(null)
  const checking = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  watch(slug, (wanted) => {
    clearTimeout(timer)
    available.value = null
    checking.value = wanted.length >= MIN_SLUG_LENGTH
    if (!checking.value) return
    timer = setTimeout(async () => {
      let answer: boolean | null = null
      try {
        const { data } = await api.get<{ available: boolean }>(
          `/api/v1/tenants/slug-check?slug=${encodeURIComponent(wanted)}`,
          { headers: { Authorization: `Bearer ${idToken()}` } },
        )
        answer = data.available
      } catch {
        // Unknown. Creating the publication gives the real answer.
      }
      // Somebody may have typed on while the answer was on its way.
      if (slug.value !== wanted) return
      available.value = answer
      checking.value = false
    }, 400)
  })

  return { slug, available, checking }
}
