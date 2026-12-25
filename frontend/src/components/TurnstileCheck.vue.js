/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
// The quiet Turnstile slot used by every form in the dashboard. A status line
// of fixed height stands where the box used to be, so the form does not jump
// when the check finishes. The widget container stays collapsed (zero height,
// not display: none, which would stop the iframe from loading) until
// Cloudflare asks for an interaction, then it gets its room and the line goes.
//
// v-model carries the token; the parent calls reset() through a template ref
// after every submit, since a token is single use.
import { ref, watch } from 'vue';
import { useTurnstile } from '../composables/useTurnstile';
const { defineProps, defineExpose, withDefaults, defineModel, } = {};
const props = withDefaults(defineProps(), {
    sitekey: () => import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '',
    // English like the rest of the app and the website, not the browser's language.
    language: 'en',
});
const token = defineModel({ default: (__VLS_asDefaultFactory(null, () => props)) });
const container = ref(null);
const { token: widgetToken, status, reset } = useTurnstile(container, {
    sitekey: props.sitekey,
    language: props.language,
});
// Synchronous on purpose. The composable drops the token while the component
// unmounts (Login switches to the password field, the form makes way for the
// code entry), and a deferred watcher would die before passing that on, so
// the parent would keep a spent token and an enabled button.
watch(widgetToken, (value) => {
    token.value = value;
}, { flush: 'sync' });
const __VLS_exposed = { reset, status };
defineExpose(__VLS_exposed);
const __VLS_defaultModels = {
    'modelValue': __VLS_asDefaultFactory(null, () => props),
};
void __VLS_defaultModels;
let __VLS_modelEmit;
const __VLS_defaults = {
    sitekey: () => import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '',
    // English like the rest of the app and the website, not the browser's language.
    language: 'en',
};
void __VLS_defaults;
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
const __VLS_dotValueBindings = () => ({
    status: {},
});
const __VLS_template = () => {
    const { status } = __VLS_dotValueBindings();
    if (status.value !== 'off') {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            'data-testid': "turnstile-check",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
            ref: "container",
            ...{ class: (status.value === 'interactive' ? '' : 'h-0 overflow-hidden') },
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            role: "status",
            'aria-live': "polite",
            ...{ class: "flex h-8 items-center justify-center gap-1.5 text-center text-xs leading-4" },
            ...{ class: (status.value === 'failed' ? 'text-rose-600' : 'text-slate-500') },
        });
        const __VLS_0 = __VLS_asFunctionalDirective(__VLS_directives.vShow, {});
        __VLS_0(__VLS_nonNull(null), { ...__VLS_directiveBindingRestFields, value: (status.value !== 'interactive'), }, ...__VLS_directiveHookArgsRest(__VLS_0));
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-8']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['leading-4']} */ ;
        if (status.value === 'passed') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                xmlns: "http://www.w3.org/2000/svg",
                ...{ class: "h-3.5 w-3.5 flex-shrink-0 text-emerald-600" },
                viewBox: "0 0 20 20",
                fill: "currentColor",
                'aria-hidden': "true",
            });
            /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-emerald-600']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'fill-rule': "evenodd",
                d: "M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z",
                'clip-rule': "evenodd",
            });
        }
        else if (status.value === 'failed') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                xmlns: "http://www.w3.org/2000/svg",
                ...{ class: "h-3.5 w-3.5 flex-shrink-0" },
                viewBox: "0 0 20 20",
                fill: "currentColor",
                'aria-hidden': "true",
            });
            /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-shrink-0']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'fill-rule': "evenodd",
                d: "M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z",
                'clip-rule': "evenodd",
            });
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                xmlns: "http://www.w3.org/2000/svg",
                ...{ class: "h-3.5 w-3.5 flex-shrink-0 motion-safe:animate-spin" },
                viewBox: "0 0 24 24",
                fill: "none",
                'aria-hidden': "true",
            });
            /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['motion-safe:animate-spin']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
                cx: "12",
                cy: "12",
                r: "9",
                stroke: "currentColor",
                'stroke-opacity': "0.25",
                'stroke-width': "3",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                d: "M21 12a9 9 0 0 0-9-9",
                stroke: "currentColor",
                'stroke-width': "3",
                'stroke-linecap': "round",
            });
        }
        if (status.value === 'passed') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
        }
        else if (status.value === 'failed') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
        }
    }
    // @ts-ignore
    [status, status, status, status, status, status, status, status,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({
    setup: () => __VLS_exposed,
    __typeEmits: {},
    __typeProps: {},
    props: {},
});
export default {};
