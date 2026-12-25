/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, onMounted, reactive, ref, watch } from 'vue';
import AppShell from '../components/AppShell.vue';
import CopyButton from '../components/CopyButton.vue';
import UpgradeBanner from '../components/UpgradeBanner.vue';
import { PageHeader, UiCard, UiButton, FormField, ProviderLogo, StatusPill } from '../components/ui';
import { webhookUrl as buildWebhookUrl } from '../lib/publicUrls';
import { ApiHttpError, disconnectIntegration, getIntegrationConfig, getPolarProducts, listMappings, registerIntegrationWebhooks, runIntegrationHealthCheck, setIntegrationCredentials, updateIntegrationConfig, } from '../lib/api';
import { CONNECTION_PROVIDERS, WEBHOOK_URL_HINT } from '../lib/connectionProviders';
import { isPlanLimitError, planKeyFromError } from '../lib/planUpgrade';
import { useSessionStore } from '../stores/session';
const { defineProps, } = {};
const props = defineProps();
const session = useSessionStore();
const meta = computed(() => CONNECTION_PROVIDERS[props.provider]);
const loading = ref(false);
const errorMessage = ref(null);
const errorMessagePlan = ref(null);
const saving = ref(false);
const saved = ref(false);
// A fresh form starts neutral. Rose only once a save has actually failed,
// not before anybody has typed anything (PG-402).
const saveFailed = ref(false);
const healthChecking = ref(false);
const latestHealth = ref();
const webhookRegistrationMessage = ref(null);
const webhookRegistrationOk = ref(true);
const config = reactive({
    provider_key: props.provider,
    enabled: false,
    provider_type: props.provider,
    metadata: {},
});
// Per-field state keyed by the credential key. `form` holds the newly-typed
// value, `stored` whether a saved secret exists (→ show dots), `editing`
// whether the user chose to overwrite a stored value.
const form = reactive({});
const stored = reactive({});
const editing = reactive({});
// Polar rename banner.
const hasPendingRename = ref(false);
const renameConfirmed = ref(false);
const canWrite = computed(() => {
    const r = session.activeMembership?.role;
    return r === 'owner' || r === 'admin';
});
// Empty string until the tenant's key is actually known. The URL is worthless
// without it, and the previous `?? ''` fallback rendered a copyable URL ending
// in a bare "&key=" that the provider then rejected (PG-219). The template
// shows a retry in place of the field rather than a URL that cannot work.
const webhookUrl = computed(() => session.webhookSecret
    ? buildWebhookUrl(props.provider, session.activeTenantSlug ?? '', session.webhookSecret)
    : '');
