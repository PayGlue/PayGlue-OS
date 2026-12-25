/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import AppShell from '../components/AppShell.vue';
import { PageHeader, ProviderPicker, ShowMoreRow, UiButton } from '../components/ui';
import { useCollapsedList } from '../lib/collapsedList';
import UpgradeBanner from '../components/UpgradeBanner.vue';
import PricingTablePreview from '../components/PricingTablePreview.vue';
import { tierExample, unnamedTiers, withExample } from '../lib/pricingExamples';
import { useSessionStore } from '../stores/session';
import { usePageResetStore } from '../stores/pageReset';
import { isPlanLimitError, planKeyFromError } from '../lib/planUpgrade';
import { listPricingTables, createPricingTable, updatePricingTable, deletePricingTable, getPolarProducts, getPayPalProducts, getGumroadProducts, getPaddleProducts, getCreemProducts, getDodoProducts, getDigistore24Products, getPatreonProducts, listMappings, } from '../lib/api';
import { entitlementKeyForProduct, ruleForProduct } from '../lib/mappingKeys';
import { embedScript } from '../lib/publicUrls';
const session = useSessionStore();
let _tierKey = 0;
const newTierKey = () => ++_tierKey;
function defaultTier(partial = {}) {
    return {
        _key: newTierKey(),
        name: '',
        description: '',
        price_monthly: '',
        price_yearly: '',
        trial_days: null,
        highlight: false,
        ribbon_text: '',
        cta_type: 'custom_url',
        cta_label: 'Get started',
        cta_url: '',
        features: [],
        selectedProductId: '',
        selectedProductIdYearly: '',
        cta_url_yearly: '',
        existingMappingIdYearly: null,
        selectedProvider: 'polar',
        mappingEventType: 'order.paid',
        mappingGhostSubscribed: true,
        mappingEmailType: 'signin',
        existingMappingId: null,
        ...partial,
    };
}
const tables = ref([]);
const loading = ref(false);
const editingId = ref(null);
// The editor is always open below the saved list, as on Buy Buttons and Paywalls (PG-402).
const tableList = useCollapsedList(tables, editingId);
const formRoot = ref(null);
const formName = ref('');
const formTemplate = ref('classic');
const formAccentColor = ref('#4f46e5');
const formCurrency = ref('EUR');
const formTiers = ref(starterTiers());
// PG-320: the toggle used to switch itself on whenever a tier was a
// subscription, with no way to turn it off. A creator with separate monthly
// and yearly products wants two columns, not one column with a switch. The
// choice is stored on the table; the switch only shows once a subscription
// tier exists, because it means nothing without one.
const hasSubscriptionTier = computed(() => formTiers.value.some(t => t.cta_type === 'subscription'));
const formToggleEnabled = ref(false);
const formShowToggle = computed(() => hasSubscriptionTier.value && formToggleEnabled.value);
// Choosing the toggle is choosing subscriptions: a one-time or custom tier
// cannot have a monthly and a yearly price, so it becomes a subscription the
// moment the toggle is switched on. Free tiers stay free. Nothing is converted
// back when the toggle goes off, there is nothing to restore it to.
watch(formToggleEnabled, (on) => {
    if (!on)
        return;
    for (const tier of formTiers.value) {
        if (tier.cta_type === 'one_time' || tier.cta_type === 'custom_url')
            tier.cta_type = 'subscription';
    }
});
// With the toggle off a subscription tier has one price and one period. The
// value still lives in price_monthly or price_yearly, so the embed and the
// overlay know which suffix to show without a new field.
function tierPeriod(tier) {
    return tier.price_yearly && !tier.price_monthly ? 'yr' : 'mo';
}
function singlePrice(tier) {
    return tier.price_monthly || tier.price_yearly;
}
function setSinglePrice(tier, value) {
    if (tierPeriod(tier) === 'yr') {
        tier.price_yearly = value;
        tier.price_monthly = '';
    }
    else {
        tier.price_monthly = value;
        tier.price_yearly = '';
    }
}
function setTierPeriod(tier, period) {
    const value = singlePrice(tier);
    if (period === 'yr') {
        tier.price_yearly = value;
        tier.price_monthly = '';
    }
    else {
        tier.price_monthly = value;
        tier.price_yearly = '';
    }
}
const saving = ref(false);
const saveError = ref(null);
const saveErrorPlan = ref(null);
const justSaved = ref(null);
const copiedSnippet = ref(false);
const copiedOverlay = ref(false);
const deletingId = ref(null);
const overlayLabel = ref('View plans');
const overlayBgColor = ref('#4f46e5');
const overlayRadius = ref('md');
const overlayAlign = ref('center');
const polarProducts = ref([]);
const polarProductsLoading = ref(false);
const polarProductsError = ref(null);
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
const allProducts = computed(() => [...polarProducts.value, ...paypalProducts.value, ...gumroadProducts.value, ...paddleProducts.value, ...creemProducts.value, ...patreonProducts.value, ...dodoProducts.value, ...digistore24Products.value]);
function productsForProvider(provider) {
    if (provider === 'polar')
        return polarProducts.value;
    if (provider === 'paypal')
        return paypalProducts.value;
    if (provider === 'gumroad')
        return gumroadProducts.value;
    if (provider === 'paddle')
        return paddleProducts.value;
    if (provider === 'creem')
        return creemProducts.value;
    if (provider === 'dodo')
        return dodoProducts.value;
    if (provider === 'digistore24')
        return digistore24Products.value;
    if (provider === 'patreon')
        return patreonProducts.value;
    return [];
}
function productsLoadingForProvider(provider) {
    if (provider === 'polar')
        return polarProductsLoading.value;
    if (provider === 'paypal')
        return paypalProductsLoading.value;
    if (provider === 'gumroad')
        return gumroadProductsLoading.value;
    if (provider === 'paddle')
        return paddleProductsLoading.value;
    if (provider === 'creem')
        return creemProductsLoading.value;
    if (provider === 'dodo')
        return dodoProductsLoading.value;
    if (provider === 'digistore24')
        return digistore24ProductsLoading.value;
    if (provider === 'patreon')
        return patreonProductsLoading.value;
    return false;
}
function productsErrorForProvider(provider) {
    if (provider === 'polar')
        return polarProductsError.value;
    if (provider === 'paypal')
        return paypalProductsError.value;
    if (provider === 'gumroad')
        return gumroadProductsError.value;
    if (provider === 'paddle')
        return paddleProductsError.value;
    if (provider === 'creem')
        return creemProductsError.value;
    if (provider === 'dodo')
        return dodoProductsError.value;
    if (provider === 'digistore24')
        return digistore24ProductsError.value;
    if (provider === 'patreon')
        return patreonProductsError.value;
    return null;
}
const mappings = ref([]);
const isEditing = computed(() => editingId.value !== null);
async function loadTables() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    loading.value = true;
    try {
        tables.value = await listPricingTables(session.activeTenantSlug, session.idToken);
    }
    finally {
        loading.value = false;
    }
}
async function loadPolarProducts() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    polarProductsLoading.value = true;
    polarProductsError.value = null;
    try {
        const result = await getPolarProducts(session.activeTenantSlug, session.idToken);
        polarProducts.value = result.products ?? [];
        polarSandbox.value = result.sandbox ?? false;
        if (!result.has_token)
            polarProductsError.value = 'No Polar token configured.';
    }
    catch {
        polarProductsError.value = 'Could not load Polar products.';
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
async function loadMappings() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    try {
        mappings.value = await listMappings(session.activeTenantSlug, session.idToken);
    }
    catch { /* non-fatal */ }
}
function syncTierMappingState(tier) {
    if (!tier.selectedProductId)
        return;
    const m = ruleForProduct(mappings.value, tier.selectedProvider, tier.selectedProductId);
    if (m) {
        tier.existingMappingId = m.id;
        tier.mappingEventType = m.event_type || 'order.paid';
        tier.mappingGhostSubscribed = m.metadata?.ghost_subscribed ?? true;
        const emailTypes = m.metadata?.ghost_email_types ?? (m.metadata?.ghost_email_type ? [m.metadata.ghost_email_type] : ['signin']);
        tier.mappingEmailType = emailTypes[0] ?? 'signin';
    }
    else {
        tier.existingMappingId = null;
        tier.mappingEventType = 'order.paid';
        tier.mappingGhostSubscribed = true;
        tier.mappingEmailType = 'signin';
    }
}
function checkoutUrlForProduct(tier, id) {
    return productsForProvider(tier.selectedProvider).find(p => p.id === id)?.checkout_url ?? '';
}
function productIdForUrl(url) {
    if (!url)
        return { id: '', provider: 'polar' };
    const polar = polarProducts.value.find(p => p.checkout_url === url);
    if (polar)
        return { id: polar.id, provider: 'polar' };
    const gumroad = gumroadProducts.value.find(p => p.checkout_url === url);
    if (gumroad)
        return { id: gumroad.id, provider: 'gumroad' };
    return { id: '', provider: 'polar' };
}
// Re-resolve selectedProductId for tiers that loaded before products arrived
watch(allProducts, () => {
    formTiers.value.forEach(tier => {
        if (tier.cta_url && !tier.selectedProductId) {
            const { id, provider } = productIdForUrl(tier.cta_url);
            tier.selectedProductId = id;
            tier.selectedProvider = provider;
            syncTierMappingState(tier);
        }
    });
});
/** Picking a provider clears the product, because ids do not carry across. */
function setTierProvider(tier, provider) {
    tier.selectedProvider = provider;
    tier.selectedProductId = '';
    tier.selectedProductIdYearly = '';
    tier.cta_url_yearly = '';
    tier.existingMappingIdYearly = null;
}
// A new table opens with a free tier and a paid one, so it reads as a pricing table at once.
function starterTiers() {
    return [
        defaultTier({ cta_type: 'free_signup', cta_label: 'Sign up free' }),
        defaultTier({ cta_type: 'subscription', cta_label: 'Subscribe' }),
    ];
}
function resetForm() {
    editingId.value = null;
    formName.value = '';
    formTemplate.value = 'classic';
    formAccentColor.value = '#4f46e5';
    formCurrency.value = 'EUR';
    formToggleEnabled.value = false;
    formTiers.value = starterTiers();
    saveError.value = null;
    justSaved.value = null;
    overlayLabel.value = 'View plans';
    overlayBgColor.value = '#4f46e5';
    overlayRadius.value = 'md';
    overlayAlign.value = 'center';
}
// The shell asks the page to start over when its nav item or breadcrumb is clicked again.
const pageReset = usePageResetStore();
watch(() => pageReset.tick, () => resetForm());
function openNew() {
    resetForm();
    formRoot.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}
