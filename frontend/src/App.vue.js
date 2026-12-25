/// <reference types="../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { onAuthStateChange } from './lib/authProvider';
import { useSessionStore } from './stores/session';
import { appBaseUrl } from './lib/publicUrls';
const router = useRouter();
const route = useRoute();
const session = useSessionStore();
// PG-232: switching publication pushes the same named route with a different
// :tenantSlug. Vue reuses the component for that, so onMounted never runs
// again and every view that loads its data there keeps showing the previous
// publication until a manual reload. Keying the view on the slug remounts it,
// which fixes all of them at once rather than adding a watcher per view.
const tenantViewKey = computed(() => {
    const slug = route.params.tenantSlug;
    return typeof slug === 'string' ? `t:${slug}` : 'no-tenant';
});
let unsubscribe = null;
onMounted(() => {
    unsubscribe = onAuthStateChange(async (event) => {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
            await session.bootstrap();
            if (event === 'SIGNED_IN') {
                // Was a literal host, so a self-hosted dashboard never redirected to
                // the tenant picker after sign-in (PG-238). The dashboard is by
                // definition served from its own origin, so comparing against the
                // configured app origin is both correct and portable.
                const isAppSubdomain = appBaseUrl() === '' || window.location.origin === appBaseUrl() || window.location.hostname === 'localhost';
                const currentName = router.currentRoute.value.name;
                if (isAppSubdomain && (currentName === 'landing' || currentName === 'login' || currentName === 'auth-callback')) {
                    await router.replace({ name: 'tenant-select' });
                }
            }
        }
        if (event === 'SIGNED_OUT' && router.currentRoute.value.meta.requiresAuth) {
            session.clearSession();
            router.replace({ name: 'login' });
        }
    });
});
onUnmounted(() => {
    unsubscribe?.();
});
const __VLS_ctx = {};
let __VLS_components;
let __VLS_intrinsics;
let __VLS_directives;
void __VLS_ctx, __VLS_components, __VLS_intrinsics, __VLS_directives;
const __VLS_template = () => {
    let __VLS_0;
    /** @ts-ignore @type { | typeof __VLS_components.RouterView} */
    RouterView;
    // @ts-ignore
    const __VLS_1 = __VLS_asFunctionalComponent1(__VLS_0, new {}({
        // @ts-ignore
        key: (__VLS_unwrap(tenantViewKey, {})[0]),
    }));
    const __VLS_2 = __VLS_1({
        key: (__VLS_unwrap(tenantViewKey, {})[0]),
    }, ...__VLS_functionalComponentArgsRest(__VLS_1));
    // @ts-ignore
    [tenantViewKey,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
