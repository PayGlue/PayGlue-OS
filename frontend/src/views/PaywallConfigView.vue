// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import AppShell from '../components/AppShell.vue'
import { PageHeader, ProviderPicker, ShowMoreRow, UiButton } from '../components/ui'
import { useCollapsedList } from '../lib/collapsedList'
import UpgradeBanner from '../components/UpgradeBanner.vue'
import { useSessionStore } from '../stores/session'
import { usePageResetStore } from '../stores/pageReset'
import { isPlanLimitError, planKeyFromError } from '../lib/planUpgrade'
import {
  getPolarProducts,
  getPayPalProducts,
  getGumroadProducts,
  getPaddleProducts,
  getCreemProducts,
  getDodoProducts,
  getDigistore24Products,
  getPatreonProducts,
  listPaywallConfigs,
  createPaywallConfig,
  updatePaywallConfig,
  deletePaywallConfig,
  listPricingTables,
  listMappings,
  type PaywallConfigData,
} from '../lib/api'
import { entitlementKeyForProduct, ruleForProduct } from '../lib/mappingKeys'
import type { ProductMapping } from '../types/api'
import { useHeaderScriptStatus } from '../composables/useHeaderScriptStatus'
import { PRODUCT } from '../lib/product'

const session = useSessionStore()
const { isInstalled: headerScriptInstalled } = useHeaderScriptStatus()

interface Product { id: string; name: string; checkout_url?: string }

const selectedProvider = ref<'polar' | 'lemonsqueezy' | 'paypal' | 'gumroad' | 'paddle' | 'kofi' | 'creem' | 'patreon' | 'dodo' | 'digistore24'>('polar')
const isManualProduct = computed(() => selectedProvider.value === 'kofi')

const polarProducts = ref<Product[]>([])
const polarProductsLoading = ref(false)
const polarProductsError = ref<string | null>(null)
// Same as the buy button editor (PG-402): the real reason for an empty
// product list, and "Required" only once the name was left or saved empty.
const polarNeedsToken = ref(false)
const nameTouched = ref(false)
const showNameError = computed(() => nameTouched.value && !formName.value.trim())
const polarSandbox = ref(false)


const paypalProducts = ref<Product[]>([])
const paypalProductsLoading = ref(false)
const paypalProductsError = ref<string | null>(null)

const gumroadProducts = ref<Product[]>([])
const gumroadProductsLoading = ref(false)
const gumroadProductsError = ref<string | null>(null)

const paddleProducts = ref<Product[]>([])
const paddleProductsLoading = ref(false)
const paddleProductsError = ref<string | null>(null)

const creemProducts = ref<Product[]>([])
const dodoProducts = ref<Product[]>([])
const digistore24Products = ref<Product[]>([])
const creemProductsLoading = ref(false)
const dodoProductsLoading = ref(false)
const digistore24ProductsLoading = ref(false)
const creemProductsError = ref<string | null>(null)
const dodoProductsError = ref<string | null>(null)
const digistore24ProductsError = ref<string | null>(null)

const patreonProducts = ref<Product[]>([])
const patreonProductsLoading = ref(false)
const patreonProductsError = ref<string | null>(null)

const activeProducts = computed(() => {
  if (selectedProvider.value === 'polar') return polarProducts.value
  if (selectedProvider.value === 'paypal') return paypalProducts.value
  if (selectedProvider.value === 'gumroad') return gumroadProducts.value
  if (selectedProvider.value === 'paddle') return paddleProducts.value
  if (selectedProvider.value === 'creem') return creemProducts.value
  if (selectedProvider.value === 'dodo') return dodoProducts.value
  if (selectedProvider.value === 'digistore24') return digistore24Products.value
  if (selectedProvider.value === 'patreon') return patreonProducts.value
  return []
})
const productsLoading = computed(() => {
  if (selectedProvider.value === 'polar') return polarProductsLoading.value
  if (selectedProvider.value === 'paypal') return paypalProductsLoading.value
  if (selectedProvider.value === 'gumroad') return gumroadProductsLoading.value
  if (selectedProvider.value === 'paddle') return paddleProductsLoading.value
  if (selectedProvider.value === 'creem') return creemProductsLoading.value
  if (selectedProvider.value === 'dodo') return dodoProductsLoading.value
  if (selectedProvider.value === 'digistore24') return digistore24ProductsLoading.value
  if (selectedProvider.value === 'patreon') return patreonProductsLoading.value
  return false
})
const productsError = computed(() => {
  if (selectedProvider.value === 'polar') return polarProductsError.value
  if (selectedProvider.value === 'paypal') return paypalProductsError.value
  if (selectedProvider.value === 'gumroad') return gumroadProductsError.value
  if (selectedProvider.value === 'paddle') return paddleProductsError.value
  if (selectedProvider.value === 'creem') return creemProductsError.value
  if (selectedProvider.value === 'dodo') return dodoProductsError.value
  if (selectedProvider.value === 'digistore24') return digistore24ProductsError.value
  if (selectedProvider.value === 'patreon') return patreonProductsError.value
  return null
})

const savedConfigs = ref<PaywallConfigData[]>([])
const configsLoading = ref(false)

