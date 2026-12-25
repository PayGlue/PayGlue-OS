/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import AppShell from '../components/AppShell.vue';
import { api, deleteTenant, updateTenant } from '../lib/api';
import { useSessionStore } from '../stores/session';
import { appDisplayHost, apiBaseUrl } from '../lib/publicUrls';
const appHost = appDisplayHost();
const apiBase = apiBaseUrl();
const session = useSessionStore();
const router = useRouter();
const slugInput = ref('');
const originalSlug = ref('');
const saving = ref(false);
const saveError = ref(null);
const confirmWebhooks = ref(false);
const confirmUnderstand = ref(false);
const deleteConfirmSlug = ref('');
const deleteError = ref(null);
const deleteLoading = ref(false);
const copied = ref(false);
const deleteEffectsAcknowledged = ref(false);
const copySlug = async () => {
    if (!session.activeTenantSlug)
        return;
    await navigator.clipboard.writeText(session.activeTenantSlug);
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 2000);
};
const isOwner = computed(() => session.activeMembership?.role === 'owner');
const slugChanged = computed(() => slugInput.value.trim() !== originalSlug.value);
const slugPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const slugValid = computed(() => slugPattern.test(slugInput.value.trim()));
const slugAvailable = ref(null);
const checkingSlug = ref(false);
let checkTimeout = null;
const canSave = computed(() => {
    if (!slugChanged.value)
        return false;
    if (!slugValid.value)
        return false;
    if (slugAvailable.value !== true)
        return false;
    if (!confirmWebhooks.value || !confirmUnderstand.value)
        return false;
    return true;
});
onMounted(() => {
    originalSlug.value = session.activeTenantSlug ?? '';
    slugInput.value = originalSlug.value;
});
watch(() => session.activeTenantSlug, (v) => {
    if (v && !slugChanged.value) {
        originalSlug.value = v;
        slugInput.value = v;
    }
});
watch(slugInput, (val) => {
    const trimmed = val.trim();
    if (trimmed === originalSlug.value) {
        slugAvailable.value = null;
        return;
    }
    slugAvailable.value = null;
    if (!slugPattern.test(trimmed))
        return;
    if (checkTimeout)
        clearTimeout(checkTimeout);
    checkingSlug.value = true;
    checkTimeout = setTimeout(async () => {
        try {
            const { data } = await api.get(`/api/v1/tenants/slug-check?slug=${encodeURIComponent(trimmed)}`, { headers: { Authorization: `Bearer ${session.idToken}` } });
            slugAvailable.value = data.available;
        }
        catch {
            slugAvailable.value = null;
        }
        checkingSlug.value = false;
    }, 400);
});
const saveSlug = async () => {
    if (!canSave.value || !session.idToken)
        return;
    const newSlug = slugInput.value.trim();
    if (!slugPattern.test(newSlug)) {
        saveError.value = 'Slug must use lowercase letters, numbers, and hyphens only.';
        return;
    }
    saving.value = true;
    saveError.value = null;
    try {
        const result = await updateTenant(originalSlug.value, session.idToken, { slug: newSlug });
        localStorage.setItem(`payglue:pending-rename:${result.slug}`, '1');
        const idx = session.memberships.findIndex(m => m.tenant_slug === originalSlug.value);
        const membership = idx !== -1 ? session.memberships[idx] : undefined;
        if (membership)
            membership.tenant_slug = result.slug;
        session.setActiveTenant(result.slug);
        originalSlug.value = result.slug;
        slugInput.value = result.slug;
        confirmWebhooks.value = false;
        confirmUnderstand.value = false;
        await router.replace(`/t/${result.slug}/organization`);
    }
    catch (e) {
        saveError.value = e instanceof Error ? e.message : 'Could not update slug.';
    }
    finally {
        saving.value = false;
    }
};
const deleteOrg = async () => {
    const slug = session.activeTenantSlug;
    if (!slug || !session.idToken)
        return;
    if (deleteConfirmSlug.value !== slug) {
        deleteError.value = 'Publication name does not match.';
        return;
    }
    deleteLoading.value = true;
    deleteError.value = null;
    try {
        await deleteTenant(slug, session.idToken);
        const remaining = session.memberships.filter(m => m.tenant_slug !== slug);
        session.memberships.splice(0, session.memberships.length, ...remaining);
        deleteEffectsAcknowledged.value = false;
        const next = remaining[0];
        if (next) {
            session.setActiveTenant(next.tenant_slug);
            await router.push(`/t/${next.tenant_slug}/dashboard`);
        }
        else {
            await router.push('/tenant/create');
        }
    }
    catch (e) {
        deleteError.value = e instanceof Error ? e.message : 'Could not delete publication.';
    }
    finally {
        deleteLoading.value = false;
    }
};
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
const __VLS_dotValueBindings = () => ({
    slugChanged: {},
    isOwner: {},
    checkingSlug: {},
    slugValid: {},
    slugAvailable: {},
    slugInput: {},
    saveError: {},
    canSave: {},
    saving: {},
    confirmWebhooks: {},
    confirmUnderstand: {},
    deleteEffectsAcknowledged: {},
    copied: {},
    session: {},
    deleteError: {},
    deleteConfirmSlug: {},
    deleteLoading: {},
});
const __VLS_template = () => {
    const { slugChanged, isOwner, checkingSlug, slugValid, slugAvailable, slugInput, saveError, canSave, saving, confirmWebhooks, confirmUnderstand, deleteEffectsAcknowledged, copied, session, deleteError, deleteConfirmSlug, deleteLoading } = __VLS_dotValueBindings();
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
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900" },
    });
    /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.h1, __VLS_intrinsics.h1)({
        ...{ class: "text-xl font-semibold text-slate-900 dark:text-slate-100" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xl']} */ ;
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
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mt-4" },
        ...{ class: (slugChanged.value ? 'grid grid-cols-1 gap-6 lg:grid-cols-2' : '') },
    });
    /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "max-w-sm lg:max-w-none" },
    });
    /** @type {__VLS_StyleScopedClasses['max-w-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['lg:max-w-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        ...{ class: "block" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        value: (slugInput.value),
        type: "text",
        disabled: (!isOwner.value),
        ...{ class: "w-full rounded-lg border px-3 py-2 text-sm font-mono transition-colors" },
        ...{ class: (slugChanged.value ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/10 focus:outline-none focus:ring-1 focus:ring-amber-400' : 'border-slate-300 dark:border-slate-700') },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mt-1 text-xs text-slate-400 dark:text-slate-500" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    if (slugChanged.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-2 max-w-sm lg:max-w-none" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['max-w-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['lg:max-w-none']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between rounded-lg border px-3 py-2 text-sm font-mono" },
            ...{ class: (checkingSlug.value ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500'
                    : !slugValid.value ? 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-slate-500 dark:text-slate-400'
                        : slugAvailable.value === true ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 text-slate-700 dark:text-slate-200'
                            : slugAvailable.value === false ? 'border-rose-300 bg-rose-50 dark:bg-rose-500/10 text-slate-700 dark:text-slate-200'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500') },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
        (__VLS_unwrap(appHost, {})[0]);
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
        (slugInput.value.trim());
        if (checkingSlug.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "text-xs text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        }
        else if (!slugValid.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "text-xs font-semibold text-rose-500" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-500']} */ ;
        }
        else if (slugAvailable.value === true) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "text-xs font-semibold text-emerald-600 dark:text-emerald-400" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-emerald-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-emerald-400']} */ ;
        }
        else if (slugAvailable.value === false) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "text-xs font-semibold text-rose-500" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-500']} */ ;
        }
    }
    if (slugChanged.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "rounded-xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-500/10 p-4" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-amber-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-amber-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-amber-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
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
            ...{ class: "mt-1 text-sm text-amber-800 dark:text-amber-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-2 rounded bg-amber-100 px-3 py-1.5 font-mono text-xs text-amber-900 dark:text-amber-200" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-amber-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-200']} */ ;
        (__VLS_unwrap(apiBase, {})[0]);
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
        (slugInput.value.trim());
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-3 space-y-2" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-2']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "flex items-start gap-2 cursor-pointer" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "checkbox",
            ...{ class: "mt-0.5 h-4 w-4 accent-amber-600" },
        });
        (confirmWebhooks.value);
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['accent-amber-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-sm text-amber-900 dark:text-amber-200" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-200']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "flex items-start gap-2 cursor-pointer" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "checkbox",
            ...{ class: "mt-0.5 h-4 w-4 accent-amber-600" },
        });
        (confirmUnderstand.value);
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['accent-amber-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-sm text-amber-900 dark:text-amber-200" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-200']} */ ;
    }
    if (saveError.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-3 text-sm text-rose-700 dark:text-rose-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
        (saveError.value);
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mt-4 flex gap-2" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (__VLS_unwrap(saveSlug, {})[0]) },
        type: "button",
        ...{ class: "rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40" },
        disabled: (!canSave.value || saving.value || !isOwner.value),
    });
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-indigo-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:opacity-90']} */ ;
    /** @type {__VLS_StyleScopedClasses['disabled:cursor-not-allowed']} */ ;
    /** @type {__VLS_StyleScopedClasses['disabled:opacity-40']} */ ;
    (saving.value ? 'Saving...' : 'Save changes');
    if (slugChanged.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(slugChanged.value))
                        throw 0;
                    slugInput.value = __VLS_unwrap(originalSlug, {})[0];
                    confirmWebhooks.value = false;
                    confirmUnderstand.value = false;
                    // @ts-ignore
                    [slugChanged, slugChanged, slugChanged, slugChanged, slugChanged, slugInput, slugInput, slugInput, slugInput, isOwner, isOwner, checkingSlug, checkingSlug, slugValid, slugValid, slugAvailable, slugAvailable, slugAvailable, slugAvailable, appHost, apiBase, confirmWebhooks, confirmWebhooks, confirmUnderstand, confirmUnderstand, saveError, saveError, saveSlug, canSave, saving, saving, originalSlug,];
                } },
            type: "button",
            ...{ class: "rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800/40']} */ ;
    }
    if (isOwner.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
            ...{ class: "rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-white p-5 shadow-sm dark:border-rose-500/30 dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-rose-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({
            ...{ class: "text-sm font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
        /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-rose-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-1 text-sm text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        if (!deleteEffectsAcknowledged.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "space-y-3" },
            });
            /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 text-sm text-rose-900" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-rose-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/30']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-rose-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-rose-500/10']} */ ;
            /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-900']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "font-semibold mb-2" },
            });
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['mb-2']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.ul, __VLS_intrinsics.ul)({
                ...{ class: "space-y-1 list-disc list-inside text-rose-800 dark:text-rose-300" },
            });
            /** @type {__VLS_StyleScopedClasses['space-y-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['list-disc']} */ ;
            /** @type {__VLS_StyleScopedClasses['list-inside']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-2 font-medium" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(isOwner.value))
                            throw 0;
                        if (!(!deleteEffectsAcknowledged.value))
                            throw 0;
                        return (deleteEffectsAcknowledged.value = true);
                        // @ts-ignore
                        [isOwner, deleteEffectsAcknowledged, deleteEffectsAcknowledged,];
                    } },
                type: "button",
                ...{ class: "rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 transition-colors" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-rose-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-rose-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "space-y-3" },
            });
            /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                ...{ class: "block text-xs font-medium text-slate-700 dark:text-slate-200" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (__VLS_unwrap(copySlug, {})[0]) },
                type: "button",
                ...{ class: "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" },
                title: (copied.value ? 'Copied!' : 'Copy to clipboard'),
            });
            /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            (session.value.activeTenantSlug);
            if (!copied.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                    ...{ class: "h-3.5 w-3.5 text-slate-400 dark:text-slate-500" },
                    fill: "none",
                    stroke: "currentColor",
                    'stroke-width': "2",
                    viewBox: "0 0 24 24",
                });
                /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.rect)({
                    x: "9",
                    y: "9",
                    width: "13",
                    height: "13",
                    rx: "2",
                    ry: "2",
                });
                __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                    d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
                });
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                    ...{ class: "h-3.5 w-3.5 text-emerald-500" },
                    fill: "none",
                    stroke: "currentColor",
                    'stroke-width': "2.5",
                    viewBox: "0 0 24 24",
                });
                /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-emerald-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                    'stroke-linecap': "round",
                    'stroke-linejoin': "round",
                    d: "M5 13l4 4L19 7",
                });
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                value: (deleteConfirmSlug.value),
                type: "text",
                placeholder: (session.value.activeTenantSlug ?? ''),
                ...{ class: "w-full max-w-sm rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-mono outline-none focus:border-rose-400 focus:ring-1 focus:ring-rose-200" },
            });
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['max-w-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
            /** @type {__VLS_StyleScopedClasses['outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-rose-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-rose-200']} */ ;
            if (deleteError.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-xs text-rose-600 dark:text-rose-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-rose-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
                (deleteError.value);
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex flex-wrap items-center gap-3 pt-1" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['pt-1']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (__VLS_unwrap(deleteOrg, {})[0]) },
                type: "button",
                ...{ class: "rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50" },
                disabled: (deleteConfirmSlug.value !== session.value.activeTenantSlug || deleteLoading.value),
            });
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-rose-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-rose-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['disabled:cursor-not-allowed']} */ ;
            /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
            (deleteLoading.value ? 'Deleting...' : 'Delete publication');
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(isOwner.value))
                            throw 0;
                        if (!!(!deleteEffectsAcknowledged.value))
                            throw 0;
                        deleteEffectsAcknowledged.value = false;
                        deleteConfirmSlug.value = '';
                        // @ts-ignore
                        [copySlug, copied, copied, session, session, session, deleteConfirmSlug, deleteConfirmSlug, deleteConfirmSlug, deleteError, deleteError, deleteOrg, deleteLoading, deleteLoading, deleteEffectsAcknowledged,];
                    } },
                type: "button",
                ...{ class: "rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        }
    }
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
