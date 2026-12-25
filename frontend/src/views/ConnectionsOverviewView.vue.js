/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import AppShell from '../components/AppShell.vue';
import { PageHeader, StatusPill, ProviderLogo } from '../components/ui';
import { getDeliveryHealth, getGhostStripeStatus, getIntegrationConfig, listMappings } from '../lib/api';
import { CONNECTION_PROVIDERS, PROVIDER_ORDER } from '../lib/connectionProviders';
import { deliveries, providerCounts } from '../lib/deliveryHealth';
import { useSessionStore } from '../stores/session';
const session = useSessionStore();
const router = useRouter();
const loading = ref(false);
const cmsEnabled = ref(false);
const enabled = ref({});
const mappings = ref([]);
const health = ref(null);
const stripeConnected = ref(null);
const context = () => {
    if (!session.activeTenantSlug || !session.idToken)
        throw new Error('Missing tenant context.');
    return { tenantSlug: session.activeTenantSlug, token: session.idToken };
};
const load = async () => {
    loading.value = true;
    try {
        const { tenantSlug, token } = context();
        const [cmsRes, mapRes, evRes, ...provRes] = await Promise.allSettled([
            getIntegrationConfig(tenantSlug, token, 'cms'),
            listMappings(tenantSlug, token),
            getDeliveryHealth(tenantSlug, token),
            ...PROVIDER_ORDER.map((key) => getIntegrationConfig(tenantSlug, token, key)),
        ]);
        if (cmsRes.status === 'fulfilled')
            cmsEnabled.value = cmsRes.value.enabled;
        if (mapRes.status === 'fulfilled')
            mappings.value = mapRes.value;
        if (evRes.status === 'fulfilled')
            health.value = evRes.value;
        const on = {};
        PROVIDER_ORDER.forEach((key, i) => {
            const r = provRes[i];
            on[key] = r?.status === 'fulfilled' && r.value.enabled;
        });
        enabled.value = on;
        // Stripe status only matters once Ghost is connected.
        if (cmsEnabled.value) {
            try {
                const s = await getGhostStripeStatus(tenantSlug, token);
                stripeConnected.value = s.connected;
            }
            catch { /* leave null */ }
        }
    }
    finally {
        loading.value = false;
    }
};
// PG-402: the counts come from the backend's delivery state, the same the
// dashboard card and the sidebar show.
const mappingsByProvider = computed(() => {
    const counts = {};
    for (const m of mappings.value) {
        if (m.is_active)
            counts[m.payment_provider] = (counts[m.payment_provider] ?? 0) + 1;
    }
    return counts;
});
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const cards = computed(() => PROVIDER_ORDER.map((key) => {
    const on = enabled.value[key];
    const counts = providerCounts(health.value, key);
    const maps = mappingsByProvider.value[key] ?? 0;
    let state = 'off';
    let sub = 'Not set up yet';
    if (on) {
        // The card describes the *connection*. Credentials configured means
        // connected, whatever a single delivery did afterwards, because a
        // webhook can fail on an unmapped product while the connection is
        // perfectly healthy. Only a delivery nobody will retry is worth a colour.
        state = counts.needs_you > 0 ? 'attention' : 'connected';
        const mapped = maps > 0 ? plural(maps, 'active mapping') : 'Connected';
        if (counts.needs_you > 0) {
            sub = `${mapped} · ${deliveries(counts.needs_you)} ${counts.needs_you === 1 ? 'needs' : 'need'} you`;
        }
        else if (counts.retrying > 0) {
            sub = `${mapped} · ${deliveries(counts.retrying)} retrying`;
        }
        else {
            sub = mapped;
        }
    }
    return { key, name: CONNECTION_PROVIDERS[key].name, state, sub };
}));
const goDetail = (key) => router.push(`/t/${session.activeTenantSlug}/connection/${key}`);
const stateTone = (s) => (s === 'connected' ? 'good' : s === 'attention' ? 'bad' : 'neutral');
const stateLabel = (s) => (s === 'connected' ? 'Connected' : s === 'attention' ? 'Needs you' : 'Not connected');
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
    router: {},
    session: {},
    cmsEnabled: {},
    stripeConnected: {},
});
const __VLS_template = () => {
    const { loading, router, session, cmsEnabled, stripeConnected } = __VLS_dotValueBindings();
    const __VLS_0 = AppShell || AppShell;
    // @ts-ignore
    const __VLS_1 = __VLS_asFunctionalComponent1(__VLS_0, new {}({}));
    const __VLS_2 = __VLS_1({}, ...__VLS_functionalComponentArgsRest(__VLS_1));
    var __VLS_3;
    const { default: __VLS_5 } = __VLS_nonNull(__VLS_3.slots);
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "space-y-6" },
    });
    /** @type {__VLS_StyleScopedClasses['space-y-6']} */ ;
    let __VLS_6;
    /** @ts-ignore @type { | typeof PageHeader} */
    PageHeader;
    // @ts-ignore
    const __VLS_7 = __VLS_asFunctionalComponent1(__VLS_6, new {}({
        // @ts-ignore
        title: "Connections",
        // @ts-ignore
        description: "Connect Ghost and your payment providers. Access syncs automatically.",
    }));
    const __VLS_8 = __VLS_7({
        title: "Connections",
        description: "Connect Ghost and your payment providers. Access syncs automatically.",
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
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mb-3 text-[11px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400" },
    });
    /** @type {__VLS_StyleScopedClasses['mb-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-widest']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "grid gap-4 sm:grid-cols-2" },
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['sm:grid-cols-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (router.value.push(`/t/${session.value.activeTenantSlug}/connection/ghost`));
                // @ts-ignore
                [loading, router, session,];
            } },
        type: "button",
        ...{ class: "flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-transform hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-900" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
    /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:-translate-y-0.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-3" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    let __VLS_11;
    /** @ts-ignore @type { | typeof ProviderLogo} */
    ProviderLogo;
    // @ts-ignore
    const __VLS_12 = __VLS_asFunctionalComponent1(__VLS_11, new {}({
        // @ts-ignore
        provider: "ghost",
    }));
    const __VLS_13 = __VLS_12({
        provider: "ghost",
    }, ...__VLS_functionalComponentArgsRest(__VLS_12));
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "min-w-0" },
    });
    /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mt-0.5 text-xs text-slate-400 dark:text-slate-500" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['pt-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    let __VLS_16;
    /** @ts-ignore @type { | typeof StatusPill | typeof StatusPill} */
    StatusPill;
    // @ts-ignore
    const __VLS_17 = __VLS_asFunctionalComponent1(__VLS_16, new {}({
        // @ts-ignore
        tone: (cmsEnabled.value ? 'good' : 'neutral'),
        // @ts-ignore
        dot: true,
    }));
    const __VLS_18 = __VLS_17({
        tone: (cmsEnabled.value ? 'good' : 'neutral'),
        dot: true,
    }, ...__VLS_functionalComponentArgsRest(__VLS_17));
    var __VLS_19;
    const { default: __VLS_21 } = __VLS_nonNull(__VLS_19.slots);
    (cmsEnabled.value ? 'Delivering' : 'Not connected');
    // @ts-ignore
    [cmsEnabled, cmsEnabled,];
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "text-xs font-semibold text-indigo-600 dark:text-indigo-400" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (router.value.push(`/t/${session.value.activeTenantSlug}/connection/stripe`));
                // @ts-ignore
                [router, session,];
            } },
        type: "button",
        ...{ class: "flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-transform hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-900" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
    /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:-translate-y-0.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-3" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    let __VLS_22;
    /** @ts-ignore @type { | typeof ProviderLogo} */
    ProviderLogo;
    // @ts-ignore
    const __VLS_23 = __VLS_asFunctionalComponent1(__VLS_22, new {}({
        // @ts-ignore
        provider: "stripe",
    }));
    const __VLS_24 = __VLS_23({
        provider: "stripe",
    }, ...__VLS_functionalComponentArgsRest(__VLS_23));
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "min-w-0" },
    });
    /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mt-0.5 text-xs text-slate-400 dark:text-slate-500" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['pt-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    let __VLS_27;
    /** @ts-ignore @type { | typeof StatusPill | typeof StatusPill} */
    StatusPill;
    // @ts-ignore
    const __VLS_28 = __VLS_asFunctionalComponent1(__VLS_27, new {}({
        // @ts-ignore
        tone: (stripeConnected.value === true ? 'good' : 'neutral'),
        // @ts-ignore
        dot: true,
    }));
    const __VLS_29 = __VLS_28({
        tone: (stripeConnected.value === true ? 'good' : 'neutral'),
        dot: true,
    }, ...__VLS_functionalComponentArgsRest(__VLS_28));
    var __VLS_30;
    const { default: __VLS_32 } = __VLS_nonNull(__VLS_30.slots);
    (stripeConnected.value === true ? 'Connected in Ghost' : stripeConnected.value === false ? 'Not in Ghost' : 'Connect Ghost first');
    // @ts-ignore
    [stripeConnected, stripeConnected, stripeConnected,];
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "text-xs font-semibold text-indigo-600 dark:text-indigo-400" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mb-3 text-[11px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400" },
    });
    /** @type {__VLS_StyleScopedClasses['mb-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-widest']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "grid gap-4 sm:grid-cols-2 xl:grid-cols-3" },
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['sm:grid-cols-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['xl:grid-cols-3']} */ ;
    const __VLS_33 = __VLS_tryAsConstant((__VLS_unwrap(cards, {})[0]));
    for (const [c] of __VLS_vFor(__VLS_nonNull(__VLS_33))) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    return (__VLS_unwrap(goDetail, {})[0](c.key));
                    // @ts-ignore
                    [cards, goDetail,];
                } },
            key: (c.key),
            type: "button",
            ...{ class: "flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-transform hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:-translate-y-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-3" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        let __VLS_34;
        /** @ts-ignore @type { | typeof ProviderLogo} */
        ProviderLogo;
        // @ts-ignore
        const __VLS_35 = __VLS_asFunctionalComponent1(__VLS_34, new {}({
            // @ts-ignore
            provider: (c.key),
        }));
        const __VLS_36 = __VLS_35({
            provider: (c.key),
        }, ...__VLS_functionalComponentArgsRest(__VLS_35));
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "min-w-0" },
        });
        /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        (c.name);
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-0.5 truncate text-xs text-slate-400 dark:text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        (c.sub);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['pt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        let __VLS_39;
        /** @ts-ignore @type { | typeof StatusPill | typeof StatusPill} */
        StatusPill;
        // @ts-ignore
        const __VLS_40 = __VLS_asFunctionalComponent1(__VLS_39, new {}({
            // @ts-ignore
            tone: (__VLS_unwrap(stateTone, {})[0](c.state)),
            // @ts-ignore
            dot: true,
        }));
        const __VLS_41 = __VLS_40({
            tone: (__VLS_unwrap(stateTone, {})[0](c.state)),
            dot: true,
        }, ...__VLS_functionalComponentArgsRest(__VLS_40));
        var __VLS_42;
        const { default: __VLS_44 } = __VLS_nonNull(__VLS_42.slots);
        (__VLS_unwrap(stateLabel, {})[0](c.state));
        // @ts-ignore
        [stateTone, stateLabel,];
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-xs font-semibold text-indigo-600 dark:text-indigo-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
        (c.state === 'off' ? 'Connect' : 'Open');
    }
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
