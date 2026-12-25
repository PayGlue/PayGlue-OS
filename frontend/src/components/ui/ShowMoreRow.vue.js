/// <reference types="../../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
const { defineProps, defineEmits, } = {};
const __VLS_props = defineProps();
const __VLS_emit = defineEmits();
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
const __VLS_template = () => {
    if (__VLS_ctx.hiddenCount > 0 || __VLS_ctx.canCollapse) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "border-t border-slate-100 dark:border-slate-800" },
        });
        /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(__VLS_ctx.hiddenCount > 0 || __VLS_ctx.canCollapse))
                        throw 0;
                    return (__VLS_ctx.$emit('toggle'));
                    // @ts-ignore
                    [hiddenCount, canCollapse, $emit,];
                } },
            type: "button",
            ...{ class: "flex w-full items-center justify-center gap-1.5 rounded-b-2xl px-5 py-2.5 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-indigo-400" },
            'aria-expanded': (__VLS_ctx.canCollapse),
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-b-2xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-indigo-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800/60']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:text-indigo-400']} */ ;
        (__VLS_ctx.hiddenCount > 0 ? `Show ${__VLS_ctx.hiddenCount} more` : 'Show less');
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-3.5 w-3.5 transition-transform" },
            ...{ class: (__VLS_ctx.canCollapse ? 'rotate-180' : '') },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2",
            viewBox: "0 0 24 24",
            'aria-hidden': "true",
        });
        /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "m6 9 6 6 6-6",
        });
    }
    // @ts-ignore
    [canCollapse, canCollapse, hiddenCount, hiddenCount,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({
    __typeEmits: {},
    __typeProps: {},
});
export default {};
