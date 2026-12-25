/// <reference types="../../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed } from 'vue';
import { PROVIDER_BRAND } from '../../lib/providers';
const { defineProps, withDefaults, } = {};
const props = withDefaults(defineProps(), { size: 'md' });
const brand = computed(() => PROVIDER_BRAND[props.provider]);
const box = computed(() => props.size === 'sm' ? 'h-8 w-8 rounded-lg' : props.size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-10 w-10 rounded-xl');
const glyph = computed(() => props.size === 'sm' ? 'h-4 w-4' : props.size === 'lg' ? 'h-6 w-6' : 'h-5 w-5');
const __VLS_defaults = { size: 'md' };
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
    brand: {},
});
const __VLS_template = () => {
    const { brand } = __VLS_dotValueBindings();
    if (brand.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "inline-flex shrink-0 items-center justify-center" },
            ...{ class: ([__VLS_unwrap(box, {})[0], brand.value.border ? 'ring-1 ring-slate-200 dark:ring-slate-700' : '']) },
            ...{ style: ({ backgroundColor: brand.value.chip }) },
            title: (brand.value.name),
        });
        /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        if (brand.value.kind === 'img') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.img)({
                src: (brand.value.img),
                alt: (brand.value.name),
                ...{ class: (__VLS_unwrap(glyph, {})[0]) },
            });
        }
        else if (brand.value.kind === 'polar') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                viewBox: "0 0 20 20",
                fill: "none",
                ...{ class: (__VLS_unwrap(glyph, {})[0]) },
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
                cx: "10",
                cy: "10",
                r: "8.4",
                stroke: (brand.value.fill),
                'stroke-width': "1.6",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
                cx: "10",
                cy: "10",
                r: "4.6",
                stroke: (brand.value.fill),
                'stroke-width': "1.6",
            });
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                viewBox: "0 0 24 24",
                ...{ class: (__VLS_unwrap(glyph, {})[0]) },
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                fill: (brand.value.fill),
                d: (brand.value.path),
            });
        }
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "inline-flex shrink-0 items-center justify-center bg-slate-400 font-bold text-white dark:bg-slate-600" },
            ...{ class: (__VLS_unwrap(box, {})[0]) },
        });
        /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-600']} */ ;
        (__VLS_ctx.provider.charAt(0).toUpperCase());
    }
    // @ts-ignore
    [brand, brand, brand, brand, brand, brand, brand, brand, brand, brand, brand, brand, box, box, glyph, glyph, glyph, provider,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({
    __typeProps: {},
    props: {},
});
export default {};
