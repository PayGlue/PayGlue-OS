/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, onMounted, ref, watch } from 'vue';
import AppShell from '../components/AppShell.vue';
import { PageHeader, UiCard, UiButton, StatusPill, EmptyState, ProviderLogo } from '../components/ui';
import { PROVIDER_BRAND } from '../lib/providers';
import { listMappings, testMapping } from '../lib/api';
import { useSessionStore } from '../stores/session';
const hasLogo = (key) => key in PROVIDER_BRAND;
const session = useSessionStore();
const mappings = ref([]);
const loading = ref(false);
const error = ref(null);
// PG-193: send a synthetic event through the real pipeline to verify a
// connection end to end without a real purchase.
const testTarget = ref(null);
const testEmail = ref('');
const testRunning = ref(false);
const testResult = ref(null);
const testError = ref(null);
const openTest = (m) => {
    testTarget.value = m;
    testEmail.value = session.user?.email ?? '';
    testResult.value = null;
    testError.value = null;
};
const closeTest = () => {
    testTarget.value = null;
    testRunning.value = false;
};
const runTest = async () => {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token || !testTarget.value)
        return;
    testRunning.value = true;
    testResult.value = null;
    testError.value = null;
    try {
        testResult.value = await testMapping(slug, token, testTarget.value.id, testEmail.value.trim());
    }
    catch (e) {
        testError.value = e instanceof Error ? e.message : 'Test failed to run.';
    }
    finally {
        testRunning.value = false;
    }
};
const load = async () => {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    loading.value = true;
    error.value = null;
    try {
        mappings.value = await listMappings(slug, token);
    }
    catch {
        error.value = 'Could not load mappings.';
    }
    finally {
        loading.value = false;
    }
};
onMounted(load);
watch(() => session.activeTenantSlug, load);
const eventLabel = (e) => e === 'order.paid' ? 'One-time' : e === 'subscription.active' ? 'Subscription' : e;
const rows = computed(() => {
    const byProduct = new Map();
    for (const m of mappings.value) {
        const key = `${m.payment_provider}::${m.external_product_id}`;
        const row = byProduct.get(key) ?? {
            key,
            provider: m.payment_provider,
            productId: m.external_product_id,
            usedIn: [],
        };
        if (m.action === 'revoke')
            row.revoke = m;
        else
            row.grant = m;
        if (m.used_in?.length)
            row.usedIn = m.used_in;
        byProduct.set(key, row);
    }
    return [...byProduct.values()];
});
const WELCOME_EMAIL = {
    signin: 'a magic-link email',
    signup: 'a sign-up email',
    subscribe: 'a subscription email',
};
const firstEmailType = (m) => {
    const meta = m.metadata;
    return meta?.ghost_email_types?.[0] ?? meta?.ghost_email_type ?? undefined;
};
/**
 * What buying this actually does, written as a sentence.
 *
 * The screen used to print the columns of the table: entitlement key, event
 * type, action, quantity, active. Those are the fields of a unique constraint,
 * and nobody opens this page asking about a unique constraint. They open it
 * asking "what happens when somebody buys this", and none of those columns
 * answered it directly (PG-255).
 */