function startEdit(table) {
    justSaved.value = null;
    editingId.value = table.id;
    formName.value = table.name;
    formTemplate.value = table.template;
    formAccentColor.value = table.accent_color || '#4f46e5';
    formCurrency.value = table.currency || 'EUR';
    formToggleEnabled.value = table.show_toggle !== false;
    const KNOWN_PROVIDERS = ['polar', 'lemonsqueezy', 'paypal', 'gumroad', 'paddle', 'kofi', 'creem', 'patreon', 'dodo', 'digistore24'];
    formTiers.value = table.tiers.map(t => {
        // Tiers saved since PR (product_provider/product_id) restore directly --
        // older tiers fall back to the legacy guess (cta_url matched against live
        // product lists), same fix as BuyButton/Paywall (527d75d). Ko-fi has no
        // checkout_url to match, so it only ever works via the persisted fields.
        const persisted = t.product_id && KNOWN_PROVIDERS.includes(t.product_provider || '');
        const { id: pId, provider: pProv } = persisted
            ? { id: t.product_id, provider: t.product_provider }
            : productIdForUrl(t.cta_url);
        const em = pId ? ruleForProduct(mappings.value, pProv, pId) : undefined;
        const emEmailTypes = em?.metadata?.ghost_email_types ?? (em?.metadata?.ghost_email_type ? [em.metadata.ghost_email_type] : ['signin']);
        return defaultTier({
            id: t.id,
            name: t.name,
            description: t.description,
            price_monthly: t.price_monthly,
            price_yearly: t.price_yearly,
            trial_days: t.trial_days,
            highlight: t.highlight,
            ribbon_text: t.ribbon_text,
            cta_type: t.cta_type,
            cta_label: t.cta_label,
            cta_url: t.cta_url,
            selectedProductId: pId,
            selectedProductIdYearly: t.product_id_yearly || '',
            cta_url_yearly: t.cta_url_yearly || '',
            existingMappingIdYearly: t.product_id_yearly ? (ruleForProduct(mappings.value, pProv, t.product_id_yearly)?.id ?? null) : null,
            selectedProvider: pProv,
            mappingEventType: em?.event_type || 'order.paid',
            mappingGhostSubscribed: em?.metadata?.ghost_subscribed ?? true,
            mappingEmailType: emEmailTypes[0] ?? 'signin',
            existingMappingId: em?.id ?? null,
            features: (t.features ?? []).map(f => ({ ...f })),
        });
    });
    if (formTiers.value.length === 0)
        formTiers.value = starterTiers();
    saveError.value = null;
    nextTick(() => formRoot.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
}
function addTier() {
    if (formTiers.value.length >= 3)
        return;
    formTiers.value.push(defaultTier({ cta_type: 'subscription', cta_label: 'Subscribe' }));
}
function removeTier(idx) {
    if (formTiers.value.length <= 1)
        return;
    formTiers.value.splice(idx, 1);
}
function toggleHighlight(idx) {
    const tier = formTiers.value[idx];
    if (!tier)
        return;
    const current = tier.highlight;
    formTiers.value.forEach(t => { t.highlight = false; });
    tier.highlight = !current;
    if (!tier.highlight)
        tier.ribbon_text = '';
    else if (!tier.ribbon_text)
        tier.ribbon_text = 'Popular';
}
function addFeature(tier) {
    tier.features.push({ text: '', icon: 'check' });
}
function removeFeature(tier, idx) {
    tier.features.splice(idx, 1);
}
function setFeatureIcon(tier, idx, icon) {
    const feat = tier.features[idx];
    if (feat)
        feat.icon = icon;
}
// Ko-fi has no product dropdown (no API to fetch tiers/shop items), so its
// field is manual text entry -- mirrors BuyButtonView/PaywallConfigView.
// Pasting a full shop-item share link (ko-fi.com/s/<code>) extracts the
// code we actually need for the mapping and fills the CTA URL with the
// pasted link so the tier has somewhere to send buyers.
function onKofiProductInput(tier) {
    const val = tier.selectedProductId;
    const m = val.match(/ko-fi\.com\/s\/([A-Za-z0-9]+)/i);
    if (m) {
        if (!tier.cta_url) {
            tier.cta_url = val.startsWith('http') ? val.trim() : `https://${val.trim()}`;
        }
        tier.selectedProductId = m[1];
    }
    if (tier.selectedProductId) {
        syncTierMappingState(tier);
    }
    else {
        tier.existingMappingId = null;
        tier.mappingEventType = 'order.paid';
        tier.mappingGhostSubscribed = true;
        tier.mappingEmailType = 'signin';
    }
}
function onYearlyProductSelect(tier, productId) {
    tier.selectedProductIdYearly = productId;
    tier.cta_url_yearly = productId ? checkoutUrlForProduct(tier, productId) : '';
    tier.existingMappingIdYearly = productId
        ? (ruleForProduct(mappings.value, tier.selectedProvider, productId)?.id ?? null)
        : null;
}
function onProductSelect(tier, productId) {
    tier.selectedProductId = productId;
    if (productId) {
        tier.cta_url = checkoutUrlForProduct(tier, productId);
        syncTierMappingState(tier);
    }
    else {
        tier.existingMappingId = null;
        tier.mappingEventType = 'order.paid';
        tier.mappingGhostSubscribed = true;
        tier.mappingEmailType = 'signin';
    }
}
// PG-323: what the embed will render, built from the form. The public
// endpoint sends the same shape, so the preview and the live table agree.
// Debounced, because every keystroke would otherwise reload the frame.
const previewConfig = ref({});
function buildPreviewConfig() {
    return {
        id: 'preview',
        template: formTemplate.value,
        show_toggle: formShowToggle.value,
        accent_color: formAccentColor.value || '#4f46e5',
        currency: formCurrency.value,
        tiers: formTiers.value.map((t, i) => {
            const tier = {
                id: String(i),
                position: i,
                name: t.name,
                description: t.description,
                price_monthly: t.price_monthly,
                price_yearly: t.price_yearly,
                trial_days: t.trial_days,
                highlight: t.highlight,
                ribbon_text: t.ribbon_text,
                cta_type: t.cta_type,
                cta_label: t.cta_label,
                cta_url: t.cta_url,
                cta_url_yearly: (formShowToggle.value && t.cta_type === 'subscription') ? t.cta_url_yearly : '',
                features: t.features,
            };
            // A new table previews example values in its empty fields; a saved one shows only what it holds.
            return editingId.value ? { ...tier, name: tier.name || 'Tier' } : withExample(tier, i);
        }),
    };
}
let previewTimer = null;
watch([formTemplate, formShowToggle, formAccentColor, formCurrency, formTiers], () => {
    if (previewTimer)
        clearTimeout(previewTimer);
    previewTimer = setTimeout(() => { previewConfig.value = buildPreviewConfig(); }, 350);
}, { deep: true, immediate: true });
async function save() {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    // The preview fills empty names with examples; never save a table that looks different live.
    const unnamed = unnamedTiers(formTiers.value);
    if (unnamed.length) {
        saveError.value = unnamed.length === 1
            ? `Give tier ${unnamed[0]} a name before saving.`
            : `Give tiers ${unnamed.join(' and ')} a name before saving.`;
        return;
    }
    saving.value = true;
    saveError.value = null;
    try {
        const payload = {
            name: formName.value || 'Untitled table',
            template: formTemplate.value,
            show_toggle: formShowToggle.value,
            accent_color: formAccentColor.value || '#4f46e5',
            currency: formCurrency.value,
            tiers: formTiers.value.map((t, i) => ({
                position: i,
                name: t.name || 'Tier',
                description: t.description,
                price_monthly: t.price_monthly,
                price_yearly: t.price_yearly,
                trial_days: t.trial_days || null,
                highlight: t.highlight,
                ribbon_text: t.ribbon_text,
                cta_type: t.cta_type,
                cta_label: t.cta_label,
                cta_url: t.cta_url,
                features: t.features,
                product_provider: (t.selectedProductId || t.selectedProductIdYearly) ? t.selectedProvider : '',
                product_id: t.selectedProductId,
                // Only a toggled subscription tier sells a second product (PG-322).
                product_id_yearly: (formShowToggle.value && t.cta_type === 'subscription') ? t.selectedProductIdYearly : '',
                cta_url_yearly: (formShowToggle.value && t.cta_type === 'subscription') ? t.cta_url_yearly : '',
                // Travels with the tier, so the server can write the rule for this
                // product in the same transaction as the table (PG-254).
                grant: {
                    event_type: t.mappingEventType,
                    // One key per tier, so the yearly product grants what the monthly one grants (PG-322).
                    entitlement_key: entitlementKeyForProduct(t.selectedProductId || t.selectedProductIdYearly || ''),
                    metadata: {
                        ghost_subscribed: t.mappingGhostSubscribed,
                        ghost_email_types: t.mappingEmailType ? [t.mappingEmailType] : [],
                        ghost_labels: [],
                        source_type: 'pricing_table',
                        source_name: formName.value,
                        source_tier: t.name,
                    },
                },
            })),
        };
        let saved;
        if (editingId.value) {
            saved = await updatePricingTable(session.activeTenantSlug, session.idToken, editingId.value, payload);
            const idx = tables.value.findIndex(t => t.id === editingId.value);
            if (idx !== -1)
                tables.value[idx] = saved;
        }
        else {
            saved = await createPricingTable(session.activeTenantSlug, session.idToken, payload);
            tables.value.unshift(saved);
            editingId.value = saved.id;
        }
        justSaved.value = saved;
        // The rules travel with the tiers now and are written server-side in the
        // same transaction (PG-254), so there is nothing to write here and nothing
        // to check afterwards. Two tiers on the same product are no longer a case
        // to work around either: they resolve to one rule, which is the point.
        if (formTiers.value.some(t => t.selectedProductId)) {
            await loadMappings();
            formTiers.value.forEach(syncTierMappingState);
        }
    }
    catch (e) {
        saveError.value = e instanceof Error ? e.message : 'Save failed.';
        saveErrorPlan.value = isPlanLimitError(e) ? planKeyFromError(e) : null;
    }
    finally {
        saving.value = false;
    }
}
async function deleteTable(id) {
    if (!session.activeTenantSlug || !session.idToken)
        return;
    deletingId.value = id;
    try {
        await deletePricingTable(session.activeTenantSlug, session.idToken, id);
        tables.value = tables.value.filter(t => t.id !== id);
        if (editingId.value === id)
            resetForm();
    }
    finally {
        deletingId.value = null;
    }
}
const embedSnippet = computed(() => {
    const id = justSaved.value?.id ?? editingId.value ?? '';
    if (!id)
        return '';
    return embedScript('pricing-table.js', { 'data-table-id': id, defer: '' });
});
const overlaySnippet = computed(() => {
    const id = justSaved.value?.id ?? editingId.value ?? '';
    if (!id)
        return '';
    const label = overlayLabel.value || 'View plans';
    const color = overlayBgColor.value || '#4f46e5';
    const radius = overlayRadius.value || 'md';
    const align = overlayAlign.value || 'center';
    return embedScript('pricing-table.js', {
        'data-table-id': id,
        'data-overlay-label': label,
        'data-overlay-color': color,
        'data-overlay-radius': radius,
        'data-overlay-align': align,
        defer: '',
    });
});
async function copySnippet() {
    if (!embedSnippet.value)
        return;
    await navigator.clipboard.writeText(embedSnippet.value);
    copiedSnippet.value = true;
    setTimeout(() => { copiedSnippet.value = false; }, 2000);
}
async function copyOverlay() {
    if (!overlaySnippet.value)
        return;
    await navigator.clipboard.writeText(overlaySnippet.value);
    copiedOverlay.value = true;
    setTimeout(() => { copiedOverlay.value = false; }, 2000);
}
const TIER_TYPES = [
    { value: 'free_signup', label: 'Free sign-up', hint: 'Ghost free member, no payment' },
    { value: 'subscription', label: 'Subscription', hint: 'Monthly or yearly, via your provider' },
    { value: 'one_time', label: 'One-time', hint: 'A single purchase' },
    { value: 'custom_url', label: 'Custom URL', hint: 'Any link, e.g. pay what you want' },
];
const ICON_OPTIONS = [
    { value: 'check', label: '✓' },
    { value: 'dot', label: '•' },
    { value: 'dash', label: '–' },
    { value: 'cross', label: '✕' },
    { value: 'none', label: '∅' },
];
const TEMPLATES = [
    {
        value: 'classic',
        label: 'Classic',
        desc: 'Center tier elevated with shadow and accent border',
    },
    {
        value: 'minimal',
        label: 'Minimal',
        desc: 'Equal columns, clean top border, no shadows',
    },
    {
        value: 'bold',
        label: 'Bold',
        desc: 'Highlighted tier filled with accent background color',
    },
];
onMounted(async () => {
    await loadTables();
    loadPolarProducts();
    loadPayPalProducts();
    loadGumroadProducts();
    loadPaddleProducts();
    loadCreemProducts();
    loadDodoProducts();
    loadDigistore24Products();
    loadPatreonProducts();
    loadMappings();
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
const __VLS_dotValueBindings = () => ({
    tables: {},
    loading: {},
    tableList: {},
    editingId: {},
    deletingId: {},
    isEditing: {},
    formTemplate: {},
    hasSubscriptionTier: {},
    formToggleEnabled: {},
    formTiers: {},
    formShowToggle: {},
    polarSandbox: {},
    saveError: {},
    saveErrorPlan: {},
    saving: {},
    justSaved: {},
    copiedSnippet: {},
    copiedOverlay: {},
});
const __VLS_template = () => {
    const { tables, loading, tableList, editingId, deletingId, isEditing, formTemplate, hasSubscriptionTier, formToggleEnabled, formTiers, formShowToggle, polarSandbox, saveError, saveErrorPlan, saving, justSaved, copiedSnippet, copiedOverlay } = __VLS_dotValueBindings();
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
        title: "Pricing Tables",
        // @ts-ignore
        description: "Build a pricing table with up to 3 tiers and paste the embed snippet into any Ghost HTML card.",
    }));
    const __VLS_8 = __VLS_7({
        title: "Pricing Tables",
        description: "Build a pricing table with up to 3 tiers and paste the embed snippet into any Ghost HTML card.",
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
    (tables.value.length);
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
        onClick: (openNew),
    };
    void __VLS_17;
    var __VLS_14;
    var __VLS_15;
    const { default: __VLS_18 } = __VLS_nonNull(__VLS_14.slots);
    // @ts-ignore
    [tables,];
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
    else if (tables.value.length === 0) {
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
        const __VLS_19 = __VLS_tryAsConstant((tableList.value.visible.value));
        for (const [table] of __VLS_vFor(__VLS_nonNull(__VLS_19))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({
                key: (table.id),
                ...{ class: "flex items-center gap-2 px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors" },
                ...{ class: (editingId.value === table.id ? 'bg-indigo-50/60 dark:bg-indigo-500/10' : '') },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800/40']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-500" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['h-8']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-8']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-indigo-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-indigo-500/10']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-indigo-500']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.75",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0112 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125m19.5 0v1.5c0 .621-.504 1.125-1.125 1.125M2.25 5.625v1.5c0 .621.504 1.125 1.125 1.125m0 0h17.25m-17.25 0h7.5c.621 0 1.125.504 1.125 1.125M3.375 8.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375z",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "min-w-0 flex-1" },
            });
            /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "truncate text-sm font-medium text-slate-900 dark:text-slate-100" },
            });
            /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
            (table.name);
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs text-slate-400 dark:text-slate-500 capitalize" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['capitalize']} */ ;
            (table.template);
            (table.tiers.length);
            (table.tiers.length !== 1 ? 's' : '');
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!!(loading.value))
                            throw 0;
                        if (!!(tables.value.length === 0))
                            throw 0;
                        return (startEdit(table));
                        // @ts-ignore
                        [loading, tables, tableList, editingId,];
                    } },
                type: "button",
                ...{ class: "shrink-0 flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-300 hover:text-indigo-600 transition-colors" },
                ...{ class: (editingId.value === table.id ? 'border-indigo-300 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' : '') },
                title: "Edit table",
            });
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:border-indigo-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-indigo-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-3.5 w-3.5" },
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
                d: "M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125",
            });
            (editingId.value === table.id ? 'Editing' : 'Edit');
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!!(loading.value))
                            throw 0;
                        if (!!(tables.value.length === 0))
                            throw 0;
                        return (deleteTable(table.id));
                        // @ts-ignore
                        [editingId, editingId,];
                    } },
                type: "button",
                disabled: (deletingId.value === table.id),
                ...{ class: "shrink-0 rounded p-1.5 text-slate-400 dark:text-slate-500 hover:bg-rose-50 hover:text-rose-500 disabled:opacity-50 transition-colors" },
                title: "Delete table",
                'aria-label': (`Delete ${table.name}`),
            });
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
            /** @type {__VLS_StyleScopedClasses['p-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-rose-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-rose-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4" },
                'aria-hidden': "true",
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
                d: "M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0",
            });
            // @ts-ignore
            [deletingId,];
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
        hiddenCount: (tableList.value.hiddenCount.value),
        // @ts-ignore
        canCollapse: (tableList.value.canCollapse.value),
    }));
    const __VLS_22 = __VLS_21({
        ...{ 'onToggle': {} },
        hiddenCount: (tableList.value.hiddenCount.value),
        canCollapse: (tableList.value.canCollapse.value),
    }, ...__VLS_functionalComponentArgsRest(__VLS_21));
    let __VLS_25;
    const __VLS_26 = {
        /** @type {typeof __VLS_25.toggle} */
        onToggle: (tableList.value.toggle),
    };
    void __VLS_26;
    var __VLS_23;
    var __VLS_24;
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ref: "formRoot",
        ...{ class: "scroll-mt-20 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900" },
    });
    /** @type {__VLS_StyleScopedClasses['scroll-mt-20']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-2xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "border-b border-slate-100 dark:border-slate-800 px-5 py-3.5" },
    });
    /** @type {__VLS_StyleScopedClasses['border-b']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-3.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    (isEditing.value ? 'Edit table' : 'New pricing table');
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "p-5 space-y-6" },
    });
    /** @type {__VLS_StyleScopedClasses['p-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['space-y-6']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "pt-name",
        ...{ class: "block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1.5" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-1.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        id: "pt-name",
        value: (__VLS_unwrap(formName, {})[0]),
        type: "text",
        placeholder: "e.g. Main pricing page",
        ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        ...{ class: "block text-xs font-medium text-slate-700 dark:text-slate-200 mb-2" },
    });
    /** @type {__VLS_StyleScopedClasses['block']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['mb-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "grid grid-cols-3 gap-2.5" },
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['grid-cols-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
    const __VLS_27 = __VLS_tryAsConstant((__VLS_unwrap(TEMPLATES, {})[0]));
    for (const [tmpl] of __VLS_vFor(__VLS_nonNull(__VLS_27))) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    return (formTemplate.value = tmpl.value);
                    // @ts-ignore
                    [tableList, tableList, tableList, isEditing, formName, TEMPLATES, formTemplate,];
                } },
            key: (tmpl.value),
            type: "button",
            ...{ class: "rounded-lg border-2 p-3 text-left transition-all" },
            ...{ class: (formTemplate.value === tmpl.value
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700') },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-all']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-semibold" },
            ...{ class: (formTemplate.value === tmpl.value ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-200') },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        (tmpl.label);
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-0.5 text-[11px] leading-snug" },
            ...{ class: (formTemplate.value === tmpl.value ? 'text-indigo-500' : 'text-slate-400 dark:text-slate-500') },
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['leading-snug']} */ ;
        (tmpl.desc);
        // @ts-ignore
        [formTemplate, formTemplate, formTemplate,];
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-6" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-6']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-2.5" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "accent-color",
        ...{ class: "text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['whitespace-nowrap']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "relative flex items-center gap-2" },
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        id: "accent-color",
        type: "color",
        ...{ class: "h-8 w-8 cursor-pointer rounded border border-slate-300 dark:border-slate-700 p-0.5 bg-white" },
    });
    (__VLS_unwrap(formAccentColor, {})[0]);
    /** @type {__VLS_StyleScopedClasses['h-8']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-8']} */ ;
    /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-0.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        value: (__VLS_unwrap(formAccentColor, {})[0]),
        type: "text",
        'aria-label': "Accent color as hex",
        maxlength: "7",
        ...{ class: "w-24 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs font-mono text-slate-700 dark:text-slate-200 focus:border-indigo-400 focus:outline-none bg-white dark:bg-slate-900" },
        placeholder: "#4f46e5",
    });
    /** @type {__VLS_StyleScopedClasses['w-24']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-2.5" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
        for: "pt-currency",
        ...{ class: "text-xs font-medium text-slate-500 dark:text-slate-400" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
        id: "pt-currency",
        value: (__VLS_unwrap(formCurrency, {})[0]),
        ...{ class: "rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm bg-white dark:bg-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" },
    });
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "EUR",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "USD",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "GBP",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
        value: "CHF",
    });
    if (hasSubscriptionTier.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "space-y-2" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-2']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-medium text-slate-700 dark:text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid grid-cols-1 md:grid-cols-2 gap-3" },
            role: "radiogroup",
            'aria-label': "How do you sell?",
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['grid-cols-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['md:grid-cols-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "rounded-xl border-2 p-3.5 cursor-pointer transition-colors" },
            ...{ class: (!formToggleEnabled.value ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300') },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-start gap-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "radio",
            name: "sell-mode",
            value: (false),
            ...{ class: "mt-0.5 accent-indigo-600" },
            'aria-label': "One price per tier",
        });
        (formToggleEnabled.value);
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['accent-indigo-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "min-w-0" },
        });
        /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-slate-600 dark:text-slate-400 mt-0.5" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-2 flex flex-wrap gap-1.5 text-[11px]" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "rounded-md border border-slate-200 dark:border-slate-700 px-1.5 py-0.5" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "rounded-md border border-indigo-300 dark:border-indigo-500/50 px-1.5 py-0.5 font-medium" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-indigo-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-indigo-500/50']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "rounded-md border border-slate-200 dark:border-slate-700 px-1.5 py-0.5" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "rounded-xl border-2 p-3.5 cursor-pointer transition-colors" },
            ...{ class: (formToggleEnabled.value ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300') },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-start gap-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "radio",
            name: "sell-mode",
            value: (true),
            ...{ class: "mt-0.5 accent-indigo-600" },
            'aria-label': "Monthly / yearly toggle",
        });
        (formToggleEnabled.value);
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['accent-indigo-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "min-w-0" },
        });
        /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-slate-600 dark:text-slate-400 mt-0.5" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-2 flex flex-wrap items-center gap-1.5 text-[11px]" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-wrap']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-indigo-600 dark:text-indigo-400 font-medium" },
        });
        /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "inline-block h-3 w-6 rounded-full bg-indigo-500 align-middle" },
        });
        /** @type {__VLS_StyleScopedClasses['inline-block']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['align-middle']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "rounded-md border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 ml-1" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['ml-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "rounded-md border border-indigo-300 dark:border-indigo-500/50 px-1.5 py-0.5 font-medium" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-indigo-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-indigo-500/50']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "space-y-1.5" },
    });
    /** @type {__VLS_StyleScopedClasses['space-y-1.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-xs font-medium text-slate-700 dark:text-slate-200" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-[11px] text-slate-400 dark:text-slate-500" },
    });
    /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-2" },
    });
    /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900/60']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-2']} */ ;
    const __VLS_28 = PricingTablePreview;
    // @ts-ignore
    const __VLS_29 = __VLS_asFunctionalComponent1(__VLS_28, new {}({
        // @ts-ignore
        config: (__VLS_unwrap(previewConfig, {})[0]),
    }));
    const __VLS_30 = __VLS_29({
        config: (__VLS_unwrap(previewConfig, {})[0]),
    }, ...__VLS_functionalComponentArgsRest(__VLS_29));
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "space-y-4" },
    });
    /** @type {__VLS_StyleScopedClasses['space-y-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-xs font-medium text-slate-700 dark:text-slate-200" },
    });
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
    (formTiers.value.length);
    if (formTiers.value.length < 3) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (addTier) },
            type: "button",
            ...{ class: "flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-indigo-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-3.5 w-3.5" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2.5",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M12 4.5v15m7.5-7.5h-15",
        });
    }
    const __VLS_33 = __VLS_tryAsConstant((formTiers.value));
    for (const [tier, idx] of __VLS_vFor(__VLS_nonNull(__VLS_33))) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            key: (tier._key),
            ...{ class: "rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 dark:border-slate-800 dark:bg-slate-800/40/50 p-4 space-y-4" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40/50']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between gap-2" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-semibold text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        (idx + 1);
        if (formTiers.value.length > 1) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(formTiers.value.length > 1))
                            throw 0;
                        return (removeTier(idx));
                        // @ts-ignore
                        [formAccentColor, formAccentColor, formCurrency, hasSubscriptionTier, formToggleEnabled, formToggleEnabled, formToggleEnabled, formToggleEnabled, previewConfig, formTiers, formTiers, formTiers, formTiers,];
                    } },
                type: "button",
                ...{ class: "text-slate-400 dark:text-slate-500 hover:text-rose-500 transition-colors" },
                title: "Remove tier",
                'aria-label': (`Remove tier ${idx + 1}`),
            });
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-rose-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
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
                d: "M6 18L18 6M6 6l12 12",
            });
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5" },
        });
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid grid-cols-2 sm:grid-cols-4 gap-1.5" },
            role: "radiogroup",
            'aria-label': "Tier type",
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['grid-cols-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['sm:grid-cols-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        const __VLS_34 = __VLS_tryAsConstant((__VLS_unwrap(TIER_TYPES, {})[0]));
        for (const [opt] of __VLS_vFor(__VLS_nonNull(__VLS_34))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        return (tier.cta_type = opt.value);
                        // @ts-ignore
                        [TIER_TYPES,];
                    } },
                key: (opt.value),
                type: "button",
                role: "radio",
                'aria-checked': (tier.cta_type === opt.value),
                'aria-label': (opt.label),
                ...{ class: "rounded-lg border px-2.5 py-2 text-left transition-colors" },
                ...{ class: (tier.cta_type === opt.value
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 ring-1 ring-indigo-500'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700') },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "block text-xs font-semibold" },
                ...{ class: (tier.cta_type === opt.value ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-200') },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            (opt.label);
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            (opt.hint);
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-start" },
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['grid-cols-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['md:grid-cols-[1fr_1fr_auto]']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            for: (`tier-${idx}-name`),
            ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
        });
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            id: (`tier-${idx}-name`),
            value: (tier.name),
            type: "text",
            placeholder: (__VLS_unwrap(tierExample, {})[0](idx).name),
            ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            for: (`tier-${idx}-description`),
            ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
        });
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            id: (`tier-${idx}-description`),
            value: (tier.description),
            type: "text",
            placeholder: (__VLS_unwrap(tierExample, {})[0](idx).description),
            ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "md:pt-[19px]" },
        });
        /** @type {__VLS_StyleScopedClasses['md:pt-[19px]']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-2" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    return (toggleHighlight(idx));
                    // @ts-ignore
                    [tierExample, tierExample,];
                } },
            type: "button",
            ...{ class: "flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-medium transition-all" },
            ...{ class: (tier.highlight
                    ? 'border-indigo-300 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-800 bg-white text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:border-slate-700') },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-all']} */ ;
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
            d: "M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z",
        });
        (tier.highlight ? 'Highlighted' : 'Highlight this tier');
        if (tier.highlight) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "mt-1.5 w-40" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-40']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                value: (tier.ribbon_text),
                maxlength: "10",
                type: "text",
                placeholder: "Popular",
                'aria-label': "Ribbon text",
                ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
            });
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-0.5 text-[10px] text-slate-400 dark:text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            (tier.ribbon_text.length);
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid gap-3" },
            ...{ class: ((tier.cta_type === 'one_time' || tier.cta_type === 'free_signup') ? 'grid-cols-2' : (formShowToggle.value ? 'grid-cols-3' : 'grid-cols-2')) },
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        if (tier.cta_type === 'subscription' && !formShowToggle.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex gap-1.5" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                ...{ onInput: (...[$event]) => {
                        void $event;
                        if (!(tier.cta_type === 'subscription' && !formShowToggle.value))
                            throw 0;
                        return (setSinglePrice(tier, $event.target.value));
                        // @ts-ignore
                        [formShowToggle, formShowToggle,];
                    } },
                value: (singlePrice(tier)),
                type: "text",
                placeholder: (__VLS_unwrap(tierExample, {})[0](idx).price),
                'aria-label': "Price",
                ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
            });
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
                ...{ onChange: (...[$event]) => {
                        void $event;
                        if (!(tier.cta_type === 'subscription' && !formShowToggle.value))
                            throw 0;
                        return (setTierPeriod(tier, $event.target.value));
                        // @ts-ignore
                        [tierExample,];
                    } },
                value: (tierPeriod(tier)),
                'aria-label': "Billing period",
                ...{ class: "shrink-0 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-sm bg-white dark:bg-slate-900 focus:border-indigo-500 focus:outline-none" },
            });
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                value: "mo",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                value: "yr",
            });
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
            (tier.cta_type === 'one_time' ? 'Price' : tier.cta_type === 'free_signup' ? 'Display price' : (formShowToggle.value ? 'Monthly price' : 'Price'));
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                value: (tier.price_monthly),
                type: "text",
                placeholder: (__VLS_unwrap(tierExample, {})[0](idx).price),
                ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
            });
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
            if (formShowToggle.value && (tier.cta_type === 'one_time' || tier.cta_type === 'free_signup')) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "mt-1 text-[10px] text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                (tier.cta_type === 'one_time' ? 'One-time tier: one price, shown in both views. Switch the call to action to Subscription for a monthly and a yearly price.' : 'Free tier: shown the same in both views.');
            }
        }
        if (formShowToggle.value && tier.cta_type !== 'one_time' && tier.cta_type !== 'free_signup') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                value: (tier.price_yearly),
                type: "text",
                placeholder: "€0",
                ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
            });
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        }
        if (tier.cta_type !== 'free_signup' && tier.cta_type !== 'one_time') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                ...{ onInput: (...[$event]) => {
                        void $event;
                        if (!(tier.cta_type !== 'free_signup' && tier.cta_type !== 'one_time'))
                            throw 0;
                        return (tier.trial_days = $event.target.value ? parseInt($event.target.value) : null);
                        // @ts-ignore
                        [formShowToggle, formShowToggle, formShowToggle, tierExample,];
                    } },
                value: (tier.trial_days ?? ''),
                type: "number",
                min: "0",
                placeholder: "None",
                ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
            });
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "space-y-2" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-2']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-[11px] font-medium text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid grid-cols-1 gap-2" },
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['grid-cols-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            value: (tier.cta_label),
            type: "text",
            placeholder: "Get started",
            'aria-label': "Button label",
            ...{ class: "rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        if (tier.cta_type === 'free_signup') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "rounded-lg border border-indigo-100 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2.5 text-[11px] text-indigo-700 dark:text-indigo-300 leading-relaxed" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-indigo-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-indigo-500/30']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-indigo-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-indigo-500/10']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-indigo-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-indigo-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
        }
        if (tier.cta_type === 'one_time' || tier.cta_type === 'subscription') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "space-y-1.5" },
            });
            /** @type {__VLS_StyleScopedClasses['space-y-1.5']} */ ;
            let __VLS_35;
            /** @ts-ignore @type { | typeof ProviderPicker} */
            ProviderPicker;
            // @ts-ignore
            const __VLS_36 = __VLS_asFunctionalComponent1(__VLS_35, new {}({
                // @ts-ignore
                ...{ 'onUpdate:modelValue': {} },
                // @ts-ignore
                modelValue: (tier.selectedProvider),
            }));
            const __VLS_37 = __VLS_36({
                ...{ 'onUpdate:modelValue': {} },
                modelValue: (tier.selectedProvider),
            }, ...__VLS_functionalComponentArgsRest(__VLS_36));
            let __VLS_40;
            const __VLS_41 = {
                /** @type {typeof __VLS_40.'update:modelValue'} */
                'onUpdate:modelValue': (v => setTierProvider(tier, v)),
            };
            void __VLS_41;
            var __VLS_38;
            var __VLS_39;
            if (formShowToggle.value && tier.cta_type === 'subscription') {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
                /** @type {__VLS_StyleScopedClasses['tracking-widest']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            }
            if (tier.selectedProvider === 'kofi') {
                __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                    ...{ onInput: (...[$event]) => {
                            void $event;
                            if (!(tier.cta_type === 'one_time' || tier.cta_type === 'subscription'))
                                throw 0;
                            if (!(tier.selectedProvider === 'kofi'))
                                throw 0;
                            return (onKofiProductInput(tier));
                            // @ts-ignore
                            [formShowToggle,];
                        } },
                    value: (tier.selectedProductId),
                    type: "text",
                    placeholder: "Paste a shop item link (ko-fi.com/s/...), a tier name, or kofi-support",
                    ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
                });
                /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-[10px] text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.code, __VLS_intrinsics.code)({});
                __VLS_asFunctionalElement1(__VLS_intrinsics.code, __VLS_intrinsics.code)({});
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
                    ...{ onChange: (...[$event]) => {
                            void $event;
                            if (!(tier.cta_type === 'one_time' || tier.cta_type === 'subscription'))
                                throw 0;
                            if (!!(tier.selectedProvider === 'kofi'))
                                throw 0;
                            return (onProductSelect(tier, $event.target.value));
                        } },
                    value: (tier.selectedProductId),
                    'aria-label': "Product",
                    ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
                    disabled: (productsLoadingForProvider(tier.selectedProvider)),
                });
                /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                    value: "",
                });
                (productsLoadingForProvider(tier.selectedProvider) ? 'Loading...' :
                    productsErrorForProvider(tier.selectedProvider) ? 'No products available' : 'Select a product');
                const __VLS_42 = __VLS_tryAsConstant((productsForProvider(tier.selectedProvider)));
                for (const [p] of __VLS_vFor(__VLS_nonNull(__VLS_42))) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                        key: (p.id),
                        value: (p.id),
                    });
                    (p.name);
                }
                if (polarSandbox.value && tier.selectedProvider === 'polar') {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                        ...{ class: "text-[10px] text-amber-600 dark:text-amber-400" },
                    });
                    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-amber-600']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
                }
                if (productsErrorForProvider(tier.selectedProvider)) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                        ...{ class: "text-[10px] text-amber-600 dark:text-amber-400" },
                    });
                    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-amber-600']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-amber-400']} */ ;
                    (productsErrorForProvider(tier.selectedProvider));
                }
                if (tier.selectedProvider === 'paddle') {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                        ...{ class: "text-[10px] text-slate-400 dark:text-slate-500" },
                    });
                    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                }
            }
            if (formShowToggle.value && tier.cta_type === 'subscription') {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-1.5" },
                });
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['p-2.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['space-y-1.5']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
                /** @type {__VLS_StyleScopedClasses['tracking-widest']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
                if (tier.selectedProvider === 'kofi') {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                        value: (tier.selectedProductIdYearly),
                        type: "text",
                        placeholder: "Yearly tier name or shop item code",
                        'aria-label': "Yearly product",
                        ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
                    });
                    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                    /** @type {__VLS_StyleScopedClasses['border']} */ ;
                    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
                    /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
                    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
                    /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
                    /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
                    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
                }
                else {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
                        ...{ onChange: (...[$event]) => {
                                void $event;
                                if (!(tier.cta_type === 'one_time' || tier.cta_type === 'subscription'))
                                    throw 0;
                                if (!(formShowToggle.value && tier.cta_type === 'subscription'))
                                    throw 0;
                                if (!!(tier.selectedProvider === 'kofi'))
                                    throw 0;
                                return (onYearlyProductSelect(tier, $event.target.value));
                                // @ts-ignore
                                [polarSandbox, formShowToggle,];
                            } },
                        value: (tier.selectedProductIdYearly),
                        'aria-label': "Yearly product",
                        ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
                        disabled: (productsLoadingForProvider(tier.selectedProvider)),
                    });
                    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                    /** @type {__VLS_StyleScopedClasses['border']} */ ;
                    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
                    /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                    /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
                    /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
                    /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
                    /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
                    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                        value: "",
                    });
                    const __VLS_43 = __VLS_tryAsConstant((productsForProvider(tier.selectedProvider)));
                    for (const [p] of __VLS_vFor(__VLS_nonNull(__VLS_43))) {
                        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
                            key: (p.id),
                            value: (p.id),
                        });
                        (p.name);
                    }
                }
                __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                    type: "url",
                    placeholder: "Yearly checkout URL (auto-filled from the product)",
                    'aria-label': "Yearly checkout URL",
                    ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
                });
                (tier.cta_url_yearly);
                /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-[10px] text-slate-400 dark:text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
                if (tier.selectedProductIdYearly) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: (tier.existingMappingIdYearly !== null ? 'text-emerald-600' : 'text-rose-600') },
                    });
                    (tier.existingMappingIdYearly !== null ? 'Mapped.' : 'Rule is created on save.');
                }
            }
            if (tier.selectedProductId) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "rounded-lg border border-indigo-100 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-500/10 px-3 py-2.5 space-y-2" },
                });
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-indigo-100']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-indigo-500/30']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-indigo-50/40']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-indigo-500/10']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['space-y-2']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "flex items-center justify-between" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-[10px] font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400" },
                });
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
                /** @type {__VLS_StyleScopedClasses['tracking-widest']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-indigo-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-indigo-400']} */ ;
                if (tier.existingMappingId !== null) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300" },
                    });
                    /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
                    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                    /** @type {__VLS_StyleScopedClasses['gap-0.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                    /** @type {__VLS_StyleScopedClasses['bg-emerald-100']} */ ;
                    /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-emerald-700']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-emerald-300']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                        ...{ class: "h-2 w-2" },
                        fill: "currentColor",
                        viewBox: "0 0 20 20",
                    });
                    /** @type {__VLS_StyleScopedClasses['h-2']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-2']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                        'fill-rule': "evenodd",
                        d: "M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z",
                        'clip-rule': "evenodd",
                    });
                }
                else {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
                    });
                    /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
                    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                    /** @type {__VLS_StyleScopedClasses['gap-0.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                    /** @type {__VLS_StyleScopedClasses['bg-rose-100']} */ ;
                    /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                    /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:bg-rose-500/15']} */ ;
                    /** @type {__VLS_StyleScopedClasses['dark:text-rose-300']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                        ...{ class: "h-2 w-2" },
                        fill: "currentColor",
                        viewBox: "0 0 20 20",
                    });
                    /** @type {__VLS_StyleScopedClasses['h-2']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-2']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                        'fill-rule': "evenodd",
                        d: "M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z",
                        'clip-rule': "evenodd",
                    });
                }
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "grid grid-cols-2 gap-1" },
                });
                /** @type {__VLS_StyleScopedClasses['grid']} */ ;
                /** @type {__VLS_StyleScopedClasses['grid-cols-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                    ...{ onClick: (...[$event]) => {
                            void $event;
                            if (!(tier.cta_type === 'one_time' || tier.cta_type === 'subscription'))
                                throw 0;
                            if (!(tier.selectedProductId))
                                throw 0;
                            return (tier.mappingEventType = 'order.paid');
                        } },
                    type: "button",
                    ...{ class: "flex items-center gap-1.5 rounded border px-2 py-1.5 text-left transition-colors" },
                    ...{ class: (tier.mappingEventType === 'order.paid' ? 'border-indigo-300 bg-white dark:border-indigo-500/50 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-800 bg-white/60 hover:bg-white dark:bg-slate-800/40 dark:hover:bg-slate-800') },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
                /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "h-3 w-3 rounded-full border-2 flex items-center justify-center shrink-0" },
                    ...{ class: (tier.mappingEventType === 'order.paid' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-700') },
                });
                /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                if (tier.mappingEventType === 'order.paid') {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
                        ...{ class: "h-1 w-1 rounded-full bg-white" },
                    });
                    /** @type {__VLS_StyleScopedClasses['h-1']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-1']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                }
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-[10px] font-medium text-slate-700 dark:text-slate-200" },
                });
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                    ...{ onClick: (...[$event]) => {
                            void $event;
                            if (!(tier.cta_type === 'one_time' || tier.cta_type === 'subscription'))
                                throw 0;
                            if (!(tier.selectedProductId))
                                throw 0;
                            return (tier.mappingEventType = 'subscription.active');
                        } },
                    type: "button",
                    ...{ class: "flex items-center gap-1.5 rounded border px-2 py-1.5 text-left transition-colors" },
                    ...{ class: (tier.mappingEventType === 'subscription.active' ? 'border-indigo-300 bg-white dark:border-indigo-500/50 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-800 bg-white/60 hover:bg-white dark:bg-slate-800/40 dark:hover:bg-slate-800') },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
                /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "h-3 w-3 rounded-full border-2 flex items-center justify-center shrink-0" },
                    ...{ class: (tier.mappingEventType === 'subscription.active' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-700') },
                });
                /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                if (tier.mappingEventType === 'subscription.active') {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
                        ...{ class: "h-1 w-1 rounded-full bg-white" },
                    });
                    /** @type {__VLS_StyleScopedClasses['h-1']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-1']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                }
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-[10px] font-medium text-slate-700 dark:text-slate-200" },
                });
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "flex items-center gap-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1.5" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-[10px] text-slate-600 dark:text-slate-300 shrink-0" },
                });
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                    ...{ class: "flex items-center gap-0.5 cursor-pointer text-[10px] text-slate-700 dark:text-slate-200" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-0.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                    type: "radio",
                    value: (true),
                    ...{ class: "accent-indigo-600 h-3 w-3" },
                });
                (tier.mappingGhostSubscribed);
                /** @type {__VLS_StyleScopedClasses['accent-indigo-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                    ...{ class: "flex items-center gap-0.5 cursor-pointer text-[10px] text-slate-700 dark:text-slate-200" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-0.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                    type: "radio",
                    value: (false),
                    ...{ class: "accent-indigo-600 h-3 w-3" },
                });
                (tier.mappingGhostSubscribed);
                /** @type {__VLS_StyleScopedClasses['accent-indigo-600']} */ ;
                /** @type {__VLS_StyleScopedClasses['h-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-3']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
                    value: (tier.mappingEmailType),
                    'aria-label': "Ghost email",
                    ...{ class: "w-full rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 text-[10px] text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" },
                });
                /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
                /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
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
            }
        }
        if (tier.cta_type === 'custom_url') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 dark:border-slate-800 dark:bg-slate-800/40 px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-100']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-800/40']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
        }
        if (tier.cta_type !== 'free_signup') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                ...{ class: "block text-[11px] text-slate-500 dark:text-slate-400 mb-1" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
            (tier.cta_type === 'custom_url' ? 'URL' : 'Checkout URL (auto-filled from product or enter manually)');
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                type: "url",
                placeholder: "https://",
                ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
            });
            (tier.cta_url);
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "space-y-2" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-2']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-[11px] font-medium text-slate-600 dark:text-slate-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    return (addFeature(tier));
                } },
            type: "button",
            ...{ class: "flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:border-slate-700 hover:text-slate-800 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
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
            d: "M12 4.5v15m7.5-7.5h-15",
        });
        if (tier.features.length === 0) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "text-[11px] text-slate-400 dark:text-slate-500 py-1" },
            });
            /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        }
        const __VLS_44 = __VLS_tryAsConstant((tier.features));
        for (const [feat, fi] of __VLS_vFor(__VLS_nonNull(__VLS_44))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                key: (fi),
                ...{ class: "flex items-center gap-2" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 p-0.5" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['p-0.5']} */ ;
            const __VLS_45 = __VLS_tryAsConstant((__VLS_unwrap(ICON_OPTIONS, {})[0]));
            for (const [ico] of __VLS_vFor(__VLS_nonNull(__VLS_45))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                    ...{ onClick: (...[$event]) => {
                            void $event;
                            return (setFeatureIcon(tier, fi, ico.value));
                            // @ts-ignore
                            [ICON_OPTIONS,];
                        } },
                    key: (ico.value),
                    type: "button",
                    'aria-label': (`Feature ${fi + 1} icon: ${ico.value}`),
                    'aria-pressed': (feat.icon === ico.value),
                    ...{ class: "w-7 h-6 rounded text-center text-sm leading-none transition-colors" },
                    ...{ class: (feat.icon === ico.value ? 'bg-indigo-100 text-indigo-700 dark:text-indigo-300 font-bold' : 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800') },
                    title: (ico.value),
                });
                /** @type {__VLS_StyleScopedClasses['w-7']} */ ;
                /** @type {__VLS_StyleScopedClasses['h-6']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                /** @type {__VLS_StyleScopedClasses['leading-none']} */ ;
                /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                (ico.label);
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                value: (feat.text),
                type: "text",
                'aria-label': (`Feature ${fi + 1}`),
                placeholder: (__VLS_unwrap(tierExample, {})[0](idx).features[fi] ?? 'Feature description'),
                ...{ class: "flex-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
            });
            /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        return (removeFeature(tier, fi));
                        // @ts-ignore
                        [tierExample,];
                    } },
                type: "button",
                'aria-label': (`Remove feature ${fi + 1}`),
                ...{ class: "shrink-0 rounded p-0.5 text-slate-500 hover:text-rose-600 transition-colors dark:text-slate-400" },
            });
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
            /** @type {__VLS_StyleScopedClasses['p-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-rose-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2",
                viewBox: "0 0 24 24",
                'aria-hidden': "true",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M6 18L18 6M6 6l12 12",
            });
        }
    }
    if (saveError.value && saveErrorPlan.value) {
        const __VLS_46 = UpgradeBanner;
        // @ts-ignore
        const __VLS_47 = __VLS_asFunctionalComponent1(__VLS_46, new {}({
            // @ts-ignore
            message: (saveError.value),
            // @ts-ignore
            planKey: (saveErrorPlan.value),
        }));
        const __VLS_48 = __VLS_47({
            message: (saveError.value),
            planKey: (saveErrorPlan.value),
        }, ...__VLS_functionalComponentArgsRest(__VLS_47));
    }
    else if (saveError.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm text-rose-600 dark:text-rose-400 rounded-lg bg-rose-50 dark:bg-rose-500/10 px-3 py-2 border border-rose-200 dark:border-rose-500/30" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-rose-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-rose-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-rose-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-rose-500/10']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-rose-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-rose-500/30']} */ ;
        (saveError.value);
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-3 pt-1" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['pt-1']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (save) },
        type: "button",
        disabled: (saving.value),
        ...{ class: "flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-indigo-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:bg-indigo-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['disabled:opacity-60']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    if (saving.value) {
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
    (saving.value ? 'Saving...' : isEditing.value ? 'Save changes' : 'Create table');
    if (isEditing.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (resetForm) },
            type: "button",
            ...{ class: "rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800/40']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    }
    if (justSaved.value || editingId.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
            ...{ class: "space-y-4" },
        });
        /** @type {__VLS_StyleScopedClasses['space-y-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-2 px-1" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-emerald-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M4.5 12.75l6 6 9-13.5",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm font-semibold text-slate-800 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-3" },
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
        /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-0.5 text-xs text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (copySnippet) },
            type: "button",
            ...{ class: "flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800/40']} */ ;
        if (!copiedSnippet.value) {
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
        (copiedSnippet.value ? 'Copied' : 'Copy');
        __VLS_asFunctionalElement1(__VLS_intrinsics.pre, __VLS_intrinsics.pre)({
            ...{ class: "overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['overflow-x-auto']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.code, __VLS_intrinsics.code)({});
        (__VLS_unwrap(embedSnippet, {})[0]);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-3" },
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
        /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-0.5 text-xs text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
        });
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            value: (__VLS_unwrap(overlayLabel, {})[0]),
            'aria-label': "Button text",
            type: "text",
            placeholder: "View plans",
            ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid grid-cols-3 gap-3" },
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['grid-cols-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
        });
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-1.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "color",
            'aria-label': "Pick the button color",
            ...{ class: "h-8 w-8 cursor-pointer rounded border border-slate-300 dark:border-slate-700 p-0.5 bg-white shrink-0" },
        });
        (__VLS_unwrap(overlayBgColor, {})[0]);
        /** @type {__VLS_StyleScopedClasses['h-8']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-8']} */ ;
        /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-0.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            value: (__VLS_unwrap(overlayBgColor, {})[0]),
            type: "text",
            'aria-label': "Button color as hex",
            maxlength: "7",
            ...{ class: "w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-xs font-mono text-slate-700 dark:text-slate-200 focus:border-indigo-400 focus:outline-none bg-white dark:bg-slate-900" },
            placeholder: "#4f46e5",
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
        });
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
            value: (__VLS_unwrap(overlayRadius, {})[0]),
            'aria-label': "Corners",
            ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "md",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "full",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "none",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1" },
        });
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
            value: (__VLS_unwrap(overlayAlign, {})[0]),
            'aria-label': "Alignment",
            ...{ class: "w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white dark:bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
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
            ...{ class: "flex items-center justify-between" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (copyOverlay) },
            type: "button",
            ...{ class: "flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[11px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800/40']} */ ;
        if (!copiedOverlay.value) {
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
        (copiedOverlay.value ? 'Copied' : 'Copy');
        __VLS_asFunctionalElement1(__VLS_intrinsics.pre, __VLS_intrinsics.pre)({
            ...{ class: "overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['overflow-x-auto']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-100']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.code, __VLS_intrinsics.code)({});
        (__VLS_unwrap(overlaySnippet, {})[0]);
    }
    // @ts-ignore
    [saveError, saveError, saveError, saveError, saveErrorPlan, saveErrorPlan, saving, saving, saving, isEditing, isEditing, justSaved, editingId, copiedSnippet, copiedSnippet, embedSnippet, overlayLabel, overlayBgColor, overlayBgColor, overlayRadius, overlayAlign, copiedOverlay, copiedOverlay, overlaySnippet,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};
