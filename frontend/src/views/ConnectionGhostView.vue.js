/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { onMounted, reactive, ref, computed, watch } from 'vue';
import AppShell from '../components/AppShell.vue';
import { PageHeader, UiCard, UiButton, FormField, ProviderLogo } from '../components/ui';
import { ApiHttpError, getGhostStripeStatus, getIntegrationConfig, runIntegrationHealthCheck, setIntegrationCredentials, updateIntegrationConfig } from '../lib/api';
import { useSessionStore } from '../stores/session';
const DOCS_URL = 'https://docs.payglue.io/setup/ghost';
const session = useSessionStore();
const loading = ref(false);
const errorMessage = ref(null);
const saving = ref(false);
const saved = ref(false);
const healthChecking = ref(false);
const latestHealth = ref();
const stripeStatus = ref(null);
const stripeStatusLoading = ref(false);
const editingCredentials = ref(false);
const config = reactive({
    provider_key: 'cms',
    enabled: false,
    provider_type: 'ghost',
    metadata: {},
});
const form = reactive({ apiBaseUrl: '', contentApiKey: '', adminApiKey: '' });
const DEV_URL = 'https://dev.example.com';
const DEV_CONTENT = 'acac4d839f6cfa04b907a04cf4deadbeef';
const DEV_ADMIN = '6a3145b0e72c430001fdcd39:f0533b2bdeadbeefdeadbeefdeadbeef';
const isDevMode = computed(() => form.apiBaseUrl === DEV_URL && form.contentApiKey === DEV_CONTENT && form.adminApiKey === DEV_ADMIN);
watch(() => [form.apiBaseUrl, form.contentApiKey, form.adminApiKey], ([url, content, admin]) => {
    if ((url ?? '').trim() === 'x' || (content ?? '').trim() === 'x' || (admin ?? '').trim() === 'x') {
        form.apiBaseUrl = DEV_URL;
        form.contentApiKey = DEV_CONTENT;
        form.adminApiKey = DEV_ADMIN;
    }
});
const canWrite = computed(() => {
    const r = session.activeMembership?.role;
    return r === 'owner' || r === 'admin';
});
const context = () => {
    if (!session.activeTenantSlug || !session.idToken)
        throw new ApiHttpError('Missing context.', 400);
    return { tenantSlug: session.activeTenantSlug, idToken: session.idToken };
};
const validateUrl = (v) => {
    try {
        new URL(v);
    }
    catch {
        throw new Error('Ghost URL must be a valid URL.');
    }
};
const load = async () => {
    loading.value = true;
    try {
        const { tenantSlug, idToken } = context();
        const c = await getIntegrationConfig(tenantSlug, idToken, 'cms');
        Object.assign(config, c);
        const h = c.metadata.health;
        if (h && typeof h.ok === 'boolean')
            latestHealth.value = h;
        // Read URL from metadata (primary) or localStorage fallback
        if (typeof c.metadata.api_base_url === 'string' && c.metadata.api_base_url) {
            form.apiBaseUrl = c.metadata.api_base_url;
        }
        else {
            const raw = localStorage.getItem(`payglue:ghost:${tenantSlug}`);
            if (raw) {
                try {
                    const d = JSON.parse(raw);
                    if (d.url)
                        form.apiBaseUrl = d.url;
                }
                catch { /* ignore */ }
            }
        }
        if (c.enabled)
            loadStripeStatus(tenantSlug, idToken);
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
const loadStripeStatus = async (tenantSlug, idToken) => {
    stripeStatusLoading.value = true;
    try {
        stripeStatus.value = await getGhostStripeStatus(tenantSlug, idToken);
    }
    catch {
        stripeStatus.value = { connected: false, error: 'request_failed' };
    }
    finally {
        stripeStatusLoading.value = false;
    }
};
const save = async () => {
    if (!canWrite.value)
        return;
    saving.value = true;
    errorMessage.value = null;
    try {
        const url = form.apiBaseUrl.trim();
        if (!url)
            throw new Error('Ghost URL is required.');
        if (!isDevMode.value)
            validateUrl(url);
        const { tenantSlug, idToken } = context();
        // Already connected and not re-entering keys: only update the URL in metadata.
        if (config.enabled && !editingCredentials.value) {
            const newMeta = { ...(config.metadata ?? {}), api_base_url: url };
            await updateIntegrationConfig(tenantSlug, idToken, 'cms', { enabled: true, provider_type: 'ghost', metadata: newMeta });
            Object.assign(config.metadata, newMeta);
            localStorage.setItem(`payglue:ghost:${tenantSlug}`, JSON.stringify({ url }));
            saved.value = true;
            setTimeout(() => { saved.value = false; }, 3000);
            return;
        }
        const adminKey = form.adminApiKey.trim();
        if (!adminKey)
            throw new Error('Admin API key is required.');
        if (!adminKey.includes(':'))
            throw new Error('Admin API key must use format <id>:<secret>.');
        if (isDevMode.value) {
            localStorage.setItem(`payglue:ghost:${tenantSlug}`, JSON.stringify({ url }));
            config.enabled = true;
            form.contentApiKey = '';
            form.adminApiKey = '';
            editingCredentials.value = false;
            saved.value = true;
            setTimeout(() => { saved.value = false; }, 3000);
            return;
        }
        await updateIntegrationConfig(tenantSlug, idToken, 'cms', { enabled: true, provider_type: 'ghost', metadata: { ...(config.metadata ?? {}), api_base_url: url } });
        const creds = { api_base_url: url, admin_api_key: adminKey };
        if (form.contentApiKey.trim())
            creds.content_api_key = form.contentApiKey.trim();
        await setIntegrationCredentials(tenantSlug, idToken, 'cms', creds);
        localStorage.setItem(`payglue:ghost:${tenantSlug}`, JSON.stringify({ url }));
        config.enabled = true;
        form.contentApiKey = '';
        form.adminApiKey = '';
        editingCredentials.value = false;
        saved.value = true;
        setTimeout(() => { saved.value = false; }, 3000);
    }
    catch (e) {
        errorMessage.value = e instanceof Error ? e.message : 'Unable to save.';
    }
    finally {
        saving.value = false;
    }
};
const runHealthCheck = async () => {
    if (!canWrite.value)
        return;
    healthChecking.value = true;
    errorMessage.value = null;
    try {
        const { tenantSlug, idToken } = context();
        if (!config.provider_key) {
            await updateIntegrationConfig(tenantSlug, idToken, 'cms', { enabled: true, provider_type: 'ghost', metadata: {} });
        }
        latestHealth.value = await runIntegrationHealthCheck(tenantSlug, idToken, 'cms');
        setTimeout(() => { latestHealth.value = undefined; }, 5000);
    }
    catch (e) {
        errorMessage.value = e instanceof Error ? e.message : 'Health check failed.';
    }
    finally {
        healthChecking.value = false;
    }
};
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
    canWrite: {},
    errorMessage: {},
    loading: {},
    form: {},
    config: {},
    editingCredentials: {},
    saving: {},
    saved: {},
    healthChecking: {},
    latestHealth: {},
    stripeStatusLoading: {},
    stripeStatus: {},
});
const __VLS_template = () => {
    const { canWrite, errorMessage, loading, form, config, editingCredentials, saving, saved, healthChecking, latestHealth, stripeStatusLoading, stripeStatus } = __VLS_dotValueBindings();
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
        title: "Ghost CMS",
        // @ts-ignore
        description: "Connect your Ghost instance via the Admin API to enable member sync.",
    }));
    const __VLS_8 = __VLS_7({
        title: "Ghost CMS",
        description: "Connect your Ghost instance via the Admin API to enable member sync.",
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
            provider: "ghost",
            // @ts-ignore
            size: "md",
        }));
        const __VLS_15 = __VLS_14({
            provider: "ghost",
            size: "md",
        }, ...__VLS_functionalComponentArgsRest(__VLS_14));
    }
    if (!canWrite.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-amber-600 dark:text-amber-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
    }
    if (errorMessage.value) {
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
        let __VLS_18;
        /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
        UiCard;
        // @ts-ignore
        const __VLS_19 = __VLS_asFunctionalComponent1(__VLS_18, new {}({
            // @ts-ignore
            ...{ class: "lg:col-span-2" },
        }));
        const __VLS_20 = __VLS_19({
            ...{ class: "lg:col-span-2" },
        }, ...__VLS_functionalComponentArgsRest(__VLS_19));
        /** @type {__VLS_StyleScopedClasses['lg:col-span-2']} */ ;
        var __VLS_21;
        const { default: __VLS_23 } = __VLS_nonNull(__VLS_21.slots);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "space-y-4" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-4']} */ ;
        let __VLS_24;
        /** @ts-ignore @type { | typeof FormField | typeof FormField} */
        FormField;
        // @ts-ignore
        const __VLS_25 = __VLS_asFunctionalComponent1(__VLS_24, new {}({
            // @ts-ignore
            label: "Ghost URL",
        }));
        const __VLS_26 = __VLS_25({
            label: "Ghost URL",
        }, ...__VLS_functionalComponentArgsRest(__VLS_25));
        var __VLS_27;
        const { default: __VLS_29 } = __VLS_nonNull(__VLS_27.slots);
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "url",
            placeholder: "https://www.yourblog.com",
            disabled: (!canWrite.value),
            ...{ class: "pg-input" },
        });
        (form.value.apiBaseUrl);
        /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
        // @ts-ignore
        [canWrite, canWrite, errorMessage, errorMessage, loading, loading, form,];
        if (config.value.enabled && !editingCredentials.value) {
            let __VLS_30;
            /** @ts-ignore @type { | typeof FormField | typeof FormField} */
            FormField;
            // @ts-ignore
            const __VLS_31 = __VLS_asFunctionalComponent1(__VLS_30, new {}({
                // @ts-ignore
                label: "Content API key",
            }));
            const __VLS_32 = __VLS_31({
                label: "Content API key",
            }, ...__VLS_functionalComponentArgsRest(__VLS_31));
            var __VLS_33;
            const { default: __VLS_35 } = __VLS_nonNull(__VLS_33.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "pg-input pg-dots" },
            });
            /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
            /** @type {__VLS_StyleScopedClasses['pg-dots']} */ ;
            // @ts-ignore
            [config, editingCredentials,];
            let __VLS_36;
            /** @ts-ignore @type { | typeof FormField | typeof FormField} */
            FormField;
            // @ts-ignore
            const __VLS_37 = __VLS_asFunctionalComponent1(__VLS_36, new {}({
                // @ts-ignore
                label: "Admin API key",
            }));
            const __VLS_38 = __VLS_37({
                label: "Admin API key",
            }, ...__VLS_functionalComponentArgsRest(__VLS_37));
            var __VLS_39;
            const { default: __VLS_41 } = __VLS_nonNull(__VLS_39.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "pg-input pg-dots" },
            });
            /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
            /** @type {__VLS_StyleScopedClasses['pg-dots']} */ ;
            if (canWrite.value) {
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
                }));
                const __VLS_44 = __VLS_43({
                    ...{ 'onClick': {} },
                    size: "sm",
                    variant: "default",
                }, ...__VLS_functionalComponentArgsRest(__VLS_43));
                let __VLS_47;
                const __VLS_48 = {
                    /** @type {typeof __VLS_47.click} */
                    onClick: (...[$event]) => {
                        void $event;
                        if (!(!loading.value))
                            throw 0;
                        if (!(config.value.enabled && !editingCredentials.value))
                            throw 0;
                        if (!(canWrite.value))
                            throw 0;
                        return (editingCredentials.value = true);
                        // @ts-ignore
                        [canWrite, editingCredentials,];
                    },
                };
                void __VLS_48;
                var __VLS_45;
                var __VLS_46;
                const { default: __VLS_49 } = __VLS_nonNull(__VLS_45.slots);
            }
        }
        else {
            let __VLS_50;
            /** @ts-ignore @type { | typeof FormField | typeof FormField} */
            FormField;
            // @ts-ignore
            const __VLS_51 = __VLS_asFunctionalComponent1(__VLS_50, new {}({
                // @ts-ignore
                label: "Content API key",
            }));
            const __VLS_52 = __VLS_51({
                label: "Content API key",
            }, ...__VLS_functionalComponentArgsRest(__VLS_51));
            var __VLS_53;
            const { default: __VLS_55 } = __VLS_nonNull(__VLS_53.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                type: "password",
                placeholder: "acac4d839f6cfa04b907a04cf4...",
                autocomplete: "off",
                disabled: (!canWrite.value),
                ...{ class: "pg-input pg-mono" },
            });
            (form.value.contentApiKey);
            /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
            /** @type {__VLS_StyleScopedClasses['pg-mono']} */ ;
            // @ts-ignore
            [canWrite, form,];
            let __VLS_56;
            /** @ts-ignore @type { | typeof FormField | typeof FormField} */
            FormField;
            // @ts-ignore
            const __VLS_57 = __VLS_asFunctionalComponent1(__VLS_56, new {}({
                // @ts-ignore
                label: "Admin API key",
            }));
            const __VLS_58 = __VLS_57({
                label: "Admin API key",
            }, ...__VLS_functionalComponentArgsRest(__VLS_57));
            var __VLS_59;
            const { default: __VLS_61 } = __VLS_nonNull(__VLS_59.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                type: "password",
                placeholder: "6a3145b0e72c430001fdcd39:f0533b2b...",
                autocomplete: "off",
                disabled: (!canWrite.value),
                ...{ class: "pg-input pg-mono" },
            });
            (form.value.adminApiKey);
            /** @type {__VLS_StyleScopedClasses['pg-input']} */ ;
            /** @type {__VLS_StyleScopedClasses['pg-mono']} */ ;
            // @ts-ignore
            [canWrite, form,];
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-1.5 text-xs" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "inline-block h-2 w-2 rounded-full" },
            ...{ class: (config.value.enabled ? 'bg-emerald-500' : 'bg-rose-500') },
        });
        /** @type {__VLS_StyleScopedClasses['inline-block']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        if (config.value.enabled) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "font-medium text-emerald-600 dark:text-emerald-400" },
            });
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-emerald-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-emerald-400']} */ ;
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "font-medium text-rose-600 dark:text-rose-400" },
            });
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex flex-wrap gap-2 pt-1" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['pt-1']} */ ;
        let __VLS_62;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_63 = __VLS_asFunctionalComponent1(__VLS_62, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "primary",
            // @ts-ignore
            disabled: (!canWrite.value || saving.value),
        }));
        const __VLS_64 = __VLS_63({
            ...{ 'onClick': {} },
            variant: "primary",
            disabled: (!canWrite.value || saving.value),
        }, ...__VLS_functionalComponentArgsRest(__VLS_63));
        let __VLS_67;
        const __VLS_68 = {
            /** @type {typeof __VLS_67.click} */
            onClick: (__VLS_unwrap(save, {})[0]),
        };
        void __VLS_68;
        var __VLS_65;
        var __VLS_66;
        const { default: __VLS_69 } = __VLS_nonNull(__VLS_65.slots);
        (saving.value ? 'Saving...' : saved.value ? 'Saved!' : 'Save credentials');
        // @ts-ignore
        [config, config, canWrite, saving, saving, save, saved,];
        let __VLS_70;
        /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
        UiButton;
        // @ts-ignore
        const __VLS_71 = __VLS_asFunctionalComponent1(__VLS_70, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            variant: "default",
            // @ts-ignore
            disabled: (!canWrite.value || healthChecking.value),
        }));
        const __VLS_72 = __VLS_71({
            ...{ 'onClick': {} },
            variant: "default",
            disabled: (!canWrite.value || healthChecking.value),
        }, ...__VLS_functionalComponentArgsRest(__VLS_71));
        let __VLS_75;
        const __VLS_76 = {
            /** @type {typeof __VLS_75.click} */
            onClick: (__VLS_unwrap(runHealthCheck, {})[0]),
        };
        void __VLS_76;
        var __VLS_73;
        var __VLS_74;
        const { default: __VLS_77 } = __VLS_nonNull(__VLS_73.slots);
        (healthChecking.value ? 'Checking...' : 'Run health check');
        // @ts-ignore
        [canWrite, healthChecking, healthChecking, runHealthCheck,];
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
        let __VLS_78;
        /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
        UiCard;
        // @ts-ignore
        const __VLS_79 = __VLS_asFunctionalComponent1(__VLS_78, new {}({
            // @ts-ignore
            title: "How to set up",
            // @ts-ignore
            description: "3 steps.",
        }));
        const __VLS_80 = __VLS_79({
            title: "How to set up",
            description: "3 steps.",
        }, ...__VLS_functionalComponentArgsRest(__VLS_79));
        var __VLS_81;
        const { default: __VLS_83 } = __VLS_nonNull(__VLS_81.slots);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "space-y-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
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
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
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
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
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
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
            href: (__VLS_unwrap(DOCS_URL, {})[0]),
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
        [DOCS_URL,];
    }
    if (!loading.value && config.value.enabled) {
        let __VLS_84;
        /** @ts-ignore @type { | typeof UiCard | typeof UiCard} */
        UiCard;
        // @ts-ignore
        const __VLS_85 = __VLS_asFunctionalComponent1(__VLS_84, new {}({}));
        const __VLS_86 = __VLS_85({}, ...__VLS_functionalComponentArgsRest(__VLS_85));
        var __VLS_87;
        const { default: __VLS_89 } = __VLS_nonNull(__VLS_87.slots);
        {
            const { header: __VLS_90 } = __VLS_nonNull(__VLS_87.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "min-w-0" },
            });
            /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({
                ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
            });
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-0.5 text-xs text-slate-500 dark:text-slate-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            // @ts-ignore
            [loading, config,];
        }
        {
            const { actions: __VLS_91 } = __VLS_nonNull(__VLS_87.slots);
            if (stripeStatusLoading.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "whitespace-nowrap text-xs text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['whitespace-nowrap']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            }
            // @ts-ignore
            [stripeStatusLoading,];
        }
        if (!stripeStatusLoading.value && stripeStatus.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "space-y-3" },
            });
            /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
            if (stripeStatus.value.connected) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/10" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-emerald-200']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-emerald-50']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-emerald-500/30']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-emerald-500/10']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" },
                });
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
                    ...{ class: "flex items-start gap-2" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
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
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "mt-3 space-y-2 rounded-xl border border-amber-200 bg-white p-3 dark:border-amber-500/30 dark:bg-slate-900" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['space-y-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-amber-200']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                /** @type {__VLS_StyleScopedClasses['p-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-amber-500/30']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
                /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-amber-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "flex gap-2 text-xs text-slate-600 dark:text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "shrink-0 font-semibold text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "flex gap-2 text-xs text-slate-600 dark:text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "shrink-0 font-semibold text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "flex gap-2 text-xs text-slate-600 dark:text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "shrink-0 font-semibold text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
            }
        }
        // @ts-ignore
        [stripeStatusLoading, stripeStatus, stripeStatus, stripeStatus, stripeStatus,];
    }
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