const sentence = (row) => {
    if (!row.grant)
        return 'Nothing is granted for this product. Only a cancellation rule exists.';
    const meta = row.grant.metadata;
    const parts = [`Buying this grants access in Ghost and labels the member ${ghostLabel(row.grant)}`];
    parts.push(meta?.ghost_subscribed === false
        ? 'without subscribing them to your newsletter'
        : 'and subscribes them to your newsletter');
    const email = firstEmailType(row.grant);
    const tail = email && WELCOME_EMAIL[email]
        ? `They receive ${WELCOME_EMAIL[email]}.`
        : 'No welcome email is sent.';
    return `${parts.join(', ')}. ${tail}`;
};
/** Mirrors what the Ghost adapter writes, so the page names the real label. */
const ghostLabel = (m) => `product:${m.entitlement_key.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
const __VLS_ctx = {};
let __VLS_components;
let __VLS_intrinsics;
let __VLS_directives;
void __VLS_ctx, __VLS_components, __VLS_intrinsics, __VLS_directives;
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
const __VLS_dotValueBindings = () => ({
    loading: {},
    error: {},
    mappings: {},
    testTarget: {},
    testResult: {},
    testError: {},
    testRunning: {},
    testEmail: {},
});
const __VLS_template = () => {
    const { loading, error, mappings, testTarget, testResult, testError, testRunning, testEmail } = __VLS_dotValueBindings();
    const __VLS_0 = AppShell || AppShell;
    // @ts-ignore
    const __VLS_1 = __VLS_asFunctionalComponent1(__VLS_0, new {}({}));
    const __VLS_2 = __VLS_1({}, ...__VLS_functionalComponentArgsRest(__VLS_1));
    var __VLS_3;
    const { default: __VLS_5 } = __VLS_nonNull(__VLS_3.slots);
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "space-y-5" },
    });
    /** @type {__VLS_StyleScopedClasses['space-y-5']} */ ;
    let __VLS_6;
    /** @ts-ignore @type { | typeof PageHeader} */
    PageHeader;
    // @ts-ignore
    const __VLS_7 = __VLS_asFunctionalComponent1(__VLS_6, new {}({
        // @ts-ignore
        title: "Product Mapping",
        // @ts-ignore
        description: "What happens in Ghost when somebody buys one of your products. Change it where you picked the product: the Button, Paywall, or Pricing Table editor.",
    }));
    const __VLS_8 = __VLS_7({
        title: "Product Mapping",
        description: "What happens in Ghost when somebody buys one of your products. Change it where you picked the product: the Button, Paywall, or Pricing Table editor.",
    }, ...__VLS_functionalComponentArgsRest(__VLS_7));
    if (loading.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "px-1 text-sm text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['px-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    }
    else if (error.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-rose-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-rose-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-rose-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
        (error.value);
    }
    else if (mappings.value.length === 0) {
        let __VLS_11;
        /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
        UiCard;
        // @ts-ignore
        const __VLS_12 = __VLS_asFunctionalComponent1(__VLS_11, new {}({
            // @ts-ignore
            padded: (false),
        }));
        const __VLS_13 = __VLS_12({
            padded: (false),
        }, ...__VLS_functionalComponentArgsRest(__VLS_12));
        var __VLS_14;
        const { default: __VLS_16 } = __VLS_nonNull(__VLS_14.slots);
        let __VLS_17;
        /** @ts-ignore @type { | typeof EmptyState | typeof EmptyState} */
        EmptyState;
        // @ts-ignore
        const __VLS_18 = __VLS_asFunctionalComponent1(__VLS_17, new {}({
            // @ts-ignore
            title: "No mappings configured yet",
            // @ts-ignore
            message: "Link a product in the Buy Button, Paywall, or Pricing Table editor to create a mapping.",
        }));
        const __VLS_19 = __VLS_18({
            title: "No mappings configured yet",
            message: "Link a product in the Buy Button, Paywall, or Pricing Table editor to create a mapping.",
        }, ...__VLS_functionalComponentArgsRest(__VLS_18));
        var __VLS_20;
        const { default: __VLS_22 } = __VLS_nonNull(__VLS_20.slots);
        {
            const { icon: __VLS_23 } = __VLS_nonNull(__VLS_20.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-5 w-5" },
                viewBox: "0 0 24 24",
                fill: "none",
            });
            /** @type {__VLS_StyleScopedClasses['h-5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                d: "M5 12l4 4L19 6",
                stroke: "currentColor",
                'stroke-width': "2",
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
            });
            // @ts-ignore
            [loading, error, error, mappings,];
        }
    }
    else {
        let __VLS_24;
        /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
        UiCard;
        // @ts-ignore
        const __VLS_25 = __VLS_asFunctionalComponent1(__VLS_24, new {}({
            // @ts-ignore
            padded: (false),
        }));
        const __VLS_26 = __VLS_25({
            padded: (false),
        }, ...__VLS_functionalComponentArgsRest(__VLS_25));
        var __VLS_27;
        const { default: __VLS_29 } = __VLS_nonNull(__VLS_27.slots);
        __VLS_asFunctionalElement1(__VLS_intrinsics.ul, __VLS_intrinsics.ul)({
            ...{ class: "divide-y divide-slate-100 dark:divide-slate-800" },
        });
        /** @type {__VLS_StyleScopedClasses['divide-y']} */ ;
        /** @type {__VLS_StyleScopedClasses['divide-slate-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:divide-slate-800']} */ ;
        const __VLS_30 = __VLS_tryAsConstant((__VLS_unwrap(rows, {})[0]));
        for (const [row] of __VLS_vFor(__VLS_nonNull(__VLS_30))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({
                key: (row.key),
                ...{ class: "px-4 py-4 sm:px-5" },
            });
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['sm:px-5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex flex-wrap items-start gap-3" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            if (__VLS_unwrap(hasLogo, {})[0](row.provider)) {
                let __VLS_31;
                /** @ts-ignore @type { | typeof ProviderLogo} */
                ProviderLogo;
                // @ts-ignore
                const __VLS_32 = __VLS_asFunctionalComponent1(__VLS_31, new {}({
                    // @ts-ignore
                    provider: (row.provider),
                    // @ts-ignore
                    size: "sm",
                }));
                const __VLS_33 = __VLS_32({
                    provider: (row.provider),
                    size: "sm",
                }, ...__VLS_functionalComponentArgsRest(__VLS_32));
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "min-w-0 flex-1 space-y-1.5" },
            });
            /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['space-y-1.5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex flex-wrap items-center gap-x-2 gap-y-1" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-x-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-y-1']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "font-medium capitalize text-slate-800 dark:text-slate-100" },
            });
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['capitalize']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
            (row.provider);
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "font-mono text-xs text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            (row.productId);
            if (row.grant) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-slate-100']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                (__VLS_unwrap(eventLabel, {})[0](row.grant.event_type));
            }
            if (row.grant && !row.grant.is_active) {
                let __VLS_36;
                /** @ts-ignore @type { | typeof StatusPill | typeof StatusPill} */
                StatusPill;
                // @ts-ignore
                const __VLS_37 = __VLS_asFunctionalComponent1(__VLS_36, new {}({
                    // @ts-ignore
                    tone: "neutral",
                }));
                const __VLS_38 = __VLS_37({
                    tone: "neutral",
                }, ...__VLS_functionalComponentArgsRest(__VLS_37));
                var __VLS_39;
                const { default: __VLS_41 } = __VLS_nonNull(__VLS_39.slots);
                // @ts-ignore
                [rows, hasLogo, eventLabel,];
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-sm leading-relaxed text-slate-700 dark:text-slate-200" },
            });
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
            (__VLS_unwrap(sentence, {})[0](row));
            if (row.revoke) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-sm text-slate-500 dark:text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            }
            if (row.usedIn.length) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-xs text-slate-500 dark:text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
                (row.usedIn.join(' · '));
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-xs text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            }
            if (row.grant) {
                let __VLS_42;
                /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
                UiButton;
                // @ts-ignore
                const __VLS_43 = __VLS_asFunctionalComponent1(__VLS_42, new {}({
                    // @ts-ignore
                    ...{ 'onClick': {} },
                    // @ts-ignore
                    size: "sm",
                    // @ts-ignore
                    variant: "default",
                    // @ts-ignore
                    disabled: (!row.grant.is_active),
                    // @ts-ignore
                    title: (row.grant.is_active ? 'Send a test event through the full pipeline' : 'This rule is paused'),
                }));
                const __VLS_44 = __VLS_43({
                    ...{ 'onClick': {} },
                    size: "sm",
                    variant: "default",
                    disabled: (!row.grant.is_active),
                    title: (row.grant.is_active ? 'Send a test event through the full pipeline' : 'This rule is paused'),
                }, ...__VLS_functionalComponentArgsRest(__VLS_43));
                let __VLS_47;
                const __VLS_48 = {
                    /** @type {typeof __VLS_47.click} */
                    onClick: (...[$event]) => {
                        void $event;
                        if (!!(loading.value))
                            throw 0;
                        if (!!(error.value))
                            throw 0;
                        if (!!(mappings.value.length === 0))
                            throw 0;
                        if (!(row.grant))
                            throw 0;
                        return (__VLS_unwrap(openTest, {})[0](row.grant));
                        // @ts-ignore
                        [sentence, openTest,];
                    },
                };
                void __VLS_48;
                var __VLS_45;
                var __VLS_46;
                const { default: __VLS_49 } = __VLS_nonNull(__VLS_45.slots);
            }
        }
    }
    if (testTarget.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ onClick: (__VLS_unwrap(closeTest, {})[0]) },
            ...{ class: "fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4" },
        });
        /** @type {__VLS_StyleScopedClasses['fixed']} */ ;
        /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-900/50']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['max-w-md']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({
            ...{ class: "text-base font-semibold text-slate-900 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-base']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-1 text-sm text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "font-medium text-slate-700 dark:text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
        (__VLS_unwrap(eventLabel, {})[0](testTarget.value.event_type));
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "font-mono text-xs text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        (testTarget.value.external_product_id);
        (testTarget.value.payment_provider);
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-amber-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-amber-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "font-medium" },
        });
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "mt-4 block text-xs font-medium text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            ...{ onKeyup: (__VLS_unwrap(runTest, {})[0]) },
            type: "email",
            placeholder: "you+test@yourdomain.com",
            ...{ class: "pg-input mt-1" },
        });
        (testEmail.value);
        /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
        /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
        if (testResult.value?.ok) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-emerald-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-emerald-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-emerald-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-emerald-500/30']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-emerald-500/10']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
            (testResult.value.entitlements.map(e => e.entitlement_key).join(', '));
        }
        else if (testResult.value && !testResult.value.ok) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-rose-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-rose-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/30']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-rose-500/10']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
            (testResult.value.error);
        }
        else if (testError.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-rose-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-rose-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/30']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-rose-500/10']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
            (testError.value);
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-5 flex justify-end gap-2" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-end']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        let __VLS_50;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_51 = __VLS_asFunctionalComponent1(__VLS_50, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "ghost",
        }));
        const __VLS_52 = __VLS_51({
            ...{ 'onClick': {} },
            variant: "ghost",
        }, ...__VLS_functionalComponentArgsRest(__VLS_51));
        let __VLS_55;
        const __VLS_56 = {
            /** @type {typeof __VLS_55.click} */
            onClick: (__VLS_unwrap(closeTest, {})[0]),
        };
        void __VLS_56;
        var __VLS_53;
        var __VLS_54;
        const { default: __VLS_57 } = __VLS_nonNull(__VLS_53.slots);
        // @ts-ignore
        [testTarget, testTarget, testTarget, testTarget, closeTest, closeTest, eventLabel, runTest, testEmail, testResult, testResult, testResult, testResult, testResult, testError, testError,];
        let __VLS_58;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_59 = __VLS_asFunctionalComponent1(__VLS_58, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "primary",
            // @ts-ignore
            disabled: (testRunning.value || !testEmail.value.trim()),
        }));
        const __VLS_60 = __VLS_59({
            ...{ 'onClick': {} },
            variant: "primary",
            disabled: (testRunning.value || !testEmail.value.trim()),
        }, ...__VLS_functionalComponentArgsRest(__VLS_59));
        let __VLS_63;
        const __VLS_64 = {
            /** @type {typeof __VLS_63.click} */
            onClick: (__VLS_unwrap(runTest, {})[0]),
        };
        void __VLS_64;
        var __VLS_61;
        var __VLS_62;
        const { default: __VLS_65 } = __VLS_nonNull(__VLS_61.slots);
        (testRunning.value ? 'Sending…' : 'Send test event');
        // @ts-ignore
        [testRunning, testRunning, testEmail, runTest,];
    }
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