const editingId = ref<string | null>(null)
const configList = useCollapsedList(savedConfigs, editingId)
const formRoot = ref<HTMLElement | null>(null)
const ctaMode = ref<'product' | 'pricing_table' | 'custom'>('product')
const formName = ref('')
const selectedProductId = ref('')
const selectedTableId = ref('')
const pricingTables = ref<{ id: string; name: string }[]>([])
const tablesLoading = ref(false)
const headline = ref('Premium content')
const body = ref('Purchase access to continue reading.')
const buttonText = ref('Get access')
const buttonUrl = ref('')
const buttonColor = ref('#4f46e5')
const textColor = ref('#ffffff')
const borderRadius = ref<'none' | 'md' | 'full'>('md')
const formWidth = ref<'auto' | 'full'>('auto')
const formAlignment = ref<'left' | 'center' | 'right'>('left')

const mappings = ref<ProductMapping[]>([])
const existingMappingId = ref<number | null>(null)
const mappingEventType = ref<'order.paid' | 'subscription.active'>('order.paid')
const mappingGhostSubscribed = ref(true)
const mappingEmailType = ref<'signin' | 'signup' | 'subscribe' | ''>('signin')

const saving = ref(false)
const saveError = ref<string | null>(null)
const saveErrorPlan = ref<string | null>(null)
const copiedRowId = ref<string | null>(null)
const justSavedConfig = ref<PaywallConfigData | null>(null)
const copiedStep2 = ref(false)

const isEditing = computed(() => editingId.value !== null)

function buildSnippet(cfg: { product_id?: string; headline: string; body: string; button_text: string; button_url: string; button_color: string; id?: string }) {
  const lines: string[] = []
  if (cfg.id) {
    lines.push(`  data-paywall-id="${cfg.id}"`)
  } else if (cfg.product_id) {
    lines.push(`  data-product-id="${cfg.product_id}"`)
  }
  return `<!-- Everything above this line is visible to everyone. Content below is hidden behind the paywall. -->\n<div data-payglue-gated\n${lines.join('\n')}></div>`
}


// Paywalls are not positional, so unlike pricing tiers (PG-233) their key stays
// fixed. It still belongs in the lookup: a buy button pointing at the same
// product owns a different mapping, and matching on the product alone made the
// two overwrite each other.

function syncMappingState(productId: string) {
  const m = ruleForProduct(mappings.value, selectedProvider.value, productId)
  if (m) {
    existingMappingId.value = m.id
    mappingEventType.value = (m.event_type as 'order.paid' | 'subscription.active') || 'order.paid'
    mappingGhostSubscribed.value = m.metadata?.ghost_subscribed ?? true
    const emailTypes = m.metadata?.ghost_email_types ?? (m.metadata?.ghost_email_type ? [m.metadata.ghost_email_type] : ['signin'])
    mappingEmailType.value = (emailTypes[0] as 'signin' | 'signup' | 'subscribe') ?? 'signin'
  } else {
    existingMappingId.value = null
    mappingEventType.value = 'order.paid'
    mappingGhostSubscribed.value = true
    mappingEmailType.value = 'signin'
  }
}

async function loadMappings() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  try {
    mappings.value = await listMappings(slug, token)
  } catch { /* non-fatal */ }
}

function resetForm() {
  editingId.value = null
  nameTouched.value = false
  formName.value = ''
  selectedProductId.value = ''
  selectedTableId.value = ''
  ctaMode.value = 'product'
  headline.value = 'Premium content'
  body.value = 'Purchase access to continue reading.'
  buttonText.value = 'Get access'
  buttonUrl.value = ''
  buttonColor.value = '#4f46e5'
  textColor.value = '#ffffff'
  borderRadius.value = 'md'
  formWidth.value = 'auto'
  formAlignment.value = 'left'
  existingMappingId.value = null
  mappingEventType.value = 'order.paid'
  mappingGhostSubscribed.value = true
  mappingEmailType.value = 'signin'
}

// The shell asks the page to start over when its nav item or breadcrumb is clicked again.
const pageReset = usePageResetStore()
watch(() => pageReset.tick, () => resetForm())

function startNewPaywall() {
  resetForm()
  formRoot.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

function startEdit(cfg: PaywallConfigData) {
  justSavedConfig.value = null
  editingId.value = cfg.id
  formName.value = cfg.name
  headline.value = cfg.headline
  body.value = cfg.body
  buttonText.value = cfg.button_text
  buttonColor.value = cfg.button_color
  textColor.value = cfg.text_color || '#ffffff'
  borderRadius.value = cfg.border_radius || 'md'
  formWidth.value = cfg.width || 'auto'
  formAlignment.value = cfg.alignment || 'left'
  if (cfg.button_url?.startsWith('payglue-table:')) {
    ctaMode.value = 'pricing_table'
    selectedTableId.value = cfg.button_url.replace('payglue-table:', '')
    nextTick(() => { buttonUrl.value = cfg.button_url })
  } else if (cfg.product_id) {
    ctaMode.value = 'product'
    selectedProductId.value = cfg.product_id
    const mappedProvider = mappings.value.find(m => m.external_product_id === cfg.product_id)?.payment_provider
    if (mappedProvider === 'kofi') selectedProvider.value = 'kofi'
    else if (mappedProvider === 'creem') selectedProvider.value = 'creem'
    else if (mappedProvider === 'dodo') selectedProvider.value = 'dodo'
    else if (mappedProvider === 'digistore24') selectedProvider.value = 'digistore24'
    else if (mappedProvider === 'patreon') selectedProvider.value = 'patreon'
    else if (paypalProducts.value.some(p => p.id === cfg.product_id)) selectedProvider.value = 'paypal'
    else if (gumroadProducts.value.some(p => p.id === cfg.product_id)) selectedProvider.value = 'gumroad'
    else if (paddleProducts.value.some(p => p.id === cfg.product_id)) selectedProvider.value = 'paddle'
    else selectedProvider.value = 'polar'
    syncMappingState(cfg.product_id)
    // A config saved without a link (PayPal plans used to come without one)
    // gets the product's link filled in, so saving it once repairs the button.
    nextTick(() => { buttonUrl.value = cfg.button_url || (isManualProduct.value ? '' : checkoutUrlForProduct(cfg.product_id)) })
  } else {
    ctaMode.value = 'custom'
    nextTick(() => { buttonUrl.value = cfg.button_url })
  }
  nextTick(() => formRoot.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }))
}

