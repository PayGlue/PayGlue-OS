export const DELIVERY_LABELS = {
    delivered: 'Synced',
    skipped: 'Skipped',
    scheduled: 'Scheduled',
    in_flight: 'Processing',
    retrying: 'Retrying',
    rejected: 'Rejected',
    test: 'Test purchase',
    needs_you: 'Needs you',
};
export const DELIVERY_TONES = {
    delivered: 'good',
    skipped: 'neutral',
    scheduled: 'neutral',
    in_flight: 'neutral',
    retrying: 'warn',
    rejected: 'neutral',
    test: 'neutral',
    needs_you: 'bad',
};
/** Tag classes per tone, for the small pills in lists. */
export const TONE_TAG = {
    good: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    warn: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    bad: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};
export const TONE_DOT = {
    good: 'bg-emerald-500',
    warn: 'bg-amber-500',
    bad: 'bg-rose-500',
    neutral: 'bg-slate-300 dark:bg-slate-600',
};
export const PROVIDER_LABELS = {
    polar: 'Polar',
    lemonsqueezy: 'Lemon Squeezy',
    paypal: 'PayPal',
    gumroad: 'Gumroad',
    paddle: 'Paddle',
    kofi: 'Ko-fi',
    creem: 'Creem',
    patreon: 'Patreon',
    dodo: 'Dodo Payments',
    digistore24: 'Digistore24',
    stripe: 'Stripe',
};
export const providerLabel = (key) => PROVIDER_LABELS[key] ?? key;
const EMPTY = {
    delivered: 0,
    skipped: 0,
    scheduled: 0,
    in_flight: 0,
    retrying: 0,
    rejected: 0,
    test: 0,
    needs_you: 0,
};
/** The counts for one provider, zeros when it has no events. */
export const providerCounts = (summary, provider) => ({ ...EMPTY, ...(summary?.providers[provider] ?? {}) });
export const totalCounts = (summary) => ({
    ...EMPTY,
    ...(summary?.counts ?? {}),
});
/**
 * The line under the "needs you" count. One provider names what happened to
 * it; several are listed with their counts.
 *
 *   "Digistore24, 3 of 5 attempts, no retry scheduled"
 *   "Digistore24, 2 deliveries, no retry scheduled"
 *   "Polar 2, Gumroad 1"
 */
export const needsYouLine = (groups) => {
    const byProvider = new Map();
    for (const group of groups) {
        const known = byProvider.get(group.provider);
        if (known) {
            byProvider.set(group.provider, { ...known, count: known.count + group.count, attempts: null, max_attempts: null });
        }
        else {
            byProvider.set(group.provider, { ...group });
        }
    }
    const merged = [...byProvider.values()];
    if (merged.length === 0)
        return '';
    if (merged.length === 1) {
        const only = merged[0];
        const name = providerLabel(only.provider);
        if (only.count === 1 && only.attempts != null && only.max_attempts != null) {
            return `${name}, ${only.attempts} of ${only.max_attempts} attempts, no retry scheduled`;
        }
        return `${name}, ${only.count} deliveries, no retry scheduled`;
    }
    return merged
        .sort((a, b) => b.count - a.count)
        .map((group) => `${providerLabel(group.provider)} ${group.count}`)
        .join(', ');
};
export const deliveries = (n) => `${n} ${n === 1 ? 'delivery' : 'deliveries'}`;
/** The short status of one connected provider, as health lists show it. */
export const providerHealth = (counts) => {
    if (counts.needs_you > 0)
        return { tone: 'bad', note: counts.needs_you === 1 ? 'Needs you' : `${counts.needs_you} need you` };
    if (counts.retrying > 0)
        return { tone: 'warn', note: `${deliveries(counts.retrying)} retrying` };
    return { tone: 'good', note: 'Connected' };
};
/** The status pill at the top of the dashboard. */
export const overallHealth = (summary) => {
    const counts = totalCounts(summary);
    if (counts.needs_you > 0) {
        return { tone: 'bad', text: `${deliveries(counts.needs_you)} ${counts.needs_you === 1 ? 'needs' : 'need'} you` };
    }
    if (counts.retrying > 0)
        return { tone: 'warn', text: `${deliveries(counts.retrying)} retrying` };
    return { tone: 'good', text: 'Every purchase reached Ghost' };
};
