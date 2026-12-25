/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppShell from '../components/AppShell.vue';
import { PageHeader, UiCard, UiButton } from '../components/ui';
import { listAuditEvents, listWebhookEvents, replayWebhookEvent } from '../lib/api';
import { DELIVERY_LABELS, DELIVERY_TONES, TONE_TAG, providerLabel } from '../lib/deliveryHealth';
import { buildEventsLogMarkdown } from '../lib/exportEventsLog';
import { useSessionStore } from '../stores/session';
const session = useSessionStore();
const route = useRoute();
const router = useRouter();
const webhookEvents = ref([]);
const auditEvents = ref([]);
const loading = ref(false);
const auditLoading = ref(false);
const replaying = ref({});
const errorMessage = ref(null);
const expandedIds = ref(new Set());
const auditFilters = reactive({
    event_type: '',
    target_type: '',
    created_at_from: '',
    created_at_to: '',
});
const canReplay = computed(() => {
    const role = session.activeMembership?.role;
    return role === 'owner' || role === 'admin';
});
const context = () => {
    if (!session.activeTenantSlug || !session.idToken)
        throw new Error('Tenant context is missing.');
    return { tenantSlug: session.activeTenantSlug, token: session.idToken };
};
const loadEvents = async () => {
    loading.value = true;
    errorMessage.value = null;
    try {
        const { tenantSlug, token } = context();
        webhookEvents.value = await listWebhookEvents(tenantSlug, token);
    }
    catch (error) {
        errorMessage.value = error instanceof Error ? error.message : 'Unable to load events.';
    }
    finally {
        loading.value = false;
    }
};
const buildAuditFilterPayload = () => {
    const payload = {};
    if (auditFilters.event_type.trim())
        payload.event_type = auditFilters.event_type.trim();
    if (auditFilters.target_type.trim())
        payload.target_type = auditFilters.target_type.trim();
    if (auditFilters.created_at_from)
        payload.created_at_from = new Date(auditFilters.created_at_from).toISOString();
    if (auditFilters.created_at_to)
        payload.created_at_to = new Date(auditFilters.created_at_to).toISOString();
    return payload;
};
const loadAudit = async () => {
    auditLoading.value = true;
    errorMessage.value = null;
    try {
        const { tenantSlug, token } = context();
        auditEvents.value = await listAuditEvents(tenantSlug, token, buildAuditFilterPayload());
    }
    catch (error) {
        errorMessage.value = error instanceof Error ? error.message : 'Unable to load audit events.';
    }
    finally {
        auditLoading.value = false;
    }
};
const canReplayEvent = (event) => {
    if (!canReplay.value)
        return false;
    // PG-230: processed is here on purpose. An event whose product had no
    // mapping resolves to nothing and is still recorded as processed, and that
    // is exactly the case somebody wants to run again after adding the mapping.
    return event.status === 'failed' || event.status === 'dead_letter'
        || event.status === 'skipped' || event.status === 'processed';
};
// Replaying is safe but not obvious, so it asks first and says what to expect
// rather than firing on a single click.
const confirmingReplay = ref(null);
const replay = async (event) => {
    if (!canReplayEvent(event))
        return;
    confirmingReplay.value = null;
    replaying.value[event.id] = true;
    errorMessage.value = null;
    try {
        const { tenantSlug, token } = context();
        await replayWebhookEvent(tenantSlug, token, event.id);
        await loadEvents();
    }
    catch (error) {
        errorMessage.value = error instanceof Error ? error.message : 'Unable to replay event.';
    }
    finally {
        replaying.value[event.id] = false;
    }
};
const toggleExpand = (id) => {
    if (expandedIds.value.has(id))
        expandedIds.value.delete(id);
    else
        expandedIds.value.add(id);
};
const ALWAYS_SHOWN = ['all', 'delivered', 'needs_you', 'retrying', 'skipped'];
const SHOWN_WHEN_PRESENT = ['in_flight', 'scheduled', 'rejected', 'test'];
const isFilter = (value) => typeof value === 'string' && (value === 'all' || value in DELIVERY_LABELS);
const statusFilter = ref(isFilter(route.query.state) ? route.query.state : 'all');
const providerFilter = ref(typeof route.query.provider === 'string' ? route.query.provider : 'all');
const eventTypeQuery = ref('');
watch(() => route.query.state, (value) => { statusFilter.value = isFilter(value) ? value : 'all'; });
const setStatusFilter = (value) => {
    statusFilter.value = value;
    const query = { ...route.query };
    if (value === 'all')
        delete query.state;
    else
        query.state = value;
    router.replace({ query });
};
const countFor = (filter) => filter === 'all' ? webhookEvents.value.length : webhookEvents.value.filter(e => e.delivery_state === filter).length;
const filterChips = computed(() => {
    const chips = [...ALWAYS_SHOWN];
    for (const state of SHOWN_WHEN_PRESENT) {
        if (countFor(state) > 0 || statusFilter.value === state)
            chips.push(state);
    }
    return chips.map((value) => ({ value, label: value === 'all' ? 'All' : DELIVERY_LABELS[value], count: countFor(value) }));
});
const filterNotes = {
    needs_you: 'PayGlue will not try these again by itself. Fix the cause, then replay.',
    retrying: 'PayGlue tries these again on its own. Nothing to do yet.',
    skipped: 'These event types are not needed by PayGlue and are acknowledged on purpose.',
    scheduled: 'Access that ends when a cancelled subscription runs out. PayGlue runs these on the day.',
    rejected: 'The signature or token did not match. Check the webhook secret on the provider\'s connection page.',
    test: 'Test purchases that did not reach Ghost. Nothing a reader paid for is missing.',
};
const availableProviders = computed(() => {
    return Array.from(new Set(webhookEvents.value.map(e => e.provider))).sort();
});
// Newest first, whatever order the rows arrived in.
const sortedEvents = computed(() => [...webhookEvents.value].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id));
const filteredWebhookEvents = computed(() => {
    let events = sortedEvents.value;
    if (statusFilter.value !== 'all')
        events = events.filter(e => e.delivery_state === statusFilter.value);
    if (providerFilter.value !== 'all')
        events = events.filter(e => e.provider === providerFilter.value);
    const query = eventTypeQuery.value.trim().toLowerCase();
    if (query) {
        events = events.filter(e => {
            if (eventType(e).toLowerCase().includes(query))
                return true;
            try {
                return JSON.stringify(e.payload_snapshot ?? '').toLowerCase().includes(query);
            }
            catch {
                return false;
            }
        });
    }
    return events;
});
const stateTag = (event) => TONE_TAG[DELIVERY_TONES[event.delivery_state] ?? 'neutral'];
const rowBorder = (event) => {
    const tone = DELIVERY_TONES[event.delivery_state];
    if (tone === 'bad')
        return 'border-rose-200 dark:border-rose-500/30';
    if (tone === 'warn')
        return 'border-amber-200 dark:border-amber-500/30';
    return 'border-slate-200 dark:border-slate-800';
};
// The browser's language, not a fixed German format in an English page.
const formatTs = (ts) => {
    try {
        return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    }
    catch {
        return ts;
    }
};
// "order.paid" reads "Order paid", "on_payment" reads "On payment".
const readableType = (raw) => {
    const text = raw.replace(/[._]+/g, ' ').trim();
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
};
// One sentence on what to do about the error, in the publisher's terms.
const nextStep = (event) => {
    const error = event.last_error.toLowerCase();
    if (event.delivery_state === 'retrying') {
        return event.next_attempt_at
            ? `PayGlue tries again at ${formatTs(event.next_attempt_at)}. Nothing to do yet.`
            : 'PayGlue tries again shortly. Nothing to do yet.';
    }
    if (error.includes('ghost')) {
        return 'PayGlue could not reach your Ghost site. Check the Ghost URL on Connections > Ghost CMS, then replay.';
    }
    if (error.includes('signature') || error.includes('secret') || error.includes('token')) {
        return `The delivery could not be verified. Check the webhook secret on Connections > ${providerLabel(event.provider)}, then have ${providerLabel(event.provider)} send it again.`;
    }
    if (event.delivery_state === 'needs_you')
        return 'PayGlue will not try this again by itself. Fix the cause, then replay.';
    return '';
};
const eventType = (event) => {
    const snap = event.payload_snapshot;
    if (!snap)
        return '';
    if (event.provider === 'lemonsqueezy') {
        const meta = snap.meta;
        return meta?.event_name ?? '';
    }
    // Polar/PayPal/Paddle all carry the raw event name at the top level, just
    // under different keys -- Gumroad has no explicit type field at all.
    return snap.type ?? snap.event_type ?? snap.event ?? '';
};
const customerEmail = (event) => {
    const snap = event.payload_snapshot;
    if (!snap)
        return '';
    const data = snap.data;
    if (!data)
        return '';
    const order = (data.order ?? data.subscription);
    const customer = order?.customer;
    return customer?.email ?? '';
};
const logCopied = ref(false);
const copyEventsLog = async () => {
    const filterParts = [];
    if (statusFilter.value !== 'all')
        filterParts.push(`state=${statusFilter.value}`);
    if (providerFilter.value !== 'all')
        filterParts.push(`provider=${providerFilter.value}`);
    if (eventTypeQuery.value.trim())
        filterParts.push(`search="${eventTypeQuery.value.trim()}"`);
    const markdown = buildEventsLogMarkdown(filteredWebhookEvents.value, {
        tenantSlug: session.activeTenantSlug ?? '',
        filterSummary: filterParts.join(', '),
    });
    try {
        await navigator.clipboard.writeText(markdown);
        logCopied.value = true;
        setTimeout(() => { logCopied.value = false; }, 2000);
    }
    catch {
        // clipboard unavailable
    }
};
onMounted(async () => {
    await Promise.all([loadEvents(), loadAudit()]);
});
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
void {};
void {};
void {};
void {};
void {};
void {};
void {};
const __VLS_dotValueBindings = () => ({
    filteredWebhookEvents: {},
    logCopied: {},
    canReplay: {},
    errorMessage: {},
    statusFilter: {},
    filterNotes: {},
    providerFilter: {},
    eventTypeQuery: {},
    loading: {},
    webhookEvents: {},
    DELIVERY_LABELS: {},
    expandedIds: {},
    replaying: {},
    confirmingReplay: {},
    auditFilters: {},
    auditLoading: {},
    auditEvents: {},
});
const __VLS_template = () => {
    const { filteredWebhookEvents, logCopied, canReplay, errorMessage, statusFilter, filterNotes, providerFilter, eventTypeQuery, loading, webhookEvents, DELIVERY_LABELS, expandedIds, replaying, confirmingReplay, auditFilters, auditLoading, auditEvents } = __VLS_dotValueBindings();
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
        title: "Webhook events",
        // @ts-ignore
        description: "Inbound delivery log. Click any row for full payload and error details.",
    }));
    const __VLS_8 = __VLS_7({
        title: "Webhook events",
        description: "Inbound delivery log. Click any row for full payload and error details.",
    }, ...__VLS_functionalComponentArgsRest(__VLS_7));
    var __VLS_9;
    const { default: __VLS_11 } = __VLS_nonNull(__VLS_9.slots);
    {
        const { actions: __VLS_12 } = __VLS_nonNull(__VLS_9.slots);
        let __VLS_13;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_14 = __VLS_asFunctionalComponent1(__VLS_13, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "default",
            // @ts-ignore
            size: "sm",
            // @ts-ignore
            disabled: (filteredWebhookEvents.value.length === 0),
        }));
        const __VLS_15 = __VLS_14({
            ...{ 'onClick': {} },
            variant: "default",
            size: "sm",
            disabled: (filteredWebhookEvents.value.length === 0),
        }, ...__VLS_functionalComponentArgsRest(__VLS_14));
        let __VLS_18;
        const __VLS_19 = {
            /** @type {typeof __VLS_18.click} */
            onClick: (__VLS_unwrap(copyEventsLog, {})[0]),
        };
        void __VLS_19;
        var __VLS_16;
        var __VLS_17;
        const { default: __VLS_20 } = __VLS_nonNull(__VLS_16.slots);
        (logCopied.value ? 'Copied!' : 'Copy log');
        // @ts-ignore
        [filteredWebhookEvents, copyEventsLog, logCopied,];
        let __VLS_21;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_22 = __VLS_asFunctionalComponent1(__VLS_21, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "default",
            // @ts-ignore
            size: "sm",
        }));
        const __VLS_23 = __VLS_22({
            ...{ 'onClick': {} },
            variant: "default",
            size: "sm",
        }, ...__VLS_functionalComponentArgsRest(__VLS_22));
        let __VLS_26;
        const __VLS_27 = {
            /** @type {typeof __VLS_26.click} */
            onClick: (__VLS_unwrap(loadEvents, {})[0]),
        };
        void __VLS_27;
        var __VLS_24;
        var __VLS_25;
        const { default: __VLS_28 } = __VLS_nonNull(__VLS_24.slots);
        // @ts-ignore
        [loadEvents,];
    }
    let __VLS_29;
    /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
    UiCard;
    // @ts-ignore
    const __VLS_30 = __VLS_asFunctionalComponent1(__VLS_29, new {}({}));
    const __VLS_31 = __VLS_30({}, ...__VLS_functionalComponentArgsRest(__VLS_30));
    var __VLS_32;
    const { default: __VLS_34 } = __VLS_nonNull(__VLS_32.slots);
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "-mt-1 text-xs text-slate-400 dark:text-slate-500" },
    });
    /** @type {__VLS_StyleScopedClasses['-mt-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    if (!canReplay.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-3 text-xs text-amber-600 dark:text-amber-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
    }
    if (errorMessage.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-3 text-sm text-rose-600 dark:text-rose-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-rose-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
        (errorMessage.value);
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mt-4 flex flex-wrap items-center gap-1.5" },
        role: "group",
        'aria-label': "Filter by delivery state",
    });
    /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
    const __VLS_35 = __VLS_tryAsConstant((__VLS_unwrap(filterChips, {})[0]));
    for (const [f] of __VLS_vFor(__VLS_nonNull(__VLS_35))) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    return (__VLS_unwrap(setStatusFilter, {})[0](f.value));
                    // @ts-ignore
                    [canReplay, errorMessage, errorMessage, filterChips, setStatusFilter,];
                } },
            key: (f.value),
            type: "button",
            ...{ class: "rounded-full border px-3 py-1 text-xs font-medium transition-colors" },
            ...{ class: (statusFilter.value === f.value ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800') },
            'aria-pressed': (statusFilter.value === f.value),
        });
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        (f.label);
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "ml-1 opacity-70 tabular-nums" },
        });
        /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['opacity-70']} */ ;
        /** @type {__VLS_StyleScopedClasses['tabular-nums']} */ ;
        (f.count);
        // @ts-ignore
        [statusFilter, statusFilter,];
    }
    if (filterNotes.value[statusFilter.value]) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-2 text-xs text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        (filterNotes.value[statusFilter.value]);
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mt-2 flex flex-wrap items-center gap-2" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
        value: (providerFilter.value),
        ...{ class: "pg-input w-auto text-xs" },
        'aria-label': "Provider",
    });
    /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-auto']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "all",
    });
    const __VLS_36 = __VLS_tryAsConstant((__VLS_unwrap(availableProviders, {})[0]));
    for (const [p] of __VLS_vFor(__VLS_nonNull(__VLS_36))) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            key: (p),
            value: (p),
        });
        (__VLS_unwrap(providerLabel, {})[0](p));
        // @ts-ignore
        [filterNotes, filterNotes, statusFilter, statusFilter, providerFilter, availableProviders, providerLabel,];
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        value: (eventTypeQuery.value),
        type: "text",
        'aria-label': "Search event type or payload",
        placeholder: "Search event type or payload, e.g. transaction.completed or a product ID",
        ...{ class: "pg-input w-72 max-w-full text-xs" },
    });
    /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-72']} */ ;
    /** @type {__VLS_StyleScopedClasses['max-w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    if (providerFilter.value !== 'all' || eventTypeQuery.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(providerFilter.value !== 'all' || eventTypeQuery.value))
                        throw 0;
                    providerFilter.value = 'all';
                    eventTypeQuery.value = '';
                    // @ts-ignore
                    [eventTypeQuery, eventTypeQuery, eventTypeQuery, providerFilter, providerFilter,];
                } },
            type: "button",
            ...{ class: "text-xs text-slate-500 underline hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['underline']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:text-slate-200']} */ ;
    }
    if (loading.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-4 text-sm text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    }
    else if (filteredWebhookEvents.value.length === 0) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-4 rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-dashed']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-8']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        (webhookEvents.value.length === 0 ? 'No events yet. Events appear here once a provider sends a webhook.' : 'No events match this filter.');
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.ul, __VLS_intrinsics.ul)({
            ...{ class: "mt-4 space-y-2" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-2']} */ ;
        const __VLS_37 = __VLS_tryAsConstant((filteredWebhookEvents.value));
        for (const [event] of __VLS_vFor(__VLS_nonNull(__VLS_37))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({
                key: (event.id),
                ...{ class: "overflow-hidden rounded-xl border" },
                ...{ class: (__VLS_unwrap(rowBorder, {})[0](event)) },
            });
            /** @type {__VLS_StyleScopedClasses['overflow-hidden']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!!(loading.value))
                            throw 0;
                        if (!!(filteredWebhookEvents.value.length === 0))
                            throw 0;
                        return (__VLS_unwrap(toggleExpand, {})[0](event.id));
                        // @ts-ignore
                        [loading, filteredWebhookEvents, filteredWebhookEvents, webhookEvents, rowBorder, toggleExpand,];
                    } },
                type: "button",
                ...{ class: "flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800/40']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold" },
                ...{ class: (__VLS_unwrap(stateTag, {})[0](event)) },
            });
            /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            (DELIVERY_LABELS.value[event.delivery_state] ?? event.status);
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "text-sm font-medium text-slate-900 dark:text-slate-100" },
            });
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
            (__VLS_unwrap(providerLabel, {})[0](event.provider));
            if (__VLS_unwrap(eventType, {})[0](event)) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-slate-500 dark:text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
                (__VLS_unwrap(readableType, {})[0](__VLS_unwrap(eventType, {})[0](event)));
            }
            if (__VLS_unwrap(customerEmail, {})[0](event)) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "font-mono text-xs text-slate-500 dark:text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
                (__VLS_unwrap(customerEmail, {})[0](event));
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "ml-auto flex shrink-0 items-center gap-3 text-xs text-slate-500 dark:text-slate-400" },
            });
            /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
            (__VLS_unwrap(formatTs, {})[0](event.created_at));
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
            (event.attempts);
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4 transition-transform" },
                ...{ class: (expandedIds.value.has(event.id) ? 'rotate-180' : '') },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M19 9l-7 7-7-7",
            });
            if (expandedIds.value.has(event.id)) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "space-y-4 border-t border-slate-100 bg-slate-50 px-4 py-4 dark:border-slate-800 dark:bg-slate-800/40" },
                });
                /** @type {__VLS_StyleScopedClasses['space-y-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
                if (event.last_error) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                        ...{ class: "rounded-lg border border-rose-200 bg-rose-50 px-3 py-3 dark:border-rose-500/30 dark:bg-rose-500/10" },
                    });
                    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                    /** @type {__VLS_StyleScopedClasses['border']} */ ;
                    /** @type {__VLS_StyleScopedClasses['border-rose-200']} */ ;
                    /** @type {__VLS_StyleScopedClasses['bg-rose-50']} */ ;
                    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                    /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/30']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:bg-rose-500/10']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                        ...{ class: "mb-1 text-xs font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400" },
                    });
                    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
                    /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-rose-600']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.pre, __VLS_intrinsics.pre)({
                        ...{ class: "whitespace-pre-wrap break-all font-mono text-xs text-rose-800 dark:text-rose-300" },
                    });
                    /** @type {__VLS_StyleScopedClasses['whitespace-pre-wrap']} */ ;
                    /** @type {__VLS_StyleScopedClasses['break-all']} */ ;
                    /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-rose-800']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
                    (event.last_error);
                    if (__VLS_unwrap(nextStep, {})[0](event)) {
                        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                            ...{ class: "mt-2 text-sm text-rose-900 dark:text-rose-200" },
                        });
                        /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
                        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                        /** @type {__VLS_StyleScopedClasses['text-rose-900']} */ ;
                        /** @type {__VLS_StyleScopedClasses['dark:text-rose-200']} */ ;
                        (__VLS_unwrap(nextStep, {})[0](event));
                    }
                }
                if (__VLS_unwrap(canReplayEvent, {})[0](event)) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
                    let __VLS_38;
                    /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
                    UiButton;
                    // @ts-ignore
                    const __VLS_39 = __VLS_asFunctionalComponent1(__VLS_38, new {}({
                        // @ts-ignore
                        ...{ 'onClick': {} },
                        // @ts-ignore
                        variant: "default",
                        // @ts-ignore
                        size: "sm",
                        // @ts-ignore
                        disabled: (replaying.value[event.id]),
                    }));
                    const __VLS_40 = __VLS_39({
                        ...{ 'onClick': {} },
                        variant: "default",
                        size: "sm",
                        disabled: (replaying.value[event.id]),
                    }, ...__VLS_functionalComponentArgsRest(__VLS_39));
                    let __VLS_43;
                    const __VLS_44 = {
                        /** @type {typeof __VLS_43.click} */
                        onClick: (...[$event]) => {
                            void $event;
                            if (!!(loading.value))
                                throw 0;
                            if (!!(filteredWebhookEvents.value.length === 0))
                                throw 0;
                            if (!(expandedIds.value.has(event.id)))
                                throw 0;
                            if (!(__VLS_unwrap(canReplayEvent, {})[0](event)))
                                throw 0;
                            return (confirmingReplay.value = event);
                            // @ts-ignore
                            [stateTag, DELIVERY_LABELS, providerLabel, eventType, eventType, readableType, customerEmail, customerEmail, formatTs, expandedIds, expandedIds, nextStep, nextStep, canReplayEvent, replaying, confirmingReplay,];
                        },
                    };
                    void __VLS_44;
                    var __VLS_41;
                    var __VLS_42;
                    const { default: __VLS_45 } = __VLS_nonNull(__VLS_41.slots);
                    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                        ...{ class: "mr-1.5 h-3.5 w-3.5" },
                        viewBox: "0 0 24 24",
                        fill: "none",
                        'aria-hidden': "true",
                    });
                    /** @type {__VLS_StyleScopedClasses['mr-1.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                        d: "M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4",
                        stroke: "currentColor",
                        'stroke-width': "2",
                        'stroke-linecap': "round",
                        'stroke-linejoin': "round",
                    });
                    (replaying.value[event.id] ? 'Replaying...' : 'Replay event');
                    // @ts-ignore
                    [replaying,];
                }
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "grid grid-cols-2 gap-x-6 gap-y-1 text-xs" },
                });
                /** @type {__VLS_StyleScopedClasses['grid']} */ ;
                /** @type {__VLS_StyleScopedClasses['grid-cols-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-x-6']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-y-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "font-mono text-slate-700 dark:text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                (event.id);
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-slate-500 dark:text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-slate-700 dark:text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                (event.max_attempts ? `${event.attempts} of ${event.max_attempts}` : event.attempts);
                if (event.next_attempt_at) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "text-slate-400 dark:text-slate-500" },
                    });
                    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "text-slate-700 dark:text-slate-300" },
                    });
                    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                    (__VLS_unwrap(formatTs, {})[0](event.next_attempt_at));
                }
                if (event.dead_lettered_at) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "text-slate-400 dark:text-slate-500" },
                    });
                    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "text-slate-700 dark:text-slate-300" },
                    });
                    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                    (__VLS_unwrap(formatTs, {})[0](event.dead_lettered_at));
                }
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-slate-700 dark:text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                (__VLS_unwrap(formatTs, {})[0](event.created_at));
                if (event.updated_at !== event.created_at) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "text-slate-400 dark:text-slate-500" },
                    });
                    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "text-slate-700 dark:text-slate-300" },
                    });
                    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                    (__VLS_unwrap(formatTs, {})[0](event.updated_at));
                }
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
                /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.pre, __VLS_intrinsics.pre)({
                    ...{ class: "max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['max-h-72']} */ ;
                /** @type {__VLS_StyleScopedClasses['overflow-auto']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-950']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                (JSON.stringify(event.payload_snapshot, null, 2));
            }
            // @ts-ignore
            [formatTs, formatTs, formatTs, formatTs,];
        }
    }
    let __VLS_46;
    /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
    UiCard;
    // @ts-ignore
    const __VLS_47 = __VLS_asFunctionalComponent1(__VLS_46, new {}({
        // @ts-ignore
        title: "Audit log",
        // @ts-ignore
        description: "Configuration changes and team activity.",
    }));
    const __VLS_48 = __VLS_47({
        title: "Audit log",
        description: "Configuration changes and team activity.",
    }, ...__VLS_functionalComponentArgsRest(__VLS_47));
    var __VLS_49;
    const { default: __VLS_51 } = __VLS_nonNull(__VLS_49.slots);
    __VLS_asFunctionalElement1(__VLS_intrinsics.form, __VLS_intrinsics.form)({
        ...{ onSubmit: (__VLS_unwrap(loadAudit, {})[0]) },
        ...{ class: "grid gap-3 md:grid-cols-4" },
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:grid-cols-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        ...{ class: "pg-input" },
    });
    (auditFilters.value.event_type);
    /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        ...{ class: "pg-input" },
    });
    (auditFilters.value.target_type);
    /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        type: "datetime-local",
        ...{ class: "pg-input" },
    });
    (auditFilters.value.created_at_from);
    /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        type: "datetime-local",
        ...{ class: "pg-input" },
    });
    (auditFilters.value.created_at_to);
    /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "md:col-span-4" },
    });
    /** @type {__VLS_StyleScopedClasses['md:col-span-4']} */ ;
    let __VLS_52;
    /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
    UiButton;
    // @ts-ignore
    const __VLS_53 = __VLS_asFunctionalComponent1(__VLS_52, new {}({
        // @ts-ignore
        type: "submit",
        // @ts-ignore
        variant: "primary",
        // @ts-ignore
        disabled: (auditLoading.value),
    }));
    const __VLS_54 = __VLS_53({
        type: "submit",
        variant: "primary",
        disabled: (auditLoading.value),
    }, ...__VLS_functionalComponentArgsRest(__VLS_53));
    var __VLS_55;
    const { default: __VLS_57 } = __VLS_nonNull(__VLS_55.slots);
    (auditLoading.value ? 'Loading...' : 'Apply filters');
    // @ts-ignore
    [loadAudit, auditFilters, auditFilters, auditFilters, auditFilters, auditLoading, auditLoading,];
    if (!auditLoading.value && auditEvents.value.length) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.ul, __VLS_intrinsics.ul)({
            ...{ class: "mt-4 space-y-2" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-2']} */ ;
        const __VLS_58 = __VLS_tryAsConstant((auditEvents.value));
        for (const [event] of __VLS_vFor(__VLS_nonNull(__VLS_58))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({
                key: (event.id),
                ...{ class: "rounded-lg border border-slate-200 px-3 py-2.5 text-sm dark:border-slate-800" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex items-center justify-between gap-2" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "font-medium text-slate-900 dark:text-slate-100" },
            });
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
            (event.event_type);
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "shrink-0 text-xs text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            (__VLS_unwrap(formatTs, {})[0](event.created_at));
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-0.5 text-xs text-slate-500 dark:text-slate-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            (event.target_type);
            if (event.target_id) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
                (event.target_id);
            }
            // @ts-ignore
            [auditLoading, auditEvents, auditEvents, formatTs,];
        }
    }
    else if (!auditLoading.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-4 text-sm text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    }
    // @ts-ignore
    [auditLoading,];
    if (confirmingReplay.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(confirmingReplay.value))
                        throw 0;
                    return (confirmingReplay.value = null);
                    // @ts-ignore
                    [confirmingReplay, confirmingReplay,];
                } },
            ...{ class: "fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" },
        });
        /** @type {__VLS_StyleScopedClasses['fixed']} */ ;
        /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-900/60']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['max-w-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-2xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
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
        (__VLS_unwrap(providerLabel, {})[0](confirmingReplay.value.provider));
        (__VLS_unwrap(readableType, {})[0](__VLS_unwrap(eventType, {})[0](confirmingReplay.value)));
        (confirmingReplay.value.id);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800/50" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/50']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "font-medium text-slate-800 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.ul, __VLS_intrinsics.ul)({
            ...{ class: "mt-2 list-inside list-disc space-y-1 text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['list-inside']} */ ;
        /** @type {__VLS_StyleScopedClasses['list-disc']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
        if (confirmingReplay.value.verification_failed) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-3 font-medium text-amber-700 dark:text-amber-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-3 text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-4 text-sm text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-6 flex justify-end gap-3" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-end']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        let __VLS_59;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_60 = __VLS_asFunctionalComponent1(__VLS_59, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "ghost",
            // @ts-ignore
            size: "sm",
        }));
        const __VLS_61 = __VLS_60({
            ...{ 'onClick': {} },
            variant: "ghost",
            size: "sm",
        }, ...__VLS_functionalComponentArgsRest(__VLS_60));
        let __VLS_64;
        const __VLS_65 = {
            /** @type {typeof __VLS_64.click} */
            onClick: (...[$event]) => {
                void $event;
                if (!(confirmingReplay.value))
                    throw 0;
                return (confirmingReplay.value = null);
                // @ts-ignore
                [providerLabel, confirmingReplay, confirmingReplay, confirmingReplay, confirmingReplay, confirmingReplay, readableType, eventType,];
            },
        };
        void __VLS_65;
        var __VLS_62;
        var __VLS_63;
        const { default: __VLS_66 } = __VLS_nonNull(__VLS_62.slots);
        let __VLS_67;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_68 = __VLS_asFunctionalComponent1(__VLS_67, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "primary",
            // @ts-ignore
            size: "sm",
        }));
        const __VLS_69 = __VLS_68({
            ...{ 'onClick': {} },
            variant: "primary",
            size: "sm",
        }, ...__VLS_functionalComponentArgsRest(__VLS_68));
        let __VLS_72;
        const __VLS_73 = {
            /** @type {typeof __VLS_72.click} */
            onClick: (...[$event]) => {
                void $event;
                if (!(confirmingReplay.value))
                    throw 0;
                return (__VLS_unwrap(replay, {})[0](confirmingReplay.value));
                // @ts-ignore
                [replay, confirmingReplay,];
            },
        };
        void __VLS_73;
        var __VLS_70;
        var __VLS_71;
        const { default: __VLS_74 } = __VLS_nonNull(__VLS_70.slots);
    }
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
