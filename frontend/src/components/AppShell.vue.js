/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import PayGlueLogo from './PayGlueLogo.vue';
import CommandPalette from './CommandPalette.vue';
import GracePeriodBanner from './GracePeriodBanner.vue';
import ShellExtras from './ShellExtras.vue';
import { useSessionStore } from '../stores/session';
import { usePageResetStore } from '../stores/pageReset';
import { checkHeaderScript, getChangelogForBell, getDeliveryHealth, getGhostStripeStatus, getIntegrationConfig } from '../lib/api';
import { providerCounts } from '../lib/deliveryHealth';
import { changelogHref, linkTarget, roadmapHref } from '../lib/shellLinks';
import { accountCardOpener } from '../lib/accountCard';
import { useHeaderScriptStatus } from '../composables/useHeaderScriptStatus';
import { useTheme } from '../composables/useTheme';
import { supportEmail } from '../lib/publicUrls';
// Empty unless this installation configures one, in which case the header's
// support shortcut is hidden rather than pointed at somebody else (PG-239).
const contactEmail = supportEmail();
const { mode: themeMode, cycle: cycleTheme } = useTheme();
const themeLabel = computed(() => themeMode.value === 'light' ? 'Light' : themeMode.value === 'dark' ? 'Dark' : 'System');
// "What's new" in the notifications popup (PG-228).
//
// This was a hardcoded array here, written by hand alongside a second copy in
// the public changelog. The two drifted, the popup grew until somebody
// remembered to delete the oldest entry, and the unread dot only asked whether
// that array had anything in it at all, which is on permanently and therefore
// never meant anything. All three came from the same cause: announcements as
// code.
//
// They are rows now. The backend caps the list, so the popup cannot outgrow its
// column, and the dot compares against what this browser has already seen.
//
// It also stops our announcements travelling into the public mirror. This file
// is synced to PayGlue-OS, so the old array put "the blog moved to payglue.io"
// in front of people running their own copy.
const bellEntries = ref([]);
function bellHref(entry) {
    return entry.url || `/changelog/#${entry.anchor}`;
}
// Per browser, not per account. This is a preference about a dot, not a record
// about a person, and storing it server-side would mean a new personal data
// point and an endpoint to write it. The cost of getting it wrong is that a
// new browser shows the dot once more.
const SEEN_KEY = 'payglue:changelog-seen';
const lastSeen = ref(localStorage.getItem(SEEN_KEY) ?? '');
const hasNews = computed(() => bellEntries.value.some((item) => item.publishedAt > lastSeen.value));
function toggleNotifications() {
    notificationsOpen.value = !notificationsOpen.value;
    // Only on the way open. Closing it again is not reading it.
    if (notificationsOpen.value)
        markNewsSeen();
}
function markNewsSeen() {
    const newest = bellEntries.value[0]?.publishedAt;
    if (!newest || newest <= lastSeen.value)
        return;
    lastSeen.value = newest;
    try {
        localStorage.setItem(SEEN_KEY, newest);
    }
    catch {
        // Private browsing and a full quota both land here. The dot staying on is
        // a worse outcome than a thrown error, but only slightly, and neither is
        // worth interrupting somebody who came here to do something else.
    }
}
onMounted(async () => {
    try {
        bellEntries.value = await getChangelogForBell();
    }
    catch {
        // Deliberately silent. An announcement is not something a dashboard should
        // show an error about: the bell stays empty and says nothing, which is
        // exactly what it says on a self-hosted installation with no entries.
    }
});
const session = useSessionStore();
const route = useRoute();
const router = useRouter();
const pageReset = usePageResetStore();
// A nav item or breadcrumb for the page that is already open: the router
// would do nothing, so the view is told to return to its start instead.
function onNavClick(to) {
    if (isActive(to))
        pageReset.reset();
}
const mobileSidebarOpen = ref(false);
const justLinkedProvider = ref(null);
onMounted(() => {
    const flagged = sessionStorage.getItem('payglue:just-linked-provider');
    if (flagged) {
        justLinkedProvider.value = flagged;
        sessionStorage.removeItem('payglue:just-linked-provider');
    }
});
const justLinkedProviderLabel = computed(() => {
    if (justLinkedProvider.value === 'google')
        return 'Google';
    if (justLinkedProvider.value === 'github')
        return 'GitHub';
    return justLinkedProvider.value;
});
const orgDropdownOpen = ref(false);
const accountPopupOpen = ref(false);
// The name block of the account menu opens whatever the build registered there
// (lib/accountCard). Without a registration it stays a plain block.
function openAccountCard() {
    const opener = accountCardOpener.value;
    if (!opener)
        return;
    accountPopupOpen.value = false;
    mobileSidebarOpen.value = false;
    opener();
}
const notificationsOpen = ref(false);
// PG: the docs button became a help menu. One icon in a cramped rail cannot
// carry three destinations, and support was the one people could not find at
// all -- it lived on a tenant-scoped page nothing linked to from the shell.
const helpOpen = ref(false);
const paletteOpen = ref(false);
const PROVIDERS = [
    { key: 'polar', name: 'Polar', status: 'available' },
    { key: 'paypal', name: 'PayPal', status: 'available' },
    { key: 'paddle', name: 'Paddle', status: 'available' },
    { key: 'gumroad', name: 'Gumroad', status: 'available' },
    { key: 'kofi', name: 'Ko-fi', status: 'available' },
    { key: 'creem', name: 'Creem', status: 'available' },
    { key: 'patreon', name: 'Patreon', status: 'available' },
    { key: 'dodo', name: 'Dodo Payments', status: 'available' },
    { key: 'digistore24', name: 'Digistore24', status: 'available' },
    { key: 'stripe', name: 'Stripe', status: 'deployment' },
];
const pageTitles = {
    dashboard: { title: 'Dashboard', description: 'Did every paying reader get access?' },
    'connections-overview': { title: 'Connections', description: 'Connect Ghost and your payment providers.' },
    'connection-ghost': { title: 'Ghost CMS', description: 'Connect your Ghost instance and validate the Admin API.' },
    'connection-polar': { title: 'Polar', description: 'Connect Polar webhooks for automatic member sync.' },
    'connection-paypal': { title: 'PayPal', description: 'Connect PayPal webhooks for automatic member sync.' },
    'connection-gumroad': { title: 'Gumroad', description: 'Connect Gumroad webhooks for automatic member sync.' },
    'connection-paddle': { title: 'Paddle', description: 'Connect Paddle webhooks for automatic member sync.' },
    'connection-kofi': { title: 'Ko-fi', description: 'Connect Ko-fi webhooks for automatic member sync.' },
    'connection-creem': { title: 'Creem', description: 'Connect Creem webhooks for automatic member sync.' },
    'connection-dodo': { title: 'Dodo Payments', description: 'Connect Dodo Payments webhooks for automatic member sync.' },
    'connection-digistore24': { title: 'Digistore24', description: 'Connect Digistore24 for automatic member sync.' },
    'connection-patreon': { title: 'Patreon', description: 'Connect Patreon so active pledges grant Ghost access automatically.' },
    events: { title: 'Webhook Events', description: 'Every purchase PayGlue received, newest first.' },
    mappings: { title: 'Product Mapping', description: 'Overview of all configured product-to-Ghost action mappings.' },
    billing: { title: 'Billing', description: 'Your PayGlue plan and invoices.' },
    plans: { title: 'Plans & Pricing', description: 'Compare plans and upgrade or downgrade your subscription.' },
    team: { title: 'Team', description: 'Who can work on this publication.' },
    organization: { title: 'Publication', description: 'Manage your publication identifier and danger zone.' },
    support: { title: 'Support', description: 'Ask us anything about your setup.' },
    documents: { title: 'Documents', description: 'Our contracts and legal papers to download.' },
    affiliate: { title: 'Affiliate', description: 'Earn 40% on everyone you bring to PayGlue.' },
    preferences: { title: 'Preferences', description: 'Account and workspace preferences.' },
    installation: { title: 'Installation', description: 'Copy embed snippets and validate hosted pricing render.' },
    pricing: { title: 'Pricing Tables', description: 'Build and embed pricing tables for your Ghost site.' },
};
// Icon paths reused across rail entries (kept as raw path data so both the
// desktop rail and mobile drawer render the exact same glyph).
const ICONS = {
    dashboard: 'M2.25 12l8.954-8.955a1.126 1.126 0 011.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25',
    connections: 'M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25',
    analytics: 'M3 12h3l3-9 4 18 3-9h5',
    installation: 'M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5',
    settings: 'M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 010 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 010-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28z',
};
const { isInstalled: headerScriptInstalled, markInstalled, markNotInstalled } = useHeaderScriptStatus();
const stripeConnected = ref(null);
const loadStripeStatus = async () => {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    try {
        const config = await getIntegrationConfig(slug, token, 'cms').catch(() => null);
        if (!config?.enabled)
            return;
        const result = await getGhostStripeStatus(slug, token);
        stripeConnected.value = result.connected;
    }
    catch {
        // ignore -- badge stays null (no badge shown)
    }
};
// The installed/not-installed flag is cached in localStorage so it persists
// across page loads, but that cache is per-browser -- a fresh device or a
// freshly logged-in session with no cache falsely shows "not installed"
// until someone opens the Installation page and clicks the check button.
// Verify against the real backend on every login instead of trusting a
// possibly-empty local cache, same as the Stripe status above.
const loadHeaderScriptStatus = async () => {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    try {
        const result = await checkHeaderScript(slug, token);
        if (result.installed)
            markInstalled();
        else
            markNotInstalled();
    }
    catch {
        // ignore -- keep whatever the local cache last said
    }
};
// Per-provider status for the small dots in the Connections sub-nav: connected
// or not from the provider configs, and since PG-402 the delivery state from
// the small events/health summary, so a provider whose purchase needs you is
// marked here in the same words as on the dashboard. Still no event list.
const STATUS_PROVIDERS = ['polar', 'paypal', 'gumroad', 'paddle', 'kofi', 'creem', 'patreon', 'dodo', 'digistore24'];
const providerEnabled = ref({});
const loadProviderStatuses = async () => {
    const slug = session.activeTenantSlug;
    const token = session.idToken;
    if (!slug || !token)
        return;
    try {
        const keys = ['cms', ...STATUS_PROVIDERS];
        const results = await Promise.allSettled(keys.map((k) => getIntegrationConfig(slug, token, k)));
        const next = {};
        keys.forEach((k, i) => {
            const r = results[i];
            next[k] = r.status === 'fulfilled' && !!r.value?.enabled;
        });
        providerEnabled.value = next;
    }
    catch {
        // ignore -- dots just stay grey if statuses can't be loaded
    }
    try {
        deliveryHealthSummary.value = await getDeliveryHealth(slug, token);
    }
    catch {
        // ignore -- without the summary the dots only say connected or not
    }
};
const deliveryHealthSummary = ref(null);
const DOT_CLASS = {
    good: 'bg-emerald-500',
    muted: 'bg-slate-600',
    warn: 'bg-amber-400',
    bad: 'bg-rose-500',
};
const DOT_LABEL = {
    good: 'Connected',
    muted: 'Not connected',
    warn: 'Retrying',
    bad: 'Needs you',
};
const providerDot = (key) => {
    if (!providerEnabled.value[key])
        return 'muted';
    const counts = providerCounts(deliveryHealthSummary.value, key);
    if (counts.needs_you > 0)
        return 'bad';
    if (counts.retrying > 0)
        return 'warn';
    return 'good';
};
onMounted(loadStripeStatus);
onMounted(loadHeaderScriptStatus);
onMounted(loadProviderStatuses);
watch(() => session.activeTenantSlug, loadStripeStatus);
watch(() => session.activeTenantSlug, loadHeaderScriptStatus);
watch(() => session.activeTenantSlug, loadProviderStatuses);
const isActive = (to) => route.path === to;
// ---- Sections: the top-level rail entries -------------------------------
const sections = computed(() => {
    const slug = session.activeTenantSlug;
    if (!slug)
        return [];
    return [
        // In the order the work actually happens: connect a provider, build the
        // thing that sells, then look at what it did. Analytics used to sit above
        // Features, which reversed the path every new account walks.
        //
        // Both the desktop rail and the mobile drawer render this list, so the
        // order only exists once.
        { key: 'dashboard', label: 'Dashboard', icon: ICONS.dashboard, to: `/t/${slug}/dashboard` },
        { key: 'connections', label: 'Connections', icon: ICONS.connections, to: `/t/${slug}/connections` },
        { key: 'installation', label: 'Features', icon: ICONS.installation, to: `/t/${slug}/buttons` },
        { key: 'analytics', label: 'Analytics', icon: ICONS.analytics, to: `/t/${slug}/events` },
        { key: 'settings', label: 'Settings', icon: ICONS.settings, to: `/t/${slug}/team` },
    ];
});
// Sections whose sub-navigation now lives inline in the rail (expand/collapse)
// instead of the old tab row under the header.
const GROUPS_WITH_SUBNAV = new Set(['connections', 'analytics', 'installation', 'settings']);
const activeSectionKey = computed(() => {
    const p = route.path;
    if (p.includes('/connection'))
        return 'connections';
    if (p.includes('/events') || p.includes('/mappings'))
        return 'analytics';
    if (p.includes('/installation') || p.includes('/buttons') || p.includes('/paywall') || p.includes('/pricing'))
        return 'installation';
    if (p.includes('/team') || p.includes('/billing') || p.includes('/plans') || p.includes('/affiliate') || p.includes('/preferences') || p.includes('/organization') || p.includes('/support') || p.includes('/documents'))
        return 'settings';
    return 'dashboard';
});
const activeSectionLabel = computed(() => sections.value.find(s => s.key === activeSectionKey.value)?.label ?? 'Dashboard');
const connectionTabs = computed(() => {
    const slug = session.activeTenantSlug;
    if (!slug)
        return [];
    const tabs = [
        { label: 'Overview', to: `/t/${slug}/connections` },
        { label: 'Ghost CMS', to: `/t/${slug}/connection/ghost`, dot: providerEnabled.value['cms'] ? 'good' : 'muted' },
    ];
    for (const p of PROVIDERS) {
        if (p.status === 'available' || p.key === 'stripe') {
            let badge = null;
            if (p.key === 'stripe')
                badge = stripeConnected.value === true ? 'on' : stripeConnected.value === false ? 'off' : null;
            // Dot: connected, not connected, retrying or needs you (Stripe keeps its
            // own on/off badge).
            const dot = p.key === 'stripe' ? null : providerDot(p.key);
            tabs.push({ label: p.name, to: `/t/${slug}/connection/${p.key}`, badge, dot });
        }
        else {
            tabs.push({ label: p.name, to: '', disabled: true, badge: p.status === 'deployment' ? 'soon' : 'planned' });
        }
    }
    return tabs;
});
// The rail uses the words the pages use (PG-402). Neither state is a fault:
// PayGlue works without Stripe in Ghost, and the header script is optional
// until a paywall goes live. So no amber, just grey.
const BADGE_ON = { Stripe: 'In Ghost', 'Header Script': 'Installed' };
const BADGE_OFF = { Stripe: 'Not in Ghost', 'Header Script': 'Not installed' };
const installationTabs = computed(() => {
    const slug = session.activeTenantSlug;
    if (!slug)
        return [];
    return [
        { label: 'Buttons', to: `/t/${slug}/buttons` },
        { label: 'Paywall', to: `/t/${slug}/paywall` },
        { label: 'Pricing Table', to: `/t/${slug}/pricing` },
        { label: 'Header Script', to: `/t/${slug}/installation`, badge: headerScriptInstalled.value ? 'on' : 'off' },
    ];
});
const analyticsTabs = computed(() => {
    const slug = session.activeTenantSlug;
    if (!slug)
        return [];
    return [
        { label: 'Webhook Events', to: `/t/${slug}/events` },
        { label: 'Product Mapping', to: `/t/${slug}/mappings` },
    ];
});
const settingsTabs = computed(() => {
    const slug = session.activeTenantSlug;
    if (!slug)
        return [];
    return [
        { label: 'Team', to: `/t/${slug}/team` },
        // Billing, Plans and Affiliate belong to the hosted service, not to the
        // software. A self-hosted build has no such routes, so these three drop
        // out the same way Documents does below.
        ...(router.hasRoute('billing') ? [{ label: 'Billing', to: `/t/${slug}/billing` }] : []),
        ...(router.hasRoute('plans') ? [{ label: 'Plans', to: `/t/${slug}/plans` }] : []),
        ...(router.hasRoute('affiliate') ? [{ label: 'Affiliate', to: `/t/${slug}/affiliate` }] : []),
        { label: 'Preferences', to: `/t/${slug}/preferences` },
        { label: 'Publication', to: `/t/${slug}/organization` },
        { label: 'Support', to: `/t/${slug}/support` },
        // Documents is the DPA/legal-download tab -- PayGlue-company paperwork,
        // not product. The OSS router deliberately has no such route, so gating
        // on hasRoute makes the tab disappear there without a fork of this file.
        // Same graceful-degradation pattern PreferencesView uses for 'goodbye'.
        ...(router.hasRoute('documents') ? [{ label: 'Documents', to: `/t/${slug}/documents` }] : []),
    ];
});
const tabsForSection = (key) => {
    switch (key) {
        case 'connections': return connectionTabs.value;
        case 'installation': return installationTabs.value;
        case 'analytics': return analyticsTabs.value;
        case 'settings': return settingsTabs.value;
        default: return [];
    }
};
// The sub-item matching the current route, shown as the second breadcrumb
// segment (e.g. "Connections / Creem") -- null when the section has no
// sub-nav (Dashboard) or no sub-item is active yet.
const activeSubItem = computed(() => {
    const match = tabsForSection(activeSectionKey.value).find(t => !t.disabled && isActive(t.to));
    return match ?? null;
});
const activeSubLabel = computed(() => activeSubItem.value?.label ?? null);
function onSubCrumbClick() {
    if (!activeSubItem.value)
        return;
    onNavClick(activeSubItem.value.to);
    router.push(activeSubItem.value.to);
}
// ---- Rail groups: which sections are expanded ----------------------------
// Multiple groups can be open at once (matches the mobile drawer's previous
// behaviour and the Creem-style rail this was modeled on) -- opening the
// group for the current route doesn't force-close any other one the user
// already expanded.
const expandedGroups = ref({});
watch(activeSectionKey, (key) => { expandedGroups.value[key] = true; }, { immediate: true });
const toggleGroup = (key) => { expandedGroups.value[key] = !expandedGroups.value[key]; };
const goToSection = (key) => {
    expandedGroups.value[key] = true;
    const s = sections.value.find(sec => sec.key === key);
    if (s)
        router.push(s.to);
};
// ---- Command palette (⌘K / Ctrl+K) ---------------------------------------
const allNavItems = computed(() => {
    const items = [];
    for (const s of sections.value) {
        if (!GROUPS_WITH_SUBNAV.has(s.key)) {
            items.push({ label: s.label, sectionLabel: 'Overview', to: s.to });
            continue;
        }
        for (const t of tabsForSection(s.key)) {
            if (t.disabled)
                continue;
            items.push({ label: t.label, sectionLabel: s.label, to: t.to });
        }
    }
    return items;
});
const onGlobalKeydown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        mobileSidebarOpen.value = false;
        paletteOpen.value = true;
    }
};
onMounted(() => window.addEventListener('keydown', onGlobalKeydown));
onUnmounted(() => window.removeEventListener('keydown', onGlobalKeydown));
// Pages that bring their own heading and description already say it once.
// The phone header shows the sentence only where the page itself has none,
// instead of the same statement twice (PG-402).
const PAGES_WITHOUT_OWN_HEADING = new Set(['dashboard', 'documents', 'support']);
const showMobileDescription = computed(() => PAGES_WITHOUT_OWN_HEADING.has(String(route.name ?? '')));
const pageMeta = computed(() => {
    const key = String(route.name ?? '');
    return pageTitles[key] ?? { title: 'Control panel', description: 'Manage tenant configuration and operations.' };
});
const switchOrg = (tenantSlug) => {
    orgDropdownOpen.value = false;
    if (tenantSlug === session.activeTenantSlug)
        return;
    session.setActiveTenant(tenantSlug);
    mobileSidebarOpen.value = false;
    router.push(`/t/${tenantSlug}/dashboard`);
};
// Tenant slugs are stored lowercase (they double as URL segments), but a
// slug is not the same thing as a display name -- render it title-cased
// so "payglue" / "acme-media" read as "Payglue" / "Acme Media".
const displayTenant = (slug) => {
    if (!slug)
        return '';
    return slug
        .split(/[-_]/)
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
};
const signOut = async () => {
    mobileSidebarOpen.value = false;
    accountPopupOpen.value = false;
    session.clearSession();
    await router.push('/login');
};
const accountDisplayName = computed(() => {
    const meta = session.user?.user_metadata ?? {};
    const first = meta.first_name;
    if (first?.trim())
        return first.trim();
    const email = session.user?.email ?? '';
    return email.split('@')[0] || 'Account';
});
watch(() => route.fullPath, () => { mobileSidebarOpen.value = false; });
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
    session: {},
    orgDropdownOpen: {},
    GROUPS_WITH_SUBNAV: {},
    activeSectionKey: {},
    expandedGroups: {},
    DOT_CLASS: {},
    DOT_LABEL: {},
    BADGE_ON: {},
    BADGE_OFF: {},
    accountPopupOpen: {},
    accountCardOpener: {},
    accountDisplayName: {},
    paletteOpen: {},
    notificationsOpen: {},
    bellEntries: {},
    hasNews: {},
    helpOpen: {},
    statusHref: {},
    themeMode: {},
    mobileSidebarOpen: {},
    pageMeta: {},
    showMobileDescription: {},
    activeSubLabel: {},
    contactEmail: {},
    justLinkedProvider: {},
});
const __VLS_template = () => {
    const { session, orgDropdownOpen, GROUPS_WITH_SUBNAV, activeSectionKey, expandedGroups, DOT_CLASS, DOT_LABEL, BADGE_ON, BADGE_OFF, accountPopupOpen, accountCardOpener, accountDisplayName, paletteOpen, notificationsOpen, bellEntries, hasNews, helpOpen, statusHref, themeMode, mobileSidebarOpen, pageMeta, showMobileDescription, activeSubLabel, contactEmail, justLinkedProvider } = __VLS_dotValueBindings();
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "pg-shell min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100" },
    });
    /** @type {__VLS_StyleScopedClasses['pg-shell']} */ ;
    /** @type {__VLS_StyleScopedClasses['min-h-screen']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-950']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex min-h-screen" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['min-h-screen']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.aside, __VLS_intrinsics.aside)({
        ...{ class: "hidden w-64 shrink-0 flex-col border-r border-slate-800/60 bg-slate-900 py-5 md:sticky md:top-0 md:flex md:h-screen" },
    });
    /** @type {__VLS_StyleScopedClasses['hidden']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-64']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-r']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-800/60']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:sticky']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:top-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:h-screen']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mb-5 px-4" },
        title: "PayGlue",
    });
    /** @type {__VLS_StyleScopedClasses['mb-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
    const __VLS_0 = PayGlueLogo;
    // @ts-ignore
    const __VLS_1 = __VLS_asFunctionalComponent1(__VLS_0, new {}({
        // @ts-ignore
        size: "md",
        // @ts-ignore
        theme: "dark",
    }));
    const __VLS_2 = __VLS_1({
        size: "md",
        theme: "dark",
    }, ...__VLS_functionalComponentArgsRest(__VLS_1));
    if (session.value.memberships.length) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "relative px-3 pb-4" },
        });
        /** @type {__VLS_StyleScopedClasses['relative']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['pb-4']} */ ;
        if (orgDropdownOpen.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(session.value.memberships.length))
                            throw 0;
                        if (!(orgDropdownOpen.value))
                            throw 0;
                        return (orgDropdownOpen.value = false);
                        // @ts-ignore
                        [session, orgDropdownOpen, orgDropdownOpen,];
                    } },
                ...{ class: "fixed inset-0 z-10" },
            });
            /** @type {__VLS_StyleScopedClasses['fixed']} */ ;
            /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['z-10']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(session.value.memberships.length))
                        throw 0;
                    return (orgDropdownOpen.value = !orgDropdownOpen.value);
                    // @ts-ignore
                    [orgDropdownOpen, orgDropdownOpen,];
                } },
            ...{ class: "relative z-20 flex w-full items-center gap-2.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-left transition-colors hover:border-slate-600" },
        });
        /** @type {__VLS_StyleScopedClasses['relative']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-20']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:border-slate-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid h-6 w-6 shrink-0 place-items-center rounded bg-indigo-900 text-[10px] font-semibold text-indigo-300" },
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-6']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-300']} */ ;
        (session.value.activeTenantSlug?.[0]?.toUpperCase() ?? '?');
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "min-w-0 flex-1 truncate text-[13px] font-medium text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-[13px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-100']} */ ;
        (__VLS_unwrap(displayTenant, {})[0](session.value.activeTenantSlug));
        if (session.value.activeMembership?.status === 'paused') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "shrink-0 rounded-full bg-amber-900/50 px-1.5 py-0.5 text-[10px] font-medium text-amber-400" },
            });
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-amber-900/50']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-amber-400']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform" },
            ...{ class: (orgDropdownOpen.value ? 'rotate-180' : '') },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M19 9l-7 7-7-7",
        });
        if (orgDropdownOpen.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "absolute left-3 right-3 z-30 mt-1 overflow-hidden rounded-lg border border-slate-700 bg-slate-800 shadow-xl" },
            });
            /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
            /** @type {__VLS_StyleScopedClasses['left-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['right-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['z-30']} */ ;
            /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['overflow-hidden']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['shadow-xl']} */ ;
            const __VLS_5 = __VLS_tryAsConstant((session.value.memberships));
            for (const [m] of __VLS_vFor(__VLS_nonNull(__VLS_5))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ onClick: (...[$event]) => {
                            void $event;
                            if (!(session.value.memberships.length))
                                throw 0;
                            if (!(orgDropdownOpen.value))
                                throw 0;
                            return (__VLS_unwrap(switchOrg, {})[0](m.tenant_slug));
                            // @ts-ignore
                            [session, session, session, session, displayTenant, orgDropdownOpen, orgDropdownOpen, switchOrg,];
                        } },
                    key: (m.tenant_slug),
                    ...{ class: "flex cursor-pointer items-center gap-2 px-3 py-2 transition-colors hover:bg-slate-700" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "grid h-6 w-6 shrink-0 place-items-center rounded bg-indigo-900 text-[10px] font-semibold text-indigo-300" },
                });
                /** @type {__VLS_StyleScopedClasses['grid']} */ ;
                /** @type {__VLS_StyleScopedClasses['h-6']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-6']} */ ;
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-indigo-900']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-indigo-300']} */ ;
                (m.tenant_slug[0]?.toUpperCase());
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "flex-1 truncate text-xs text-slate-300" },
                });
                /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-300']} */ ;
                (__VLS_unwrap(displayTenant, {})[0](m.tenant_slug));
                if (m.status === 'paused') {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "shrink-0 rounded-full bg-amber-900/50 px-1.5 py-0.5 text-[10px] font-medium text-amber-400" },
                    });
                    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                    /** @type {__VLS_StyleScopedClasses['bg-amber-900/50']} */ ;
                    /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-amber-400']} */ ;
                }
                if (m.tenant_slug === session.value.activeTenantSlug) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                        ...{ class: "h-3.5 w-3.5 text-indigo-400" },
                        fill: "none",
                        stroke: "currentColor",
                        'stroke-width': "2.5",
                        viewBox: "0 0 24 24",
                    });
                    /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-indigo-400']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                        'stroke-linecap': "round",
                        'stroke-linejoin': "round",
                        d: "M4.5 12.75l6 6 9-13.5",
                    });
                }
                // @ts-ignore
                [displayTenant, session,];
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "border-t border-slate-700" },
            });
            /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
            let __VLS_6;
            /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
            RouterLink;
            // @ts-ignore
            const __VLS_7 = __VLS_asFunctionalComponent1(__VLS_6, new {}({
                // @ts-ignore
                ...{ 'onClick': {} },
                // @ts-ignore
                to: "/tenant/create",
                // @ts-ignore
                ...{ class: "flex items-center gap-2 px-3 py-2 text-xs text-slate-500 transition-colors hover:bg-slate-700 hover:text-slate-200" },
            }));
            const __VLS_8 = __VLS_7({
                ...{ 'onClick': {} },
                to: "/tenant/create",
                ...{ class: "flex items-center gap-2 px-3 py-2 text-xs text-slate-500 transition-colors hover:bg-slate-700 hover:text-slate-200" },
            }, ...__VLS_functionalComponentArgsRest(__VLS_7));
            let __VLS_11;
            const __VLS_12 = {
                /** @type {typeof __VLS_11.click} */
                onClick: (...[$event]) => {
                    void $event;
                    if (!(session.value.memberships.length))
                        throw 0;
                    if (!(orgDropdownOpen.value))
                        throw 0;
                    return (orgDropdownOpen.value = false);
                    // @ts-ignore
                    [orgDropdownOpen,];
                },
            };
            void __VLS_12;
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-slate-200']} */ ;
            var __VLS_9;
            var __VLS_10;
            const { default: __VLS_13 } = __VLS_nonNull(__VLS_9.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-3.5 w-3.5 shrink-0" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M12 4.5v15m7.5-7.5h-15",
            });
        }
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.nav, __VLS_intrinsics.nav)({
        ...{ class: "flex flex-1 flex-col gap-1 overflow-y-auto px-3" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['overflow-y-auto']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    const __VLS_14 = __VLS_tryAsConstant((__VLS_unwrap(sections, {})[0]));
    for (const [s] of __VLS_vFor(__VLS_nonNull(__VLS_14))) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.template)({
            key: (s.key),
        });
        if (!GROUPS_WITH_SUBNAV.value.has(s.key)) {
            let __VLS_15;
            /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
            RouterLink;
            // @ts-ignore
            const __VLS_16 = __VLS_asFunctionalComponent1(__VLS_15, new {}({
                // @ts-ignore
                to: (s.to),
                // @ts-ignore
                ...{ class: "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-colors" },
                // @ts-ignore
                ...{ class: (activeSectionKey.value === s.key ? 'bg-indigo-600 text-white' : 'text-slate-100 hover:bg-slate-800') },
            }));
            const __VLS_17 = __VLS_16({
                to: (s.to),
                ...{ class: "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-colors" },
                ...{ class: (activeSectionKey.value === s.key ? 'bg-indigo-600 text-white' : 'text-slate-100 hover:bg-slate-800') },
            }, ...__VLS_functionalComponentArgsRest(__VLS_16));
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[13.5px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            var __VLS_18;
            const { default: __VLS_20 } = __VLS_nonNull(__VLS_18.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-[18px] w-[18px] shrink-0" },
                ...{ class: (activeSectionKey.value === s.key ? 'opacity-100' : 'opacity-70') },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.75",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-[18px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-[18px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: (s.icon),
            });
            (s.label);
            // @ts-ignore
            [sections, GROUPS_WITH_SUBNAV, activeSectionKey, activeSectionKey,];
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex w-full items-center gap-1 rounded-lg text-[13.5px] font-medium transition-colors" },
                ...{ class: (activeSectionKey.value === s.key ? 'text-white' : 'text-slate-100 hover:bg-slate-800') },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[13.5px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!!(!GROUPS_WITH_SUBNAV.value.has(s.key)))
                            throw 0;
                        return (__VLS_unwrap(goToSection, {})[0](s.key));
                        // @ts-ignore
                        [activeSectionKey, goToSection,];
                    } },
                type: "button",
                ...{ class: "flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2.5 text-left" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-[18px] w-[18px] shrink-0" },
                ...{ class: (activeSectionKey.value === s.key ? 'opacity-100' : 'opacity-70') },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.75",
                viewBox: "0 0 24 24",
                'aria-hidden': "true",
            });
            /** @type {__VLS_StyleScopedClasses['h-[18px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-[18px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: (s.icon),
            });
            (s.label);
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!!(!GROUPS_WITH_SUBNAV.value.has(s.key)))
                            throw 0;
                        return (__VLS_unwrap(toggleGroup, {})[0](s.key));
                        // @ts-ignore
                        [activeSectionKey, toggleGroup,];
                    } },
                type: "button",
                ...{ class: "grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:text-slate-100" },
                'aria-expanded': (!!expandedGroups.value[s.key]),
                'aria-label': (`${expandedGroups.value[s.key] ? 'Hide' : 'Show'} ${s.label} pages`),
            });
            /** @type {__VLS_StyleScopedClasses['grid']} */ ;
            /** @type {__VLS_StyleScopedClasses['h-8']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-8']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-slate-100']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4 transition-transform" },
                ...{ class: (expandedGroups.value[s.key] ? 'rotate-90' : '') },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2",
                viewBox: "0 0 24 24",
                'aria-hidden': "true",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "m9 6 6 6-6 6",
            });
            if (expandedGroups.value[s.key]) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "ml-[25px] mt-1 flex flex-col gap-0.5 border-l border-slate-800 py-0.5 pl-3.5" },
                });
                /** @type {__VLS_StyleScopedClasses['ml-[25px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-0.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-l']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-800']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['pl-3.5']} */ ;
                const __VLS_21 = __VLS_tryAsConstant((__VLS_unwrap(tabsForSection, {})[0](s.key)));
                for (const [tab] of __VLS_vFor(__VLS_nonNull(__VLS_21))) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.template)({
                        key: (tab.label),
                    });
                    if (!tab.disabled) {
                        let __VLS_22;
                        /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
                        RouterLink;
                        // @ts-ignore
                        const __VLS_23 = __VLS_asFunctionalComponent1(__VLS_22, new {}({
                            // @ts-ignore
                            ...{ 'onClick': {} },
                            // @ts-ignore
                            to: (tab.to),
                            // @ts-ignore
                            ...{ class: "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors" },
                            // @ts-ignore
                            ...{ class: (__VLS_unwrap(isActive, {})[0](tab.to) ? 'bg-slate-800 font-medium text-white' : 'text-slate-400 hover:text-slate-100') },
                        }));
                        const __VLS_24 = __VLS_23({
                            ...{ 'onClick': {} },
                            to: (tab.to),
                            ...{ class: "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors" },
                            ...{ class: (__VLS_unwrap(isActive, {})[0](tab.to) ? 'bg-slate-800 font-medium text-white' : 'text-slate-400 hover:text-slate-100') },
                        }, ...__VLS_functionalComponentArgsRest(__VLS_23));
                        let __VLS_27;
                        const __VLS_28 = {
                            /** @type {typeof __VLS_27.click} */
                            onClick: (...[$event]) => {
                                void $event;
                                if (!!(!GROUPS_WITH_SUBNAV.value.has(s.key)))
                                    throw 0;
                                if (!(expandedGroups.value[s.key]))
                                    throw 0;
                                if (!(!tab.disabled))
                                    throw 0;
                                return (onNavClick(tab.to));
                                // @ts-ignore
                                [expandedGroups, expandedGroups, expandedGroups, expandedGroups, tabsForSection, isActive,];
                            },
                        };
                        void __VLS_28;
                        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                        /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
                        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['text-[13px]']} */ ;
                        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                        var __VLS_25;
                        var __VLS_26;
                        const { default: __VLS_29 } = __VLS_nonNull(__VLS_25.slots);
                        if (tab.dot) {
                            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                ...{ class: "h-1.5 w-1.5 shrink-0 rounded-full" },
                                ...{ class: (DOT_CLASS.value[tab.dot]) },
                                title: (DOT_LABEL.value[tab.dot]),
                                'aria-hidden': "true",
                            });
                            /** @type {__VLS_StyleScopedClasses['h-1.5']} */ ;
                            /** @type {__VLS_StyleScopedClasses['w-1.5']} */ ;
                            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                        }
                        if (tab.dot) {
                            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                ...{ class: "sr-only" },
                            });
                            /** @type {__VLS_StyleScopedClasses['sr-only']} */ ;
                            (DOT_LABEL.value[tab.dot]);
                        }
                        (tab.label);
                        if (tab.badge === 'on') {
                            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                ...{ class: "ml-auto rounded-full bg-emerald-900/50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400" },
                            });
                            /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
                            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                            /** @type {__VLS_StyleScopedClasses['bg-emerald-900/50']} */ ;
                            /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                            /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                            /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                            /** @type {__VLS_StyleScopedClasses['text-emerald-400']} */ ;
                            (BADGE_ON.value[tab.label] ?? 'Active');
                        }
                        else if (tab.badge === 'off') {
                            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                ...{ class: "ml-auto rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400" },
                            });
                            /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
                            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                            /** @type {__VLS_StyleScopedClasses['bg-slate-800']} */ ;
                            /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                            /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                            /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                            (BADGE_OFF.value[tab.label] ?? 'Off');
                        }
                        // @ts-ignore
                        [DOT_CLASS, DOT_LABEL, DOT_LABEL, BADGE_ON, BADGE_OFF,];
                    }
                    else {
                        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                            ...{ class: "flex items-center gap-2 px-2.5 py-1.5 text-[13px]" },
                        });
                        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                        /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['text-[13px]']} */ ;
                        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                            ...{ class: "text-slate-600" },
                        });
                        /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                        (tab.label);
                        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                            ...{ class: "ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-medium" },
                            ...{ class: (tab.badge === 'soon' ? 'bg-sky-900/40 text-sky-400' : 'bg-slate-800 text-slate-500') },
                        });
                        /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
                        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                        /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                        (tab.badge === 'soon' ? 'Soon' : 'Planned');
                    }
                }
            }
        }
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mt-2 flex items-center gap-1.5 border-t border-slate-800 px-3 pt-3.5" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['pt-3.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "relative" },
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    if (accountPopupOpen.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(accountPopupOpen.value))
                        throw 0;
                    return (accountPopupOpen.value = false);
                    // @ts-ignore
                    [accountPopupOpen, accountPopupOpen,];
                } },
            ...{ class: "fixed inset-0 z-10" },
        });
        /** @type {__VLS_StyleScopedClasses['fixed']} */ ;
        /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-10']} */ ;
    }
    let __VLS_30;
    /** @ts-ignore @type { | typeof __VLS_components.Transition | typeof __VLS_components.Transition} */
    Transition;
    // @ts-ignore
    const __VLS_31 = __VLS_asFunctionalComponent1(__VLS_30, new {}({
        // @ts-ignore
        enterActiveClass: "transition duration-150 ease-out",
        // @ts-ignore
        enterFromClass: "translate-y-2 opacity-0",
        // @ts-ignore
        enterToClass: "translate-y-0 opacity-100",
        // @ts-ignore
        leaveActiveClass: "transition duration-100 ease-in",
        // @ts-ignore
        leaveFromClass: "translate-y-0 opacity-100",
        // @ts-ignore
        leaveToClass: "translate-y-2 opacity-0",
    }));
    const __VLS_32 = __VLS_31({
        enterActiveClass: "transition duration-150 ease-out",
        enterFromClass: "translate-y-2 opacity-0",
        enterToClass: "translate-y-0 opacity-100",
        leaveActiveClass: "transition duration-100 ease-in",
        leaveFromClass: "translate-y-0 opacity-100",
        leaveToClass: "translate-y-2 opacity-0",
    }, ...__VLS_functionalComponentArgsRest(__VLS_31));
    var __VLS_33;
    const { default: __VLS_35 } = __VLS_nonNull(__VLS_33.slots);
    if (accountPopupOpen.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "absolute bottom-full left-0 z-20 mb-2 w-60 overflow-hidden rounded-xl border border-slate-700 bg-slate-800 shadow-2xl" },
        });
        /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
        /** @type {__VLS_StyleScopedClasses['bottom-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['left-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-20']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-60']} */ ;
        /** @type {__VLS_StyleScopedClasses['overflow-hidden']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-2xl']} */ ;
        const __VLS_36 = (accountCardOpener.value ? 'button' : 'div');
        // @ts-ignore
        const __VLS_37 = __VLS_asFunctionalComponent1(__VLS_36, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            type: (accountCardOpener.value ? 'button' : undefined),
            // @ts-ignore
            ...{ class: "group block w-full border-b border-slate-700 px-4 py-3 text-left" },
            // @ts-ignore
            ...{ class: (accountCardOpener.value ? 'transition-colors hover:bg-slate-700/50 focus-visible:outline-2 focus-visible:outline-indigo-400' : '') },
        }));
        const __VLS_38 = __VLS_37({
            ...{ 'onClick': {} },
            type: (accountCardOpener.value ? 'button' : undefined),
            ...{ class: "group block w-full border-b border-slate-700 px-4 py-3 text-left" },
            ...{ class: (accountCardOpener.value ? 'transition-colors hover:bg-slate-700/50 focus-visible:outline-2 focus-visible:outline-indigo-400' : '') },
        }, ...__VLS_functionalComponentArgsRest(__VLS_37));
        let __VLS_41;
        const __VLS_42 = {
            /** @type {typeof __VLS_41.click} */
            onClick: (openAccountCard),
        };
        void __VLS_42;
        /** @type {__VLS_StyleScopedClasses['group']} */ ;
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-b']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
        var __VLS_39;
        var __VLS_40;
        const { default: __VLS_43 } = __VLS_nonNull(__VLS_39.slots);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-3" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-600/30 text-sm font-semibold text-indigo-400" },
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-600/30']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-400']} */ ;
        (accountDisplayName.value.charAt(0).toUpperCase());
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "min-w-0" },
        });
        /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "truncate text-sm font-medium text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
        (accountDisplayName.value);
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "truncate text-xs text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        (session.value.user?.email);
        if (accountCardOpener.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "ml-auto h-4 w-4 shrink-0 text-slate-600 transition-all group-hover:-rotate-6 group-hover:text-indigo-300" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.8",
                viewBox: "0 0 24 24",
                'aria-hidden': "true",
            });
            /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-all']} */ ;
            /** @type {__VLS_StyleScopedClasses['group-hover:-rotate-6']} */ ;
            /** @type {__VLS_StyleScopedClasses['group-hover:text-indigo-300']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.rect)({
                x: "3",
                y: "5",
                width: "18",
                height: "14",
                rx: "2.5",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
                cx: "9",
                cy: "12",
                r: "2.2",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                d: "M14 10h4M14 14h3",
            });
        }
        // @ts-ignore
        [accountPopupOpen, accountCardOpener, accountCardOpener, accountCardOpener, accountCardOpener, accountDisplayName, accountDisplayName, session,];
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "p-1" },
        });
        /** @type {__VLS_StyleScopedClasses['p-1']} */ ;
        if (session.value.activeTenantSlug) {
            let __VLS_44;
            /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
            RouterLink;
            // @ts-ignore
            const __VLS_45 = __VLS_asFunctionalComponent1(__VLS_44, new {}({
                // @ts-ignore
                ...{ 'onClick': {} },
                // @ts-ignore
                to: (`/t/${session.value.activeTenantSlug}/organization`),
                // @ts-ignore
                ...{ class: "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-slate-700 hover:text-white" },
            }));
            const __VLS_46 = __VLS_45({
                ...{ 'onClick': {} },
                to: (`/t/${session.value.activeTenantSlug}/organization`),
                ...{ class: "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-slate-700 hover:text-white" },
            }, ...__VLS_functionalComponentArgsRest(__VLS_45));
            let __VLS_49;
            const __VLS_50 = {
                /** @type {typeof __VLS_49.click} */
                onClick: (...[$event]) => {
                    void $event;
                    if (!(accountPopupOpen.value))
                        throw 0;
                    if (!(session.value.activeTenantSlug))
                        throw 0;
                    return (accountPopupOpen.value = false);
                    // @ts-ignore
                    [session, session, accountPopupOpen,];
                },
            };
            void __VLS_50;
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-white']} */ ;
            var __VLS_47;
            var __VLS_48;
            const { default: __VLS_51 } = __VLS_nonNull(__VLS_47.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4 shrink-0 text-slate-500" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.75",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21",
            });
        }
        let __VLS_52;
        /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
        RouterLink;
        // @ts-ignore
        const __VLS_53 = __VLS_asFunctionalComponent1(__VLS_52, new {}({
            // @ts-ignore
            ...{ 'onClick': {} },
            // @ts-ignore
            to: "/tenant/create",
            // @ts-ignore
            ...{ class: "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-slate-700 hover:text-white" },
        }));
        const __VLS_54 = __VLS_53({
            ...{ 'onClick': {} },
            to: "/tenant/create",
            ...{ class: "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-slate-700 hover:text-white" },
        }, ...__VLS_functionalComponentArgsRest(__VLS_53));
        let __VLS_57;
        const __VLS_58 = {
            /** @type {typeof __VLS_57.click} */
            onClick: (...[$event]) => {
                void $event;
                if (!(accountPopupOpen.value))
                    throw 0;
                return (accountPopupOpen.value = false);
                // @ts-ignore
                [accountPopupOpen,];
            },
        };
        void __VLS_58;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-white']} */ ;
        var __VLS_55;
        var __VLS_56;
        const { default: __VLS_59 } = __VLS_nonNull(__VLS_55.slots);
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-4 w-4 shrink-0 text-slate-500" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "1.75",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M12 4.5v15m7.5-7.5h-15",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
            ...{ class: "my-1 border-t border-slate-700" },
        });
        /** @type {__VLS_StyleScopedClasses['my-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (__VLS_unwrap(signOut, {})[0]) },
            ...{ class: "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-rose-400 transition-colors hover:bg-slate-700 hover:text-rose-300" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-rose-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-rose-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-4 w-4 shrink-0" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "1.75",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9",
        });
    }
    // @ts-ignore
    [signOut,];
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (accountPopupOpen.value = !accountPopupOpen.value);
                // @ts-ignore
                [accountPopupOpen, accountPopupOpen,];
            } },
        ...{ class: "grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-600/20 text-xs font-semibold text-indigo-300 transition-colors hover:bg-indigo-600/30" },
        title: (accountDisplayName.value),
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-indigo-600/20']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-indigo-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:bg-indigo-600/30']} */ ;
    (accountDisplayName.value.charAt(0).toUpperCase());
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (paletteOpen.value = true);
                // @ts-ignore
                [accountDisplayName, accountDisplayName, paletteOpen,];
            } },
        type: "button",
        ...{ class: "ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-700 text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-100" },
        title: "Search (⌘K)",
    });
    /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:border-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:text-slate-100']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
        ...{ class: "h-4 w-4" },
        fill: "none",
        stroke: "currentColor",
        'stroke-width': "1.75",
        viewBox: "0 0 24 24",
    });
    /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
        cx: "11",
        cy: "11",
        r: "7",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
        'stroke-linecap': "round",
        d: "M21 21l-4.3-4.3",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "relative" },
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    if (notificationsOpen.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(notificationsOpen.value))
                        throw 0;
                    return (notificationsOpen.value = false);
                    // @ts-ignore
                    [notificationsOpen, notificationsOpen,];
                } },
            ...{ class: "fixed inset-0 z-10" },
        });
        /** @type {__VLS_StyleScopedClasses['fixed']} */ ;
        /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-10']} */ ;
    }
    if (notificationsOpen.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "absolute bottom-full left-0 z-20 mb-2 w-64 overflow-hidden rounded-xl border border-slate-700 bg-slate-800 shadow-2xl" },
        });
        /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
        /** @type {__VLS_StyleScopedClasses['bottom-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['left-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-20']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-64']} */ ;
        /** @type {__VLS_StyleScopedClasses['overflow-hidden']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-2xl']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "border-b border-slate-700 px-4 py-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['border-b']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs font-semibold text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
        const __VLS_60 = __VLS_tryAsConstant((bellEntries.value));
        for (const [n, i] of __VLS_vFor(__VLS_nonNull(__VLS_60))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(notificationsOpen.value))
                            throw 0;
                        return (notificationsOpen.value = false);
                        // @ts-ignore
                        [notificationsOpen, notificationsOpen, bellEntries,];
                    } },
                key: (i),
                href: (bellHref(n)),
                target: (n.url ? '_blank' : undefined),
                ...{ class: "block px-4 py-3 transition-colors hover:bg-slate-700/50" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700/50']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs font-semibold text-slate-100" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-100']} */ ;
            (n.title);
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-0.5 text-xs leading-relaxed text-slate-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            (n.body);
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "mt-1 inline-block text-xs font-semibold text-indigo-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
            /** @type {__VLS_StyleScopedClasses['inline-block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-indigo-400']} */ ;
        }
        if (!bellEntries.value.length) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "px-4 py-3 text-xs text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-4 border-t border-slate-700 px-4 py-2.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(notificationsOpen.value))
                        throw 0;
                    return (notificationsOpen.value = false);
                    // @ts-ignore
                    [bellEntries, notificationsOpen,];
                } },
            href: (__VLS_unwrap(changelogHref, {})[0]),
            target: (__VLS_unwrap(linkTarget, {})[0]),
            ...{ class: "text-xs font-semibold text-indigo-400 hover:text-indigo-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-indigo-300']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(notificationsOpen.value))
                        throw 0;
                    return (notificationsOpen.value = false);
                    // @ts-ignore
                    [changelogHref, linkTarget, notificationsOpen,];
                } },
            href: (__VLS_unwrap(roadmapHref, {})[0]),
            target: (__VLS_unwrap(linkTarget, {})[0]),
            ...{ class: "text-xs font-semibold text-indigo-400 hover:text-indigo-300" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-indigo-300']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (toggleNotifications) },
        type: "button",
        ...{ class: "relative grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-700 text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-100" },
        title: "Notifications",
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:border-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:text-slate-100']} */ ;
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
        d: "M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0",
    });
    if (hasNews.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-indigo-400 ring-2 ring-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
        /** @type {__VLS_StyleScopedClasses['right-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['top-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['ring-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['ring-slate-900']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "relative" },
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    if (helpOpen.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(helpOpen.value))
                        throw 0;
                    return (helpOpen.value = false);
                    // @ts-ignore
                    [roadmapHref, linkTarget, hasNews, helpOpen, helpOpen,];
                } },
            ...{ class: "fixed inset-0 z-10" },
        });
        /** @type {__VLS_StyleScopedClasses['fixed']} */ ;
        /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-10']} */ ;
    }
    if (helpOpen.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "absolute bottom-full left-0 z-20 mb-2 w-56 overflow-hidden rounded-xl border border-slate-700 bg-slate-800 shadow-2xl" },
        });
        /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
        /** @type {__VLS_StyleScopedClasses['bottom-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['left-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-20']} */ ;
        /** @type {__VLS_StyleScopedClasses['mb-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-56']} */ ;
        /** @type {__VLS_StyleScopedClasses['overflow-hidden']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-2xl']} */ ;
        if (session.value.activeTenantSlug) {
            let __VLS_61;
            /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
            RouterLink;
            // @ts-ignore
            const __VLS_62 = __VLS_asFunctionalComponent1(__VLS_61, new {}({
                // @ts-ignore
                ...{ 'onClick': {} },
                // @ts-ignore
                to: (`/t/${session.value.activeTenantSlug}/support`),
                // @ts-ignore
                ...{ class: "flex items-center gap-3 px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700" },
            }));
            const __VLS_63 = __VLS_62({
                ...{ 'onClick': {} },
                to: (`/t/${session.value.activeTenantSlug}/support`),
                ...{ class: "flex items-center gap-3 px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700" },
            }, ...__VLS_functionalComponentArgsRest(__VLS_62));
            let __VLS_66;
            const __VLS_67 = {
                /** @type {typeof __VLS_66.click} */
                onClick: (...[$event]) => {
                    void $event;
                    if (!(helpOpen.value))
                        throw 0;
                    if (!(session.value.activeTenantSlug))
                        throw 0;
                    return (helpOpen.value = false);
                    // @ts-ignore
                    [helpOpen, helpOpen, session, session,];
                },
            };
            void __VLS_67;
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
            var __VLS_64;
            var __VLS_65;
            const { default: __VLS_68 } = __VLS_nonNull(__VLS_64.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4 shrink-0 text-slate-400" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.75",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
            });
        }
        if (statusHref.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(helpOpen.value))
                            throw 0;
                        if (!(statusHref.value))
                            throw 0;
                        return (helpOpen.value = false);
                        // @ts-ignore
                        [statusHref, helpOpen,];
                    } },
                href: (statusHref.value),
                target: "_blank",
                rel: "noopener",
                ...{ class: "flex items-center gap-3 px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4 shrink-0 text-slate-400" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.75",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M3 12h4l3 8 4-16 3 8h4",
            });
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(helpOpen.value))
                        throw 0;
                    return (helpOpen.value = false);
                    // @ts-ignore
                    [statusHref, helpOpen,];
                } },
            href: "https://docs.payglue.io",
            target: "_blank",
            rel: "noopener",
            ...{ class: "flex items-center gap-3 px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-4 w-4 shrink-0 text-slate-400" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "1.75",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25",
        });
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (helpOpen.value = !helpOpen.value);
                // @ts-ignore
                [helpOpen, helpOpen,];
            } },
        type: "button",
        ...{ class: "grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-700 text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-100" },
        title: "Help",
        'aria-label': "Help",
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:border-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:text-slate-100']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
        ...{ class: "h-4 w-4" },
        fill: "none",
        stroke: "currentColor",
        'stroke-width': "1.75",
        viewBox: "0 0 24 24",
    });
    /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
        cx: "12",
        cy: "12",
        r: "9",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
        'stroke-linecap': "round",
        'stroke-linejoin': "round",
        d: "M9.5 9.5a2.5 2.5 0 114 2c-.8.6-1.5 1.1-1.5 2",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
        cx: "12",
        cy: "17",
        r: "0.5",
        fill: "currentColor",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (__VLS_unwrap(cycleTheme, {})[0]) },
        type: "button",
        ...{ class: "group grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-700 text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-100" },
        title: (`Theme: ${__VLS_unwrap(themeLabel, {})[0]} (click to change)`),
        'aria-label': (`Theme: ${__VLS_unwrap(themeLabel, {})[0]}`),
    });
    /** @type {__VLS_StyleScopedClasses['group']} */ ;
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:border-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:text-slate-100']} */ ;
    let __VLS_69;
    /** @ts-ignore @type { | typeof __VLS_components.Transition | typeof __VLS_components.Transition} */
    Transition;
    // @ts-ignore
    const __VLS_70 = __VLS_asFunctionalComponent1(__VLS_69, new {}({
        // @ts-ignore
        enterActiveClass: "transition duration-300 ease-out",
        // @ts-ignore
        enterFromClass: "-rotate-90 scale-0 opacity-0",
        // @ts-ignore
        leaveActiveClass: "transition duration-200 ease-in absolute",
        // @ts-ignore
        leaveToClass: "rotate-90 scale-0 opacity-0",
        // @ts-ignore
        mode: "out-in",
    }));
    const __VLS_71 = __VLS_70({
        enterActiveClass: "transition duration-300 ease-out",
        enterFromClass: "-rotate-90 scale-0 opacity-0",
        leaveActiveClass: "transition duration-200 ease-in absolute",
        leaveToClass: "rotate-90 scale-0 opacity-0",
        mode: "out-in",
    }, ...__VLS_functionalComponentArgsRest(__VLS_70));
    var __VLS_72;
    const { default: __VLS_74 } = __VLS_nonNull(__VLS_72.slots);
    if (themeMode.value === 'light') {
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            key: "light",
            ...{ class: "h-4 w-4" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "1.75",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
            cx: "12",
            cy: "12",
            r: "4",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            d: "M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4",
        });
    }
    else if (themeMode.value === 'dark') {
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            key: "dark",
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
            d: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z",
        });
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            key: "system",
            ...{ class: "h-4 w-4" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "1.75",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.rect)({
            x: "3",
            y: "4",
            width: "18",
            height: "12",
            rx: "2",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            d: "M8 20h8m-4-4v4",
        });
    }
    // @ts-ignore
    [cycleTheme, themeLabel, themeLabel, themeMode, themeMode,];
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "relative flex min-h-screen min-w-0 flex-1 flex-col" },
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['min-h-screen']} */ ;
    /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.header, __VLS_intrinsics.header)({
        ...{ class: "sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90" },
    });
    /** @type {__VLS_StyleScopedClasses['sticky']} */ ;
    /** @type {__VLS_StyleScopedClasses['top-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['z-20']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-b']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white/90']} */ ;
    /** @type {__VLS_StyleScopedClasses['backdrop-blur']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:bg-slate-900/90']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center justify-between gap-4 px-4 py-3 md:hidden" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:hidden']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-3" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (mobileSidebarOpen.value = true);
                // @ts-ignore
                [mobileSidebarOpen,];
            } },
        type: "button",
        ...{ class: "grid h-9 w-9 place-items-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800" },
        'aria-label': "Open menu",
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:bg-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800']} */ ;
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
        d: "M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "text-sm font-semibold text-slate-900 dark:text-slate-100" },
    });
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    (pageMeta.value.title);
    if (showMobileDescription.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-xs text-slate-500 dark:text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        (pageMeta.value.description);
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (paletteOpen.value = true);
                // @ts-ignore
                [pageMeta, pageMeta, showMobileDescription, paletteOpen,];
            } },
        type: "button",
        ...{ class: "grid h-9 w-9 place-items-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800" },
        title: "Search",
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
    /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
    /** @type {__VLS_StyleScopedClasses['border']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:bg-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:border-slate-700']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-300']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
        ...{ class: "h-4 w-4" },
        fill: "none",
        stroke: "currentColor",
        'stroke-width': "2",
        viewBox: "0 0 24 24",
    });
    /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
        cx: "11",
        cy: "11",
        r: "7",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
        'stroke-linecap': "round",
        d: "M21 21l-4.3-4.3",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "hidden items-center justify-between gap-4 px-5 py-2.5 md:flex" },
    });
    /** @type {__VLS_StyleScopedClasses['hidden']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-5']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:flex']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex min-w-0 items-center gap-1.5 text-sm" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (...[$event]) => {
                void $event;
                return (__VLS_unwrap(goToSection, {})[0](activeSectionKey.value));
                // @ts-ignore
                [goToSection, activeSectionKey,];
            } },
        type: "button",
        ...{ class: "truncate rounded-md px-1.5 py-1 font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800" },
    });
    /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-800']} */ ;
    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:bg-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:text-slate-100']} */ ;
    /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800']} */ ;
    (__VLS_unwrap(activeSectionLabel, {})[0]);
    if (activeSubLabel.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-slate-300 dark:text-slate-600" },
        });
        /** @type {__VLS_StyleScopedClasses['text-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-600']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (onSubCrumbClick) },
            type: "button",
            ...{ class: "truncate rounded-md px-1.5 py-1 font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100" },
        });
        /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:text-slate-100']} */ ;
        (activeSubLabel.value);
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "flex items-center gap-1" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-1']} */ ;
    if (contactEmail.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
            href: (`mailto:${contactEmail.value}`),
            title: "Support",
            ...{ class: "grid h-8 w-8 place-items-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-8']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-8']} */ ;
        /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-100']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:bg-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['dark:hover:text-slate-200']} */ ;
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
            d: "M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z",
        });
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.main, __VLS_intrinsics.main)({
        ...{ class: "min-w-0 flex-1 overflow-x-clip p-4 sm:p-6" },
    });
    /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['overflow-x-clip']} */ ;
    /** @type {__VLS_StyleScopedClasses['p-4']} */ ;
    /** @type {__VLS_StyleScopedClasses['sm:p-6']} */ ;
    const __VLS_75 = GracePeriodBanner;
    // @ts-ignore
    const __VLS_76 = __VLS_asFunctionalComponent1(__VLS_75, new {}({}));
    const __VLS_77 = __VLS_76({}, ...__VLS_functionalComponentArgsRest(__VLS_76));
    if (justLinkedProvider.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mb-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" },
        });
        /** @type {__VLS_StyleScopedClasses['mb-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-start']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-emerald-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-emerald-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-800']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
        (__VLS_unwrap(justLinkedProviderLabel, {})[0]);
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(justLinkedProvider.value))
                        throw 0;
                    return (justLinkedProvider.value = null);
                    // @ts-ignore
                    [activeSectionLabel, activeSubLabel, activeSubLabel, contactEmail, contactEmail, justLinkedProvider, justLinkedProvider, justLinkedProviderLabel,];
                } },
            type: "button",
            ...{ class: "shrink-0 text-emerald-600 hover:text-emerald-900" },
        });
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-emerald-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-emerald-900']} */ ;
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
    var __VLS_80 = {};
    if (mobileSidebarOpen.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "fixed inset-0 z-40 md:hidden" },
        });
        /** @type {__VLS_StyleScopedClasses['fixed']} */ ;
        /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['z-40']} */ ;
        /** @type {__VLS_StyleScopedClasses['md:hidden']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(mobileSidebarOpen.value))
                        throw 0;
                    return (mobileSidebarOpen.value = false);
                    // @ts-ignore
                    [mobileSidebarOpen, mobileSidebarOpen,];
                } },
            ...{ class: "absolute inset-0 bg-slate-900/60" },
        });
        /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
        /** @type {__VLS_StyleScopedClasses['inset-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-900/60']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.aside, __VLS_intrinsics.aside)({
            ...{ class: "absolute left-0 top-0 flex h-full w-72 flex-col bg-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
        /** @type {__VLS_StyleScopedClasses['left-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['top-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-72']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-900']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center justify-between px-4 py-5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-5']} */ ;
        const __VLS_82 = PayGlueLogo;
        // @ts-ignore
        const __VLS_83 = __VLS_asFunctionalComponent1(__VLS_82, new {}({
            // @ts-ignore
            size: "md",
            // @ts-ignore
            theme: "dark",
        }));
        const __VLS_84 = __VLS_83({
            size: "md",
            theme: "dark",
        }, ...__VLS_functionalComponentArgsRest(__VLS_83));
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(mobileSidebarOpen.value))
                        throw 0;
                    return (mobileSidebarOpen.value = false);
                    // @ts-ignore
                    [mobileSidebarOpen,];
                } },
            ...{ class: "rounded-md p-1.5 text-slate-400 hover:text-white" },
        });
        /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
        /** @type {__VLS_StyleScopedClasses['p-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-white']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-5 w-5" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "2",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-5']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M6 18L18 6M6 6l12 12",
        });
        if (session.value.memberships.length) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "px-3 pb-3" },
            });
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['pb-3']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(mobileSidebarOpen.value))
                            throw 0;
                        if (!(session.value.memberships.length))
                            throw 0;
                        return (orgDropdownOpen.value = !orgDropdownOpen.value);
                        // @ts-ignore
                        [session, orgDropdownOpen, orgDropdownOpen,];
                    } },
                ...{ class: "w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-left transition-colors hover:border-slate-600" },
            });
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:border-slate-600']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flex items-center gap-2.5" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "grid h-7 w-7 shrink-0 place-items-center rounded-md bg-indigo-900 text-xs font-semibold text-indigo-300" },
            });
            /** @type {__VLS_StyleScopedClasses['grid']} */ ;
            /** @type {__VLS_StyleScopedClasses['h-7']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-7']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-indigo-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-indigo-300']} */ ;
            (session.value.activeTenantSlug?.[0]?.toUpperCase() ?? '?');
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "min-w-0 flex-1" },
            });
            /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "truncate text-[13px] font-medium text-slate-100" },
            });
            /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-[13px]']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-100']} */ ;
            (__VLS_unwrap(displayTenant, {})[0](session.value.activeTenantSlug));
            if (session.value.activeMembership?.status === 'paused') {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "shrink-0 rounded-full bg-amber-900/50 px-1.5 py-0.5 text-[10px] font-medium text-amber-400" },
                });
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-amber-900/50']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-amber-400']} */ ;
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform" },
                ...{ class: (orgDropdownOpen.value ? 'rotate-180' : '') },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "2",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M19 9l-7 7-7-7",
            });
            if (orgDropdownOpen.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    ...{ class: "mt-1 overflow-hidden rounded-lg border border-slate-700 bg-slate-800" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['overflow-hidden']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
                /** @type {__VLS_StyleScopedClasses['border']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['bg-slate-800']} */ ;
                const __VLS_87 = __VLS_tryAsConstant((session.value.memberships));
                for (const [m] of __VLS_vFor(__VLS_nonNull(__VLS_87))) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                        ...{ onClick: (...[$event]) => {
                                void $event;
                                if (!(mobileSidebarOpen.value))
                                    throw 0;
                                if (!(session.value.memberships.length))
                                    throw 0;
                                if (!(orgDropdownOpen.value))
                                    throw 0;
                                return (__VLS_unwrap(switchOrg, {})[0](m.tenant_slug));
                                // @ts-ignore
                                [session, session, session, session, displayTenant, orgDropdownOpen, orgDropdownOpen, switchOrg,];
                            } },
                        key: (m.tenant_slug),
                        ...{ class: "flex cursor-pointer items-center gap-2 px-3 py-2 transition-colors hover:bg-slate-700" },
                    });
                    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                    /** @type {__VLS_StyleScopedClasses['cursor-pointer']} */ ;
                    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                    /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                    /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
                    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                    /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                        ...{ class: "grid h-6 w-6 shrink-0 place-items-center rounded bg-indigo-900 text-[10px] font-semibold text-indigo-300" },
                    });
                    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
                    /** @type {__VLS_StyleScopedClasses['h-6']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-6']} */ ;
                    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                    /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
                    /** @type {__VLS_StyleScopedClasses['bg-indigo-900']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-indigo-300']} */ ;
                    (m.tenant_slug[0]?.toUpperCase());
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "flex-1 truncate text-xs text-slate-300" },
                    });
                    /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
                    /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-slate-300']} */ ;
                    (__VLS_unwrap(displayTenant, {})[0](m.tenant_slug));
                    if (m.status === 'paused') {
                        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                            ...{ class: "shrink-0 rounded-full bg-amber-900/50 px-1.5 py-0.5 text-[10px] font-medium text-amber-400" },
                        });
                        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                        /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                        /** @type {__VLS_StyleScopedClasses['bg-amber-900/50']} */ ;
                        /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                        /** @type {__VLS_StyleScopedClasses['text-amber-400']} */ ;
                    }
                    if (m.tenant_slug === session.value.activeTenantSlug) {
                        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                            ...{ class: "h-3.5 w-3.5 text-indigo-400" },
                            fill: "none",
                            stroke: "currentColor",
                            'stroke-width': "2.5",
                            viewBox: "0 0 24 24",
                        });
                        /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['text-indigo-400']} */ ;
                        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                            'stroke-linecap': "round",
                            'stroke-linejoin': "round",
                            d: "M4.5 12.75l6 6 9-13.5",
                        });
                    }
                    // @ts-ignore
                    [displayTenant, session,];
                }
                let __VLS_88;
                /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
                RouterLink;
                // @ts-ignore
                const __VLS_89 = __VLS_asFunctionalComponent1(__VLS_88, new {}({
                    // @ts-ignore
                    ...{ 'onClick': {} },
                    // @ts-ignore
                    to: "/tenant/create",
                    // @ts-ignore
                    ...{ class: "flex items-center gap-2 border-t border-slate-700 px-3 py-2 text-xs text-slate-500 transition-colors hover:bg-slate-700 hover:text-slate-200" },
                }));
                const __VLS_90 = __VLS_89({
                    ...{ 'onClick': {} },
                    to: "/tenant/create",
                    ...{ class: "flex items-center gap-2 border-t border-slate-700 px-3 py-2 text-xs text-slate-500 transition-colors hover:bg-slate-700 hover:text-slate-200" },
                }, ...__VLS_functionalComponentArgsRest(__VLS_89));
                let __VLS_93;
                const __VLS_94 = {
                    /** @type {typeof __VLS_93.click} */
                    onClick: (...[$event]) => {
                        void $event;
                        if (!(mobileSidebarOpen.value))
                            throw 0;
                        if (!(session.value.memberships.length))
                            throw 0;
                        if (!(orgDropdownOpen.value))
                            throw 0;
                        orgDropdownOpen.value = false;
                        mobileSidebarOpen.value = false;
                        // @ts-ignore
                        [orgDropdownOpen, mobileSidebarOpen,];
                    },
                };
                void __VLS_94;
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
                /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
                /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                /** @type {__VLS_StyleScopedClasses['hover:bg-slate-700']} */ ;
                /** @type {__VLS_StyleScopedClasses['hover:text-slate-200']} */ ;
                var __VLS_91;
                var __VLS_92;
                const { default: __VLS_95 } = __VLS_nonNull(__VLS_91.slots);
                __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                    ...{ class: "h-3.5 w-3.5 shrink-0" },
                    fill: "none",
                    stroke: "currentColor",
                    'stroke-width': "2",
                    viewBox: "0 0 24 24",
                });
                /** @type {__VLS_StyleScopedClasses['h-3.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-3.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                    'stroke-linecap': "round",
                    'stroke-linejoin': "round",
                    d: "M12 4.5v15m7.5-7.5h-15",
                });
            }
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.nav, __VLS_intrinsics.nav)({
            ...{ class: "flex-1 space-y-1 overflow-y-auto px-3 py-2" },
        });
        /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['overflow-y-auto']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
        if (session.value.activeTenantSlug) {
            const __VLS_96 = __VLS_tryAsConstant((__VLS_unwrap(sections, {})[0]));
            for (const [s] of __VLS_vFor(__VLS_nonNull(__VLS_96))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.template)({
                    key: (s.key),
                });
                if (!GROUPS_WITH_SUBNAV.value.has(s.key)) {
                    let __VLS_97;
                    /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
                    RouterLink;
                    // @ts-ignore
                    const __VLS_98 = __VLS_asFunctionalComponent1(__VLS_97, new {}({
                        // @ts-ignore
                        ...{ 'onClick': {} },
                        // @ts-ignore
                        to: (s.to),
                        // @ts-ignore
                        ...{ class: "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors" },
                        // @ts-ignore
                        ...{ class: (activeSectionKey.value === s.key ? 'bg-indigo-600 text-white' : 'text-slate-100 hover:bg-slate-800') },
                    }));
                    const __VLS_99 = __VLS_98({
                        ...{ 'onClick': {} },
                        to: (s.to),
                        ...{ class: "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors" },
                        ...{ class: (activeSectionKey.value === s.key ? 'bg-indigo-600 text-white' : 'text-slate-100 hover:bg-slate-800') },
                    }, ...__VLS_functionalComponentArgsRest(__VLS_98));
                    let __VLS_102;
                    const __VLS_103 = {
                        /** @type {typeof __VLS_102.click} */
                        onClick: (...[$event]) => {
                            void $event;
                            if (!(mobileSidebarOpen.value))
                                throw 0;
                            if (!(session.value.activeTenantSlug))
                                throw 0;
                            if (!(!GROUPS_WITH_SUBNAV.value.has(s.key)))
                                throw 0;
                            return (mobileSidebarOpen.value = false);
                            // @ts-ignore
                            [session, sections, GROUPS_WITH_SUBNAV, activeSectionKey, mobileSidebarOpen,];
                        },
                    };
                    void __VLS_103;
                    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
                    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                    /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                    var __VLS_100;
                    var __VLS_101;
                    const { default: __VLS_104 } = __VLS_nonNull(__VLS_100.slots);
                    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                        ...{ class: "h-4 w-4 shrink-0" },
                        fill: "none",
                        stroke: "currentColor",
                        'stroke-width': "1.75",
                        viewBox: "0 0 24 24",
                    });
                    /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
                    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                        'stroke-linecap': "round",
                        'stroke-linejoin': "round",
                        d: (s.icon),
                    });
                    (s.label);
                }
                else {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
                    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                        ...{ onClick: (...[$event]) => {
                                void $event;
                                if (!(mobileSidebarOpen.value))
                                    throw 0;
                                if (!(session.value.activeTenantSlug))
                                    throw 0;
                                if (!!(!GROUPS_WITH_SUBNAV.value.has(s.key)))
                                    throw 0;
                                return (__VLS_unwrap(toggleGroup, {})[0](s.key));
                                // @ts-ignore
                                [toggleGroup,];
                            } },
                        type: "button",
                        ...{ class: "flex w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors" },
                        ...{ class: (activeSectionKey.value === s.key ? 'text-white' : 'text-slate-100 hover:bg-slate-800') },
                        'aria-expanded': (!!expandedGroups.value[s.key]),
                    });
                    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
                    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                    /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
                    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
                    /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
                    /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
                    /** @type {__VLS_StyleScopedClasses['py-2.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                    /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                        ...{ class: "flex items-center gap-3" },
                    });
                    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                    /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                        ...{ class: "h-4 w-4 shrink-0" },
                        fill: "none",
                        stroke: "currentColor",
                        'stroke-width': "1.75",
                        viewBox: "0 0 24 24",
                        'aria-hidden': "true",
                    });
                    /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
                    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                        'stroke-linecap': "round",
                        'stroke-linejoin': "round",
                        d: (s.icon),
                    });
                    (s.label);
                    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                        ...{ class: "h-4 w-4 shrink-0 text-slate-400 transition-transform" },
                        ...{ class: (expandedGroups.value[s.key] ? 'rotate-90' : '') },
                        fill: "none",
                        stroke: "currentColor",
                        'stroke-width': "2",
                        viewBox: "0 0 24 24",
                        'aria-hidden': "true",
                    });
                    /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
                    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                    /** @type {__VLS_StyleScopedClasses['transition-transform']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                        'stroke-linecap': "round",
                        'stroke-linejoin': "round",
                        d: "m9 6 6 6-6 6",
                    });
                    if (expandedGroups.value[s.key]) {
                        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                            ...{ class: "ml-[23px] mt-0.5 flex flex-col gap-0.5 border-l border-slate-800 py-0.5 pl-3.5" },
                        });
                        /** @type {__VLS_StyleScopedClasses['ml-[23px]']} */ ;
                        /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                        /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
                        /** @type {__VLS_StyleScopedClasses['gap-0.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['border-l']} */ ;
                        /** @type {__VLS_StyleScopedClasses['border-slate-800']} */ ;
                        /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                        /** @type {__VLS_StyleScopedClasses['pl-3.5']} */ ;
                        const __VLS_105 = __VLS_tryAsConstant((__VLS_unwrap(tabsForSection, {})[0](s.key)));
                        for (const [tab] of __VLS_vFor(__VLS_nonNull(__VLS_105))) {
                            __VLS_asFunctionalElement1(__VLS_intrinsics.template)({
                                key: (tab.label),
                            });
                            if (!tab.disabled) {
                                let __VLS_106;
                                /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
                                RouterLink;
                                // @ts-ignore
                                const __VLS_107 = __VLS_asFunctionalComponent1(__VLS_106, new {}({
                                    // @ts-ignore
                                    ...{ 'onClick': {} },
                                    // @ts-ignore
                                    to: (tab.to),
                                    // @ts-ignore
                                    ...{ class: "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors" },
                                    // @ts-ignore
                                    ...{ class: (__VLS_unwrap(isActive, {})[0](tab.to) ? 'bg-slate-800 font-medium text-white' : 'text-slate-400 hover:text-slate-100') },
                                }));
                                const __VLS_108 = __VLS_107({
                                    ...{ 'onClick': {} },
                                    to: (tab.to),
                                    ...{ class: "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors" },
                                    ...{ class: (__VLS_unwrap(isActive, {})[0](tab.to) ? 'bg-slate-800 font-medium text-white' : 'text-slate-400 hover:text-slate-100') },
                                }, ...__VLS_functionalComponentArgsRest(__VLS_107));
                                let __VLS_111;
                                const __VLS_112 = {
                                    /** @type {typeof __VLS_111.click} */
                                    onClick: (...[$event]) => {
                                        void $event;
                                        if (!(mobileSidebarOpen.value))
                                            throw 0;
                                        if (!(session.value.activeTenantSlug))
                                            throw 0;
                                        if (!!(!GROUPS_WITH_SUBNAV.value.has(s.key)))
                                            throw 0;
                                        if (!(expandedGroups.value[s.key]))
                                            throw 0;
                                        if (!(!tab.disabled))
                                            throw 0;
                                        return (mobileSidebarOpen.value = false);
                                        // @ts-ignore
                                        [activeSectionKey, expandedGroups, expandedGroups, expandedGroups, tabsForSection, isActive, mobileSidebarOpen,];
                                    },
                                };
                                void __VLS_112;
                                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                                /** @type {__VLS_StyleScopedClasses['rounded-md']} */ ;
                                /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
                                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                                /** @type {__VLS_StyleScopedClasses['transition-colors']} */ ;
                                var __VLS_109;
                                var __VLS_110;
                                const { default: __VLS_113 } = __VLS_nonNull(__VLS_109.slots);
                                if (tab.dot) {
                                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                        ...{ class: "h-1.5 w-1.5 shrink-0 rounded-full" },
                                        ...{ class: (DOT_CLASS.value[tab.dot]) },
                                        title: (DOT_LABEL.value[tab.dot]),
                                        'aria-hidden': "true",
                                    });
                                    /** @type {__VLS_StyleScopedClasses['h-1.5']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['w-1.5']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                                }
                                if (tab.dot) {
                                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                        ...{ class: "sr-only" },
                                    });
                                    /** @type {__VLS_StyleScopedClasses['sr-only']} */ ;
                                    (DOT_LABEL.value[tab.dot]);
                                }
                                (tab.label);
                                if (tab.badge === 'on') {
                                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                        ...{ class: "ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-emerald-900/50 text-emerald-400" },
                                    });
                                    /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['bg-emerald-900/50']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['text-emerald-400']} */ ;
                                    (BADGE_ON.value[tab.label] ?? 'Active');
                                }
                                else if (tab.badge === 'off') {
                                    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                        ...{ class: "ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-400" },
                                    });
                                    /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['bg-slate-800']} */ ;
                                    /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                                    (BADGE_OFF.value[tab.label] ?? 'Off');
                                }
                                // @ts-ignore
                                [DOT_CLASS, DOT_LABEL, DOT_LABEL, BADGE_ON, BADGE_OFF,];
                            }
                            else {
                                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                                    ...{ class: "flex items-center gap-2 px-2.5 py-1.5" },
                                });
                                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                                /** @type {__VLS_StyleScopedClasses['px-2.5']} */ ;
                                /** @type {__VLS_StyleScopedClasses['py-1.5']} */ ;
                                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                    ...{ class: "text-sm text-slate-600" },
                                });
                                /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
                                /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                                (tab.label);
                                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                                    ...{ class: "ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-medium" },
                                    ...{ class: (tab.badge === 'soon' ? 'bg-sky-900/40 text-sky-400' : 'bg-slate-800 text-slate-500') },
                                });
                                /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
                                /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
                                /** @type {__VLS_StyleScopedClasses['px-1.5']} */ ;
                                /** @type {__VLS_StyleScopedClasses['py-0.5']} */ ;
                                /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
                                /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                                (tab.badge === 'soon' ? 'Soon' : 'Planned');
                            }
                        }
                    }
                }
            }
        }
        if (accountPopupOpen.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "border-t border-slate-800 px-4 py-3" },
            });
            /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            const __VLS_114 = (accountCardOpener.value ? 'button' : 'div');
            // @ts-ignore
            const __VLS_115 = __VLS_asFunctionalComponent1(__VLS_114, new {}({
                // @ts-ignore
                ...{ 'onClick': {} },
                // @ts-ignore
                type: (accountCardOpener.value ? 'button' : undefined),
                // @ts-ignore
                ...{ class: "block w-full text-left" },
            }));
            const __VLS_116 = __VLS_115({
                ...{ 'onClick': {} },
                type: (accountCardOpener.value ? 'button' : undefined),
                ...{ class: "block w-full text-left" },
            }, ...__VLS_functionalComponentArgsRest(__VLS_115));
            let __VLS_119;
            const __VLS_120 = {
                /** @type {typeof __VLS_119.click} */
                onClick: (openAccountCard),
            };
            void __VLS_120;
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-left']} */ ;
            var __VLS_117;
            var __VLS_118;
            const { default: __VLS_121 } = __VLS_nonNull(__VLS_117.slots);
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "flex items-center gap-2" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "min-w-0" },
            });
            /** @type {__VLS_StyleScopedClasses['min-w-0']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "block truncate text-xs font-medium text-slate-200" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
            (accountDisplayName.value);
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "block truncate text-xs text-slate-500" },
            });
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['truncate']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            (session.value.user?.email);
            if (accountCardOpener.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                    ...{ class: "ml-auto h-4 w-4 shrink-0 text-slate-600" },
                    fill: "none",
                    stroke: "currentColor",
                    'stroke-width': "1.8",
                    viewBox: "0 0 24 24",
                    'aria-hidden': "true",
                });
                /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
                /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-600']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.rect)({
                    x: "3",
                    y: "5",
                    width: "18",
                    height: "14",
                    rx: "2.5",
                });
                __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
                    cx: "9",
                    cy: "12",
                    r: "2.2",
                });
                __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                    d: "M14 10h4M14 14h3",
                });
            }
            // @ts-ignore
            [accountPopupOpen, accountCardOpener, accountCardOpener, accountCardOpener, accountDisplayName, session,];
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (__VLS_unwrap(signOut, {})[0]) },
                ...{ class: "mt-2 text-xs text-rose-400 hover:text-rose-300" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['hover:text-rose-300']} */ ;
        }
        if (helpOpen.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "border-t border-slate-800 px-4 py-2" },
            });
            /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            if (session.value.activeTenantSlug) {
                let __VLS_122;
                /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
                RouterLink;
                // @ts-ignore
                const __VLS_123 = __VLS_asFunctionalComponent1(__VLS_122, new {}({
                    // @ts-ignore
                    ...{ 'onClick': {} },
                    // @ts-ignore
                    to: (`/t/${session.value.activeTenantSlug}/support`),
                    // @ts-ignore
                    ...{ class: "flex items-center gap-3 py-2 text-xs font-medium text-slate-200" },
                }));
                const __VLS_124 = __VLS_123({
                    ...{ 'onClick': {} },
                    to: (`/t/${session.value.activeTenantSlug}/support`),
                    ...{ class: "flex items-center gap-3 py-2 text-xs font-medium text-slate-200" },
                }, ...__VLS_functionalComponentArgsRest(__VLS_123));
                let __VLS_127;
                const __VLS_128 = {
                    /** @type {typeof __VLS_127.click} */
                    onClick: (...[$event]) => {
                        void $event;
                        if (!(mobileSidebarOpen.value))
                            throw 0;
                        if (!(helpOpen.value))
                            throw 0;
                        if (!(session.value.activeTenantSlug))
                            throw 0;
                        helpOpen.value = false;
                        mobileSidebarOpen.value = false;
                        // @ts-ignore
                        [signOut, helpOpen, helpOpen, session, session, mobileSidebarOpen,];
                    },
                };
                void __VLS_128;
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
                var __VLS_125;
                var __VLS_126;
                const { default: __VLS_129 } = __VLS_nonNull(__VLS_125.slots);
                __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                    ...{ class: "h-4 w-4 shrink-0 text-slate-400" },
                    fill: "none",
                    stroke: "currentColor",
                    'stroke-width': "1.75",
                    viewBox: "0 0 24 24",
                });
                /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                    'stroke-linecap': "round",
                    'stroke-linejoin': "round",
                    d: "M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
                });
            }
            if (statusHref.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
                    ...{ onClick: (...[$event]) => {
                            void $event;
                            if (!(mobileSidebarOpen.value))
                                throw 0;
                            if (!(helpOpen.value))
                                throw 0;
                            if (!(statusHref.value))
                                throw 0;
                            return (helpOpen.value = false);
                            // @ts-ignore
                            [statusHref, helpOpen,];
                        } },
                    href: (statusHref.value),
                    target: "_blank",
                    rel: "noopener",
                    ...{ class: "flex items-center gap-3 py-2 text-xs font-medium text-slate-200" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
                /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                    ...{ class: "h-4 w-4 shrink-0 text-slate-400" },
                    fill: "none",
                    stroke: "currentColor",
                    'stroke-width': "1.75",
                    viewBox: "0 0 24 24",
                });
                /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                    'stroke-linecap': "round",
                    'stroke-linejoin': "round",
                    d: "M3 12h4l3 8 4-16 3 8h4",
                });
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(mobileSidebarOpen.value))
                            throw 0;
                        if (!(helpOpen.value))
                            throw 0;
                        return (helpOpen.value = false);
                        // @ts-ignore
                        [statusHref, helpOpen,];
                    } },
                href: "https://docs.payglue.io",
                target: "_blank",
                rel: "noopener",
                ...{ class: "flex items-center gap-3 py-2 text-xs font-medium text-slate-200" },
            });
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4 shrink-0 text-slate-400" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.75",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                'stroke-linejoin': "round",
                d: "M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25",
            });
        }
        if (notificationsOpen.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "border-t border-slate-800 px-4 py-3" },
            });
            /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-800']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs font-semibold text-slate-200" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-200']} */ ;
            const __VLS_130 = __VLS_tryAsConstant((bellEntries.value));
            for (const [n, i] of __VLS_vFor(__VLS_nonNull(__VLS_130))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
                    ...{ onClick: (...[$event]) => {
                            void $event;
                            if (!(mobileSidebarOpen.value))
                                throw 0;
                            if (!(notificationsOpen.value))
                                throw 0;
                            notificationsOpen.value = false;
                            mobileSidebarOpen.value = false;
                            // @ts-ignore
                            [notificationsOpen, notificationsOpen, bellEntries, mobileSidebarOpen,];
                        } },
                    key: (i),
                    href: (bellHref(n)),
                    target: (n.url ? '_blank' : undefined),
                    ...{ class: "mt-2 block" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
                /** @type {__VLS_StyleScopedClasses['block']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "text-xs font-semibold text-slate-100" },
                });
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-100']} */ ;
                (n.title);
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "mt-0.5 text-xs leading-relaxed text-slate-400" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-0.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['leading-relaxed']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
                (n.body);
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "mt-1 inline-block text-xs font-semibold text-indigo-400" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['inline-block']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-indigo-400']} */ ;
            }
            if (!bellEntries.value.length) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "mt-1 text-xs text-slate-500" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-1']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "mt-2.5 flex items-center gap-4" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-2.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['flex']} */ ;
            /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['gap-4']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(mobileSidebarOpen.value))
                            throw 0;
                        if (!(notificationsOpen.value))
                            throw 0;
                        notificationsOpen.value = false;
                        mobileSidebarOpen.value = false;
                        // @ts-ignore
                        [bellEntries, notificationsOpen, mobileSidebarOpen,];
                    } },
                href: (__VLS_unwrap(changelogHref, {})[0]),
                target: (__VLS_unwrap(linkTarget, {})[0]),
                ...{ class: "text-xs font-semibold text-indigo-400" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-indigo-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
                ...{ onClick: (...[$event]) => {
                        void $event;
                        if (!(mobileSidebarOpen.value))
                            throw 0;
                        if (!(notificationsOpen.value))
                            throw 0;
                        notificationsOpen.value = false;
                        mobileSidebarOpen.value = false;
                        // @ts-ignore
                        [changelogHref, linkTarget, notificationsOpen, mobileSidebarOpen,];
                    } },
                href: (__VLS_unwrap(roadmapHref, {})[0]),
                target: (__VLS_unwrap(linkTarget, {})[0]),
                ...{ class: "text-xs font-semibold text-indigo-400" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-indigo-400']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-1.5 border-t border-slate-800 px-3 py-3.5" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-t']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-800']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3.5']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(mobileSidebarOpen.value))
                        throw 0;
                    return (accountPopupOpen.value = !accountPopupOpen.value);
                    // @ts-ignore
                    [roadmapHref, linkTarget, accountPopupOpen, accountPopupOpen,];
                } },
            type: "button",
            ...{ class: "grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-600/20 text-xs font-semibold text-indigo-300" },
            title: (accountDisplayName.value),
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-600/20']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-300']} */ ;
        (accountDisplayName.value.charAt(0).toUpperCase());
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(mobileSidebarOpen.value))
                        throw 0;
                    return (paletteOpen.value = true);
                    // @ts-ignore
                    [accountDisplayName, accountDisplayName, paletteOpen,];
                } },
            type: "button",
            ...{ class: "ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-700 text-slate-400" },
            title: "Search",
        });
        /** @type {__VLS_StyleScopedClasses['ml-auto']} */ ;
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-4 w-4" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "1.75",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
            cx: "11",
            cy: "11",
            r: "7",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            d: "M21 21l-4.3-4.3",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (toggleNotifications) },
            type: "button",
            ...{ class: "relative grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-700 text-slate-400" },
            title: "Notifications",
        });
        /** @type {__VLS_StyleScopedClasses['relative']} */ ;
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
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
            d: "M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0",
        });
        if (hasNews.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-indigo-400 ring-2 ring-slate-900" },
            });
            /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
            /** @type {__VLS_StyleScopedClasses['right-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['top-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['h-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-indigo-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['ring-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['ring-slate-900']} */ ;
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(mobileSidebarOpen.value))
                        throw 0;
                    return (helpOpen.value = !helpOpen.value);
                    // @ts-ignore
                    [hasNews, helpOpen, helpOpen,];
                } },
            type: "button",
            ...{ class: "grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-700 text-slate-400" },
            title: "Help",
            'aria-label': "Help",
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-4 w-4" },
            fill: "none",
            stroke: "currentColor",
            'stroke-width': "1.75",
            viewBox: "0 0 24 24",
        });
        /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
            cx: "12",
            cy: "12",
            r: "9",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            'stroke-linecap': "round",
            'stroke-linejoin': "round",
            d: "M9.5 9.5a2.5 2.5 0 114 2c-.8.6-1.5 1.1-1.5 2",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
            cx: "12",
            cy: "17",
            r: "0.5",
            fill: "currentColor",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (__VLS_unwrap(cycleTheme, {})[0]) },
            type: "button",
            ...{ class: "grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-indigo-500/40 text-indigo-300" },
            title: (`Theme: ${__VLS_unwrap(themeLabel, {})[0]} (click to change)`),
            'aria-label': (`Theme: ${__VLS_unwrap(themeLabel, {})[0]}`),
        });
        /** @type {__VLS_StyleScopedClasses['grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['h-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-9']} */ ;
        /** @type {__VLS_StyleScopedClasses['shrink-0']} */ ;
        /** @type {__VLS_StyleScopedClasses['place-items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-indigo-500/40']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-indigo-300']} */ ;
        if (themeMode.value === 'light') {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.75",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
                cx: "12",
                cy: "12",
                r: "4",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                d: "M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4",
            });
        }
        else if (themeMode.value === 'dark') {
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
                d: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z",
            });
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "h-4 w-4" },
                fill: "none",
                stroke: "currentColor",
                'stroke-width': "1.75",
                viewBox: "0 0 24 24",
            });
            /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.rect)({
                x: "3",
                y: "4",
                width: "18",
                height: "12",
                rx: "2",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                'stroke-linecap': "round",
                d: "M8 20h8m-4-4v4",
            });
        }
    }
    const __VLS_131 = CommandPalette;
    // @ts-ignore
    const __VLS_132 = __VLS_asFunctionalComponent1(__VLS_131, new {}({
        // @ts-ignore
        open: (paletteOpen.value),
        // @ts-ignore
        items: (__VLS_unwrap(allNavItems, {})[0]),
    }));
    const __VLS_133 = __VLS_132({
        open: (paletteOpen.value),
        items: (__VLS_unwrap(allNavItems, {})[0]),
    }, ...__VLS_functionalComponentArgsRest(__VLS_132));
    const __VLS_136 = ShellExtras;
    // @ts-ignore
    const __VLS_137 = __VLS_asFunctionalComponent1(__VLS_136, new {}({}));
    const __VLS_138 = __VLS_137({}, ...__VLS_functionalComponentArgsRest(__VLS_137));
    var __VLS_81 = __VLS_80;
    // @ts-ignore
    [cycleTheme, themeLabel, themeLabel, themeMode, themeMode, paletteOpen, allNavItems,];
    return {
        __VLS_Slots: {},
    };
};
void [__VLS_template, {}];
const __VLS_base = (await import('vue')).defineComponent({});
const __VLS_export = {};
export default {};