async function saveConfig() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  nameTouched.value = true
  if (!formName.value.trim()) return
  saving.value = true
  saveError.value = null
  const product = activeProducts.value.find(p => p.id === selectedProductId.value)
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
        ghost_labels: [] as string[],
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
  }
  try {
    if (isEditing.value && editingId.value) {
      const updated = await updatePaywallConfig(slug, token, editingId.value, payload)
      savedConfigs.value = savedConfigs.value.map(c => c.id === updated.id ? updated : c)
    } else {
      const created = await createPaywallConfig(slug, token, payload)
      savedConfigs.value.unshift(created)
      justSavedConfig.value = created
    }
    // The rule is written server-side with the paywall, so a saved paywall
    // without one is not a state that can exist any more (PG-254). Reading it
    // back and syncing the form is what keeps the "Mapped" badge honest, see
    // the note in BuyButtonView.
    if (ctaMode.value === 'product' && selectedProductId.value) {
      await loadMappings()
      syncMappingState(selectedProductId.value)
    }
    if (isEditing.value) justSavedConfig.value = null
    resetForm()
  } catch (err: unknown) {
    saveError.value = err instanceof Error ? err.message : 'Could not save. Check the console for details.'
    saveErrorPlan.value = isPlanLimitError(err) ? planKeyFromError(err) : null
  } finally {
    saving.value = false
  }
}

async function removeConfig(id: string) {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  await deletePaywallConfig(slug, token, id)
  savedConfigs.value = savedConfigs.value.filter(c => c.id !== id)
  if (editingId.value === id) resetForm()
}

async function loadConfigs() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  configsLoading.value = true
  try {
    savedConfigs.value = await listPaywallConfigs(slug, token)
  } finally {
    configsLoading.value = false
  }
}

async function loadPolarProducts() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  polarProductsLoading.value = true
  polarProductsError.value = null
  polarNeedsToken.value = false
  try {
    const result = await getPolarProducts(slug, token)
    polarProducts.value = result.products ?? []
    polarSandbox.value = result.sandbox ?? false
    if (!result.has_token) {
      polarNeedsToken.value = true
      polarProductsError.value = 'Add your Polar API token to pick products from a list, or paste the product link below.'
    }
  } catch {
    polarProductsError.value = 'Could not load products.'
  } finally {
    polarProductsLoading.value = false
  }
}

async function loadPayPalProducts() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  paypalProductsLoading.value = true
  paypalProductsError.value = null
  try {
    const result = await getPayPalProducts(slug, token)
    paypalProducts.value = result.products ?? []
    if (!result.has_token) paypalProductsError.value = 'No PayPal credentials configured. Connect PayPal first.'
    else if (result.error) paypalProductsError.value = result.error
  } catch {
    paypalProductsError.value = 'Could not load PayPal plans.'
  } finally {
    paypalProductsLoading.value = false
  }
}

async function loadGumroadProducts() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  gumroadProductsLoading.value = true
  gumroadProductsError.value = null
  try {
    const result = await getGumroadProducts(slug, token)
    gumroadProducts.value = result.products ?? []
    if (!result.has_token) gumroadProductsError.value = 'No Gumroad credentials configured. Connect Gumroad first.'
    else if (result.error) gumroadProductsError.value = result.error
  } catch {
    gumroadProductsError.value = 'Could not load Gumroad products.'
  } finally {
    gumroadProductsLoading.value = false
  }
}

async function loadPaddleProducts() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  paddleProductsLoading.value = true
  paddleProductsError.value = null
  try {
    const result = await getPaddleProducts(slug, token)
    paddleProducts.value = result.products ?? []
    if (!result.has_token) paddleProductsError.value = 'No Paddle credentials configured. Connect Paddle first.'
    else if (result.error) paddleProductsError.value = result.error
  } catch {
    paddleProductsError.value = 'Could not load Paddle products.'
  } finally {
    paddleProductsLoading.value = false
  }
}

async function loadCreemProducts() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  creemProductsLoading.value = true
  creemProductsError.value = null
  try {
    const result = await getCreemProducts(slug, token)
    creemProducts.value = result.products ?? []
    if (!result.has_token) creemProductsError.value = 'No Creem credentials configured. Connect Creem first.'
    else if (result.error) creemProductsError.value = result.error
  } catch {
    creemProductsError.value = 'Could not load Creem products.'
  } finally {
    creemProductsLoading.value = false
  }
}

