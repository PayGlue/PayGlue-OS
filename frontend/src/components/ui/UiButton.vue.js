/// <reference types="../../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed } from 'vue';
const { defineProps, withDefaults, } = {};
const props = withDefaults(defineProps(), { variant: 'default', size: 'md', type: 'button', disabled: false, block: false });
const tag = computed(() => (props.to ? 'RouterLink' : props.href ? 'a' : 'button'));
const variantClass = computed(() => ({
    primary: 'border border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-500 hover:border-indigo-500',
    default: 'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600',
    accent: 'border border-indigo-200 bg-white text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50 dark:border-indigo-500/40 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-500/10',
    ghost: 'border border-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
    danger: 'border border-rose-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-500/10',
})[props.variant]);
const sizeClass = computed(() => (props.size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'));
const __VLS_defaults = { variant: 'default', size: 'md', type: 'button', disabled: false, block: false };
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
    tag: {},
});
const __VLS_template = () => {
    const { tag } = __VLS_dotValueBindings();
    const __VLS_0 = (tag.value);
    // @ts-ignore
    const __VLS_1 = __VLS_asFunctionalComponent1(__VLS_0, new {}({
        // @ts-ignore
        to: (__VLS_ctx.to),
        // @ts-ignore
        href: (__VLS_ctx.href),
        // @ts-ignore
        type: (tag.value === 'button' ? __VLS_ctx.type : undefined),
        // @ts-ignore
        disabled: (tag.value === 'button' ? __VLS_ctx.disabled : undefined),
        // @ts-ignore
        ...{ class: "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-slate-900" },
        // @ts-ignore
        ...{ class: ([__VLS_unwrap(variantClass, {})[0], __VLS_unwrap(sizeClass, {})[0], __VLS_ctx.block ? 'w-full' : '']) },
    }));
    const __VLS_2 = __VLS_1({
        to: (__VLS_ctx.to),
        href: (__VLS_ctx.href),
        type: (tag.value === 'button' ? __VLS_ctx.type : undefined),
        disabled: (tag.value === 'button' ? __VLS_ctx.disabled : undefined),
        ...{ class: "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-slate-900" },
        ...{ class: ([__VLS_unwrap(variantClass, {})[0], __VLS_unwrap(sizeClass, {})[0], __VLS_ctx.block ? 'w-full' : '']) },
    }, ...__VLS_functionalComponentArgsRest(__VLS_1));
    /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['whitespace-nowrap']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus-visible:outline-none']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus-visible:ring-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus-visible:ring-indigo-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus-visible:ring-offset-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['disabled:cursor-not-allowed']} */ ;
    /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:focus-visible:ring-offset-slate-900']} */ ;
    var __VLS_3;
    const { default: __VLS_5 } = __VLS_nonNull(__VLS_3.slots);
    var __VLS_6 = {};
    // @ts-ignore
    [tag, tag, tag, to, href, type, disabled, variantClass, sizeClass, block,];
    var __VLS_7 = __VLS_6;
    return {
        __VLS_Slots: {},
    };
};
void [__VLS_template, {}];
const __VLS_base = (await import('vue')).defineComponent({
    __typeProps: {},
    props: {},
});
const __VLS_export = {};
export default {};
