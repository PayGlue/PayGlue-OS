// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { checkForUpdates, getInstallation, getReleases, setUpdateCheck } from '../lib/api'
import type { InstallationState, Release, ReleasesResponse } from '../types/api'

/**
 * Version, licence and releases of this installation.
 *
 * Shared by the shell, the editions and the form for a new publication. Loading
 * stays silent when it fails: a dashboard has no business showing an error
 * because a version number is missing.
 */
export const useInstallationStore = defineStore('installation', () => {
  const state = ref<InstallationState | null>(null)
  const releases = ref<Release[]>([])

  /** No room for one more publication. False while that is not known. */
  const isFull = computed(() => {
    const publications = state.value?.publications
    return !!publications && publications.limit !== null && publications.used >= publications.limit
  })

  const load = async (idToken: string, adding = false) => {
    try {
      state.value = await getInstallation(idToken, adding)
    } catch {
      // See above.
    }
  }

  const take = (answer: ReleasesResponse) => {
    releases.value = answer.releases
    state.value = answer.installation
  }

  const loadReleases = async (idToken: string) => take(await getReleases(idToken))

  /** The automatic check, at most once a day and only while it is on. */
  const checkIfDue = async (idToken: string) => {
    if (!state.value?.updates.due) return
    try {
      await loadReleases(idToken)
    } catch {
      // See above.
    }
  }

  /** Whether the releases could be read. */
  const checkNow = async (idToken: string): Promise<boolean> => {
    const answer = await checkForUpdates(idToken)
    take(answer)
    return answer.worked === true
  }

  const setAutomaticCheck = async (idToken: string, enabled: boolean) => {
    state.value = await setUpdateCheck(idToken, enabled)
  }

  return { state, releases, isFull, load, loadReleases, checkIfDue, checkNow, setAutomaticCheck }
})
