/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import AppShell from '../components/AppShell.vue';
import UpgradeBanner from '../components/UpgradeBanner.vue';
import { PageHeader, ProviderPicker, ShowMoreRow, UiButton } from '../components/ui';
import { useCollapsedList } from '../lib/collapsedList';
import { useSessionStore } from '../stores/session';
import { usePageResetStore } from '../stores/pageReset';
import { isPlanLimitError, planKeyFromError } from '../lib/planUpgrade';
import { listBuyButtons, createBuyButton, updateBuyButton, deleteBuyButton, getPolarProducts, getPayPalProducts, getGumroadProducts, getPaddleProducts, getCreemProducts, getDodoProducts, getDigistore24Products, getPatreonProducts, listMappings, } from '../lib/api';
import { entitlementKeyForProduct, ruleForProduct } from '../lib/mappingKeys';
import { embedScript } from '../lib/publicUrls';
const session = useSessionStore();
const selectedProvider = ref('polar');
const isManualProduct = computed(() => selectedProvider.value === 'kofi');
const polarProducts = ref([]);
const polarProductsLoading = ref(false);
const polarProductsError = ref(null);
// Polar is connected, only the optional API token for the product list is
// missing. Say exactly that, with the way to fix it (PG-402).
const polarNeedsToken = ref(false);
// "Required" only once somebody has left the field or tried to save.
const nameTouched = ref(false);
const showNameError = computed(() => nameTouched.value && !formName.value.trim());
const formRoot = ref(null);
const polarSandbox = ref(false);
const paypalProducts = ref([]);
const paypalProductsLoading = ref(false);
const paypalProductsError = ref(null);
const gumroadProducts = ref([]);
const gumroadProductsLoading = ref(false);
const gumroadProductsError = ref(null);
const paddleProducts = ref([]);
const paddleProductsLoading = ref(false);
const paddleProductsError = ref(null);
const creemProducts = ref([]);
const dodoProducts = ref([]);
const digistore24Products = ref([]);
const creemProductsLoading = ref(false);
const dodoProductsLoading = ref(false);
const digistore24ProductsLoading = ref(false);
const creemProductsError = ref(null);
const dodoProductsError = ref(null);
const digistore24ProductsError = ref(null);
const patreonProducts = ref([]);
const patreonProductsLoading = ref(false);
const patreonProductsError = ref(null);
const activeProducts = computed(() => {
    if (selectedProvider.value === 'polar')
        return polarProducts.value;
    if (selectedProvider.value === 'paypal')
        return paypalProducts.value;
    if (selectedProvider.value === 'gumroad')
        return gumroadProducts.value;
    if (selectedProvider.value === 'paddle')
        return paddleProducts.value;
    if (selectedProvider.value === 'creem')
        return creemProducts.value;
    if (selectedProvider.value === 'dodo')
        return dodoProducts.value;
    if (selectedProvider.value === 'digistore24')
        return digistore24Products.value;
    if (selectedProvider.value === 'patreon')
        return patreonProducts.value;
    return [];
});
const productsLoading = computed(() => {
    if (selectedProvider.value === 'polar')
        return polarProductsLoading.value;
    if (selectedProvider.value === 'paypal')
        return paypalProductsLoading.value;
    if (selectedProvider.value === 'gumroad')
        return gumroadProductsLoading.value;
    if (selectedProvider.value === 'paddle')
        return paddleProductsLoading.value;
    if (selectedProvider.value === 'creem')
        return creemProductsLoading.value;
    if (selectedProvider.value === 'dodo')
        return dodoProductsLoading.value;
    if (selectedProvider.value === 'digistore24')
        return digistore24ProductsLoading.value;
    if (selectedProvider.value === 'patreon')
        return patreonProductsLoading.value;
    return false;
});
const productsError = computed(() => {
    if (selectedProvider.value === 'polar')
        return polarProductsError.value;
    if (selectedProvider.value === 'paypal')
        return paypalProductsError.value;
    if (selectedProvider.value === 'gumroad')
        return gumroadProductsError.value;
    if (selectedProvider.value === 'paddle')
        return paddleProductsError.value;
    if (selectedProvider.value === 'creem')
        return creemProductsError.value;
    if (selectedProvider.value === 'dodo')
        return dodoProductsError.value;
    if (selectedProvider.value === 'digistore24')
        return digistore24ProductsError.value;
    if (selectedProvider.value === 'patreon')
        return patreonProductsError.value;
    return null;
});
const useProduct = ref(true);
const selectedProductId = ref('');
const mappings = ref([]);
const existingMappingId = ref(null);
const mappingEventType = ref('order.paid');
const mappingGhostSubscribed = ref(true);
const mappingEmailType = ref('signin');
const buttons = ref([]);
const loading = ref(false);
const saving = ref(false);
const saveSuccess = ref(false);
const saveError = ref(null);
const saveErrorPlan = ref(null);
const editingId = ref(null);
const buttonList = useCollapsedList(buttons, editingId);
const copiedRowId = ref(null);
const copiedEmbed = ref(false);
const formName = ref('');
const formLabel = ref('Buy now');
const formDescription = ref('');
const formTargetUrl = ref('');
const formBgColor = ref('#4f46e5');
const formTextColor = ref('#ffffff');
const formBorderRadius = ref('md');
const formWidth = ref('auto');
const formAlignment = ref('left');
const formTarget = ref('_blank');
const isEditing = computed(() => editingId.value !== null);
const previewStyle = computed(() => ({
    backgroundColor: formBgColor.value,
    color: formTextColor.value,
    padding: '0.5em 1.5em',
    borderRadius: formBorderRadius.value === 'full' ? '9999px' : formBorderRadius.value === 'none' ? '0' : '8px',
    fontSize: '0.875rem',
    fontWeight: '600',
    display: 'inline-block',
    width: formWidth.value === 'full' ? '100%' : 'auto',
    textAlign: formAlignment.value,
    boxSizing: 'border-box',
    cursor: 'default',
}));
async function loadPolarProducts() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    polarProductsLoading.value = true;
    polarProductsError.value = null;
    polarNeedsToken.value = false;
    try {
        const result = await getPolarProducts(session.activeTenantSlug, session.idToken);
        polarProducts.value = result.products ?? [];
        polarSandbox.value = result.sandbox ?? false;
        if (!result.has_token) {
            polarNeedsToken.value = true;
            polarProductsError.value = 'Add your Polar API token to pick products from a list, or paste the product link below.';
        }
    }
    catch {
        polarProductsError.value = 'Could not load products.';
    }
    finally {
        polarProductsLoading.value = false;
    }
}
async function loadPayPalProducts() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    paypalProductsLoading.value = true;
    paypalProductsError.value = null;
    try {
        const result = await getPayPalProducts(session.activeTenantSlug, session.idToken);
        paypalProducts.value = result.products ?? [];
        if (!result.has_token)
            paypalProductsError.value = 'No PayPal credentials configured. Connect PayPal first.';
        else if (result.error)
            paypalProductsError.value = result.error;
    }
    catch {
        paypalProductsError.value = 'Could not load PayPal plans.';
    }
    finally {
        paypalProductsLoading.value = false;
    }
}
async function loadGumroadProducts() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    gumroadProductsLoading.value = true;
    gumroadProductsError.value = null;
    try {
        const result = await getGumroadProducts(session.activeTenantSlug, session.idToken);
        gumroadProducts.value = result.products ?? [];
        if (!result.has_token)
            gumroadProductsError.value = 'No Gumroad credentials configured. Connect Gumroad first.';
        else if (result.error)
            gumroadProductsError.value = result.error;
    }
    catch {
        gumroadProductsError.value = 'Could not load Gumroad products.';
    }
    finally {
        gumroadProductsLoading.value = false;
    }
}
async function loadPaddleProducts() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    paddleProductsLoading.value = true;
    paddleProductsError.value = null;
    try {
        const result = await getPaddleProducts(session.activeTenantSlug, session.idToken);
        paddleProducts.value = result.products ?? [];
        if (!result.has_token)
            paddleProductsError.value = 'No Paddle credentials configured. Connect Paddle first.';
        else if (result.error)
            paddleProductsError.value = result.error;
    }
    catch {
        paddleProductsError.value = 'Could not load Paddle products.';
    }
    finally {
        paddleProductsLoading.value = false;
    }
}
async function loadCreemProducts() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    creemProductsLoading.value = true;
    creemProductsError.value = null;
    try {
        const result = await getCreemProducts(session.activeTenantSlug, session.idToken);
        creemProducts.value = result.products ?? [];
        if (!result.has_token)
            creemProductsError.value = 'No Creem credentials configured. Connect Creem first.';
        else if (result.error)
            creemProductsError.value = result.error;
    }
    catch {
        creemProductsError.value = 'Could not load Creem products.';
    }
    finally {
        creemProductsLoading.value = false;
    }
}
async function loadDodoProducts() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    dodoProductsLoading.value = true;
    dodoProductsError.value = null;
    try {
        const result = await getDodoProducts(session.activeTenantSlug, session.idToken);
        dodoProducts.value = result.products ?? [];
        if (!result.has_token)
            dodoProductsError.value = 'No Dodo Payments credentials configured. Connect Dodo Payments first.';
        else if (result.error)
            dodoProductsError.value = result.error;
    }
    catch {
        dodoProductsError.value = 'Could not load Dodo Payments products.';
    }
    finally {
        dodoProductsLoading.value = false;
    }
}
async function loadDigistore24Products() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    digistore24ProductsLoading.value = true;
    digistore24ProductsError.value = null;
    try {
        const result = await getDigistore24Products(session.activeTenantSlug, session.idToken);
        digistore24Products.value = result.products ?? [];
        if (!result.has_token)
            digistore24ProductsError.value = 'No Digistore24 credentials configured. Connect Digistore24 first.';
        else if (result.error)
            digistore24ProductsError.value = result.error;
    }
    catch {
        digistore24ProductsError.value = 'Could not load Digistore24 products.';
    }
    finally {
        digistore24ProductsLoading.value = false;
    }
}
async function loadPatreonProducts() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    patreonProductsLoading.value = true;
    patreonProductsError.value = null;
    try {
        const result = await getPatreonProducts(session.activeTenantSlug, session.idToken);
        patreonProducts.value = result.products ?? [];
        if (!result.has_token)
            patreonProductsError.value = 'No Patreon credentials configured. Connect Patreon first.';
        else if (result.error)
            patreonProductsError.value = result.error;
    }
    catch {
        patreonProductsError.value = 'Could not load Patreon tiers.';
    }
    finally {
        patreonProductsLoading.value = false;
    }
}
function checkoutUrlForProduct(id) {
    const p = activeProducts.value.find(p => p.id === id);
    return p?.checkout_url ?? null;
}
watch(selectedProductId, (id) => {
    if (useProduct.value && id && !isManualProduct.value)
        formTargetUrl.value = checkoutUrlForProduct(id) ?? '';
});
// Ko-fi convenience: pasting a full shop-item share link
// (https://ko-fi.com/s/c0e30e5fcf) extracts the code we actually need for
// the mapping, and fills the button URL with the pasted link so the button
// has somewhere to send buyers without a second manual step.
watch(selectedProductId, (val) => {
    if (selectedProvider.value !== 'kofi' || !val)
        return;
    const m = val.match(/ko-fi\.com\/s\/([A-Za-z0-9]+)/i);
    if (!m)
        return;
    if (!formTargetUrl.value) {
        formTargetUrl.value = val.startsWith('http') ? val.trim() : `https://${val.trim()}`;
    }
    selectedProductId.value = m[1];
});
watch(useProduct, (val) => {
    if (val && selectedProductId.value && !isManualProduct.value)
        formTargetUrl.value = checkoutUrlForProduct(selectedProductId.value) ?? '';
});
async function loadMappings() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    try {
        mappings.value = await listMappings(session.activeTenantSlug, session.idToken);
    }
    catch { /* non-fatal */ }
}
function syncMappingState(productId) {
    const m = ruleForProduct(mappings.value, selectedProvider.value, productId);
    if (m) {
        existingMappingId.value = m.id;
        mappingEventType.value = m.event_type || 'order.paid';
        mappingGhostSubscribed.value = m.metadata?.ghost_subscribed ?? true;
        const emailTypes = m.metadata?.ghost_email_types ?? (m.metadata?.ghost_email_type ? [m.metadata.ghost_email_type] : ['signin']);
        mappingEmailType.value = emailTypes[0] ?? 'signin';
    }
    else {
        existingMappingId.value = null;
        mappingEventType.value = 'order.paid';
        mappingGhostSubscribed.value = true;
        mappingEmailType.value = 'signin';
    }
}
async function loadButtons() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    loading.value = true;
    try {
        buttons.value = await listBuyButtons(session.activeTenantSlug, session.idToken);
    }
    finally {
        loading.value = false;
    }
}
function startNewButton() {
    resetForm();
    formRoot.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}