async function loadDodoProducts() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  dodoProductsLoading.value = true
  dodoProductsError.value = null
  try {
    const result = await getDodoProducts(slug, token)
    dodoProducts.value = result.products ?? []
    if (!result.has_token) dodoProductsError.value = 'No Dodo Payments credentials configured. Connect Dodo Payments first.'
    else if (result.error) dodoProductsError.value = result.error
  } catch {
    dodoProductsError.value = 'Could not load Dodo Payments products.'
  } finally {
    dodoProductsLoading.value = false
  }
}

async function loadDigistore24Products() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  digistore24ProductsLoading.value = true
  digistore24ProductsError.value = null
  try {
    const result = await getDigistore24Products(slug, token)
    digistore24Products.value = result.products ?? []
    if (!result.has_token) digistore24ProductsError.value = 'No Digistore24 credentials configured. Connect Digistore24 first.'
    else if (result.error) digistore24ProductsError.value = result.error
  } catch {
    digistore24ProductsError.value = 'Could not load Digistore24 products.'
  } finally {
    digistore24ProductsLoading.value = false
  }
}

async function loadPatreonProducts() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  patreonProductsLoading.value = true
  patreonProductsError.value = null
  try {
    const result = await getPatreonProducts(slug, token)
    patreonProducts.value = result.products ?? []
    if (!result.has_token) patreonProductsError.value = 'No Patreon credentials configured. Connect Patreon first.'
    else if (result.error) patreonProductsError.value = result.error
  } catch {
    patreonProductsError.value = 'Could not load Patreon tiers.'
  } finally {
    patreonProductsLoading.value = false
  }
}

async function loadPricingTables() {
  const slug = session.activeTenantSlug
  const token = session.idToken
  if (!slug || !token) return
  tablesLoading.value = true
  try {
    const result = await listPricingTables(slug, token)
    pricingTables.value = result.map(t => ({ id: t.id, name: t.name }))
  } finally {
    tablesLoading.value = false
  }
}

watch(selectedProductId, (id) => { if (id && ctaMode.value === 'product') syncMappingState(id) })

onMounted(() => { loadConfigs(); loadPolarProducts(); loadPayPalProducts(); loadGumroadProducts(); loadPaddleProducts(); loadCreemProducts(); loadDodoProducts(); loadDigistore24Products(); loadPatreonProducts(); loadPricingTables(); loadMappings() })
watch(() => session.activeTenantSlug, () => { loadConfigs(); loadPolarProducts(); loadPayPalProducts(); loadGumroadProducts(); loadPaddleProducts(); loadCreemProducts(); loadDodoProducts(); loadDigistore24Products(); loadPatreonProducts(); loadPricingTables(); loadMappings() })
watch(selectedProvider, (p) => { if (p === 'patreon') mappingEventType.value = 'subscription.active' })

const checkoutUrlForProduct = (id: string) => {
  const p = activeProducts.value.find(p => p.id === id)
  return p?.checkout_url ?? ''
}

watch(selectedProductId, (id) => {
  if (ctaMode.value === 'product' && id && !isManualProduct.value) buttonUrl.value = checkoutUrlForProduct(id)
})

// Ko-fi convenience: pasting a full shop-item share link
// (https://ko-fi.com/s/c0e30e5fcf) extracts the code we actually need for
// the mapping, and fills the paywall button URL with the pasted link.
watch(selectedProductId, (val) => {
  if (selectedProvider.value !== 'kofi' || !val) return
  const m = val.match(/ko-fi\.com\/s\/([A-Za-z0-9]+)/i)
  if (!m) return
  if (!buttonUrl.value) {
    buttonUrl.value = val.startsWith('http') ? val.trim() : `https://${val.trim()}`
  }
  selectedProductId.value = m[1]
})
watch(selectedTableId, (id) => {
  if (ctaMode.value === 'pricing_table' && id) buttonUrl.value = 'payglue-table:' + id
})
watch(ctaMode, (val) => {
  if (val === 'product' && selectedProductId.value && !isManualProduct.value) buttonUrl.value = checkoutUrlForProduct(selectedProductId.value)
  else if (val === 'pricing_table' && selectedTableId.value) buttonUrl.value = 'payglue-table:' + selectedTableId.value
  else if (val === 'pricing_table' || (val === 'product' && !isManualProduct.value)) buttonUrl.value = ''
})

const copyRowSnippet = async (cfg: PaywallConfigData) => {
  try {
    await navigator.clipboard.writeText(buildSnippet(cfg))
    copiedRowId.value = cfg.id; setTimeout(() => { copiedRowId.value = null }, 2000)
  } catch { /* clipboard unavailable */ }
}
const copyStep2 = async () => {
  if (!step2Config.value) return
  try {
    await navigator.clipboard.writeText(buildSnippet(step2Config.value))
    copiedStep2.value = true; setTimeout(() => { copiedStep2.value = false }, 2000)
  } catch { /* clipboard unavailable */ }
}

const step2Config = computed(() => {
  if (justSavedConfig.value) return justSavedConfig.value
  if (isEditing.value && editingId.value) return savedConfigs.value.find(c => c.id === editingId.value) ?? null
  return null
})
</script>

