// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md
import { ApiHttpError } from './api'

/** True if `error` is a 402 from the backend: the installation is at its limit. */
export const isPlanLimitError = (error: unknown): error is ApiHttpError =>
  error instanceof ApiHttpError && error.status === 402

/** The plan the backend named with a 402, if it named one. */
export const planKeyFromError = (error: unknown): string | null => {
  if (!(error instanceof ApiHttpError)) return null
  const plan = error.data?.plan
  return typeof plan === 'string' ? plan : null
}
