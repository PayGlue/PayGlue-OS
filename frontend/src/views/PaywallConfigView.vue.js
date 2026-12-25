/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import AppShell from '../components/AppShell.vue';
import { PageHeader, ProviderPicker, ShowMoreRow, UiButton } from '../components/ui';
import { useCollapsedList } from '../lib/collapsedList';
import UpgradeBanner from '../components/UpgradeBanner.vue';
import { useSessionStore } from '../stores/session';
import { usePageResetStore } from '../stores/pageReset';
import { isPlanLimitError, planKeyFromError } from '../lib/planUpgrade';
import { getPolarProducts, getPayPalProducts, getGumroadProducts, getPaddleProducts, getCreemProducts, getDodoProducts, getDigistore24Products, getPatreonProducts, listPaywallConfigs, createPaywallConfig, updatePaywallConfig, deletePaywallConfig, listPricingTables, listMappings, } from '../lib/api';
import { entitlementKeyForProduct, ruleForProduct } from '../lib/mappingKeys';
import { useHeaderScriptStatus } from '../composables/useHeaderScriptStatus';
const session = useSessionStore();
const { isInstalled: headerScriptInstalled } = useHeaderScriptStatus();
const selectedProvider = ref('polar');
const isManualProduct = computed(() => selectedProvider.value === 'kofi');
const polarProducts = ref([]);
const polarProductsLoading = ref(false);
const polarProductsError = ref(null);
// Same as the buy button editor (PG-402): the real reason for an empty
// product list, and "Required" only once the name was left or saved empty.
const polarNeedsToken = ref(false);
const nameTouched = ref(false);
const showNameError = computed(() => nameTouched.value && !formName.value.trim());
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
const savedConfigs = ref([]);
const configsLoading = ref(false);
const editingId = ref(null);
const configList = useCollapsedList(savedConfigs, editingId);
const formRoot = ref(null);
const ctaMode = ref('product');
const formName = ref('');
const selectedProductId = ref('');
const selectedTableId = ref('');
const pricingTables = ref([]);
const tablesLoading = ref(false);
const headline = ref('Premium content');
const body = ref('Purchase access to continue reading.');
const buttonText = ref('Get access');
const buttonUrl = ref('');
const buttonColor = ref('#4f46e5');
const textColor = ref('#ffffff');
const borderRadius = ref('md');
const formWidth = ref('auto');
const formAlignment = ref('left');
const mappings = ref([]);
const existingMappingId = ref(null);
const mappingEventType = ref('order.paid');
const mappingGhostSubscribed = ref(true);
const mappingEmailType = ref('signin');
const saving = ref(false);
const saveError = ref(null);
const saveErrorPlan = ref(null);
const copiedRowId = ref(null);
const justSavedConfig = ref(null);
const copiedStep2 = ref(false);
const isEditing = computed(() => editingId.value !== null);
function buildSnippet(cfg) {
    const lines = [];
    if (cfg.id) {
        lines.push(`  data-paywall-id="${cfg.id}"`);
    }
    else if (cfg.product_id) {
        lines.push(`  data-product-id="${cfg.product_id}"`);
    }
    return `<!-- Everything above this line is visible to everyone. Content below is hidden behind the paywall. -->\n<div data-payglue-gated\n${lines.join('\n')}></div>`;
}
// Paywalls are not positional, so unlike pricing tiers (PG-233) their key stays
// fixed. It still belongs in the lookup: a buy button pointing at the same
// product owns a different mapping, and matching on the product alone made the
// two overwrite each other.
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
async function loadMappings() {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    try {
        mappings.value = await listMappings(slug, token);
    }
    catch { /* non-fatal */ }
}
function resetForm() {
    editingId.value = null;
    nameTouched.value = false;
    formName.value = '';
    selectedProductId.value = '';
    selectedTableId.value = '';
    ctaMode.value = 'product';
    headline.value = 'Premium content';
    body.value = 'Purchase access to continue reading.';
    buttonText.value = 'Get access';
    buttonUrl.value = '';
    buttonColor.value = '#4f46e5';
    textColor.value = '#ffffff';
    borderRadius.value = 'md';
    formWidth.value = 'auto';
    formAlignment.value = 'left';
    existingMappingId.value = null;
    mappingEventType.value = 'order.paid';
    mappingGhostSubscribed.value = true;
    mappingEmailType.value = 'signin';
}
// The shell asks the page to start over when its nav item or breadcrumb is clicked again.
const pageReset = usePageResetStore();
watch(() => pageReset.tick, () => resetForm());
function startNewPaywall() {
    resetForm();
    formRoot.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}