function resetForm() {
    editingId.value = null;
    nameTouched.value = false;
    formName.value = '';
    formLabel.value = 'Buy now';
    formDescription.value = '';
    formTargetUrl.value = '';
    formBgColor.value = '#4f46e5';
    formTextColor.value = '#ffffff';
    formBorderRadius.value = 'md';
    formWidth.value = 'auto';
    formAlignment.value = 'left';
    formTarget.value = '_blank';
    useProduct.value = true;
    selectedProductId.value = '';
    existingMappingId.value = null;
    mappingEventType.value = 'order.paid';
    mappingGhostSubscribed.value = true;
    mappingEmailType.value = 'signin';
    saveError.value = null;
}
// The shell asks the page to start over when its nav item or breadcrumb is clicked again.
const pageReset = usePageResetStore();
watch(() => pageReset.tick, () => resetForm());
function toggleUseProduct() {
    useProduct.value = !useProduct.value;
    if (!useProduct.value) {
        formTargetUrl.value = '';
        selectedProductId.value = '';
    }
}
function startEdit(btn) {
    editingId.value = btn.id;
    formName.value = btn.name;
    formLabel.value = btn.label;
    formDescription.value = btn.description;
    formBgColor.value = btn.bg_color;
    formTextColor.value = btn.text_color;
    formBorderRadius.value = btn.border_radius;
    formWidth.value = btn.width;
    formAlignment.value = btn.alignment;
    formTarget.value = btn.target || '_blank';
    saveError.value = null;
    // The button persists its own product link (product_provider/product_id)
    // since PR #72 -- restore it directly. Older buttons saved before that
    // fall back to the legacy guesswork below (target_url matched against
    // live product lists, mapping-name lookup for Ko-fi), which races the
    // async product loads and is why "Link to a product" kept showing as off.
    const PROVIDERS = ['polar', 'lemonsqueezy', 'paypal', 'gumroad', 'paddle', 'kofi', 'creem', 'patreon', 'dodo', 'digistore24'];
    const persisted = btn.product_id && PROVIDERS.includes(btn.product_provider);
    const matchingPolar = polarProducts.value.find(p => p.checkout_url && p.checkout_url === btn.target_url);
    const matchingGumroad = gumroadProducts.value.find(p => p.checkout_url && p.checkout_url === btn.target_url);
    const matchingProduct = matchingPolar ?? matchingGumroad;
    const kofiMapping = mappings.value.find(m => m.payment_provider === 'kofi' && m.metadata?.source_type === 'button' && m.metadata?.source_name === btn.name);
    if (persisted) {
        useProduct.value = true;
        selectedProvider.value = btn.product_provider;
        selectedProductId.value = btn.product_id;
        syncMappingState(btn.product_id);
        nextTick(() => { formTargetUrl.value = btn.target_url; });
    }
    else if (matchingProduct) {
        useProduct.value = true;
        selectedProvider.value = matchingPolar ? 'polar' : 'gumroad';
        selectedProductId.value = matchingProduct.id;
        syncMappingState(matchingProduct.id);
        nextTick(() => { formTargetUrl.value = btn.target_url; });
    }
    else if (kofiMapping) {
        useProduct.value = true;
        selectedProvider.value = 'kofi';
        selectedProductId.value = kofiMapping.external_product_id;
        syncMappingState(kofiMapping.external_product_id);
        nextTick(() => { formTargetUrl.value = btn.target_url; });
    }
    else {
        useProduct.value = false;
        selectedProductId.value = '';
        existingMappingId.value = null;
        mappingEventType.value = 'order.paid';
        mappingGhostSubscribed.value = true;
        mappingEmailType.value = 'signin';
        formTargetUrl.value = btn.target_url;
    }
    nextTick(() => formRoot.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
}
async function save() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    nameTouched.value = true;
    if (!formName.value.trim())
        return;
    saving.value = true;
    saveError.value = null;
    const payload = {
        name: formName.value.trim(),
        label: formLabel.value || 'Buy now',
        description: formDescription.value,
        target_url: formTargetUrl.value,
        target: formTarget.value,
        bg_color: formBgColor.value,
        text_color: formTextColor.value,
        border_radius: formBorderRadius.value,
        width: formWidth.value,
        alignment: formAlignment.value,
        product_provider: useProduct.value && selectedProductId.value ? selectedProvider.value : '',
        product_id: useProduct.value ? selectedProductId.value : '',
        // What buying this product should do in Ghost. The server turns it into the
        // one rule for that product, in the same transaction as this save (PG-254).
        // This page used to make a second call and decide between creating and
        // updating by searching a list it had loaded earlier, which is how one
        // product ended up with several rules that disagreed with each other.
        grant: {
            event_type: mappingEventType.value,
            entitlement_key: entitlementKeyForProduct(selectedProductId.value),
            metadata: {
                ghost_subscribed: mappingGhostSubscribed.value,
                ghost_email_types: mappingEmailType.value ? [mappingEmailType.value] : [],
                ghost_labels: [],
                source_type: 'button',
                source_name: formName.value.trim(),
            },
        },
    };
    try {
        if (editingId.value) {
            const updated = await updateBuyButton(session.activeTenantSlug, session.idToken, editingId.value, payload);
            buttons.value = buttons.value.map(b => b.id === updated.id ? updated : b);
        }
        else {
            const created = await createBuyButton(session.activeTenantSlug, session.idToken, payload);
            buttons.value.unshift(created);
            editingId.value = created.id;
        }
        // No second call and no post-condition check any more. The rule is written
        // in the same transaction as the button, so a saved button without one is
        // not a state that can exist (PG-254).
        //
        // Reading it back is still needed, and syncing the form state with it is the
        // part that is easy to forget: the create call used to hand back the new id
        // directly, so dropping it left the "Mapped" badge showing red on a button
        // that was mapped. An indicator that lies is worse than none, because the
        // reasonable response is to hit save again.
        if (useProduct.value && selectedProductId.value) {
            await loadMappings();
            syncMappingState(selectedProductId.value);
        }
        saveSuccess.value = true;
        setTimeout(() => { saveSuccess.value = false; }, 2500);
        saveError.value = null;
        saveErrorPlan.value = null;
    }
    catch (e) {
        saveError.value = e instanceof Error ? e.message : 'Save failed.';
        saveErrorPlan.value = isPlanLimitError(e) ? planKeyFromError(e) : null;
    }
    finally {
        saving.value = false;
    }
}
async function remove(btn) {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    if (!confirm(`Delete "${btn.name}"?`))
        return;
    await deleteBuyButton(session.activeTenantSlug, session.idToken, btn.id);
    buttons.value = buttons.value.filter(b => b.id !== btn.id);
    if (editingId.value === btn.id)
        resetForm();
}
function embedSnippet(btn) {
    return embedScript('button.js', { 'data-id': btn.id });
}
async function copyRowSnippet(btn) {
    await navigator.clipboard.writeText(embedSnippet(btn));
    copiedRowId.value = btn.id;
    setTimeout(() => { copiedRowId.value = null; }, 2000);
}
const embedConfig = computed(() => {
    if (isEditing.value && editingId.value)
        return buttons.value.find(b => b.id === editingId.value) ?? null;
    return null;
});
const copyEmbedCode = async () => {
    if (!embedConfig.value)
        return;
    await navigator.clipboard.writeText(embedSnippet(embedConfig.value));
    copiedEmbed.value = true;
    setTimeout(() => { copiedEmbed.value = false; }, 2000);
};
watch(selectedProductId, (id) => { if (id)
    syncMappingState(id); });