const pendingRenameKey = computed(() => session.activeTenantSlug ? `payglue:pending-rename:${session.activeTenantSlug}` : null);
const context = () => {
    if (!session.activeTenantSlug || !session.idToken)
        throw new ApiHttpError('Missing context.', 400);
    return { tenantSlug: session.activeTenantSlug, idToken: session.idToken };
};
const resetFieldState = () => {
    for (const field of meta.value.fields) {
        form[field.key] = '';
        stored[field.key] = false;
        editing[field.key] = false;
    }
};
const load = async () => {
    loading.value = true;
    resetFieldState();
    try {
        const { tenantSlug, idToken } = context();
        const c = await getIntegrationConfig(tenantSlug, idToken, meta.value.key);
        Object.assign(config, c);
        const h = c.metadata.health;
        if (h && typeof h.ok === 'boolean')
            latestHealth.value = h;
        const maskedKeys = c.metadata?.credential_ref?.masked_keys ?? [];
        for (const field of meta.value.fields) {
            if (field.detect === 'credential_ref')
                stored[field.key] = maskedKeys.includes(field.key);
            else if (field.detect === 'polar_token')
                stored[field.key] = false; // resolved below
            else
                stored[field.key] = config.enabled; // 'enabled' (webhook/signing secret)
        }
        // Polar's API token is detected via the products endpoint, not masked_keys.
        if (meta.value.fields.some((f) => f.detect === 'polar_token')) {
            try {
                const products = await getPolarProducts(tenantSlug, idToken);
                for (const field of meta.value.fields) {
                    if (field.detect === 'polar_token')
                        stored[field.key] = products.has_token;
                }
            }
            catch { /* token check is non-critical */ }
        }
        if (meta.value.renameBanner && pendingRenameKey.value) {
            hasPendingRename.value = localStorage.getItem(pendingRenameKey.value) === '1';
        }
    }
    catch (e) {
        if (e instanceof ApiHttpError && e.status === 404)
            return;
        errorMessage.value = e instanceof Error ? e.message : 'Unable to load.';
    }
    finally {
        loading.value = false;
    }
};
const dismissRenameWarning = () => {
    if (pendingRenameKey.value)
        localStorage.removeItem(pendingRenameKey.value);
    hasPendingRename.value = false;
};
const showSaveButton = computed(() => {
    if (!config.enabled)
        return true;
    // Saving again registers the webhooks again, so it stays useful when
    // every field is already stored.
    if (meta.value.registersWebhooks)
        return true;
    if (meta.value.fields.some((f) => editing[f.key] || (form[f.key] ?? '').trim()))
        return true;
    return false;
});
// Gumroad (and any provider that registers webhooks server-side) reports
// the registration outcome -- surface it.
const showWebhookRegistration = (reg) => {
    if (!reg || !(reg.registered?.length || reg.failed?.length))
        return;
    if (reg.failed?.length) {
        webhookRegistrationOk.value = false;
        webhookRegistrationMessage.value = reg.detail
            ? `The webhook could not be set up: ${reg.detail}`
            : `Some webhook events could not be registered: ${reg.failed.join(', ')}.`;
    }
    else {
        webhookRegistrationOk.value = true;
        webhookRegistrationMessage.value = 'Webhook events registered automatically.';
    }
};
const save = async () => {
    if (!canWrite.value)
        return;
    saving.value = true;
    errorMessage.value = null;
    errorMessagePlan.value = null;
    disconnectedMessage.value = null;
    webhookRegistrationMessage.value = null;
    try {
        const required = meta.value.requireOnFirstSave;
        if (required && !config.enabled && !(form[required] ?? '').trim()) {
            const label = meta.value.fields.find((f) => f.key === required)?.label ?? 'This field';
            throw new Error(`${label} is required.`);
        }
        const { tenantSlug, idToken } = context();
        await updateIntegrationConfig(tenantSlug, idToken, meta.value.key, {
            enabled: true,
            provider_type: meta.value.key,
            metadata: config.metadata ?? {},
        });
        const creds = {};
        for (const field of meta.value.fields) {
            const v = (form[field.key] ?? '').trim();
            if (v)
                creds[field.key] = v;
        }
        if (Object.keys(creds).length > 0) {
            // Merge always-on / derived credentials (PayPal sandbox flag, Paddle
            // sandbox-from-prefix) exactly as the old per-provider views did.
            Object.assign(creds, meta.value.staticCreds ?? {});
            if (meta.value.computeCreds)
                Object.assign(creds, meta.value.computeCreds(form));
            const result = await setIntegrationCredentials(tenantSlug, idToken, meta.value.key, creds);
            const maskedKeys = result.credential_ref?.masked_keys ?? [];
            // Keep the page's copy current, so a second Save without a reload does
            // not send metadata from before this one.
            if (result.credential_ref)
                config.metadata = { ...(config.metadata ?? {}), credential_ref: result.credential_ref };
            for (const field of meta.value.fields) {
                if (field.detect === 'credential_ref')
                    stored[field.key] = maskedKeys.includes(field.key);
                else if (field.detect === 'polar_token' && (form[field.key] ?? '').trim())
                    stored[field.key] = true;
            }
            showWebhookRegistration(result.webhook_registration);
        }
        else if (meta.value.registersWebhooks && config.enabled) {
            const result = await registerIntegrationWebhooks(tenantSlug, idToken, meta.value.key);
            showWebhookRegistration(result.webhook_registration);
        }
        config.enabled = true;
        for (const field of meta.value.fields) {
            form[field.key] = '';
            editing[field.key] = false;
            if (field.detect === 'enabled')
                stored[field.key] = true;
        }
        saved.value = true;
        saveFailed.value = false;
        setTimeout(() => { saved.value = false; }, 3000);
    }
    catch (e) {
        saveFailed.value = true;
        errorMessage.value = e instanceof Error ? e.message : 'Unable to save.';
        errorMessagePlan.value = isPlanLimitError(e) ? planKeyFromError(e) : null;
    }
    finally {
        saving.value = false;
    }
};
const NUMBER_WORDS = ['', 'one', 'two', 'three', 'four', 'five'];
const freshFormHint = computed(() => {
    const required = meta.value.fields.filter((field) => !field.optional).length;
    if (required <= 1)
        return 'Not connected yet. Fill in the field and save.';
    return `Not connected yet. Fill in the ${NUMBER_WORDS[required] ?? required} fields and save.`;
});
const runHealthCheck = async () => {
    if (!canWrite.value)
        return;
    healthChecking.value = true;
    errorMessage.value = null;
    try {
        const { tenantSlug, idToken } = context();
        if (!config.provider_key) {
            await updateIntegrationConfig(tenantSlug, idToken, meta.value.key, { enabled: true, provider_type: meta.value.key, metadata: {} });
        }
        latestHealth.value = await runIntegrationHealthCheck(tenantSlug, idToken, meta.value.key);
        setTimeout(() => { latestHealth.value = undefined; }, 5000);
    }
    catch (e) {
        errorMessage.value = e instanceof Error ? e.message : 'Health check failed.';
    }
    finally {
        healthChecking.value = false;
    }
};
// Disconnect: deletes the stored credentials and the connection, so the page
// is empty again. Asks first and says what stays: mappings and embeds are kept
// for a later reconnect, members already in Ghost keep their access.
const confirmingDisconnect = ref(false);
const disconnecting = ref(false);
const disconnectedMessage = ref(null);
const affectedMappings = ref(null);
const hasConnection = computed(() => config.enabled || meta.value.fields.some((f) => stored[f.key]));
const askDisconnect = async () => {
    affectedMappings.value = null;
    confirmingDisconnect.value = true;
    try {
        const { tenantSlug, idToken } = context();
        const mappings = await listMappings(tenantSlug, idToken);
        affectedMappings.value = mappings.filter((m) => m.payment_provider === meta.value.key).length;
    }
    catch { /* the count is informative only */ }
};
const disconnect = async () => {
    if (!canWrite.value)
        return;
    disconnecting.value = true;
    errorMessage.value = null;
    try {
        const { tenantSlug, idToken } = context();
        await disconnectIntegration(tenantSlug, idToken, meta.value.key);
        Object.assign(config, { provider_key: props.provider, enabled: false, provider_type: props.provider, metadata: {} });
        resetFieldState();
        latestHealth.value = undefined;
        webhookRegistrationMessage.value = null;
        confirmingDisconnect.value = false;
        disconnectedMessage.value = `${meta.value.name} is disconnected and the saved keys are deleted. Remove the webhook and the API key in your ${meta.value.name} dashboard as well.`;
    }
    catch (e) {
        confirmingDisconnect.value = false;
        errorMessage.value = e instanceof Error ? e.message : 'Unable to disconnect.';
    }
    finally {
        disconnecting.value = false;
    }
};
const startEditing = (key) => {
    editing[key] = true;
    form[key] = '';
};
// Deliberately not part of load(). The webhook secret is tenant-level and has
// nothing to do with this provider's config, but it used to be fetched as the
// last statement of load()'s try block -- so a provider that had never been
// configured 404'd on the config and returned early, skipping the fetch and
// leaving the webhook URL with an empty "&key=" (PG-219). That hit every
// first-time setup, on all eight providers, and looked fine until the provider
// rejected the webhook.
const loadWebhookSecret = () => {
    void session.getWebhookSecret();
};
onMounted(() => {
    load();
    loadWebhookSecret();
});
// Re-load when navigating between providers without unmounting the view.
watch(() => props.provider, () => {
    Object.assign(config, { provider_key: props.provider, enabled: false, provider_type: props.provider, metadata: {} });
    latestHealth.value = undefined;
    errorMessage.value = null;
    webhookRegistrationMessage.value = null;
    disconnectedMessage.value = null;
    confirmingDisconnect.value = false;
    hasPendingRename.value = false;
    load();
    // Cached per tenant in the store, so this is a no-op once loaded -- but it
    // gives a failed earlier fetch another chance instead of staying broken.
    loadWebhookSecret();
});
const __VLS_ctx = {
    ...{},
    ...{},
    ...{},
};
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
    hasPendingRename: {},
    meta: {},
    webhookUrl: {},
    renameConfirmed: {},
    canWrite: {},
    errorMessage: {},
    errorMessagePlan: {},
    loading: {},
    config: {},
    session: {},
    stored: {},
    editing: {},
    form: {},
    saveFailed: {},
    disconnectedMessage: {},
    webhookRegistrationMessage: {},
    webhookRegistrationOk: {},
    healthChecking: {},
    hasConnection: {},
    showSaveButton: {},
    saving: {},
    saved: {},
    latestHealth: {},
    confirmingDisconnect: {},
    affectedMappings: {},
    disconnecting: {},
});
const __VLS_template = () => {
    const { hasPendingRename, meta, webhookUrl, renameConfirmed, canWrite, errorMessage, errorMessagePlan, loading, config, session, stored, editing, form, saveFailed, disconnectedMessage, webhookRegistrationMessage, webhookRegistrationOk, healthChecking, hasConnection, showSaveButton, saving, saved, latestHealth, confirmingDisconnect, affectedMappings, disconnecting } = __VLS_dotValueBindings();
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
    if (hasPendingRename.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-amber-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-amber-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-amber-500/40']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-amber-500/10']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-start gap-3" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "mt-0.5 h-5 w-5 shrink-0 text-amber-500" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-500']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex-1" },
        });
        /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "font-semibold text-amber-900 dark:text-amber-200" },
        });
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-200']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-1 text-sm text-amber-800 dark:text-amber-300/90" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-300/90']} */ ;
        (meta.value.name);
        if (webhookUrl.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.code, __VLS_intrinsics.code)({
                ...{ class: "mt-2 block rounded-lg bg-amber-100 px-3 py-1.5 font-mono text-xs text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-amber-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-amber-500/20']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-200']} */ ;
            (webhookUrl.value);
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-2 text-sm text-amber-800 dark:text-amber-300/90" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-300/90']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "mt-3 flex cursor-pointer items-center gap-2" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            ...{ onChange: (...[$event]) => {
                    void $event;
                    if (!(hasPendingRename.value))
                        throw 0;
                    return (renameConfirmed.value && __VLS_unwrap(dismissRenameWarning, {})[0]());
                    // @ts-ignore
                    [hasPendingRename, meta, webhookUrl, webhookUrl, renameConfirmed, dismissRenameWarning,];
                } },
            type: "checkbox",
            ...{ class: "h-4 w-4 accent-amber-600" },
        });
        (renameConfirmed.value);
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['accent-amber-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-sm text-amber-900 dark:text-amber-200" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-200']} */ ;
        (meta.value.name);
    }
    let __VLS_6;
    /** @ts-ignore @type { | typeof PageHeader | typeof PageHeader} */
    PageHeader;
    // @ts-ignore
    const __VLS_7 = __VLS_asFunctionalComponent1(__VLS_6, new {}({
        // @ts-ignore
        title: (meta.value.name),
        // @ts-ignore
        description: (meta.value.blurb),
    }));
    const __VLS_8 = __VLS_7({
        title: (meta.value.name),
        description: (meta.value.blurb),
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
            provider: (meta.value.key),
            // @ts-ignore
            size: "md",
        }));
        const __VLS_15 = __VLS_14({
            provider: (meta.value.key),
            size: "md",
        }, ...__VLS_functionalComponentArgsRest(__VLS_14));
        // @ts-ignore
        [renameConfirmed, meta, meta, meta, meta,];
    }
    if (!canWrite.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-amber-600 dark:text-amber-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
    }
    if (errorMessage.value && errorMessagePlan.value) {
        const __VLS_18 = UpgradeBanner;
        // @ts-ignore
        const __VLS_19 = __VLS_asFunctionalComponent1(__VLS_18, new {}({
            // @ts-ignore
            message: (errorMessage.value),
            // @ts-ignore
            planKey: (errorMessagePlan.value),
        }));
        const __VLS_20 = __VLS_19({
            message: (errorMessage.value),
            planKey: (errorMessagePlan.value),
        }, ...__VLS_functionalComponentArgsRest(__VLS_19));
    }
    else if (errorMessage.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm text-rose-600 dark:text-rose-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-rose-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
        (errorMessage.value);
    }
    if (loading.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "px-1 text-sm text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['px-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    }
    if (!loading.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid gap-5 lg:grid-cols-3" },
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['lg:grid-cols-3']} */ ;
        let __VLS_23;
        /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
        UiCard;
        // @ts-ignore
        const __VLS_24 = __VLS_asFunctionalComponent1(__VLS_23, new {}({
            // @ts-ignore
            ...{ class: "lg:col-span-2" },
        }));
        const __VLS_25 = __VLS_24({
            ...{ class: "lg:col-span-2" },
        }, ...__VLS_functionalComponentArgsRest(__VLS_24));
        /** @type {__VLS_StyleScopedClasses['lg:col-span-2']} */ ;
        var __VLS_26;
        const { default: __VLS_28 } = __VLS_nonNull(__VLS_26.slots);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "space-y-4" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-b']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['pb-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({
            ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        (meta.value.name);
        let __VLS_29;
        /** @ts-ignore @type { | typeof StatusPill | typeof StatusPill} */
        StatusPill;
        // @ts-ignore
        const __VLS_30 = __VLS_asFunctionalComponent1(__VLS_29, new {}({
            // @ts-ignore
            tone: (config.value.enabled ? 'good' : 'neutral'),
            // @ts-ignore
            dot: true,
        }));
        const __VLS_31 = __VLS_30({
            tone: (config.value.enabled ? 'good' : 'neutral'),
            dot: true,
        }, ...__VLS_functionalComponentArgsRest(__VLS_30));
        var __VLS_32;
        const { default: __VLS_34 } = __VLS_nonNull(__VLS_32.slots);
        (config.value.enabled ? 'Connected' : 'Not connected yet');
        // @ts-ignore
        [canWrite, errorMessage, errorMessage, errorMessage, errorMessage, errorMessagePlan, errorMessagePlan, loading, loading, meta, config, config,];
        let __VLS_35;
        /** @ts-ignore @type { | typeof FormField | typeof FormField} */
        FormField;
        // @ts-ignore
        const __VLS_36 = __VLS_asFunctionalComponent1(__VLS_35, new {}({
            // @ts-ignore
            label: "Webhook URL",
            // @ts-ignore
            hint: (meta.value.registersWebhooks ? undefined : (meta.value.webhookUrlHint ?? __VLS_unwrap(WEBHOOK_URL_HINT, {})[0])),
        }));
        const __VLS_37 = __VLS_36({
            label: "Webhook URL",
            hint: (meta.value.registersWebhooks ? undefined : (meta.value.webhookUrlHint ?? __VLS_unwrap(WEBHOOK_URL_HINT, {})[0])),
        }, ...__VLS_functionalComponentArgsRest(__VLS_36));
        var __VLS_38;
        const { default: __VLS_40 } = __VLS_nonNull(__VLS_38.slots);
        if (webhookUrl.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex gap-2" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                value: (webhookUrl.value),
                readonly: true,
                ...{ class: "pg-input pg-mono" },
            });
            /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
            /** @type {__VLS_StyleScopedClasses['pg-mono']} */ ;
            if (!meta.value.registersWebhooks) {
                const __VLS_41 = CopyButton;
                // @ts-ignore
                const __VLS_42 = __VLS_asFunctionalComponent1(__VLS_41, new {}({
                    // @ts-ignore
                    text: (webhookUrl.value),
                }));
                const __VLS_43 = __VLS_42({
                    text: (webhookUrl.value),
                }, ...__VLS_functionalComponentArgsRest(__VLS_42));
            }
        }
        if (webhookUrl.value && meta.value.registersWebhooks) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-2 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-sm text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-indigo-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-indigo-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-indigo-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-indigo-900/50']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-indigo-950/40']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-indigo-200']} */ ;
            (meta.value.webhookUrlHint);
        }
        if (!webhookUrl.value) {
            if (session.value.webhookSecretError) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "flex items-center gap-3" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-sm text-rose-600 dark:text-rose-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-rose-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
                let __VLS_46;
                /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
                UiButton;
                // @ts-ignore
                const __VLS_47 = __VLS_asFunctionalComponent1(__VLS_46, new {}({
                    // @ts-ignore
                    ...{ 'onClick': {} },
                    // @ts-ignore
                    size: "sm",
                    // @ts-ignore
                    variant: "default",
                    // @ts-ignore
                    ...{ class: "shrink-0" },
                }));
                const __VLS_48 = __VLS_47({
                    ...{ 'onClick': {} },
                    size: "sm",
                    variant: "default",
                    ...{ class: "shrink-0" },
                }, ...__VLS_functionalComponentArgsRest(__VLS_47));
                let __VLS_51;
                const __VLS_52 = {
                    /** @type {typeof __VLS_51.click} */
                    onClick: (__VLS_unwrap(loadWebhookSecret, {})[0]),
                };
                void __VLS_52;
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                var __VLS_49;
                var __VLS_50;
                const { default: __VLS_53 } = __VLS_nonNull(__VLS_49.slots);
                // @ts-ignore
                [meta, meta, meta, meta, meta, WEBHOOK_URL_HINT, webhookUrl, webhookUrl, webhookUrl, webhookUrl, webhookUrl, session, loadWebhookSecret,];
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-sm text-slate-500 dark:text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            }
        }
        const __VLS_54 = __VLS_tryAsConstant((meta.value.fields));
        for (const [field] of __VLS_vFor(__VLS_nonNull(__VLS_54))) {
            let __VLS_55;
            /** @ts-ignore @type { | typeof FormField | typeof FormField} */
            FormField;
            // @ts-ignore
            const __VLS_56 = __VLS_asFunctionalComponent1(__VLS_55, new {}({
                // @ts-ignore
                key: (field.key),
                // @ts-ignore
                label: (field.label),
                // @ts-ignore
                optional: (field.optional),
                // @ts-ignore
                hint: (field.hint),
            }));
            const __VLS_57 = __VLS_56({
                key: (field.key),
                label: (field.label),
                optional: (field.optional),
                hint: (field.hint),
            }, ...__VLS_functionalComponentArgsRest(__VLS_56));
            var __VLS_58;
            const { default: __VLS_60 } = __VLS_nonNull(__VLS_58.slots);
            if (stored.value[field.key] && !editing.value[field.key]) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "flex items-center gap-2" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "pg-input pg-dots flex-1" },
                });
                /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
                /** @type {__VLS_StyleScopedClasses['pg-dots']} */ ;
                /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
                if (canWrite.value) {
                    let __VLS_61;
                    /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
                    UiButton;
                    // @ts-ignore
                    const __VLS_62 = __VLS_asFunctionalComponent1(__VLS_61, new {}({
                        // @ts-ignore
                        ...{ 'onClick': {} },
                        // @ts-ignore
                        size: "sm",
                        // @ts-ignore
                        variant: "default",
                    }));
                    const __VLS_63 = __VLS_62({
                        ...{ 'onClick': {} },
                        size: "sm",
                        variant: "default",
                    }, ...__VLS_functionalComponentArgsRest(__VLS_62));
                    let __VLS_66;
                    const __VLS_67 = {
                        /** @type {typeof __VLS_66.click} */
                        onClick: (...[$event]) => {
                            void $event;
                            if (!(!loading.value))
                                throw 0;
                            if (!(stored.value[field.key] && !editing.value[field.key]))
                                throw 0;
                            if (!(canWrite.value))
                                throw 0;
                            return (__VLS_unwrap(startEditing, {})[0](field.key));
                            // @ts-ignore
                            [meta, stored, editing, canWrite, startEditing,];
                        },
                    };
                    void __VLS_67;
                    var __VLS_64;
                    var __VLS_65;
                    const { default: __VLS_68 } = __VLS_nonNull(__VLS_64.slots);
                }
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                    type: (field.inputType ?? 'password'),
                    placeholder: (field.placeholder),
                    autocomplete: "off",
                    disabled: (!canWrite.value),
                    ...{ class: "pg-input pg-mono" },
                });
                (form.value[field.key]);
                /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
                /** @type {__VLS_StyleScopedClasses['pg-mono']} */ ;
            }
            // @ts-ignore
            [canWrite, form,];
        }
        if (!config.value.enabled) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex items-center gap-1.5 text-xs" },
                role: "status",
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "inline-block h-2 w-2 rounded-full" },
                ...{ class: (saveFailed.value ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-600') },
            });
            /** @type {__VLS_StyleScopedClasses['inline-block']} */ ;
            /** @type {__VLS_StyleScopedClasses['h-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            if (saveFailed.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "font-medium text-rose-700 dark:text-rose-400" },
                });
                /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
                (meta.value.notConnectedMsg);
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-slate-600 dark:text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                (__VLS_unwrap(freshFormHint, {})[0]);
            }
        }
        if (disconnectedMessage.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-600 dark:text-slate-300" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
            (disconnectedMessage.value);
        }
        if (webhookRegistrationMessage.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs" },
                ...{ class: (webhookRegistrationOk.value ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400') },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            (webhookRegistrationMessage.value);
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex flex-wrap gap-2 pt-1" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['pt-1']} */ ;
        let __VLS_69;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_70 = __VLS_asFunctionalComponent1(__VLS_69, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "default",
            // @ts-ignore
            disabled: (!canWrite.value || healthChecking.value || !config.value.enabled),
            // @ts-ignore
            title: (config.value.enabled ? undefined : 'Save credentials first'),
        }));
        const __VLS_71 = __VLS_70({
            ...{ 'onClick': {} },
            variant: "default",
            disabled: (!canWrite.value || healthChecking.value || !config.value.enabled),
            title: (config.value.enabled ? undefined : 'Save credentials first'),
        }, ...__VLS_functionalComponentArgsRest(__VLS_70));
        let __VLS_74;
        const __VLS_75 = {
            /** @type {typeof __VLS_74.click} */
            onClick: (__VLS_unwrap(runHealthCheck, {})[0]),
        };
        void __VLS_75;
        var __VLS_72;
        var __VLS_73;
        const { default: __VLS_76 } = __VLS_nonNull(__VLS_72.slots);
        (healthChecking.value ? 'Checking...' : 'Run health check');
        // @ts-ignore
        [config, config, config, saveFailed, saveFailed, meta, freshFormHint, disconnectedMessage, disconnectedMessage, webhookRegistrationMessage, webhookRegistrationMessage, webhookRegistrationOk, canWrite, healthChecking, healthChecking, runHealthCheck,];
        if (config.value.enabled) {
            let __VLS_77;
            /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
            UiButton;
            // @ts-ignore
            const __VLS_78 = __VLS_asFunctionalComponent1(__VLS_77, new {}({
                // @ts-ignore
                variant: "accent",
                // @ts-ignore
                to: (`/t/${session.value.activeTenantSlug}/mappings`),
            }));
            const __VLS_79 = __VLS_78({
                variant: "accent",
                to: (`/t/${session.value.activeTenantSlug}/mappings`),
            }, ...__VLS_functionalComponentArgsRest(__VLS_78));
            var __VLS_80;
            const { default: __VLS_82 } = __VLS_nonNull(__VLS_80.slots);
            // @ts-ignore
            [config, session,];
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex gap-2 sm:ml-auto" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['sm:ml-auto']} */ ;
        if (canWrite.value && hasConnection.value) {
            let __VLS_83;
            /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
            UiButton;
            // @ts-ignore
            const __VLS_84 = __VLS_asFunctionalComponent1(__VLS_83, new {}({
                // @ts-ignore
                ...{ 'onClick': {} },
                // @ts-ignore
                variant: "danger",
            }));
            const __VLS_85 = __VLS_84({
                ...{ 'onClick': {} },
                variant: "danger",
            }, ...__VLS_functionalComponentArgsRest(__VLS_84));
            let __VLS_88;
            const __VLS_89 = {
                /** @type {typeof __VLS_88.click} */
                onClick: (__VLS_unwrap(askDisconnect, {})[0]),
            };
            void __VLS_89;
            var __VLS_86;
            var __VLS_87;
            const { default: __VLS_90 } = __VLS_nonNull(__VLS_86.slots);
            // @ts-ignore
            [canWrite, hasConnection, askDisconnect,];
        }
        if (showSaveButton.value) {
            let __VLS_91;
            /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
            UiButton;
            // @ts-ignore
            const __VLS_92 = __VLS_asFunctionalComponent1(__VLS_91, new {}({
                // @ts-ignore
                ...{ 'onClick': {} },
                // @ts-ignore
                variant: "primary",
                // @ts-ignore
                disabled: (!canWrite.value || saving.value),
            }));
            const __VLS_93 = __VLS_92({
                ...{ 'onClick': {} },
                variant: "primary",
                disabled: (!canWrite.value || saving.value),
            }, ...__VLS_functionalComponentArgsRest(__VLS_92));
            let __VLS_96;
            const __VLS_97 = {
                /** @type {typeof __VLS_96.click} */
                onClick: (__VLS_unwrap(save, {})[0]),
            };
            void __VLS_97;
            var __VLS_94;
            var __VLS_95;
            const { default: __VLS_98 } = __VLS_nonNull(__VLS_94.slots);
            (saving.value ? 'Saving...' : saved.value ? 'Saved!' : 'Save credentials');
            // @ts-ignore
            [showSaveButton, canWrite, saving, saving, save, saved,];
        }
        if (latestHealth.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "rounded-xl border p-3 text-sm" },
                ...{ class: (latestHealth.value.ok ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10' : 'border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10') },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['p-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "font-semibold" },
                ...{ class: (latestHealth.value.ok ? 'text-emerald-800 dark:text-emerald-300' : 'text-rose-800 dark:text-rose-300') },
            });
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            (latestHealth.value.ok ? 'Connection established' : 'Connection failed');
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-0.5 text-xs" },
                ...{ class: (latestHealth.value.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400') },
            });
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            (latestHealth.value.message);
        }
        // @ts-ignore
        [latestHealth, latestHealth, latestHealth, latestHealth, latestHealth, latestHealth,];
        let __VLS_99;
        /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
        UiCard;
        // @ts-ignore
        const __VLS_100 = __VLS_asFunctionalComponent1(__VLS_99, new {}({
            // @ts-ignore
            title: "How to set up",
            // @ts-ignore
            description: (`Provider-specific, ${meta.value.steps.length} steps.`),
        }));
        const __VLS_101 = __VLS_100({
            title: "How to set up",
            description: (`Provider-specific, ${meta.value.steps.length} steps.`),
        }, ...__VLS_functionalComponentArgsRest(__VLS_100));
        var __VLS_102;
        const { default: __VLS_104 } = __VLS_nonNull(__VLS_102.slots);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "space-y-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-2.5']} */ ;
        const __VLS_105 = __VLS_tryAsConstant((meta.value.steps));
        for (const [step, i] of __VLS_vFor(__VLS_nonNull(__VLS_105))) {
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
            const __VLS_106 = __VLS_asFunctionalDirective(__VLS_directives.vHtml, {});
            __VLS_106(__VLS_nonNull(null), { ...__VLS_directiveBindingRestFields, value: (step.bodyHtml), }, ...__VLS_directiveHookArgsRest(__VLS_106));
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            if (step.events) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.ul, __VLS_intrinsics.ul)({
                    ...{ class: "mt-1.5 space-y-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['space-y-0.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
                const __VLS_107 = __VLS_tryAsConstant((step.events));
                for (const [ev] of __VLS_vFor(__VLS_nonNull(__VLS_107))) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({
                        key: (ev),
                    });
                    (ev);
                    // @ts-ignore
                    [meta, meta,];
                }
            }
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
            href: (meta.value.docsUrl),
            target: "_blank",
            rel: "noopener",
            ...{ class: "inline-block pt-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400" },
        });
        /** @type {__VLS_StyleScopedClasses['inline-block']} */ ;
        /** @type {__VLS_StyleScopedClasses['pt-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:underline']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
        // @ts-ignore
        [meta,];
    }
    if (confirmingDisconnect.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(confirmingDisconnect.value))
                        throw 0;
                    return (confirmingDisconnect.value = false);
                    // @ts-ignore
                    [confirmingDisconnect, confirmingDisconnect,];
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
        (meta.value.name);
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
        (meta.value.name);
        __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
        (meta.value.name);
        __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
        if (affectedMappings.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
            (affectedMappings.value);
            (affectedMappings.value === 1 ? 'mapping stays' : 'mappings stay');
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-4 text-sm text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        (meta.value.name);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-6 flex justify-end gap-3" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-end']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        let __VLS_108;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_109 = __VLS_asFunctionalComponent1(__VLS_108, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "ghost",
            // @ts-ignore
            size: "sm",
        }));
        const __VLS_110 = __VLS_109({
            ...{ 'onClick': {} },
            variant: "ghost",
            size: "sm",
        }, ...__VLS_functionalComponentArgsRest(__VLS_109));
        let __VLS_113;
        const __VLS_114 = {
            /** @type {typeof __VLS_113.click} */
            onClick: (...[$event]) => {
                void $event;
                if (!(confirmingDisconnect.value))
                    throw 0;
                return (confirmingDisconnect.value = false);
                // @ts-ignore
                [meta, meta, meta, meta, affectedMappings, affectedMappings, affectedMappings, confirmingDisconnect,];
            },
        };
        void __VLS_114;
        var __VLS_111;
        var __VLS_112;
        const { default: __VLS_115 } = __VLS_nonNull(__VLS_111.slots);
        let __VLS_116;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_117 = __VLS_asFunctionalComponent1(__VLS_116, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "danger",
            // @ts-ignore
            size: "sm",
            // @ts-ignore
            disabled: (disconnecting.value),
        }));
        const __VLS_118 = __VLS_117({
            ...{ 'onClick': {} },
            variant: "danger",
            size: "sm",
            disabled: (disconnecting.value),
        }, ...__VLS_functionalComponentArgsRest(__VLS_117));
        let __VLS_121;
        const __VLS_122 = {
            /** @type {typeof __VLS_121.click} */
            onClick: (__VLS_unwrap(disconnect, {})[0]),
        };
        void __VLS_122;
        var __VLS_119;
        var __VLS_120;
        const { default: __VLS_123 } = __VLS_nonNull(__VLS_119.slots);
        (disconnecting.value ? 'Disconnecting...' : 'Disconnect');
        // @ts-ignore
        [disconnecting, disconnecting, disconnect,];
    }
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({
    __typeProps: {},
});
export default {};