function startEdit(cfg) {
    justSavedConfig.value = null;
    editingId.value = cfg.id;
    formName.value = cfg.name;
    headline.value = cfg.headline;
    body.value = cfg.body;
    buttonText.value = cfg.button_text;
    buttonColor.value = cfg.button_color;
    textColor.value = cfg.text_color || '#ffffff';
    borderRadius.value = cfg.border_radius || 'md';
    formWidth.value = cfg.width || 'auto';
    formAlignment.value = cfg.alignment || 'left';
    if (cfg.button_url?.startsWith('payglue-table:')) {
        ctaMode.value = 'pricing_table';
        selectedTableId.value = cfg.button_url.replace('payglue-table:', '');
        nextTick(() => { buttonUrl.value = cfg.button_url; });
    }
    else if (cfg.product_id) {
        ctaMode.value = 'product';
        selectedProductId.value = cfg.product_id;
        const mappedProvider = mappings.value.find(m => m.external_product_id === cfg.product_id)?.payment_provider;
        if (mappedProvider === 'kofi')
            selectedProvider.value = 'kofi';
        else if (mappedProvider === 'creem')
            selectedProvider.value = 'creem';
        else if (mappedProvider === 'dodo')
            selectedProvider.value = 'dodo';
        else if (mappedProvider === 'digistore24')
            selectedProvider.value = 'digistore24';
        else if (mappedProvider === 'patreon')
            selectedProvider.value = 'patreon';
        else if (paypalProducts.value.some(p => p.id === cfg.product_id))
            selectedProvider.value = 'paypal';
        else if (gumroadProducts.value.some(p => p.id === cfg.product_id))
            selectedProvider.value = 'gumroad';
        else if (paddleProducts.value.some(p => p.id === cfg.product_id))
            selectedProvider.value = 'paddle';
        else
            selectedProvider.value = 'polar';
        syncMappingState(cfg.product_id);
        // A config saved without a link (PayPal plans used to come without one)
        // gets the product's link filled in, so saving it once repairs the button.
        nextTick(() => { buttonUrl.value = cfg.button_url || (isManualProduct.value ? '' : checkoutUrlForProduct(cfg.product_id)); });
    }
    else {
        ctaMode.value = 'custom';
        nextTick(() => { buttonUrl.value = cfg.button_url; });
    }
    nextTick(() => formRoot.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
}
async function saveConfig() {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    nameTouched.value = true;
    if (!formName.value.trim())
        return;
    saving.value = true;
    saveError.value = null;
    const product = activeProducts.value.find(p => p.id === selectedProductId.value);
    const payload = {
        name: formName.value.trim() || 'Untitled paywall',
        product_provider: ctaMode.value === 'product' && selectedProductId.value ? selectedProvider.value : '',
        product_id: ctaMode.value === 'product' ? selectedProductId.value : '',
        // What buying this product should do in Ghost. The server writes the one
        // rule for it in the same transaction as the paywall (PG-254).
        grant: {
            event_type: mappingEventType.value,
            entitlement_key: entitlementKeyForProduct(selectedProductId.value),
            metadata: {
                ghost_subscribed: mappingGhostSubscribed.value,
                ghost_email_types: mappingEmailType.value ? [mappingEmailType.value] : [],
                ghost_labels: [],
                source_type: 'paywall',
                source_name: formName.value.trim(),
            },
        },
        product_name: ctaMode.value === 'product' ? (product?.name ?? selectedProductId.value) : (ctaMode.value === 'pricing_table' ? (pricingTables.value.find(t => t.id === selectedTableId.value)?.name ?? 'Pricing Table') : 'Custom URL'),
        headline: headline.value || 'Premium content',
        body: body.value || 'Purchase access to continue reading.',
        button_text: buttonText.value || 'Get access',
        button_url: buttonUrl.value,
        button_color: buttonColor.value,
        text_color: textColor.value,
        border_radius: borderRadius.value,
        width: formWidth.value,
        alignment: formAlignment.value,
    };
    try {
        if (isEditing.value && editingId.value) {
            const updated = await updatePaywallConfig(slug, token, editingId.value, payload);
            savedConfigs.value = savedConfigs.value.map(c => c.id === updated.id ? updated : c);
        }
        else {
            const created = await createPaywallConfig(slug, token, payload);
            savedConfigs.value.unshift(created);
            justSavedConfig.value = created;
        }
        // The rule is written server-side with the paywall, so a saved paywall
        // without one is not a state that can exist any more (PG-254). Reading it
        // back and syncing the form is what keeps the "Mapped" badge honest, see
        // the note in BuyButtonView.
        if (ctaMode.value === 'product' && selectedProductId.value) {
            await loadMappings();
            syncMappingState(selectedProductId.value);
        }
        if (isEditing.value)
            justSavedConfig.value = null;
        resetForm();
    }
    catch (err) {
        saveError.value = err instanceof Error ? err.message : 'Could not save. Check the console for details.';
        saveErrorPlan.value = isPlanLimitError(err) ? planKeyFromError(err) : null;
    }
    finally {
        saving.value = false;
    }
}
async function removeConfig(id) {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    await deletePaywallConfig(slug, token, id);
    savedConfigs.value = savedConfigs.value.filter(c => c.id !== id);
    if (editingId.value === id)
        resetForm();
}
async function loadConfigs() {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    configsLoading.value = true;
    try {
        savedConfigs.value = await listPaywallConfigs(slug, token);
    }
    finally {
        configsLoading.value = false;
    }
}
async function loadPolarProducts() {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    polarProductsLoading.value = true;
    polarProductsError.value = null;
    polarNeedsToken.value = false;
    try {
        const result = await getPolarProducts(slug, token);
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
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    paypalProductsLoading.value = true;
    paypalProductsError.value = null;
    try {
        const result = await getPayPalProducts(slug, token);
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
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    gumroadProductsLoading.value = true;
    gumroadProductsError.value = null;
    try {
        const result = await getGumroadProducts(slug, token);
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
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    paddleProductsLoading.value = true;
    paddleProductsError.value = null;
    try {
        const result = await getPaddleProducts(slug, token);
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
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    creemProductsLoading.value = true;
    creemProductsError.value = null;
    try {
        const result = await getCreemProducts(slug, token);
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
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    dodoProductsLoading.value = true;
    dodoProductsError.value = null;
    try {
        const result = await getDodoProducts(slug, token);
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
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    digistore24ProductsLoading.value = true;
    digistore24ProductsError.value = null;
    try {
        const result = await getDigistore24Products(slug, token);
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
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    patreonProductsLoading.value = true;
    patreonProductsError.value = null;
    try {
        const result = await getPatreonProducts(slug, token);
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
async function loadPricingTables() {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    tablesLoading.value = true;
    try {
        const result = await listPricingTables(slug, token);
        pricingTables.value = result.map(t => ({ id: t.id, name: t.name }));
    }
    finally {
        tablesLoading.value = false;
    }
}
watch(selectedProductId, (id) => { if (id && ctaMode.value === 'product')
    syncMappingState(id); });
onMounted(() => { loadConfigs(); loadPolarProducts(); loadPayPalProducts(); loadGumroadProducts(); loadPaddleProducts(); loadCreemProducts(); loadDodoProducts(); loadDigistore24Products(); loadPatreonProducts(); loadPricingTables(); loadMappings(); });
watch(() => session.activeTenantSlug, () => { loadConfigs(); loadPolarProducts(); loadPayPalProducts(); loadGumroadProducts(); loadPaddleProducts(); loadCreemProducts(); loadDodoProducts(); loadDigistore24Products(); loadPatreonProducts(); loadPricingTables(); loadMappings(); });
watch(selectedProvider, (p) => { if (p === 'patreon')
    mappingEventType.value = 'subscription.active'; });
const checkoutUrlForProduct = (id) => {
    const p = activeProducts.value.find(p => p.id === id);
    return p?.checkout_url ?? '';
};
watch(selectedProductId, (id) => {
    if (ctaMode.value === 'product' && id && !isManualProduct.value)
        buttonUrl.value = checkoutUrlForProduct(id);
});
// Ko-fi convenience: pasting a full shop-item share link
// (https://ko-fi.com/s/c0e30e5fcf) extracts the code we actually need for
// the mapping, and fills the paywall button URL with the pasted link.
watch(selectedProductId, (val) => {
    if (selectedProvider.value !== 'kofi' || !val)
        return;
    const m = val.match(/ko-fi\.com\/s\/([A-Za-z0-9]+)/i);
    if (!m)
        return;
    if (!buttonUrl.value) {
        buttonUrl.value = val.startsWith('http') ? val.trim() : `https://${val.trim()}`;
    }
    selectedProductId.value = m[1];
});
watch(selectedTableId, (id) => {
    if (ctaMode.value === 'pricing_table' && id)
        buttonUrl.value = 'payglue-table:' + id;
});
watch(ctaMode, (val) => {
    if (val === 'product' && selectedProductId.value && !isManualProduct.value)
        buttonUrl.value = checkoutUrlForProduct(selectedProductId.value);
    else if (val === 'pricing_table' && selectedTableId.value)
        buttonUrl.value = 'payglue-table:' + selectedTableId.value;
    else if (val === 'pricing_table' || (val === 'product' && !isManualProduct.value))
        buttonUrl.value = '';
});
const copyRowSnippet = async (cfg) => {
    try {
        await navigator.clipboard.writeText(buildSnippet(cfg));
        copiedRowId.value = cfg.id;
        setTimeout(() => { copiedRowId.value = null; }, 2000);
    }
    catch { /* clipboard unavailable */ }
};
const copyStep2 = async () => {
    if (!step2Config.value)
        return;
    try {
        await navigator.clipboard.writeText(buildSnippet(step2Config.value));
        copiedStep2.value = true;
        setTimeout(() => { copiedStep2.value = false; }, 2000);
    }
    catch { /* clipboard unavailable */ }
};
const step2Config = computed(() => {
    if (justSavedConfig.value)
        return justSavedConfig.value;
    if (isEditing.value && editingId.value)
        return savedConfigs.value.find(c => c.id === editingId.value) ?? null;
    return null;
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
    savedConfigs: {},
    configsLoading: {},
    configList: {},
    editingId: {},
    copiedRowId: {},
    isEditing: {},
    nameTouched: {},
    showNameError: {},
    ctaMode: {},
    selectedProductId: {},
    isManualProduct: {},
    productsLoading: {},
    productsError: {},
    selectedProvider: {},
    polarNeedsToken: {},
    session: {},
    polarSandbox: {},
    tablesLoading: {},
    pricingTables: {},
    existingMappingId: {},
    mappingEventType: {},
    buttonUrl: {},
    saveError: {},
    saveErrorPlan: {},
    saving: {},
    formName: {},
    headline: {},
    body: {},
    borderRadius: {},
    formWidth: {},
    buttonText: {},
    headerScriptInstalled: {},
    step2Config: {},
    justSavedConfig: {},
    copiedStep2: {},
});
const __VLS_template = () => {
    const { savedConfigs, configsLoading, configList, editingId, copiedRowId, isEditing, nameTouched, showNameError, ctaMode, selectedProductId, isManualProduct, productsLoading, productsError, selectedProvider, polarNeedsToken, session, polarSandbox, tablesLoading, pricingTables, existingMappingId, mappingEventType, buttonUrl, saveError, saveErrorPlan, saving, formName, headline, body, borderRadius, formWidth, buttonText, headerScriptInstalled, step2Config, justSavedConfig, copiedStep2 } = __VLS_dotValueBindings();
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
        title: "Paywall configuration",
        // @ts-ignore
        description: "Gate individual Ghost articles behind any payment provider. Ideal if Stripe is not available in your country, or if you want to sell articles as one-time purchases via Polar, Gumroad, or any other provider of your choice. Configure a paywall per article and paste the snippet into your Ghost HTML card.",
    }));
    const __VLS_8 = __VLS_7({
        title: "Paywall configuration",
        description: "Gate individual Ghost articles behind any payment provider. Ideal if Stripe is not available in your country, or if you want to sell articles as one-time purchases via Polar, Gumroad, or any other provider of your choice. Configure a paywall per article and paste the snippet into your Ghost HTML card.",
    }, ...__VLS_functionalComponentArgsRest(__VLS_7));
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
    (savedConfigs.value.length);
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
        onClick: (startNewPaywall),
    };
    void __VLS_17;
    var __VLS_14;
    var __VLS_15;
    const { default: __VLS_18 } = __VLS_nonNull(__VLS_14.slots);
    // @ts-ignore
    [savedConfigs,];
    if (configsLoading.value) {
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
    else if (savedConfigs.value.length === 0) {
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
        const __VLS_19 = __VLS_tryAsConstant((configList.value.visible.value));
        for (const [cfg] of __VLS_vFor(__VLS_nonNull(__VLS_19))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({
                key: (cfg.id),
                ...{ class: "flex items-start gap-4 px-5 py-4" },
                ...{ class: (editingId.value === cfg.id ? 'bg-indigo-50 dark:bg-indigo-500/10' : '') },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-4']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
                ...{ class: "mt-0.5 h-3 w-3 shrink-0 rounded-full ring-1 ring-slate-200 dark:ring-slate-700" },
                ...{ style: ({ backgroundColor: cfg.button_color || '#4f46e5' }) },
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
            (cfg.name);
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
            (cfg.product_name || 'Custom URL');
            if (cfg.button_url) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                (cfg.button_url);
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
                        if (!!(configsLoading.value))
                            throw 0;
                        if (!!(savedConfigs.value.length === 0))
                            throw 0;
                        return (__VLS_unwrap(copyRowSnippet, {})[0](cfg));
                        // @ts-ignore
                        [configsLoading, savedConfigs, configList, editingId, copyRowSnippet,];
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
            if (copiedRowId.value !== cfg.id) {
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
            (copiedRowId.value === cfg.id ? 'Copied' : 'Copy');
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!!(configsLoading.value))
                            throw 0;
                        if (!!(savedConfigs.value.length === 0))
                            throw 0;
                        return (startEdit(cfg));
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
                        if (!!(configsLoading.value))
                            throw 0;
                        if (!!(savedConfigs.value.length === 0))
                            throw 0;
                        return (removeConfig(cfg.id));
                    } },
                type: "button",
                ...{ class: "flex items-center rounded border border-slate-200 dark:border-slate-800 p-1 text-slate-400 dark:text-slate-500 hover:border-red-200 hover:text-red-500" },
                'aria-label': (`Delete ${cfg.name}`),
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['p-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:border-red-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-red-500']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-3.5 w-3.5" },
                'aria-hidden': "true",
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2",
                viewBox: "0 0 24 24",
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
        hiddenCount: (configList.value.hiddenCount.value),
        // @ts-ignore
        canCollapse: (configList.value.canCollapse.value),
    }));
    const __VLS_22 = __VLS_21({
        ...{ 'onToggle': {} },
        hiddenCount: (configList.value.hiddenCount.value),
        canCollapse: (configList.value.canCollapse.value),
    }, ...__VLS_functionalComponentArgsRest(__VLS_21));
    let __VLS_25;
    const __VLS_26 = {
        /** @type {typeof __VLS_25.toggle} */
        onToggle: (configList.value.toggle),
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
    (isEditing.value ? 'Edit paywall' : 'New paywall');
    if (isEditing.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (resetForm) },
            type: "button",
            ...{ class: "text-xs text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "pw-name",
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
                [configList, configList, configList, isEditing, isEditing, isEditing, nameTouched,];
            } },
        id: "pw-name",
        value: (formName.value),
        type: "text",
        required: true,
        placeholder: "e.g. Barista Club, June article",
        'aria-invalid': (showNameError.value),
        'aria-describedby': (showNameError.value ? 'pw-name-error' : undefined),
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
            id: "pw-name-error",
            ...{ class: "mt-1 text-xs text-red-600 dark:text-rose-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-red-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3" },
    });
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-sm font-medium text-slate-800 dark:text-slate-100 mb-2" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex flex-wrap gap-1.5" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (ctaMode.value = 'product');
                // @ts-ignore
                [formName, showNameError, showNameError, showNameError, showNameError, ctaMode,];
            } },
        type: "button",
        ...{ class: "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors" },
        ...{ class: (ctaMode.value === 'product' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200') },
    });
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (ctaMode.value = 'pricing_table');
                // @ts-ignore
                [ctaMode, ctaMode,];
            } },
        type: "button",
        ...{ class: "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors" },
        ...{ class: (ctaMode.value === 'pricing_table' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200') },
    });
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (ctaMode.value = 'custom');
                // @ts-ignore
                [ctaMode, ctaMode,];
            } },
        type: "button",
        ...{ class: "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors" },
        ...{ class: (ctaMode.value === 'custom' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200') },
    });
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    if (ctaMode.value === 'product') {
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
                if (!(ctaMode.value === 'product'))
                    throw 0;
                return (selectedProductId.value = '');
                // @ts-ignore
                [ctaMode, ctaMode, selectedProvider, selectedProductId,];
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
        if (selectedProvider.value === 'paddle') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        }
    }
    if (ctaMode.value === 'pricing_table') {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
        });
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
        if (tablesLoading.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
                value: (__VLS_unwrap(selectedTableId, {})[0]),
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
            const __VLS_41 = __VLS_tryAsConstant((pricingTables.value));
            for (const [t] of __VLS_vFor(__VLS_nonNull(__VLS_41))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                    key: (t.id),
                    value: (t.id),
                });
                (t.name);
                // @ts-ignore
                [polarSandbox, selectedProvider, selectedProvider, ctaMode, tablesLoading, selectedTableId, pricingTables,];
            }
        }
        if (!tablesLoading.value && pricingTables.value.length === 0) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-1 text-xs text-amber-600 dark:text-amber-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-1.5 text-xs text-slate-400 dark:text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    }
    if (ctaMode.value === 'product' && selectedProductId.value) {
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
                    if (!(ctaMode.value === 'product' && selectedProductId.value))
                        throw 0;
                    return (mappingEventType.value = 'order.paid');
                    // @ts-ignore
                    [tablesLoading, pricingTables, ctaMode, selectedProductId, existingMappingId, mappingEventType,];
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
                    if (!(ctaMode.value === 'product' && selectedProductId.value))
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
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        value: (headline.value),
        type: "text",
        placeholder: "Premium content",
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
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.textarea)({
        value: (body.value),
        rows: "2",
        placeholder: "Purchase access to continue reading.",
        ...{ class: "w-full resize-none rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['resize-none']} */ ;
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
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        value: (buttonText.value),
        type: "text",
        placeholder: "Get access",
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
    if (ctaMode.value !== 'pricing_table') {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
        });
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
        if (ctaMode.value === 'product' && selectedProductId.value && !isManualProduct.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "ml-1 text-indigo-500" },
            });
            /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-indigo-500']} */ ;
        }
        else if (ctaMode.value === 'product' && isManualProduct.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "ml-1 text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        }
        else if (ctaMode.value === 'custom') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "ml-1 text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "url",
            placeholder: (isManualProduct.value ? 'https://ko-fi.com/yourname' : ctaMode.value === 'product' ? 'Select a product above' : 'https://example.com/checkout'),
            ...{ class: "w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
        });
        (buttonUrl.value);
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
        if (!buttonUrl.value.trim() && (ctaMode.value === 'custom' || selectedProductId.value)) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-1.5 text-xs text-amber-600 dark:text-amber-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
        }
        if (polarSandbox.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-1.5 text-xs text-amber-600 dark:text-amber-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
        }
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "grid grid-cols-2 gap-3" },
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['grid-cols-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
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
        ...{ class: "h-9 w-12 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-800 p-0.5" },
    });
    (__VLS_unwrap(buttonColor, {})[0]);
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-12']} */ ;
    /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-0.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        value: (__VLS_unwrap(buttonColor, {})[0]),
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
        ...{ class: "h-9 w-12 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-800 p-0.5" },
    });
    (__VLS_unwrap(textColor, {})[0]);
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-12']} */ ;
    /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-0.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        value: (__VLS_unwrap(textColor, {})[0]),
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
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
        value: (borderRadius.value),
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
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
        value: (formWidth.value),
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
        ...{ class: "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
        value: (__VLS_unwrap(formAlignment, {})[0]),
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
    if (saveError.value && saveErrorPlan.value) {
        const __VLS_42 = UpgradeBanner;
        // @ts-ignore
        const __VLS_43 = __VLS_asFunctionalComponent1(__VLS_42, new {}({
            // @ts-ignore
            message: (saveError.value),
            // @ts-ignore
            planKey: (saveErrorPlan.value),
        }));
        const __VLS_44 = __VLS_43({
            message: (saveError.value),
            planKey: (saveErrorPlan.value),
        }, ...__VLS_functionalComponentArgsRest(__VLS_43));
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
        ...{ onClick: (saveConfig) },
        type: "button",
        disabled: (saving.value || !formName.value.trim()),
        ...{ class: "flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed" },
        ...{ class: (saving.value ? 'bg-slate-400' : 'bg-indigo-600 hover:bg-indigo-700') },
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
    if (!saving.value) {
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
    (isEditing.value ? 'Save changes' : 'Save');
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
        ...{ class: "relative overflow-hidden rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 dark:border-slate-800 dark:bg-slate-800/40" },
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    /** @type {__VLS_StyleScopedClasses['overflow-hidden']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "space-y-2.5 p-6 opacity-25 select-none" },
    });
    /** @type {__VLS_StyleScopedClasses['space-y-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-6']} */ ;
    /** @type {__VLS_StyleScopedClasses['opacity-25']} */ ;
    /** @type {__VLS_StyleScopedClasses['select-none']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
        ...{ class: "h-4 w-1/2 rounded-full bg-slate-500 mb-4" },
    });
    /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-1/2']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
        ...{ class: "h-2.5 w-full rounded-full bg-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
        ...{ class: "h-2.5 w-5/6 rounded-full bg-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-5/6']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
        ...{ class: "h-2.5 w-full rounded-full bg-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
        ...{ class: "h-2.5 w-3/4 rounded-full bg-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-3/4']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
        ...{ class: "h-2.5 w-full rounded-full bg-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
        ...{ class: "h-2.5 w-4/5 rounded-full bg-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-4/5']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "absolute inset-0 flex items-end justify-center pb-4 bg-gradient-to-b from-transparent via-white/60 to-white/95" },
    });
    /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
    /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-end']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['pb-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-gradient-to-b']} */ ;
    /** @type {__VLS_StyleScopedClasses['from-transparent']} */ ;
    /** @type {__VLS_StyleScopedClasses['via-white/60']} */ ;
    /** @type {__VLS_StyleScopedClasses['to-white/95']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mx-4 w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-lg" },
        ...{ style: ({ textAlign: __VLS_unwrap(formAlignment, {})[0] }) },
    });
    /** @type {__VLS_StyleScopedClasses['mx-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['max-w-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-6']} */ ;
    /** @type {__VLS_StyleScopedClasses['shadow-lg']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-base font-semibold text-slate-900 dark:text-slate-100" },
    });
    /** @type {__VLS_StyleScopedClasses['text-base']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    (headline.value || 'Premium content');
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
    (body.value || 'Purchase access to continue reading.');
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mt-5 inline-block px-5 py-2.5 text-sm font-semibold" },
        ...{ style: ({
                backgroundColor: __VLS_unwrap(buttonColor, {})[0],
                color: __VLS_unwrap(textColor, {})[0],
                borderRadius: borderRadius.value === 'full' ? '9999px' : borderRadius.value === 'none' ? '0' : '8px',
                width: formWidth.value === 'full' ? '100%' : 'auto',
                textAlign: __VLS_unwrap(formAlignment, {})[0],
                boxSizing: 'border-box',
                display: formWidth.value === 'full' ? 'block' : 'inline-block',
            }) },
    });
    /** @type {__VLS_StyleScopedClasses['mt-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['inline-block']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    (buttonText.value || 'Get access');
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
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between gap-4" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-3" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-8']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-8']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
        ...{ class: "h-4 w-4 text-slate-500 dark:text-slate-400" },
        fill: "none",
        stroke: "currentColor",
        'stroke-width': "1.75",
        viewBox: "0 0 24 24",
    });
    /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
        'stroke-linecap': "round",
        'stroke-linejoin': "round",
        d: "M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-sm font-medium text-slate-800 dark:text-slate-100" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-xs text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-3" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    if (headerScriptInstalled.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-200 dark:ring-emerald-500/30" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-emerald-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-emerald-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['ring-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['ring-emerald-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:ring-emerald-500/30']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-3 w-3" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2.5",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M4.5 12.75l6 6 9-13.5",
        });
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "rounded-full bg-amber-50 dark:bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 ring-1 ring-amber-200 dark:ring-amber-500/30" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-amber-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-amber-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['ring-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['ring-amber-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:ring-amber-500/30']} */ ;
    }
    let __VLS_47;
    /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
    RouterLink;
    // @ts-ignore
    const __VLS_48 = __VLS_asFunctionalComponent1(__VLS_47, new {}({
        // @ts-ignore
        to: (`/t/${session.value.activeTenantSlug}/installation`),
        // @ts-ignore
        ...{ class: "text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 hover:underline whitespace-nowrap" },
    }));
    const __VLS_49 = __VLS_48({
        to: (`/t/${session.value.activeTenantSlug}/installation`),
        ...{ class: "text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 hover:underline whitespace-nowrap" },
    }, ...__VLS_functionalComponentArgsRest(__VLS_48));
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:text-indigo-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:underline']} */ ;
    /** @type {__VLS_StyleScopedClasses['whitespace-nowrap']} */ ;
    var __VLS_50;
    const { default: __VLS_52 } = __VLS_nonNull(__VLS_50.slots);
    (headerScriptInstalled.value ? 'View setup' : 'Set up');
    // @ts-ignore
    [mappingEventType, mappingEventType, mappingEventType, mappingGhostSubscribed, mappingGhostSubscribed, mappingEmailType, headline, headline, body, body, buttonText, buttonText, ctaMode, ctaMode, ctaMode, ctaMode, ctaMode, ctaMode, selectedProductId, selectedProductId, isManualProduct, isManualProduct, isManualProduct, buttonUrl, buttonUrl, polarSandbox, buttonColor, buttonColor, buttonColor, textColor, textColor, textColor, borderRadius, borderRadius, borderRadius, formWidth, formWidth, formWidth, formAlignment, formAlignment, formAlignment, saveError, saveError, saveError, saveError, saveErrorPlan, saveErrorPlan, saving, saving, saving, formName, isEditing, headerScriptInstalled, headerScriptInstalled, session,];
    if (step2Config.value) {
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
        (justSavedConfig.value ? 'Saved! Paste into your Ghost article' : 'Article snippet');
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-emerald-700 dark:text-emerald-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex gap-2.5 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-indigo-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-indigo-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-indigo-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "mt-0.5 h-4 w-4 shrink-0 text-indigo-500" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-500']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-indigo-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "font-semibold" },
        });
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
            href: "https://docs.payglue.io/paywall/public-post",
            target: "_blank",
            rel: "noopener",
            ...{ class: "font-medium underline underline-offset-2 hover:text-indigo-700 dark:hover:text-indigo-100" },
        });
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['underline']} */ ;
        /** @type {__VLS_StyleScopedClasses['underline-offset-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-indigo-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:text-indigo-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
            href: "https://docs.payglue.io/paywall/overview#three-ways-to-gate-a-post",
            target: "_blank",
            rel: "noopener",
            ...{ class: "font-medium underline underline-offset-2 hover:text-indigo-700 dark:hover:text-indigo-100" },
        });
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['underline']} */ ;
        /** @type {__VLS_StyleScopedClasses['underline-offset-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-indigo-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:text-indigo-100']} */ ;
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
        (step2Config.value.name);
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (__VLS_unwrap(copyStep2, {})[0]) },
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
        if (!copiedStep2.value) {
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
        (copiedStep2.value ? 'Copied' : 'Copy');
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
        (buildSnippet(step2Config.value));
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-white/60 dark:bg-slate-900/50 p-3 text-xs text-emerald-700 dark:text-emerald-300" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-emerald-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-emerald-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white/60']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900/50']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "font-semibold" },
        });
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "font-semibold" },
        });
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex gap-2.5 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-amber-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-amber-500/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-amber-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-amber-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "mt-0.5 h-4 w-4 shrink-0 text-amber-500" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-500']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-amber-800 dark:text-amber-300 leading-relaxed" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-amber-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "font-semibold" },
        });
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    }
    // @ts-ignore
    [step2Config, step2Config, step2Config, justSavedConfig, copyStep2, copiedStep2, copiedStep2,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
