// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md
export const TIER_EXAMPLES = [
    { name: 'Free', description: 'For every reader', price: '0', features: ['Weekly newsletter', 'All public posts'] },
    { name: 'Supporter', description: 'For regular readers', price: '5', features: ['Every post and the full archive', 'Members-only newsletter'] },
    { name: 'Patron', description: 'For your biggest fans', price: '12', features: ['Everything in Supporter', 'Early access to new posts'] },
];
export function tierExample(index) {
    return TIER_EXAMPLES[Math.min(index, TIER_EXAMPLES.length - 1)];
}
/** Fill the empty fields of one preview tier with the example for its position. */
export function withExample(tier, index) {
    const ex = tierExample(index);
    const yearly = ex.price === '0' ? '0' : String(Number(ex.price) * 10);
    return {
        ...tier,
        name: tier.name || ex.name,
        description: tier.description || ex.description,
        price_monthly: tier.price_monthly || ex.price,
        price_yearly: tier.price_yearly || yearly,
        features: tier.features.some(f => f.text.trim())
            ? tier.features
            : ex.features.map(text => ({ text, icon: 'check' })),
    };
}
/** Positions (1-based) of tiers that still have no name, for the save check. */
export function unnamedTiers(tiers) {
    return tiers.flatMap((t, i) => (t.name.trim() ? [] : [i + 1]));
}
