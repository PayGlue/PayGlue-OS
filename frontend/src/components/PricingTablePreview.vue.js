/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
// PG-323: the table as a reader will see it, rendered by the same script
// the embed uses, so the preview cannot drift from the real thing. The
// script fetches its config from the API; inside the frame we hand it the
// form state instead, so nothing has to be saved to look at it.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { apiBaseUrl } from '../lib/publicUrls';
const { defineProps, } = {};
const props = defineProps();
const height = ref(320);
const frame = ref(null);
const srcdoc = computed(() => {
    // A closing script tag inside a tier name would end the inline script early.
    const json = JSON.stringify(props.config).replace(/<\//g, '<\\/');
    // The tag names are assembled so the SFC compiler does not read them as
    // blocks of this component.
    const S = 'script';
    const inline = `window.fetch=function(){return Promise.resolve({ok:true,json:function(){return Promise.resolve(${json})}})};`
        + `new ResizeObserver(function(){parent.postMessage({payglue:'preview-height',height:document.documentElement.scrollHeight},'*')}).observe(document.body);`;
    return `<!doctype html><html><head><meta charset="utf-8"><${'style'}>html,body{margin:0;background:transparent}</${'style'}></head><body>`
        + `<${S}>${inline}</${S}>`
        + `<${S} src="${apiBaseUrl()}/pricing-table.js" data-table-id="preview"></${S}>`
        + `</body></html>`;
});
function onMessage(event) {
    const data = event.data;
    if (!data || data.payglue !== 'preview-height')
        return;
    if (frame.value && event.source !== frame.value.contentWindow)
        return;
    const next = Number(data.height);
    if (Number.isFinite(next) && next > 0)
        height.value = Math.min(Math.max(next, 160), 1600);
}
onMounted(() => window.addEventListener('message', onMessage));
onBeforeUnmount(() => window.removeEventListener('message', onMessage));
const __VLS_ctx = {
    ...{},
    ...{},
    ...{},
};
let __VLS_components;
let __VLS_intrinsics;
let __VLS_directives;
void __VLS_ctx, __VLS_components, __VLS_intrinsics, __VLS_directives;
const __VLS_template = () => {
    __VLS_asFunctionalElement1(__VLS_intrinsics.iframe)({
        ref: "frame",
        title: "Pricing table preview",
        srcdoc: (__VLS_unwrap(srcdoc, {})[0]),
        sandbox: "allow-scripts",
        ...{ class: "w-full rounded-xl border-0 bg-transparent" },
        ...{ style: ({ height: __VLS_unwrap(height, {})[0] + 'px' }) },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-transparent']} */ ;
    // @ts-ignore
    [srcdoc, height,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({
    __typeProps: {},
});
export default {};