onMounted(() => { loadButtons(); loadPolarProducts(); loadPayPalProducts(); loadGumroadProducts(); loadPaddleProducts(); loadCreemProducts(); loadDodoProducts(); loadDigistore24Products(); loadPatreonProducts(); loadMappings(); });
watch(() => session.activeTenantSlug, () => { loadButtons(); loadPolarProducts(); loadPayPalProducts(); loadGumroadProducts(); loadPaddleProducts(); loadCreemProducts(); loadDodoProducts(); loadDigistore24Products(); loadPatreonProducts(); loadMappings(); });
// Patreon only grants on an active pledge (subscription.active); there is no
// one-off "order.paid" for a membership. Default the event type accordingly
// when Patreon is picked so the mapping matches the webhook.
watch(selectedProvider, (p) => { if (p === 'patreon')
    mappingEventType.value = 'subscription.active'; });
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
    buttons: {},
    loading: {},
    buttonList: {},
    editingId: {},
    copiedRowId: {},
    isEditing: {},
    nameTouched: {},
    showNameError: {},
    useProduct: {},
    selectedProductId: {},
    isManualProduct: {},
    productsLoading: {},
    productsError: {},
    selectedProvider: {},
    polarNeedsToken: {},
    session: {},
    polarSandbox: {},
    existingMappingId: {},
    mappingEventType: {},
    formTarget: {},
    saveError: {},
    saveErrorPlan: {},
    saving: {},
    formName: {},
    saveSuccess: {},
    formAlignment: {},
    formLabel: {},
    formDescription: {},
    embedConfig: {},
    copiedEmbed: {},
});
const __VLS_template = () => {
    const { buttons, loading, buttonList, editingId, copiedRowId, isEditing, nameTouched, showNameError, useProduct, selectedProductId, isManualProduct, productsLoading, productsError, selectedProvider, polarNeedsToken, session, polarSandbox, existingMappingId, mappingEventType, formTarget, saveError, saveErrorPlan, saving, formName, saveSuccess, formAlignment, formLabel, formDescription, embedConfig, copiedEmbed } = __VLS_dotValueBindings();
    const __VLS_0 = AppShell || AppShell;
    // @ts-ignore
    const __VLS_1 = __VLS_asFunctionalComponent1(__VLS_0, new {}({}));
    const __VLS_2 = __VLS_1({}, ...__VLS_functionalComponentArgsRest(__VLS_1));
    var __VLS_3;
    const { default: __VLS_5 } = __VLS_nonNull(__VLS_3.slots);
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "space-y-5" },
    });
    /** @type {__VLS_StyleScopedClasses['space-y-5']} */ ;
    let __VLS_6;
    /** @ts-ignore @type { | typeof PageHeader} */
    PageHeader;
    // @ts-ignore
    const __VLS_7 = __VLS_asFunctionalComponent1(__VLS_6, new {}({
        // @ts-ignore
        title: "Buy Buttons",
        // @ts-ignore
        description: "One script tag per button. Paste it anywhere, then update the label, color, or link here and it changes everywhere instantly, no HTML to touch.",
    }));
    const __VLS_8 = __VLS_7({
        title: "Buy Buttons",
        description: "One script tag per button. Paste it anywhere, then update the label, color, or link here and it changes everywhere instantly, no HTML to touch.",
    }, ...__VLS_functionalComponentArgsRest(__VLS_7));
    __VLS_asFunctionalElement1(__VLS_intrinsics.details, __VLS_intrinsics.details)({
        ...{ class: "group rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40" },
    });
    /** @type {__VLS_StyleScopedClasses['group']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.summary, __VLS_intrinsics.summary)({
        ...{ class: "cursor-pointer list-none text-sm font-semibold text-slate-700 marker:hidden dark:text-slate-200" },
    });
    /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
    /** @type {__VLS_StyleScopedClasses['list-none']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['marker:hidden']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "inline-flex items-center gap-2" },
    });
    /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
        ...{ class: "h-4 w-4 text-slate-500 transition-transform group-open:rotate-90" },
        fill: "none",
        stroke: "currentColor",
        'stroke-width': "2",
        viewBox: "0 0 24 24",
        'aria-hidden': "true",
    });
    /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
    /** @type {__VLS_StyleScopedClasses['group-open:rotate-90']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
        'stroke-linecap': "round",
        'stroke-linejoin': "round",
        d: "m9 6 6 6-6 6",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "rounded-2xl border border-slate-200 dark:border-slate-800 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900" },
    });
    /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-5 py-4" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-b']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({
        ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-xs text-slate-500 dark:text-slate-400 mt-0.5" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex shrink-0 items-center gap-2" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300" },
    });
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    (buttons.value.length);
    let __VLS_11;
    /** @ts-ignore @type { | typeof UiButton | typeof UiButton} */
    UiButton;
    // @ts-ignore
    const __VLS_12 = __VLS_asFunctionalComponent1(__VLS_11, new {}({
        // @ts-ignore
        ...{ 'onClick': {} },
        // @ts-ignore
        variant: "primary",
        // @ts-ignore
        size: "sm",
    }));
    const __VLS_13 = __VLS_12({
        ...{ 'onClick': {} },
        variant: "primary",
        size: "sm",
    }, ...__VLS_functionalComponentArgsRest(__VLS_12));
    let __VLS_16;
    const __VLS_17 = {
        /** @type {typeof __VLS_16.click} */
        onClick: (startNewButton),
    };
    void __VLS_17;
    var __VLS_14;
    var __VLS_15;
    const { default: __VLS_18 } = __VLS_nonNull(__VLS_14.slots);
    // @ts-ignore
    [buttons,];
    if (loading.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "px-5 py-8 text-center text-sm text-slate-400 dark:text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-8']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    }
    else if (buttons.value.length === 0) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "px-5 py-10 text-center text-sm text-slate-400 dark:text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-10']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.ul, __VLS_intrinsics.ul)({
            ...{ class: "divide-y divide-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['divide-y']} */ ;
        /** @type {__VLS_StyleScopedClasses['divide-slate-100']} */ ;
        const __VLS_19 = __VLS_tryAsConstant((buttonList.value.visible.value));
        for (const [btn] of __VLS_vFor(__VLS_nonNull(__VLS_19))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({
                key: (btn.id),
                ...{ class: "flex items-start gap-4 px-5 py-4" },
                ...{ class: (editingId.value === btn.id ? 'bg-indigo-50 dark:bg-indigo-500/10' : '') },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-4']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
                ...{ class: "mt-0.5 h-3 w-3 shrink-0 rounded-full ring-1 ring-slate-200 dark:ring-slate-700" },
                ...{ style: ({ backgroundColor: btn.bg_color }) },
            });
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['ring-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['ring-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:ring-slate-700']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "min-w-0 flex-1" },
            });
            /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-sm font-medium text-slate-900 dark:text-slate-100 truncate" },
            });
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
            (btn.name);
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
            (btn.label);
            if (btn.target_url) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                (btn.target_url);
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex shrink-0 items-center gap-2 mt-0.5" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!!(loading.value))
                            throw 0;
                        if (!!(buttons.value.length === 0))
                            throw 0;
                        return (copyRowSnippet(btn));
                        // @ts-ignore
                        [loading, buttons, buttonList, editingId,];
                    } },
                type: "button",
                ...{ class: "flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:border-indigo-300 hover:text-indigo-700" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:border-indigo-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-indigo-700']} */ ;
            if (copiedRowId.value !== btn.id) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                    ...{ class: "h-3 w-3" },
                    fill: "none",
                    stroke: "currentColor",
                    'stroke-width': "2",
                    viewBox: "0 0 24 24",
                });
                /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                    'stroke-linecap': "round",
                    'stroke-linejoin': "round",
                    d: "M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z",
                });
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                    ...{ class: "h-3 w-3 text-emerald-500" },
                    fill: "none",
                    stroke: "currentColor",
                    'stroke-width': "2.5",
                    viewBox: "0 0 24 24",
                });
                /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-emerald-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                    'stroke-linecap': "round",
                    'stroke-linejoin': "round",
                    d: "M4.5 12.75l6 6 9-13.5",
                });
            }
            (copiedRowId.value === btn.id ? 'Copied' : 'Copy');
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!!(loading.value))
                            throw 0;
                        if (!!(buttons.value.length === 0))
                            throw 0;
                        return (startEdit(btn));
                        // @ts-ignore
                        [copiedRowId, copiedRowId,];
                    } },
                type: "button",
                ...{ class: "flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:border-amber-300 hover:text-amber-600" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:border-amber-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-amber-600']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-3 w-3" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!!(loading.value))
                            throw 0;
                        if (!!(buttons.value.length === 0))
                            throw 0;
                        return (remove(btn));
                    } },
                type: "button",
                ...{ class: "flex items-center rounded border border-slate-200 dark:border-slate-800 p-1 text-slate-500 dark:text-slate-400 hover:border-red-200 hover:text-red-500" },
                'aria-label': (`Delete ${btn.name}`),
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['p-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:border-red-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-red-500']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-3.5 w-3.5" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2",
                viewBox: "0 0 24 24",
                'aria-hidden': "true",
            });
            /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
            });
        }
    }
    let __VLS_20;
    /** @ts-ignore @type { | typeof ShowMoreRow} */
    ShowMoreRow;
    // @ts-ignore
    const __VLS_21 = __VLS_asFunctionalComponent1(__VLS_20, new {}({
        // @ts-ignore
        ...{ 'onToggle': {} },
        // @ts-ignore
        hiddenCount: (buttonList.value.hiddenCount.value),
        // @ts-ignore
        canCollapse: (buttonList.value.canCollapse.value),
    }));
    const __VLS_22 = __VLS_21({
        ...{ 'onToggle': {} },
        hiddenCount: (buttonList.value.hiddenCount.value),
        canCollapse: (buttonList.value.canCollapse.value),
    }, ...__VLS_functionalComponentArgsRest(__VLS_21));
    let __VLS_25;
    const __VLS_26 = {
        /** @type {typeof __VLS_25.toggle} */
        onToggle: (buttonList.value.toggle),
    };
    void __VLS_26;
    var __VLS_23;
    var __VLS_24;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ref: "formRoot",
        ...{ class: "grid scroll-mt-20 gap-6 lg:grid-cols-2 [&>*]:min-w-0" },
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['scroll-mt-20']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-6']} */ ;
    /** @type {__VLS_StyleScopedClasses['lg:grid-cols-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['[&>*]:min-w-0']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-5" },
        ...{ class: (isEditing.value ? 'ring-2 ring-indigo-400' : '') },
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
    /** @type {__VLS_StyleScopedClasses['space-y-5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({
        ...{ class: "text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    (isEditing.value ? 'Edit button' : 'New button');
    if (isEditing.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (resetForm) },
            type: "button",
            ...{ class: "flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:border-indigo-300 hover:text-indigo-600" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:border-indigo-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-indigo-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-3 w-3" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M12 4.5v15m7.5-7.5h-15",
        });
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "bb-name",
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "text-red-600 dark:text-rose-400" },
        'aria-hidden': "true",
    });
    /** @type {__VLS_StyleScopedClasses['text-red-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        ...{ onBlur: (...[$event]) => {
                void $event;
                return (nameTouched.value = true);
                // @ts-ignore
                [buttonList, buttonList, buttonList, isEditing, isEditing, isEditing, nameTouched,];
            } },
        id: "bb-name",
        value: (formName.value),
        type: "text",
        placeholder: "e.g. Buy me a coffee",
        required: true,
        'aria-invalid': (showNameError.value),
        'aria-describedby': (showNameError.value ? 'bb-name-error' : undefined),
        ...{ class: "w-full rounded-lg border px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none" },
        ...{ class: (showNameError.value ? 'border-red-300 focus:border-red-400' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-400') },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    if (showNameError.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            id: "bb-name-error",
            ...{ class: "mt-1 text-xs text-red-600 dark:text-rose-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-red-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "bb-label",
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        id: "bb-label",
        value: (formLabel.value),
        type: "text",
        placeholder: "Buy now",
        ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "bb-description",
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        id: "bb-description",
        value: (formDescription.value),
        type: "text",
        placeholder: "e.g. Support my work with a one-time coffee",
        ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "rounded-lg border p-4 space-y-3 transition-colors" },
        ...{ class: (useProduct.value ? 'border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-800') },
    });
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        id: "bb-use-product",
        ...{ class: "text-sm font-medium" },
        ...{ class: (useProduct.value ? 'text-indigo-800 dark:text-indigo-300' : 'text-slate-800 dark:text-slate-100') },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        id: "bb-use-product-hint",
        ...{ class: "text-xs mt-0.5" },
        ...{ class: (useProduct.value ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400') },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (toggleUseProduct) },
        type: "button",
        role: "switch",
        'aria-checked': (useProduct.value),
        'aria-labelledby': "bb-use-product",
        'aria-describedby': "bb-use-product-hint",
        ...{ class: "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors" },
        ...{ class: (useProduct.value ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600') },
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-6']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-11']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-transparent']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span)({
        ...{ class: "inline-block h-5 w-5 rounded-full bg-white shadow transition-transform" },
        ...{ class: (useProduct.value ? 'translate-x-5' : 'translate-x-0') },
    });
    /** @type {__VLS_StyleScopedClasses['inline-block']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['shadow']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
    if (useProduct.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "space-y-2" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-2']} */ ;
        let __VLS_27;
        /** @ts-ignore @type { | typeof ProviderPicker} */
        ProviderPicker;
        // @ts-ignore
        const __VLS_28 = __VLS_asFunctionalComponent1(__VLS_27, new {}({
            // @ts-ignore
            ...{ 'onUpdate:modelValue': {} },
            // @ts-ignore
            modelValue: (selectedProvider.value),
        }));
        const __VLS_29 = __VLS_28({
            ...{ 'onUpdate:modelValue': {} },
            modelValue: (selectedProvider.value),
        }, ...__VLS_functionalComponentArgsRest(__VLS_28));
        let __VLS_32;
        const __VLS_33 = {
            /** @type {typeof __VLS_32.'update:modelValue'} */
            'onUpdate:modelValue': (...[$event]) => {
                void $event;
                if (!(useProduct.value))
                    throw 0;
                return (selectedProductId.value = '');
                // @ts-ignore
                [formName, showNameError, showNameError, showNameError, showNameError, formLabel, formDescription, useProduct, useProduct, useProduct, useProduct, useProduct, useProduct, useProduct, selectedProvider, selectedProductId,];
            },
        };
        void __VLS_33;
        var __VLS_30;
        var __VLS_31;
        if (isManualProduct.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                value: (selectedProductId.value),
                type: "text",
                placeholder: "Paste a shop item link (ko-fi.com/s/...), a tier name, or kofi-support",
                ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
            });
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.code, __VLS_intrinsics.code)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.code, __VLS_intrinsics.code)({});
        }
        else {
            if (productsLoading.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-xs text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            }
            else if (productsError.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-xs text-amber-800 dark:text-amber-300" },
                });
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-amber-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-amber-300']} */ ;
                (productsError.value);
                if (selectedProvider.value === 'polar' && polarNeedsToken.value) {
                    let __VLS_34;
                    /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
                    RouterLink;
                    // @ts-ignore
                    const __VLS_35 = __VLS_asFunctionalComponent1(__VLS_34, new {}({
                        // @ts-ignore
                        to: (`/t/${session.value.activeTenantSlug}/connection/polar`),
                        // @ts-ignore
                        ...{ class: "ml-1 font-semibold text-indigo-700 underline underline-offset-2 dark:text-indigo-300" },
                    }));
                    const __VLS_36 = __VLS_35({
                        to: (`/t/${session.value.activeTenantSlug}/connection/polar`),
                        ...{ class: "ml-1 font-semibold text-indigo-700 underline underline-offset-2 dark:text-indigo-300" },
                    }, ...__VLS_functionalComponentArgsRest(__VLS_35));
                    /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
                    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-indigo-700']} */ ;
                    /** @type {__VLS_StyleScopedClasses['underline']} */ ;
                    /** @type {__VLS_StyleScopedClasses['underline-offset-2']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-indigo-300']} */ ;
                    var __VLS_37;
                    const { default: __VLS_39 } = __VLS_nonNull(__VLS_37.slots);
                    // @ts-ignore
                    [isManualProduct, selectedProductId, productsLoading, productsError, productsError, selectedProvider, polarNeedsToken, session,];
                }
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
                    value: (selectedProductId.value),
                    'aria-label': "Product",
                    ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
                });
                /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                    value: "",
                });
                const __VLS_40 = __VLS_tryAsConstant((__VLS_unwrap(activeProducts, {})[0]));
                for (const [p] of __VLS_vFor(__VLS_nonNull(__VLS_40))) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                        key: (p.id),
                        value: (p.id),
                    });
                    (p.name);
                    // @ts-ignore
                    [selectedProductId, activeProducts,];
                }
            }
        }
        if (polarSandbox.value && selectedProvider.value === 'polar') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-amber-600 dark:text-amber-400" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
        }
        if (selectedProvider.value === 'paypal') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        }
        else if (selectedProvider.value === 'paddle') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        }
        else if (selectedProvider.value === 'patreon') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        }
        else if (!isManualProduct.value && selectedProductId.value && !checkoutUrlForProduct(selectedProductId.value)) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-red-600" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-red-600']} */ ;
            if (selectedProvider.value === 'polar') {
                __VLS_asFunctionalElement1(__VLS_intrinsics.code, __VLS_intrinsics.code)({});
            }
        }
    }
    if (useProduct.value && selectedProductId.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "rounded-lg border border-indigo-100 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-500/10 p-4 space-y-3" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-indigo-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-indigo-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-50/40']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-indigo-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
        /** @type {__VLS_StyleScopedClasses['tracking-widest']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
        if (existingMappingId.value !== null) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300" },
            });
            /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-emerald-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-2.5 w-2.5" },
                fill: "currentColor",
                viewBox: "0 0 20 20",
            });
            /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-2.5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'fill-rule': "evenodd",
                d: "M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z",
                'clip-rule': "evenodd",
            });
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
            });
            /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-rose-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-rose-500/15']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-2.5 w-2.5" },
                fill: "currentColor",
                viewBox: "0 0 20 20",
            });
            /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-2.5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'fill-rule': "evenodd",
                d: "M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z",
                'clip-rule': "evenodd",
            });
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "space-y-1.5" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-1.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-medium text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid grid-cols-2 gap-1.5" },
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['grid-cols-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(useProduct.value && selectedProductId.value))
                        throw 0;
                    return (mappingEventType.value = 'order.paid');
                    // @ts-ignore
                    [polarSandbox, selectedProvider, selectedProvider, selectedProvider, selectedProvider, selectedProvider, isManualProduct, selectedProductId, selectedProductId, selectedProductId, useProduct, existingMappingId, mappingEventType,];
                } },
            type: "button",
            ...{ class: "flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors" },
            ...{ class: (mappingEventType.value === 'order.paid' ? 'border-indigo-300 bg-white dark:border-indigo-500/50 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-800 bg-white/60 hover:bg-white dark:bg-slate-800/40 dark:hover:bg-slate-800') },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-medium text-slate-800 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-[10px] text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "h-3.5 w-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ml-2" },
            ...{ class: (mappingEventType.value === 'order.paid' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-700') },
        });
        /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['ml-2']} */ ;
        if (mappingEventType.value === 'order.paid') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
                ...{ class: "h-1.5 w-1.5 rounded-full bg-white" },
            });
            /** @type {__VLS_StyleScopedClasses['h-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(useProduct.value && selectedProductId.value))
                        throw 0;
                    return (mappingEventType.value = 'subscription.active');
                    // @ts-ignore
                    [mappingEventType, mappingEventType, mappingEventType, mappingEventType,];
                } },
            type: "button",
            ...{ class: "flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors" },
            ...{ class: (mappingEventType.value === 'subscription.active' ? 'border-indigo-300 bg-white dark:border-indigo-500/50 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-800 bg-white/60 hover:bg-white dark:bg-slate-800/40 dark:hover:bg-slate-800') },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-medium text-slate-800 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-[10px] text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "h-3.5 w-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ml-2" },
            ...{ class: (mappingEventType.value === 'subscription.active' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-700') },
        });
        /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['ml-2']} */ ;
        if (mappingEventType.value === 'subscription.active') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
                ...{ class: "h-1.5 w-1.5 rounded-full bg-white" },
            });
            /** @type {__VLS_StyleScopedClasses['h-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-medium text-slate-800 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-[10px] text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex gap-3" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "flex items-center gap-1 cursor-pointer text-xs text-slate-700 dark:text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "radio",
            value: (true),
            ...{ class: "accent-indigo-600" },
        });
        (__VLS_unwrap(mappingGhostSubscribed, {})[0]);
        /** @type {__VLS_StyleScopedClasses['accent-indigo-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "flex items-center gap-1 cursor-pointer text-xs text-slate-700 dark:text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "radio",
            value: (false),
            ...{ class: "accent-indigo-600" },
        });
        (__VLS_unwrap(mappingGhostSubscribed, {})[0]);
        /** @type {__VLS_StyleScopedClasses['accent-indigo-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-medium text-slate-800 dark:text-slate-100 mb-1.5" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
            value: (__VLS_unwrap(mappingEmailType, {})[0]),
            'aria-label': "Ghost email",
            ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "signin",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "signup",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "subscribe",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-[10px] text-slate-400 dark:text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "bb-url",
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    if (useProduct.value && selectedProvider.value === 'patreon') {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "ml-1 text-slate-400 dark:text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    }
    else if (useProduct.value && selectedProductId.value && !isManualProduct.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "ml-1 text-indigo-500" },
        });
        /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-500']} */ ;
    }
    else if (useProduct.value && isManualProduct.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "ml-1 text-slate-400 dark:text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    }
    else if (!useProduct.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "ml-1 text-slate-400 dark:text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        id: "bb-url",
        type: "url",
        placeholder: (isManualProduct.value ? 'https://ko-fi.com/yourname' : useProduct.value ? 'Select a product above' : 'https://example.com/checkout'),
        ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
    });
    (__VLS_unwrap(formTargetUrl, {})[0]);
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "grid grid-cols-2 gap-3" },
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['grid-cols-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "bb-bg",
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-2" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        type: "color",
        'aria-label': "Pick the button color",
        ...{ class: "h-9 w-12 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-800 p-0.5" },
    });
    (__VLS_unwrap(formBgColor, {})[0]);
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-12']} */ ;
    /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-0.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        id: "bb-bg",
        value: (__VLS_unwrap(formBgColor, {})[0]),
        type: "text",
        placeholder: "#4f46e5",
        ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm font-mono text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "bb-text",
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-2" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        type: "color",
        'aria-label': "Pick the text color",
        ...{ class: "h-9 w-12 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-800 p-0.5" },
    });
    (__VLS_unwrap(formTextColor, {})[0]);
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-12']} */ ;
    /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-0.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        id: "bb-text",
        value: (__VLS_unwrap(formTextColor, {})[0]),
        type: "text",
        placeholder: "#ffffff",
        ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm font-mono text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "grid grid-cols-3 gap-3" },
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['grid-cols-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "bb-corners",
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
        id: "bb-corners",
        value: (__VLS_unwrap(formBorderRadius, {})[0]),
        ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "none",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "md",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "full",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "bb-width",
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
        id: "bb-width",
        value: (__VLS_unwrap(formWidth, {})[0]),
        ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "auto",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "full",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "bb-align",
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
        id: "bb-align",
        value: (formAlignment.value),
        ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "left",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "center",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "right",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 dark:border-slate-800 dark:bg-slate-800/40 px-3 py-2.5" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        ...{ class: "text-xs font-medium text-slate-600 dark:text-slate-300" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 p-0.5" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-0.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (formTarget.value = '_blank');
                // @ts-ignore
                [mappingEventType, mappingEventType, mappingEventType, mappingGhostSubscribed, mappingGhostSubscribed, mappingEmailType, useProduct, useProduct, useProduct, useProduct, useProduct, selectedProvider, selectedProductId, isManualProduct, isManualProduct, isManualProduct, formTargetUrl, formBgColor, formBgColor, formTextColor, formTextColor, formBorderRadius, formWidth, formAlignment, formTarget,];
            } },
        type: "button",
        ...{ class: "rounded px-3 py-1 text-xs font-medium transition-colors" },
        ...{ class: (formTarget.value === '_blank' ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:text-slate-100') },
    });
    /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (formTarget.value = '_self');
                // @ts-ignore
                [formTarget, formTarget,];
            } },
        type: "button",
        ...{ class: "rounded px-3 py-1 text-xs font-medium transition-colors" },
        ...{ class: (formTarget.value === '_self' ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:text-slate-100') },
    });
    /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    if (saveError.value && saveErrorPlan.value) {
        const __VLS_41 = UpgradeBanner;
        // @ts-ignore
        const __VLS_42 = __VLS_asFunctionalComponent1(__VLS_41, new {}({
            // @ts-ignore
            message: (saveError.value),
            // @ts-ignore
            planKey: (saveErrorPlan.value),
        }));
        const __VLS_43 = __VLS_42({
            message: (saveError.value),
            planKey: (saveErrorPlan.value),
        }, ...__VLS_functionalComponentArgsRest(__VLS_42));
    }
    else if (saveError.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50 dark:bg-rose-500/10 p-3 text-xs text-red-700 dark:text-rose-300" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-red-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-red-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-rose-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-red-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
        (saveError.value);
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-end pt-1" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-end']} */ ;
    /** @type {__VLS_StyleScopedClasses['pt-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (save) },
        type: "button",
        disabled: (saving.value || !formName.value.trim()),
        ...{ class: "flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed" },
        ...{ class: (saveSuccess.value ? 'bg-emerald-600' : saving.value ? 'bg-slate-400' : 'bg-indigo-600 hover:bg-indigo-700') },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    /** @type {__VLS_StyleScopedClasses['disabled:opacity-40']} */ ;
    /** @type {__VLS_StyleScopedClasses['disabled:cursor-not-allowed']} */ ;
    if (saveSuccess.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-4 w-4" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2.5",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M4.5 12.75l6 6 9-13.5",
        });
    }
    else if (!saving.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-4 w-4" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M17 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V7l-4-4z",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M17 3v4H7V3",
        });
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-4 w-4 animate-spin" },
            fill: "none",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['animate-spin']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
            ...{ class: "opacity-25" },
            cx: "12",
            cy: "12",
            r: "10",
            stroke: "currentColor",
            'stroke-width': "4",
        });
        /** @type {__VLS_StyleScopedClasses['opacity-25']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            ...{ class: "opacity-75" },
            fill: "currentColor",
            d: "M4 12a8 8 0 018-8v8H4z",
        });
        /** @type {__VLS_StyleScopedClasses['opacity-75']} */ ;
    }
    (saveSuccess.value ? 'Saved!' : saving.value ? 'Saving...' : isEditing.value ? 'Save changes' : 'Save');
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "space-y-6 self-start lg:sticky lg:top-16" },
    });
    /** @type {__VLS_StyleScopedClasses['space-y-6']} */ ;
    /** @type {__VLS_StyleScopedClasses['self-start']} */ ;
    /** @type {__VLS_StyleScopedClasses['lg:sticky']} */ ;
    /** @type {__VLS_StyleScopedClasses['lg:top-16']} */ ;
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
        ...{ class: "text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-4" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 dark:border-slate-800 dark:bg-slate-800/40 p-6" },
    });
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-6']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ style: ({ display: 'flex', justifyContent: formAlignment.value === 'center' ? 'center' : formAlignment.value === 'right' ? 'flex-end' : 'flex-start' }) },
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ style: (__VLS_unwrap(previewStyle, {})[0]) },
    });
    (formLabel.value || 'Buy now');
    if (formDescription.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-1.5 text-xs text-slate-500 dark:text-slate-400" },
            ...{ style: ({ textAlign: formAlignment.value }) },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        (formDescription.value);
    }
    if (embedConfig.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
            ...{ class: "rounded-xl border-2 border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 p-5 shadow-sm space-y-4" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-emerald-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-emerald-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-emerald-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-emerald-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({
            ...{ class: "text-sm font-semibold text-emerald-900" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-emerald-700 dark:text-emerald-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between mb-1.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-medium text-emerald-800 dark:text-emerald-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
        (embedConfig.value.name);
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (__VLS_unwrap(copyEmbedCode, {})[0]) },
            type: "button",
            ...{ class: "flex items-center gap-1 rounded border border-emerald-300 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-emerald-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-emerald-100']} */ ;
        if (!copiedEmbed.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-3 w-3" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z",
            });
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-3 w-3 text-emerald-600 dark:text-emerald-400" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2.5",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-emerald-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-emerald-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M4.5 12.75l6 6 9-13.5",
            });
        }
        (copiedEmbed.value ? 'Copied' : 'Copy');
        __VLS_asFunctionalElement1(__VLS_intrinsics.pre, __VLS_intrinsics.pre)({
            ...{ class: "overflow-x-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['overflow-x-auto']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.code, __VLS_intrinsics.code)({});
        (embedSnippet(embedConfig.value));
    }
    // @ts-ignore
    [formTarget, saveError, saveError, saveError, saveError, saveErrorPlan, saveErrorPlan, saving, saving, saving, saving, formName, saveSuccess, saveSuccess, saveSuccess, isEditing, formAlignment, formAlignment, formAlignment, previewStyle, formLabel, formDescription, formDescription, embedConfig, embedConfig, embedConfig, copyEmbedCode, copiedEmbed, copiedEmbed,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
