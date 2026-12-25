/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, onMounted, reactive, ref } from 'vue';
import AppShell from '../components/AppShell.vue';
import UpgradeBanner from '../components/UpgradeBanner.vue';
import { addTeamMember, getOwnershipTransfer, listTeamMembers, ownershipTransferAction, removeTeamMember, requestOwnershipTransfer, updateTeamMemberRole, } from '../lib/api';
import { isPlanLimitError, planKeyFromError } from '../lib/planUpgrade';
import StepUpDialog from '../components/StepUpDialog.vue';
import { useSessionStore } from '../stores/session';
const session = useSessionStore();
const members = ref([]);
const loading = ref(false);
const errorMessage = ref(null);
const errorMessagePlan = ref(null);
const successMessage = ref(null);
const form = reactive({
    email: '',
    role: 'admin',
});
const activeRole = computed(() => session.activeMembership?.role);
const canWrite = computed(() => activeRole.value === 'owner' || activeRole.value === 'admin');
// PG-182: owner is never assigned directly -- it only moves via the confirmed
// ownership-transfer flow. So it's not an option in any role picker.
const roleOptions = computed(() => ['admin', 'billing_admin', 'support_readonly']);
const canMutateMember = (member) => {
    if (!canWrite.value)
        return false;
    if (member.role === 'owner')
        return false; // the owner's role isn't editable here
    return true;
};
const editableRolesForMember = (member) => {
    if (member.role === 'owner')
        return ['owner'];
    return roleOptions.value;
};
const context = () => {
    if (!session.activeTenantSlug || !session.idToken) {
        throw new Error('Tenant context is missing.');
    }
    return { tenantSlug: session.activeTenantSlug, token: session.idToken };
};
const ROLE_LABELS = {
    owner: 'Owner',
    admin: 'Admin',
    billing_admin: 'Billing Admin',
    support_readonly: 'Support (read-only)',
};
const roleLabel = (role) => ROLE_LABELS[role] ?? role;
const ROLE_DESCRIPTIONS = [
    { role: 'Owner', description: 'Full access, including billing and deleting the publication. The only role that can confirm an ownership transfer.' },
    { role: 'Admin', description: 'Manages buy buttons, paywalls, pricing tables, connections, and team members. Can view billing but not change it.' },
    { role: 'Billing Admin', description: 'Manages billing and plan changes. Read-only everywhere else.' },
    { role: 'Support (read-only)', description: 'Can view everything but cannot make any changes.' },
];
const load = async () => {
    loading.value = true;
    errorMessage.value = null;
    try {
        const { tenantSlug, token } = context();
        members.value = await listTeamMembers(tenantSlug, token);
    }
    catch (error) {
        errorMessage.value = error instanceof Error ? error.message : 'Unable to load team members.';
    }
    finally {
        loading.value = false;
    }
};
const invite = async () => {
    if (!canWrite.value)
        return;
    if (!form.email) {
        errorMessage.value = 'Enter the email address of the person you want to add.';
        errorMessagePlan.value = null;
        successMessage.value = null;
        return;
    }
    try {
        const { tenantSlug, token } = context();
        const created = await addTeamMember(tenantSlug, token, {
            email: form.email || undefined,
            role: form.role,
        });
        members.value = [...members.value, created];
        successMessage.value = created.invited_new_account
            ? `Invite sent to ${created.email} . They'll get an email with a sign-in link.`
            : `${created.email} was added to the team.`;
        form.email = '';
        errorMessage.value = null;
        errorMessagePlan.value = null;
    }
    catch (error) {
        successMessage.value = null;
        errorMessage.value = error instanceof Error ? error.message : 'Unable to add team member.';
        errorMessagePlan.value = isPlanLimitError(error) ? planKeyFromError(error) : null;
    }
};
const changeRole = async (member, role) => {
    if (!canMutateMember(member))
        return;
    try {
        const { tenantSlug, token } = context();
        const updated = await updateTeamMemberRole(tenantSlug, token, member.id, role);
        members.value = members.value.map((existing) => (existing.id === member.id ? updated : existing));
    }
    catch (error) {
        errorMessage.value = error instanceof Error ? error.message : 'Unable to update role.';
    }
};
const removeMember = async (member) => {
    if (!canMutateMember(member))
        return;
    try {
        const { tenantSlug, token } = context();
        await removeTeamMember(tenantSlug, token, member.id);
        members.value = members.value.filter((existing) => existing.id !== member.id);
    }
    catch (error) {
        errorMessage.value = error instanceof Error ? error.message : 'Unable to remove member.';
    }
};
// PG-182: pending ownership transfer.
const pendingTransfer = ref(null);
const transferBusy = ref(false);
const myEmail = computed(() => session.user?.email ?? '');
const iAmCurrentOwner = computed(() => pendingTransfer.value?.current_owner_email === myEmail.value);
const canRequestTransfer = computed(() => canWrite.value && !pendingTransfer.value);
const loadTransfer = async () => {
    try {
        const { tenantSlug, token } = context();
        pendingTransfer.value = (await getOwnershipTransfer(tenantSlug, token)).pending;
    }
    catch { /* non-fatal: the banner just won't show */ }
};
const requestTransfer = async (member) => {
    if (!canRequestTransfer.value || member.role === 'owner')
        return;
    if (!window.confirm(`Request transferring ownership to ${member.email}? The current owner must confirm it (email + login).`))
        return;
    try {
        const { tenantSlug, token } = context();
        pendingTransfer.value = await requestOwnershipTransfer(tenantSlug, token, member.id);
        successMessage.value = `Ownership transfer to ${member.email} requested. The current owner must confirm it under Team.`;
        errorMessage.value = null;
    }
    catch (error) {
        errorMessage.value = error instanceof Error ? error.message : 'Unable to request the transfer.';
    }
};
// PG-203: confirming hands ownership (and the billing relationship) to someone
// else, so it is the one action here that asks the owner to prove presence.
// Reject and cancel leave everything as it was and stay one click.
const showTransferStepUp = ref(false);
const actOnTransfer = async (action, stepUpToken) => {
    if (action === 'confirm' && !stepUpToken) {
        showTransferStepUp.value = true;
        return;
    }
    showTransferStepUp.value = false;
    transferBusy.value = true;
    try {
        const { tenantSlug, token } = context();
        await ownershipTransferAction(tenantSlug, token, action, stepUpToken);
        pendingTransfer.value = null;
        successMessage.value =
            action === 'confirm'
                ? 'Ownership transferred. You are now Billing Admin. Reload to refresh your access.'
                : `Ownership transfer ${action === 'reject' ? 'rejected' : 'cancelled'}.`;
        errorMessage.value = null;
        await load();
    }
    catch (error) {
        errorMessage.value = error instanceof Error ? error.message : 'Unable to update the transfer.';
    }
    finally {
        transferBusy.value = false;
    }
};
onMounted(() => {
    load();
    loadTransfer();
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
const __VLS_dotValueBindings = () => ({
    successMessage: {},
    pendingTransfer: {},
    iAmCurrentOwner: {},
    canWrite: {},
    form: {},
    loading: {},
    errorMessage: {},
    errorMessagePlan: {},
    canRequestTransfer: {},
    showTransferStepUp: {},
});
const __VLS_template = () => {
    const { successMessage, pendingTransfer, iAmCurrentOwner, canWrite, form, loading, errorMessage, errorMessagePlan, canRequestTransfer, showTransferStepUp } = __VLS_dotValueBindings();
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
        ...{ class: "mt-1 text-sm text-slate-600 dark:text-slate-300" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mt-1 text-xs text-slate-400 dark:text-slate-500" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    if (successMessage.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-3 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-emerald-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-emerald-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-emerald-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-emerald-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
        (successMessage.value);
    }
    if (pendingTransfer.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm dark:border-amber-500/30 dark:bg-amber-500/10" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-amber-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-amber-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-amber-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-amber-500/10']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "font-medium text-amber-900 dark:text-amber-200" },
        });
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-200']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-0.5 text-amber-800 dark:text-amber-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
        (pendingTransfer.value.new_owner_email);
        (pendingTransfer.value.requested_by_email);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-2.5 flex flex-wrap items-center gap-2" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        if (iAmCurrentOwner.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(pendingTransfer.value))
                            throw 0;
                        if (!(iAmCurrentOwner.value))
                            throw 0;
                        return (__VLS_unwrap(actOnTransfer, {})[0]('confirm'));
                        // @ts-ignore
                        [successMessage, successMessage, pendingTransfer, pendingTransfer, pendingTransfer, iAmCurrentOwner, actOnTransfer,];
                    } },
                type: "button",
                disabled: (__VLS_unwrap(transferBusy, {})[0]),
                ...{ class: "rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-emerald-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-emerald-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(pendingTransfer.value))
                            throw 0;
                        if (!(iAmCurrentOwner.value))
                            throw 0;
                        return (__VLS_unwrap(actOnTransfer, {})[0]('reject'));
                        // @ts-ignore
                        [transferBusy, actOnTransfer,];
                    } },
                type: "button",
                disabled: (__VLS_unwrap(transferBusy, {})[0]),
                ...{ class: "rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-500/10" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-rose-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-rose-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/40']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:hover:bg-rose-500/10']} */ ;
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "text-xs text-amber-700 dark:text-amber-400" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
            (pendingTransfer.value.current_owner_email);
            if (canWrite.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                    ...{ onClick: (...[$event]) => {
                            void $event;
                            if (!(pendingTransfer.value))
                                throw 0;
                            if (!!(iAmCurrentOwner.value))
                                throw 0;
                            if (!(canWrite.value))
                                throw 0;
                            return (__VLS_unwrap(actOnTransfer, {})[0]('cancel'));
                            // @ts-ignore
                            [transferBusy, pendingTransfer, canWrite, actOnTransfer,];
                        } },
                    type: "button",
                    disabled: (__VLS_unwrap(transferBusy, {})[0]),
                    ...{ class: "rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800" },
                });
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['hover:bg-slate-100']} */ ;
                /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800']} */ ;
            }
        }
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.form, __VLS_intrinsics.form)({
        ...{ onSubmit: (__VLS_unwrap(invite, {})[0]) },
        ...{ class: "mt-4 grid gap-3 md:grid-cols-2" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:grid-cols-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        type: "email",
        placeholder: "member@example.com",
        ...{ class: "rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm" },
    });
    (form.value.email);
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
        value: (form.value.role),
        ...{ class: "rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm" },
    });
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    const __VLS_6 = __VLS_tryAsConstant((__VLS_unwrap(roleOptions, {})[0]));
    for (const [role] of __VLS_vFor(__VLS_nonNull(__VLS_6))) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            key: (role),
            value: (role),
        });
        (__VLS_unwrap(roleLabel, {})[0](role));
        // @ts-ignore
        [transferBusy, invite, form, form, roleOptions, roleLabel,];
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        type: "submit",
        ...{ class: "rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300" },
        disabled: (!canWrite.value),
    });
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-blue-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:bg-blue-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['disabled:cursor-not-allowed']} */ ;
    /** @type {__VLS_StyleScopedClasses['disabled:bg-slate-300']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.dl, __VLS_intrinsics.dl)({
        ...{ class: "mt-5 grid gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4 sm:grid-cols-2" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['pt-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['sm:grid-cols-2']} */ ;
    const __VLS_7 = __VLS_tryAsConstant((__VLS_unwrap(ROLE_DESCRIPTIONS, {})[0]));
    for (const [item] of __VLS_vFor(__VLS_nonNull(__VLS_7))) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            key: (item.role),
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.dt, __VLS_intrinsics.dt)({
            ...{ class: "text-xs font-semibold text-slate-700 dark:text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
        (item.role);
        __VLS_asFunctionalElement1(__VLS_intrinsics.dd, __VLS_intrinsics.dd)({
            ...{ class: "text-xs text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        (item.description);
        // @ts-ignore
        [canWrite, ROLE_DESCRIPTIONS,];
    }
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
    __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({
        ...{ class: "text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    if (loading.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-4 text-sm text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    }
    if (errorMessage.value && errorMessagePlan.value) {
        const __VLS_8 = UpgradeBanner;
        // @ts-ignore
        const __VLS_9 = __VLS_asFunctionalComponent1(__VLS_8, new {}({
            // @ts-ignore
            ...{ class: "mt-4" },
            // @ts-ignore
            message: (errorMessage.value),
            // @ts-ignore
            planKey: (errorMessagePlan.value),
        }));
        const __VLS_10 = __VLS_9({
            ...{ class: "mt-4" },
            message: (errorMessage.value),
            planKey: (errorMessagePlan.value),
        }, ...__VLS_functionalComponentArgsRest(__VLS_9));
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
    }
    else if (errorMessage.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-4 text-sm text-rose-700 dark:text-rose-300" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
        (errorMessage.value);
    }
    if (!loading.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.ul, __VLS_intrinsics.ul)({
            ...{ class: "mt-4 space-y-3" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
        const __VLS_13 = __VLS_tryAsConstant((__VLS_unwrap(members, {})[0]));
        for (const [member] of __VLS_vFor(__VLS_nonNull(__VLS_13))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({
                key: (member.id),
                ...{ class: "grid gap-3 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-3 md:grid-cols-[1fr_auto_auto] md:items-center" },
            });
            /** @type {__VLS_StyleScopedClasses['grid']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['md:grid-cols-[1fr_auto_auto]']} */ ;
            /** @type {__VLS_StyleScopedClasses['md:items-center']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "font-medium text-slate-900 dark:text-slate-100" },
            });
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
            (member.email);
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-500 dark:text-slate-400" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            (member.firebase_uid);
            __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
                ...{ onChange: (...[$event]) => {
                        void $event;
                        if (!(!loading.value))
                            throw 0;
                        return (__VLS_unwrap(changeRole, {})[0](member, $event.target.value));
                        // @ts-ignore
                        [loading, loading, errorMessage, errorMessage, errorMessage, errorMessage, errorMessagePlan, errorMessagePlan, members, changeRole,];
                    } },
                ...{ class: "rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm" },
                value: (member.role),
                disabled: (!__VLS_unwrap(canMutateMember, {})[0](member)),
            });
            /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            const __VLS_14 = __VLS_tryAsConstant((__VLS_unwrap(editableRolesForMember, {})[0](member)));
            for (const [role] of __VLS_vFor(__VLS_nonNull(__VLS_14))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                    key: (`${member.id}-${role}`),
                    value: (role),
                });
                (__VLS_unwrap(roleLabel, {})[0](role));
                // @ts-ignore
                [canMutateMember, editableRolesForMember, roleLabel,];
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex items-center gap-2" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
            if (canRequestTransfer.value && member.role !== 'owner') {
                __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                    ...{ onClick: (...[$event]) => {
                            void $event;
                            if (!(!loading.value))
                                throw 0;
                            if (!(canRequestTransfer.value && member.role !== 'owner'))
                                throw 0;
                            return (__VLS_unwrap(requestTransfer, {})[0](member));
                            // @ts-ignore
                            [canRequestTransfer, requestTransfer,];
                        } },
                    type: "button",
                    ...{ class: "rounded-md border border-indigo-200 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/40 dark:text-indigo-300 dark:hover:bg-indigo-500/10" },
                    title: "Requires the current owner to confirm",
                });
                /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-indigo-200']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-indigo-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['hover:bg-indigo-50']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-indigo-500/40']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-indigo-300']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:hover:bg-indigo-500/10']} */ ;
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(!loading.value))
                            throw 0;
                        return (__VLS_unwrap(removeMember, {})[0](member));
                        // @ts-ignore
                        [removeMember,];
                    } },
                ...{ class: "rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50" },
                disabled: (!__VLS_unwrap(canMutateMember, {})[0](member)),
            });
            /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['disabled:cursor-not-allowed']} */ ;
            /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
            // @ts-ignore
            [canMutateMember,];
        }
    }
    const __VLS_15 = StepUpDialog;
    // @ts-ignore
    const __VLS_16 = __VLS_asFunctionalComponent1(__VLS_15, new {}({
        // @ts-ignore
        ...{ 'onConfirmed': {} },
        // @ts-ignore
        ...{ 'onClose': {} },
        // @ts-ignore
        open: (showTransferStepUp.value),
        // @ts-ignore
        purpose: "owner_transfer",
        // @ts-ignore
        title: "Confirm the ownership transfer",
        // @ts-ignore
        description: "The new owner takes over billing and full access to this publication. You become Billing Admin.",
        // @ts-ignore
        confirmLabel: "Transfer ownership",
    }));
    const __VLS_17 = __VLS_16({
        ...{ 'onConfirmed': {} },
        ...{ 'onClose': {} },
        open: (showTransferStepUp.value),
        purpose: "owner_transfer",
        title: "Confirm the ownership transfer",
        description: "The new owner takes over billing and full access to this publication. You become Billing Admin.",
        confirmLabel: "Transfer ownership",
    }, ...__VLS_functionalComponentArgsRest(__VLS_16));
    let __VLS_20;
    const __VLS_21 = {
        /** @type {typeof __VLS_20.confirmed} */
        onConfirmed: ((t) => __VLS_unwrap(actOnTransfer, {})[0]('confirm', t)),
    };
    void __VLS_21;
    const __VLS_22 = {
        /** @type {typeof __VLS_20.close} */
        onClose: (...[$event]) => {
            void $event;
            return (showTransferStepUp.value = false);
            // @ts-ignore
            [showTransferStepUp, showTransferStepUp, actOnTransfer,];
        },
    };
    void __VLS_22;
    var __VLS_18;
    var __VLS_19;
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
