/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { ref } from 'vue';
const { defineProps, withDefaults, } = {};
const props = withDefaults(defineProps(), { label: 'Copy' });
const copied = ref(false);
let timer;
const copy = async () => {
    try {
        await navigator.clipboard.writeText(props.text);
    }
    catch {
        // Clipboard can reject (permissions / non-secure context); still flash
        // feedback so the button never feels unresponsive.
    }
    copied.value = true;
    if (timer)
        clearTimeout(timer);
    timer = setTimeout(() => {
        copied.value = false;
    }, 1800);
};
const __VLS_defaults = { label: 'Copy' };
void __VLS_defaults;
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
const __VLS_dotValueBindings = () => ({
    copied: {},
});
const __VLS_template = () => {
    const { copied } = __VLS_dotValueBindings();
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (__VLS_unwrap(copy, {})[0]) },
        type: "button",
        ...{ class: "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors" },
        ...{ class: (copied.value
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800') },
    });
    /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    if (copied.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-3.5 w-3.5" },
            viewBox: "0 0 24 24",
            fill: "none",
        });
        /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            d: "m5 13 4 4L19 7",
            stroke: "currentColor",
            'stroke-width': "2.2",
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
        });
    }
    (copied.value ? 'Copied' : __VLS_ctx.label);
    // @ts-ignore
    [copy, copied, copied, copied, label,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({
    __typeProps: {},
    props: {},
});
export default {};
