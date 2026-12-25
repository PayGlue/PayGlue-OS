// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

import type { PlanKey } from '../types/api'

/** What the editions cost, excluding VAT. The checkout has the final word. */
export const EDITIONS: Record<PlanKey, { name: string; covers: string; monthly: string; yearly: string }> = {
  growth: { name: 'Growth', covers: 'Up to 20 publications', monthly: '19 €', yearly: '190 €' },
  agency: { name: 'Agency', covers: 'Unlimited publications', monthly: '39 €', yearly: '390 €' },
}

export const formatDay = (value: string | null): string =>
  value
    ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : ''
