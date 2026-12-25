/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, nextTick, ref, watch } from 'vue';
import { requestStepUp, verifyStepUp } from '../lib/api';
import { useSessionStore } from '../stores/session';
const { defineProps, defineEmits, } = {};
const props = defineProps();
const emit = defineEmits();
const session = useSessionStore();
const method = ref(null);
const digits = ref(['', '', '', '', '', '']);
const inputs = ref([]);
const requesting = ref(false);
const verifying = ref(false);
const error = ref(null);
const code = computed(() => digits.value.join(''));
const complete = computed(() => code.value.length === 6);
const reset = () => {
    method.value = null;
    digits.value = ['', '', '', '', '', ''];
    error.value = null;
    verifying.value = false;
};
const start = async () => {
    requesting.value = true;
    error.value = null;
    try {
        const { method: m } = await requestStepUp(session.idToken, props.purpose);
        method.value = m;
        await nextTick();
        inputs.value[0]?.focus();
    }
    catch (e) {
        error.value = e instanceof Error ? e.message : 'Could not start the confirmation.';
    }
    finally {
        requesting.value = false;
    }
};
// Opening the dialog asks the backend which proof applies. Closing resets, so
// a reopened dialog never shows a stale code or a stale error.
watch(() => props.open, (open) => {
    if (open) {
        reset();
        start();
    }
    else {
        reset();
    }
});
const onInput = (i, event) => {
    const value = event.target.value.replace(/\D/g, '');
    digits.value[i] = value.slice(-1);
    if (digits.value[i] && i < 5)
        inputs.value[i + 1]?.focus();
};
const onKeydown = (i, event) => {
    if (event.key === 'Backspace' && !digits.value[i] && i > 0)
        inputs.value[i - 1]?.focus();
};
// Codes arrive by copy-paste at least as often as by typing, and pasting into
// a six-box field is miserable unless it is handled explicitly.
const onPaste = (event) => {
    const pasted = (event.clipboardData?.getData('text') ?? '').replace(/\D/g, '').slice(0, 6);
    if (!pasted)
        return;
    event.preventDefault();
    for (let i = 0; i < 6; i += 1)
        digits.value[i] = pasted[i] ?? '';
    inputs.value[Math.min(pasted.length, 5)]?.focus();
};
const submit = async () => {
    if (!complete.value || verifying.value)
        return;
    verifying.value = true;
    error.value = null;
    try {
        const { token } = await verifyStepUp(session.idToken, props.purpose, code.value);
        emit('confirmed', token);
    }
    catch (e) {
        error.value = e instanceof Error ? e.message : 'That code was not accepted.';
        digits.value = ['', '', '', '', '', ''];
        await nextTick();
        inputs.value[0]?.focus();
    }
    finally {
        verifying.value = false;
    }
};
const __VLS_ctx = {
    ...{},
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
const __VLS_dotValueBindings = () => ({
    requesting: {},
    method: {},
    inputs: {},
    error: {},
    complete: {},
    verifying: {},
});
const __VLS_template = () => {
    const { requesting, method, inputs, error, complete, verifying } = __VLS_dotValueBindings();
    if (__VLS_ctx.open) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ onKeydown: (...[$event]) => {
                    void $event;
                    if (!(__VLS_ctx.open))
                        throw 0;
                    return (__VLS_unwrap(emit, {})[0]('close'));
                    // @ts-ignore
                    [open, emit,];
                } },
            ...{ class: "fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 px-4 backdrop-blur-sm" },
            role: "dialog",
            'aria-modal': "true",
            'aria-label': (__VLS_ctx.title),
        });
        /** @type {__VLS_StyleScopedClasses['fixed']} */ ;
        /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-900/60']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['backdrop-blur-sm']} */ ;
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
            ...{ class: "text-lg font-semibold text-slate-900 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        (__VLS_ctx.title);
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-1 text-sm text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        (__VLS_ctx.description);
        if (requesting.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-6 text-sm text-slate-500 dark:text-slate-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-6']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        }
        else if (method.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-6 text-sm font-medium text-slate-700 dark:text-slate-300" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-6']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
            if (method.value === 'totp') {
            }
            else {
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ onPaste: (__VLS_unwrap(onPaste, {})[0]) },
                ...{ class: "mt-3 flex gap-2" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
            const __VLS_0 = __VLS_tryAsConstant((__VLS_unwrap(digits, {})[0]));
            for (const [digit, i] of __VLS_vFor(__VLS_nonNull(__VLS_0))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                    ...{ onInput: (...[$event]) => {
                            void $event;
                            if (!(__VLS_ctx.open))
                                throw 0;
                            if (!!(requesting.value))
                                throw 0;
                            if (!(method.value))
                                throw 0;
                            return (__VLS_unwrap(onInput, {})[0](i, $event));
                            // @ts-ignore
                            [title, title, description, requesting, method, method, onPaste, digits, onInput,];
                        } },
                    ...{ onKeydown: (...[$event]) => {
                            void $event;
                            if (!(__VLS_ctx.open))
                                throw 0;
                            if (!!(requesting.value))
                                throw 0;
                            if (!(method.value))
                                throw 0;
                            return (__VLS_unwrap(onKeydown, {})[0](i, $event));
                            // @ts-ignore
                            [onKeydown,];
                        } },
                    ...{ onKeydown: (__VLS_unwrap(submit, {})[0]) },
                    key: (i),
                    ref: ((el) => (inputs.value[i] = el)),
                    value: (digit),
                    type: "text",
                    inputmode: "numeric",
                    autocomplete: "one-time-code",
                    maxlength: "1",
                    'aria-label': (`Digit ${i + 1} of 6`),
                    ...{ class: "h-12 w-full rounded-lg border border-slate-300 text-center text-lg font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" },
                });
                /** @type {__VLS_StyleScopedClasses['h-12']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
                // @ts-ignore
                [submit, inputs,];
            }
        }
        if (error.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-3 text-sm text-rose-600 dark:text-rose-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
            (error.value);
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-6 flex items-center justify-end gap-3" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-end']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(__VLS_ctx.open))
                        throw 0;
                    return (__VLS_unwrap(emit, {})[0]('close'));
                    // @ts-ignore
                    [error, error, emit,];
                } },
            type: "button",
            ...{ class: "rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:text-slate-200']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (__VLS_unwrap(submit, {})[0]) },
            type: "button",
            disabled: (!complete.value || verifying.value),
            ...{ class: "rounded-lg px-4 py-2 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40" },
            ...{ class: (__VLS_ctx.destructive ? 'bg-rose-600 hover:bg-rose-500' : 'bg-indigo-600 hover:bg-indigo-500') },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-opacity']} */ ;
        /** @type {__VLS_StyleScopedClasses['disabled:cursor-not-allowed']} */ ;
        /** @type {__VLS_StyleScopedClasses['disabled:opacity-40']} */ ;
        (verifying.value ? 'Confirming…' : __VLS_ctx.confirmLabel);
    }
    // @ts-ignore
    [submit, complete, verifying, verifying, destructive, confirmLabel,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({
    __typeEmits: {},
    __typeProps: {},
});
export default {};
