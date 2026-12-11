// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md
import { shallowRef } from 'vue'

/**
 * Something a build can open from the name block of the account menu.
 *
 * Empty unless an extension around the app shell registers it, and the menu
 * keeps its plain name block while it is empty.
 */
export const accountCardOpener = shallowRef<(() => void) | null>(null)