<template>
  <AppShell>
    <div class="space-y-5">

      <PageHeader title="Paywall configuration" description="Gate individual Ghost articles behind any payment provider. Ideal if Stripe is not available in your country, or if you want to sell articles as one-time purchases via Polar, Gumroad, or any other provider of your choice. Configure a paywall per article and paste the snippet into your Ghost HTML card." />

      <!-- Saved list first, then the editor; the same order on Buy Buttons, Paywalls and Pricing Tables (PG-402). -->
      <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-5 py-4">
          <div>
            <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">Saved paywalls</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Copy the snippet per article and paste into an HTML card in Ghost. Headline, body and button update automatically when you edit, with no need to touch Ghost.</p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <span class="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">{{ savedConfigs.length }}</span>
            <UiButton variant="primary" size="sm" @click="startNewPaywall">New paywall</UiButton>
          </div>
        </div>

        <div v-if="configsLoading" class="px-5 py-8 text-center text-sm text-slate-400 dark:text-slate-500">Loading...</div>
        <div v-else-if="savedConfigs.length === 0" class="px-5 py-10 text-center text-sm text-slate-400 dark:text-slate-500">
          No paywalls yet. Create your first one below.
        </div>

        <ul v-else class="divide-y divide-slate-100">
          <li v-for="cfg in configList.visible.value" :key="cfg.id"
            class="flex items-start gap-4 px-5 py-4"
            :class="editingId === cfg.id ? 'bg-indigo-50 dark:bg-indigo-500/10' : ''">

            <div class="mt-0.5 h-3 w-3 shrink-0 rounded-full ring-1 ring-slate-200 dark:ring-slate-700"
              :style="{ backgroundColor: cfg.button_color || '#4f46e5' }" />

            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{{ cfg.name }}</p>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {{ cfg.product_name || 'Custom URL' }}
                <span v-if="cfg.button_url" class="text-slate-400 dark:text-slate-500">&middot; {{ cfg.button_url }}</span>
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-2 mt-0.5">
              <button type="button"
                class="flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:border-indigo-300 hover:text-indigo-700"
                @click="copyRowSnippet(cfg)">
                <svg v-if="copiedRowId !== cfg.id" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                <svg v-else class="h-3 w-3 text-emerald-500" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
                {{ copiedRowId === cfg.id ? 'Copied' : 'Copy' }}
              </button>
              <button type="button"
                class="flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:border-amber-300 hover:text-amber-600"
                @click="startEdit(cfg)">
                <svg class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
                Edit
              </button>
              <button type="button"
                class="flex items-center rounded border border-slate-200 dark:border-slate-800 p-1 text-slate-400 dark:text-slate-500 hover:border-red-200 hover:text-red-500"
                :aria-label="`Delete ${cfg.name}`"
                @click="removeConfig(cfg.id)">
                <svg class="h-3.5 w-3.5" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </li>
        </ul>
        <ShowMoreRow :hidden-count="configList.hiddenCount.value" :can-collapse="configList.canCollapse.value" @toggle="configList.toggle" />
      </section>

      <div ref="formRoot" class="grid scroll-mt-20 gap-6 lg:grid-cols-2 [&>*]:min-w-0">

        <!-- Config form -->
        <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-5" :class="isEditing ? 'ring-2 ring-indigo-400' : ''">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {{ isEditing ? 'Edit paywall' : 'New paywall' }}
            </h2>
            <button v-if="isEditing" type="button" class="text-xs text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:text-slate-200" @click="resetForm">
              Cancel
            </button>
          </div>

          <!-- Name -->
          <div>
            <label for="pw-name" class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Name <span class="text-red-600 dark:text-rose-400" aria-hidden="true">*</span> <span class="text-slate-500 dark:text-slate-400">(for your reference)</span></label>
            <input id="pw-name" v-model="formName" type="text" required placeholder="e.g. Barista Club, June article"
              :aria-invalid="showNameError"
              :aria-describedby="showNameError ? 'pw-name-error' : undefined"
              class="w-full rounded-lg border px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none"
              :class="showNameError ? 'border-red-300 focus:border-red-400' : 'border-slate-200 dark:border-slate-800 focus:border-indigo-400'"
              @blur="nameTouched = true" />
            <p v-if="showNameError" id="pw-name-error" class="mt-1 text-xs text-red-600 dark:text-rose-400">Required</p>
          </div>

          <!-- CTA mode selector -->
          <div class="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div>
              <p class="text-sm font-medium text-slate-800 dark:text-slate-100 mb-2">Button action</p>
              <div class="flex flex-wrap gap-1.5">
                <button type="button" @click="ctaMode = 'product'"
                  class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                  :class="ctaMode === 'product' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'">
                  Product
                </button>
                <button type="button" @click="ctaMode = 'pricing_table'"
                  class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                  :class="ctaMode === 'pricing_table' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'">
                  Pricing Table
                </button>
                <button type="button" @click="ctaMode = 'custom'"
                  class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                  :class="ctaMode === 'custom' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'">
                  Custom URL
                </button>
              </div>
            </div>

            <!-- Product picker -->
            <div v-if="ctaMode === 'product'" class="space-y-2">
              <ProviderPicker v-model="selectedProvider" @update:modelValue="selectedProductId = ''" />
              <template v-if="isManualProduct">
                <input v-model="selectedProductId" type="text" placeholder="Paste a shop item link (ko-fi.com/s/...), a tier name, or kofi-support"
                  class="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" />
                <p class="text-xs text-slate-400 dark:text-slate-500">For shop items, just paste the item's share link (Share &rarr; Copy link, e.g. <code>ko-fi.com/s/c0e30e5fcf</code>), we extract the item code and fill the button URL for you. For memberships, type the exact tier name as it appears on your Ko-fi page. Use <code>kofi-support</code> for plain tips.</p>
              </template>
              <template v-else>
                <p v-if="productsLoading" class="text-xs text-slate-400 dark:text-slate-500">Loading products...</p>
                <p v-else-if="productsError" class="text-xs text-amber-800 dark:text-amber-300">
                  {{ productsError }}
                  <RouterLink
                    v-if="selectedProvider === 'polar' && polarNeedsToken"
                    :to="`/t/${session.activeTenantSlug}/connection/polar`"
                    class="ml-1 font-semibold text-indigo-700 underline underline-offset-2 dark:text-indigo-300"
                  >Open Polar settings</RouterLink>
                </p>
                <select v-else v-model="selectedProductId"
                  class="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none">
                  <option value="">Select a product</option>
                  <option v-for="p in activeProducts" :key="p.id" :value="p.id">{{ p.name }}</option>
                </select>
              </template>
              <p v-if="polarSandbox && selectedProvider === 'polar'" class="text-xs text-amber-600 dark:text-amber-400">Sandbox mode, using test products</p>
              <p v-if="selectedProvider === 'paddle'" class="text-xs text-slate-400 dark:text-slate-500">Paddle checkout is driven client-side and has no direct checkout link. Enter your Paddle checkout link manually in the Button URL field below after selecting a product.</p>
            </div>

            <!-- Pricing table picker -->
            <div v-if="ctaMode === 'pricing_table'">
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Pricing table</label>
              <p v-if="tablesLoading" class="text-xs text-slate-400 dark:text-slate-500">Loading tables...</p>
              <select v-else v-model="selectedTableId"
                class="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none">
                <option value="">Select a pricing table</option>
                <option v-for="t in pricingTables" :key="t.id" :value="t.id">{{ t.name }}</option>
              </select>
              <p v-if="!tablesLoading && pricingTables.length === 0" class="mt-1 text-xs text-amber-600 dark:text-amber-400">No pricing tables found. Create one first in the Pricing Table section.</p>
              <p class="mt-1.5 text-xs text-slate-400 dark:text-slate-500">The paywall button will open the selected table in an overlay. Visitors can choose their own plan.</p>
            </div>
          </div>

          <!-- Ghost actions mapping (shown when product is linked) -->
          <div v-if="ctaMode === 'product' && selectedProductId" class="rounded-lg border border-indigo-100 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-500/10 p-4 space-y-3">
            <div class="flex items-center justify-between">
              <p class="text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Ghost actions</p>
              <span v-if="existingMappingId !== null" class="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <svg class="h-2.5 w-2.5" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>
                Mapped
              </span>
              <span v-else class="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"><svg class="h-2.5 w-2.5" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>Not mapped</span>
            </div>
            <!-- Trigger event -->
            <div class="space-y-1.5">
              <p class="text-xs font-medium text-slate-600 dark:text-slate-300">Trigger event</p>
              <div class="grid grid-cols-2 gap-1.5">
                <button type="button"
                  class="flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors"
                  :class="mappingEventType === 'order.paid' ? 'border-indigo-300 bg-white dark:border-indigo-500/50 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-800 bg-white/60 hover:bg-white dark:bg-slate-800/40 dark:hover:bg-slate-800'"
                  @click="mappingEventType = 'order.paid'">
                  <div>
                    <p class="text-xs font-medium text-slate-800 dark:text-slate-100">One-time</p>
                    <p class="text-[10px] text-slate-500 dark:text-slate-400">Lifetime, PWYW</p>
                  </div>
                  <div class="h-3.5 w-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ml-2"
                    :class="mappingEventType === 'order.paid' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-700'">
                    <div v-if="mappingEventType === 'order.paid'" class="h-1.5 w-1.5 rounded-full bg-white" />
                  </div>
                </button>
                <button type="button"
                  class="flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors"
                  :class="mappingEventType === 'subscription.active' ? 'border-indigo-300 bg-white dark:border-indigo-500/50 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-slate-800 bg-white/60 hover:bg-white dark:bg-slate-800/40 dark:hover:bg-slate-800'"
                  @click="mappingEventType = 'subscription.active'">
                  <div>
                    <p class="text-xs font-medium text-slate-800 dark:text-slate-100">Subscription</p>
                    <p class="text-[10px] text-slate-500 dark:text-slate-400">Monthly, annual</p>
                  </div>
                  <div class="h-3.5 w-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ml-2"
                    :class="mappingEventType === 'subscription.active' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-700'">
                    <div v-if="mappingEventType === 'subscription.active'" class="h-1.5 w-1.5 rounded-full bg-white" />
                  </div>
                </button>
              </div>
            </div>
            <!-- Newsletter -->
            <div class="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2.5">
              <div>
                <p class="text-xs font-medium text-slate-800 dark:text-slate-100">Subscribe to newsletter</p>
                <p class="text-[10px] text-slate-500 dark:text-slate-400">Opt member into Ghost newsletter</p>
              </div>
              <div class="flex gap-3">
                <label class="flex items-center gap-1 cursor-pointer text-xs text-slate-700 dark:text-slate-200">
                  <input type="radio" :value="true" v-model="mappingGhostSubscribed" class="accent-indigo-600" /> Yes
                </label>
                <label class="flex items-center gap-1 cursor-pointer text-xs text-slate-700 dark:text-slate-200">
                  <input type="radio" :value="false" v-model="mappingGhostSubscribed" class="accent-indigo-600" /> No
                </label>
              </div>
            </div>
            <!-- Welcome email -->
            <div class="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:border-slate-800 dark:bg-slate-900 px-3 py-2.5">
              <p class="text-xs font-medium text-slate-800 dark:text-slate-100 mb-1.5">Welcome email</p>
              <select v-model="mappingEmailType" class="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none">
                <option value="signin">Magic Link (recommended)</option>
                <option value="signup">Account confirmation</option>
                <option value="subscribe">Newsletter opt-in</option>
                <option value="">No email</option>
              </select>
            </div>
            <p class="text-[10px] text-slate-400 dark:text-slate-500">Saved automatically when you save this paywall.</p>
          </div>

          <!-- Headline -->
          <div>
            <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Headline</label>
            <input v-model="headline" type="text" placeholder="Premium content"
              class="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" />
          </div>

          <!-- Body -->
          <div>
            <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Body text</label>
            <textarea v-model="body" rows="2" placeholder="Purchase access to continue reading."
              class="w-full resize-none rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" />
          </div>

          <!-- Button text -->
          <div>
            <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Button text</label>
            <input v-model="buttonText" type="text" placeholder="Get access"
              class="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" />
          </div>

          <!-- Button URL (hidden for pricing_table mode) -->
          <div v-if="ctaMode !== 'pricing_table'">
            <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Button URL
              <span v-if="ctaMode === 'product' && selectedProductId && !isManualProduct" class="ml-1 text-indigo-500">(auto-filled from product)</span>
              <span v-else-if="ctaMode === 'product' && isManualProduct" class="ml-1 text-slate-400 dark:text-slate-500">(paste your Ko-fi page URL)</span>
              <span v-else-if="ctaMode === 'custom'" class="ml-1 text-slate-400 dark:text-slate-500">(custom link)</span>
            </label>
            <input v-model="buttonUrl" type="url" :placeholder="isManualProduct ? 'https://ko-fi.com/yourname' : ctaMode === 'product' ? 'Select a product above' : 'https://example.com/checkout'"
              class="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" />
            <p v-if="!buttonUrl.trim() && (ctaMode === 'custom' || selectedProductId)" class="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
              Without a button URL the paywall shows no button, and readers have no way to buy.
            </p>
            <p v-if="polarSandbox" class="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
              Polar sandbox connected. Sandbox checkout links only open when logged into Polar. This is a Polar sandbox limitation, not a {{ PRODUCT }} issue. Production checkout links work publicly without login.
            </p>
          </div>

          <!-- Colors -->
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Button color</label>
              <div class="flex items-center gap-2">
                <input v-model="buttonColor" type="color" class="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-800 p-0.5" />
                <input v-model="buttonColor" type="text" placeholder="#4f46e5"
                  class="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm font-mono text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Text color</label>
              <div class="flex items-center gap-2">
                <input v-model="textColor" type="color" class="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-800 p-0.5" />
                <input v-model="textColor" type="text" placeholder="#ffffff"
                  class="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm font-mono text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none" />
              </div>
            </div>
          </div>

          <!-- Shape, Width, Alignment -->
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Corners</label>
              <select v-model="borderRadius" class="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none">
                <option value="none">Square</option>
                <option value="md">Rounded</option>
                <option value="full">Pill</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Width</label>
              <select v-model="formWidth" class="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none">
                <option value="auto">Auto</option>
                <option value="full">Full</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Align</label>
              <select v-model="formAlignment" class="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-indigo-400 focus:outline-none">
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </div>
          </div>

          <!-- Save error -->
          <UpgradeBanner v-if="saveError && saveErrorPlan" :message="saveError" :plan-key="saveErrorPlan" />
          <div v-else-if="saveError" class="rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50 dark:bg-rose-500/10 p-3 text-xs text-red-700 dark:text-rose-300">
            {{ saveError }}
          </div>

          <!-- Save -->
          <div class="flex items-center justify-end pt-1">
            <button type="button" :disabled="saving || !formName.trim()"
              class="flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              :class="saving ? 'bg-slate-400' : 'bg-indigo-600 hover:bg-indigo-700'"
              @click="saveConfig">
              <svg v-if="!saving" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M17 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V7l-4-4z" />
                <path stroke-linecap="round" stroke-linejoin="round" d="M17 3v4H7V3" />
              </svg>
              <svg v-else class="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              {{ isEditing ? 'Save changes' : 'Save' }}
            </button>
          </div>
        </section>

        <!-- Right column -->
        <div class="space-y-6">

          <!-- Preview -->
          <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-4">Preview</h2>
            <div class="relative overflow-hidden rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 dark:border-slate-800 dark:bg-slate-800/40">
              <div class="space-y-2.5 p-6 opacity-25 select-none">
                <div class="h-4 w-1/2 rounded-full bg-slate-500 mb-4" />
                <div class="h-2.5 w-full rounded-full bg-slate-400" />
                <div class="h-2.5 w-5/6 rounded-full bg-slate-400" />
                <div class="h-2.5 w-full rounded-full bg-slate-400" />
                <div class="h-2.5 w-3/4 rounded-full bg-slate-400" />
                <div class="h-2.5 w-full rounded-full bg-slate-400" />
                <div class="h-2.5 w-4/5 rounded-full bg-slate-400" />
              </div>
              <div class="absolute inset-0 flex items-end justify-center pb-4 bg-gradient-to-b from-transparent via-white/60 to-white/95">
                <div class="mx-4 w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-lg" :style="{ textAlign: formAlignment }">
                  <p class="text-base font-semibold text-slate-900 dark:text-slate-100">{{ headline || 'Premium content' }}</p>
                  <p class="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{{ body || 'Purchase access to continue reading.' }}</p>
                  <div
                    class="mt-5 inline-block px-5 py-2.5 text-sm font-semibold"
                    :style="{
                      backgroundColor: buttonColor,
                      color: textColor,
                      borderRadius: borderRadius === 'full' ? '9999px' : borderRadius === 'none' ? '0' : '8px',
                      width: formWidth === 'full' ? '100%' : 'auto',
                      textAlign: formAlignment,
                      boxSizing: 'border-box',
                      display: formWidth === 'full' ? 'block' : 'inline-block',
                    }">{{ buttonText || 'Get access' }}</div>
                </div>
              </div>
            </div>
          </section>

          <!-- Step 1 -- Header script status -->
          <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div class="flex items-center justify-between gap-4">
              <div class="flex items-center gap-3">
                <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
                  <svg class="h-4 w-4 text-slate-500 dark:text-slate-400" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" />
                  </svg>
                </div>
                <div>
                  <p class="text-sm font-medium text-slate-800 dark:text-slate-100">Header script</p>
                  <p class="text-xs text-slate-500 dark:text-slate-400">Required once in Ghost Site Header</p>
                </div>
              </div>
              <div class="flex items-center gap-3">
                <span
                  v-if="headerScriptInstalled"
                  class="flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-200 dark:ring-emerald-500/30"
                >
                  <svg class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                  Installed
                </span>
                <span
                  v-else
                  class="rounded-full bg-amber-50 dark:bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 ring-1 ring-amber-200 dark:ring-amber-500/30"
                >Not installed</span>
                <RouterLink
                  :to="`/t/${session.activeTenantSlug}/installation`"
                  class="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 hover:underline whitespace-nowrap"
                >
                  {{ headerScriptInstalled ? 'View setup' : 'Set up' }} &rarr;
                </RouterLink>
              </div>
            </div>
          </section>

          <!-- Step 2 -- shown after saving or while editing -->
          <section v-if="step2Config" class="rounded-xl border-2 border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 p-5 shadow-sm space-y-4">
            <div class="flex items-center gap-2.5">
              <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">2</span>
              <h2 class="text-sm font-semibold text-emerald-900">
                {{ justSavedConfig ? 'Saved! Paste into your Ghost article' : 'Article snippet' }}
              </h2>
            </div>
            <p class="text-xs text-emerald-700 dark:text-emerald-300">In Ghost, open the article, add an HTML card, and paste this snippet where you want the paywall to appear.</p>
            <div class="flex gap-2.5 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2.5">
              <svg class="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
              </svg>
              <p class="text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
                <span class="font-semibold">This is a client-side gate.</span>
                The article stays Public, so its full text remains in your RSS feed, on the social web and in the Content API; the overlay hides it in the browser only. A softer paywall than Ghost's native one, by design, and not the place for confidential content.
                <a href="https://docs.payglue.io/paywall/public-post" target="_blank" rel="noopener" class="font-medium underline underline-offset-2 hover:text-indigo-700 dark:hover:text-indigo-100">What it protects, and what it does not</a>.
                It is one of three ways to gate a post; the other two use Ghost's own gate and keep the text out of feeds.
                <a href="https://docs.payglue.io/paywall/overview#three-ways-to-gate-a-post" target="_blank" rel="noopener" class="font-medium underline underline-offset-2 hover:text-indigo-700 dark:hover:text-indigo-100">Compare the three</a>
              </p>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <p class="text-xs font-medium text-emerald-800 dark:text-emerald-300">HTML card snippet for {{ step2Config.name }}</p>
                <button type="button"
                  class="flex items-center gap-1 rounded border border-emerald-300 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                  @click="copyStep2">
                  <svg v-if="!copiedStep2" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  <svg v-else class="h-3 w-3 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                  {{ copiedStep2 ? 'Copied' : 'Copy' }}
                </button>
              </div>
              <pre class="overflow-x-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100"><code>{{ buildSnippet(step2Config) }}</code></pre>
            </div>
            <div class="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-white/60 dark:bg-slate-900/50 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              Content <span class="font-semibold">above</span> this snippet in your Ghost article is visible to everyone. Content <span class="font-semibold">below</span> is hidden behind the paywall overlay.
            </div>
            <div class="flex gap-2.5 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5">
              <svg class="mt-0.5 h-4 w-4 shrink-0 text-amber-500" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
              <p class="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                <span class="font-semibold">Set the Ghost article to Public.</span>
                If the article is set to "Members only" or "Paid members only" in Ghost, Ghost overrides the paywall and blocks the article entirely before our snippet can run. The PayGlue paywall handles access control, so Ghost must not restrict visibility on its own.
              </p>
            </div>
          </section>

        </div>
      </div>

    </div>
  </AppShell>
</template>
