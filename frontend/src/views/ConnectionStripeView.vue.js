/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { onMounted, ref } from 'vue';
import AppShell from '../components/AppShell.vue';
import { PageHeader, UiCard, UiButton, ProviderLogo } from '../components/ui';
import { ApiHttpError, getGhostStripeStatus, getIntegrationConfig } from '../lib/api';
import { useSessionStore } from '../stores/session';
const session = useSessionStore();
const ghostConnected = ref(false);
const stripeStatus = ref(null);
const loading = ref(true);
const load = async () => {
    loading.value = true;
    try {
        if (!session.activeTenantSlug || !session.idToken)
            return;
        const { tenantSlug, idToken } = { tenantSlug: session.activeTenantSlug, idToken: session.idToken };
        const config = await getIntegrationConfig(tenantSlug, idToken, 'cms').catch(() => null);
        if (config?.enabled) {
            ghostConnected.value = true;
            stripeStatus.value = await getGhostStripeStatus(tenantSlug, idToken).catch(() => ({ connected: false }));
        }
    }
    catch (e) {
        if (!(e instanceof ApiHttpError && e.status === 404)) {
            // ignore
        }
    }
    finally {
        loading.value = false;
    }
};
const steps = [
    { title: 'Open Ghost Admin', body: 'Go to your Ghost Admin panel and navigate to <strong>Settings</strong> and then <strong>Membership</strong>.' },
    { title: 'Click "Connect with Stripe"', body: 'Ghost walks you through a short OAuth flow with Stripe. No API keys needed. This only takes a minute.' },
    { title: 'Come back here', body: 'Once connected in Ghost, reload this page. PayGlue detects the connection automatically and will start granting complimentary paid memberships on purchase.' },
];
onMounted(load);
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
const __VLS_dotValueBindings = () => ({
    loading: {},
    ghostConnected: {},
    session: {},
    stripeStatus: {},
});
const __VLS_template = () => {
    const { loading, ghostConnected, session, stripeStatus } = __VLS_dotValueBindings();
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
    /** @ts-ignore @type { | typeof PageHeader | typeof PageHeader} */
    PageHeader;
    // @ts-ignore
    const __VLS_7 = __VLS_asFunctionalComponent1(__VLS_6, new {}({
        // @ts-ignore
        title: "Stripe",
        // @ts-ignore
        description: "PayGlue does not connect to Stripe directly. Stripe is connected inside your Ghost blog and enables native paid member access (comped memberships).",
    }));
    const __VLS_8 = __VLS_7({
        title: "Stripe",
        description: "PayGlue does not connect to Stripe directly. Stripe is connected inside your Ghost blog and enables native paid member access (comped memberships).",
    }, ...__VLS_functionalComponentArgsRest(__VLS_7));
    var __VLS_9;
    const { default: __VLS_11 } = __VLS_nonNull(__VLS_9.slots);
    {
        const { actions: __VLS_12 } = __VLS_nonNull(__VLS_9.slots);
        let __VLS_13;
        /** @ts-ignore @type { | typeof ProviderLogo} */
        ProviderLogo;
        // @ts-ignore
        const __VLS_14 = __VLS_asFunctionalComponent1(__VLS_13, new {}({
            // @ts-ignore
            provider: "stripe",
            // @ts-ignore
            size: "md",
        }));
        const __VLS_15 = __VLS_14({
            provider: "stripe",
            size: "md",
        }, ...__VLS_functionalComponentArgsRest(__VLS_14));
    }
    if (!loading.value && !ghostConnected.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/10" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-amber-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-amber-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-amber-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-amber-500/10']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm font-medium text-amber-800 dark:text-amber-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-1 text-xs text-amber-700 dark:text-amber-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
        let __VLS_18;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_19 = __VLS_asFunctionalComponent1(__VLS_18, new {}({
            // @ts-ignore
            ...{ class: "mt-3" },
            // @ts-ignore
            variant: "primary",
            // @ts-ignore
            to: (`/t/${session.value.activeTenantSlug}/connection/ghost`),
        }));
        const __VLS_20 = __VLS_19({
            ...{ class: "mt-3" },
            variant: "primary",
            to: (`/t/${session.value.activeTenantSlug}/connection/ghost`),
        }, ...__VLS_functionalComponentArgsRest(__VLS_19));
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        var __VLS_21;
        const { default: __VLS_23 } = __VLS_nonNull(__VLS_21.slots);
        // @ts-ignore
        [loading, ghostConnected, session,];
    }
    if (!loading.value && ghostConnected.value && stripeStatus.value) {
        let __VLS_24;
        /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
        UiCard;
        // @ts-ignore
        const __VLS_25 = __VLS_asFunctionalComponent1(__VLS_24, new {}({
            // @ts-ignore
            title: "Live status from your Ghost blog",
        }));
        const __VLS_26 = __VLS_25({
            title: "Live status from your Ghost blog",
        }, ...__VLS_functionalComponentArgsRest(__VLS_25));
        var __VLS_27;
        const { default: __VLS_29 } = __VLS_nonNull(__VLS_27.slots);
        if (stripeStatus.value.connected) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/10" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-emerald-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-emerald-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-emerald-500/30']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-emerald-500/10']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-emerald-500']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-sm font-medium text-emerald-800 dark:text-emerald-300" },
            });
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-emerald-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
            if (stripeStatus.value.display_name) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "mt-0.5 text-xs text-emerald-700 dark:text-emerald-400" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-emerald-400']} */ ;
                (stripeStatus.value.display_name);
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-0.5 text-xs text-emerald-700 dark:text-emerald-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-emerald-400']} */ ;
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-500/10" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-amber-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-amber-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-amber-500/30']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-amber-500/10']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex items-start gap-3" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-amber-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-sm font-medium text-amber-800 dark:text-amber-300" },
            });
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-300']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-0.5 text-xs text-amber-700 dark:text-amber-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
            let __VLS_30;
            /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
            RouterLink;
            // @ts-ignore
            const __VLS_31 = __VLS_asFunctionalComponent1(__VLS_30, new {}({
                // @ts-ignore
                to: (`/t/${session.value.activeTenantSlug}/connection/ghost`),
                // @ts-ignore
                ...{ class: "mt-3 inline-block text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400" },
            }));
            const __VLS_32 = __VLS_31({
                to: (`/t/${session.value.activeTenantSlug}/connection/ghost`),
                ...{ class: "mt-3 inline-block text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400" },
            }, ...__VLS_functionalComponentArgsRest(__VLS_31));
            /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['inline-block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:underline']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
            var __VLS_33;
            const { default: __VLS_35 } = __VLS_nonNull(__VLS_33.slots);
            // @ts-ignore
            [loading, ghostConnected, stripeStatus, stripeStatus, stripeStatus, stripeStatus, session,];
        }
    }
    let __VLS_36;
    /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
    UiCard;
    // @ts-ignore
    const __VLS_37 = __VLS_asFunctionalComponent1(__VLS_36, new {}({
        // @ts-ignore
        title: "How to connect Stripe in Ghost",
        // @ts-ignore
        description: "Stripe is managed directly inside Ghost. You do not need to enter any Stripe API keys in PayGlue.",
    }));
    const __VLS_38 = __VLS_37({
        title: "How to connect Stripe in Ghost",
        description: "Stripe is managed directly inside Ghost. You do not need to enter any Stripe API keys in PayGlue.",
    }, ...__VLS_functionalComponentArgsRest(__VLS_37));
    var __VLS_39;
    const { default: __VLS_41 } = __VLS_nonNull(__VLS_39.slots);
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "space-y-2.5" },
    });
    /** @type {__VLS_StyleScopedClasses['space-y-2.5']} */ ;
    const __VLS_42 = __VLS_tryAsConstant((__VLS_unwrap(steps, {})[0]));
    for (const [step, i] of __VLS_vFor(__VLS_nonNull(__VLS_42))) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            key: (i),
            ...{ class: "rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-start gap-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-indigo-500/20']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-indigo-300']} */ ;
        (i + 1);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "min-w-0" },
        });
        /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm font-semibold text-slate-800 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        (step.title);
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400" },
        });
        const __VLS_43 = __VLS_asFunctionalDirective(__VLS_directives.vHtml, {});
        __VLS_43(__VLS_nonNull(null), { ...__VLS_directiveBindingRestFields, value: (step.body), }, ...__VLS_directiveHookArgsRest(__VLS_43));
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        // @ts-ignore
        [steps,];
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mt-4 rounded-xl border border-sky-100 bg-sky-50 p-3 dark:border-sky-500/30 dark:bg-sky-500/10" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-sky-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-sky-50']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-sky-500/30']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-sky-500/10']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-xs font-medium text-sky-800 dark:text-sky-300" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sky-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-sky-300']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mt-0.5 text-xs text-sky-700 dark:text-sky-400" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sky-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-sky-400']} */ ;
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
