// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md
import axios, { AxiosError } from 'axios';
const baseURL = import.meta.env.VITE_API_BASE_URL ?? '';
export const api = axios.create({
    baseURL,
    timeout: 15000,
    withCredentials: false,
});
let onAuthError = null;
export const setAuthErrorHandler = (handler) => {
    onAuthError = handler;
};
api.interceptors.response.use((response) => response, async (error) => {
    const status = error.response?.status;
    if (status === 401) {
        onAuthError?.();
    }
    return Promise.reject(error);
});
export class ApiHttpError extends Error {
    status;
    /** Raw JSON error body, when the backend returned one (e.g. `{ upgrade_required, plan }` on a 402). */
    data;
    constructor(message, status, data) {
        super(message);
        this.status = status;
        this.data = data;
    }
}
const extractApiError = (error) => {
    if (error instanceof AxiosError) {
        const status = error.response?.status ?? 500;
        const payload = error.response?.data;
        let detail = error.message;
        if (typeof payload?.detail === 'string') {
            detail = payload.detail;
        }
        else if (payload && typeof payload === 'object') {
            const flattened = Object.entries(payload)
                .flatMap(([key, value]) => {
                if (Array.isArray(value)) {
                    return value.map((item) => `${key}: ${String(item)}`);
                }
                if (typeof value === 'string') {
                    return [`${key}: ${value}`];
                }
                return [];
            })
                .join('; ');
            if (flattened) {
                detail = flattened;
            }
        }
        return new ApiHttpError(detail, status, payload && typeof payload === 'object' ? payload : undefined);
    }
    return new ApiHttpError('Unexpected API error', 500);
};
const isLikelyNetworkError = (error) => {
    return (error.code === AxiosError.ERR_NETWORK ||
        (error.message === 'Network Error' && error.response == null));
};
const toActionableApiError = (error) => {
    if (error instanceof AxiosError && isLikelyNetworkError(error)) {
        return new ApiHttpError('Unable to reach backend API from frontend. Check VITE_API_BASE_URL/proxy and backend availability.', 0);
    }
    return extractApiError(error);
};
export const postAuthSession = async (idToken) => {
    try {
        const { data } = await api.post('/api/v1/auth/session', null, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const generateMfaBackupCodes = async (idToken) => {
    try {
        const { data } = await api.post('/api/v1/auth/mfa/backup-codes', null, {
            headers: { Authorization: `Bearer ${idToken}` },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getMfaBackupCodesStatus = async (idToken) => {
    try {
        const { data } = await api.get('/api/v1/auth/mfa/backup-codes', {
            headers: { Authorization: `Bearer ${idToken}` },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const verifyMfaBackupCode = async (idToken, code) => {
    try {
        const { data } = await api.post('/api/v1/auth/mfa/backup-codes/verify', { code }, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
/** Which proof the account will be asked for. `totp` when an authenticator is
 * enrolled (no email sent), `email` otherwise. */
export const requestStepUp = async (idToken, purpose) => {
    try {
        const { data } = await api.post('/api/v1/auth/step-up/request', { purpose }, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
/** Returns a single-use grant token to pass to the destructive call. */
export const verifyStepUp = async (idToken, purpose, code) => {
    try {
        const { data } = await api.post('/api/v1/auth/step-up/verify', { purpose, code }, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
/** Really deletes the account: tenants, data and the auth user. Requires a
 * step-up grant, which the backend spends and refuses to reuse. */
export const deleteAccount = async (idToken, stepUpToken) => {
    try {
        await api.delete('/api/v1/auth/account', {
            headers: { Authorization: `Bearer ${idToken}`, 'X-Step-Up-Token': stepUpToken },
        });
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const createTenant = async (idToken, payload) => {
    try {
        const { data } = await api.post('/api/v1/tenants', payload, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const updateTenant = async (tenantSlug, idToken, payload) => {
    try {
        const { data } = await api.patch(`/api/v1/tenants/${tenantSlug}`, payload, {
            headers: { Authorization: `Bearer ${idToken}` },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getTenantWebhookSecret = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(`/api/v1/tenants/${tenantSlug}`, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const deleteTenant = async (tenantSlug, idToken) => {
    try {
        await api.delete(`/api/v1/tenants/${tenantSlug}`, {
            headers: { Authorization: `Bearer ${idToken}` },
        });
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
const tenantPath = (tenantSlug, suffix) => `/t/${tenantSlug}/api/v1/${suffix}`;
export const listMappings = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'mappings'), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const createMapping = async (tenantSlug, idToken, payload) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'mappings'), payload, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const testMapping = async (tenantSlug, idToken, mappingId, testEmail) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, `mappings/${mappingId}/test`), { test_email: testEmail }, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const updateMapping = async (tenantSlug, idToken, mappingId, payload) => {
    try {
        const { data } = await api.patch(tenantPath(tenantSlug, `mappings?mapping_id=${mappingId}`), payload, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const deleteMapping = async (tenantSlug, idToken, mappingId) => {
    try {
        await api.delete(tenantPath(tenantSlug, `mappings?mapping_id=${mappingId}`), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const listTeamMembers = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'team'), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const addTeamMember = async (tenantSlug, idToken, payload) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'team'), payload, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const updateTeamMemberRole = async (tenantSlug, idToken, membershipId, role) => {
    try {
        const { data } = await api.patch(tenantPath(tenantSlug, `team/${membershipId}`), { role }, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const removeTeamMember = async (tenantSlug, idToken, membershipId) => {
    try {
        await api.delete(tenantPath(tenantSlug, `team/${membershipId}`), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getOwnershipTransfer = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'team/ownership-transfer'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const requestOwnershipTransfer = async (tenantSlug, idToken, newOwnerMembershipId) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'team/ownership-transfer'), { new_owner_membership_id: newOwnerMembershipId }, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const ownershipTransferAction = async (tenantSlug, idToken, action, 
/** PG-203: required for "confirm" only. Reject and cancel change nothing, so
 * the backend does not ask for a step-up there. */
stepUpToken) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'team/ownership-transfer/action'), { action }, {
            headers: {
                Authorization: `Bearer ${idToken}`,
                ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getIntegrationConfig = async (tenantSlug, idToken, providerKey) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, `integrations/${providerKey}`), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const updateIntegrationConfig = async (tenantSlug, idToken, providerKey, payload) => {
    try {
        const { data } = await api.put(tenantPath(tenantSlug, `integrations/${providerKey}`), payload, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
/** Disconnects a payment provider: deletes its stored credentials and the
 *  connection itself. Product mappings and embeds stay. */
export const disconnectIntegration = async (tenantSlug, idToken, providerKey) => {
    try {
        await api.delete(tenantPath(tenantSlug, `integrations/${providerKey}`), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const setIntegrationCredentials = async (tenantSlug, idToken, providerKey, credentials) => {
    try {
        const { data } = await api.put(tenantPath(tenantSlug, `integrations/${providerKey}/credentials`), { credentials }, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
/** Registers the provider's webhooks again with the stored credentials. */
export const registerIntegrationWebhooks = async (tenantSlug, idToken, providerKey) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, `integrations/${providerKey}/credentials`), {}, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const runIntegrationHealthCheck = async (tenantSlug, idToken, providerKey) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, `integrations/${providerKey}/health`), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getGhostStripeStatus = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'integrations/cms/ghost-stripe-status'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const listWebhookEvents = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'events'), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
// PG-402: the counts the dashboard card, the connections overview and the
// sidebar show. Small on purpose, so the shell can load it on every page.
export const getDeliveryHealth = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'events/health'), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const replayWebhookEvent = async (tenantSlug, idToken, eventId) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, `events/${eventId}/replay`), null, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const listAuditEvents = async (tenantSlug, idToken, filters) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'events/audit'), {
            params: filters,
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getBillingProfile = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing'), {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const updateBillingProfile = async (tenantSlug, idToken, payload) => {
    try {
        const { data } = await api.put(tenantPath(tenantSlug, 'billing'), payload, {
            headers: {
                Authorization: `Bearer ${idToken}`,
            },
        });
        return data;
    }
    catch (error) {
        throw extractApiError(error);
    }
};
export const getServicePin = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'service-pin'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data.pin;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const generateServicePin = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'service-pin'), undefined, { headers: { Authorization: `Bearer ${idToken}` } });
        return data.pin;
    }
    catch (error) {
        throw extractApiError(error);
    }
};
export const revokeServicePin = async (tenantSlug, idToken) => {
    try {
        await api.delete(tenantPath(tenantSlug, 'service-pin'), {
            headers: { Authorization: `Bearer ${idToken}` },
        });
    }
    catch (error) {
        throw extractApiError(error);
    }
};
export const getPolarSubscriptions = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/subscription'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getPolarInvoices = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/invoices'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getTenantUsage = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/usage'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getCreemSubscription = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/creem-subscription'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getCreemInvoices = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/creem-invoices'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const createCreemCheckoutSession = async (tenantSlug, idToken, params) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'billing/creem-checkout-session'), { plan_key: params.planKey, interval: params.interval, return_url: params.returnUrl }, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
// PG-298: same checkout, no tenant in the path. For an account whose every
// workspace is paused after a lapsed subscription: the tenant-scoped endpoint
// answers 404 for a paused workspace, this one only needs the owner.
export const createAccountPlanCheckout = async (idToken, params) => {
    try {
        const { data } = await api.post('/api/v1/billing/plan-checkout', { plan_key: params.planKey, interval: params.interval, return_url: params.returnUrl }, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const cancelCreemSubscription = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'billing/creem-cancel-subscription'), null, { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getPayPalProducts = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/paypal-products'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getGumroadProducts = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/gumroad-products'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getPaddleProducts = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/paddle-products'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getDodoProducts = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/dodo-products'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getDigistore24Products = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/digistore24-products'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getCreemProducts = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/creem-products'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getPatreonProducts = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/patreon-products'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const getPolarProducts = async (tenantSlug, idToken) => {
    try {
        const { data } = await api.get(tenantPath(tenantSlug, 'billing/polar-products'), { headers: { Authorization: `Bearer ${idToken}` } });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const listPaywallConfigs = async (tenantSlug, idToken) => {
    const { data } = await api.get(tenantPath(tenantSlug, 'paywalls'), {
        headers: { Authorization: `Bearer ${idToken}` },
    });
    return data;
};
export const createPaywallConfig = async (tenantSlug, idToken, payload) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'paywalls'), payload, {
            headers: { Authorization: `Bearer ${idToken}` },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const updatePaywallConfig = async (tenantSlug, idToken, id, payload) => {
    const { data } = await api.patch(tenantPath(tenantSlug, `paywalls/${id}`), payload, {
        headers: { Authorization: `Bearer ${idToken}` },
    });
    return data;
};
export const deletePaywallConfig = async (tenantSlug, idToken, id) => {
    await api.delete(tenantPath(tenantSlug, `paywalls/${id}`), {
        headers: { Authorization: `Bearer ${idToken}` },
    });
};
export const listBuyButtons = async (tenantSlug, idToken) => {
    const { data } = await api.get(tenantPath(tenantSlug, 'buttons'), {
        headers: { Authorization: `Bearer ${idToken}` },
    });
    return data;
};
export const createBuyButton = async (tenantSlug, idToken, payload) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'buttons'), payload, {
            headers: { Authorization: `Bearer ${idToken}` },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const updateBuyButton = async (tenantSlug, idToken, id, payload) => {
    const { data } = await api.patch(tenantPath(tenantSlug, `buttons/${id}`), payload, {
        headers: { Authorization: `Bearer ${idToken}` },
    });
    return data;
};
export const deleteBuyButton = async (tenantSlug, idToken, id) => {
    await api.delete(tenantPath(tenantSlug, `buttons/${id}`), {
        headers: { Authorization: `Bearer ${idToken}` },
    });
};
export const listPricingTables = async (tenantSlug, idToken) => {
    const { data } = await api.get(tenantPath(tenantSlug, 'pricing-tables'), {
        headers: { Authorization: `Bearer ${idToken}` },
    });
    return data;
};
export const createPricingTable = async (tenantSlug, idToken, payload) => {
    try {
        const { data } = await api.post(tenantPath(tenantSlug, 'pricing-tables'), payload, {
            headers: { Authorization: `Bearer ${idToken}` },
        });
        return data;
    }
    catch (error) {
        throw toActionableApiError(error);
    }
};
export const updatePricingTable = async (tenantSlug, idToken, id, payload) => {
    const { data } = await api.patch(tenantPath(tenantSlug, `pricing-tables/${id}`), payload, {
        headers: { Authorization: `Bearer ${idToken}` },
    });
    return data;
};
export const deletePricingTable = async (tenantSlug, idToken, id) => {
    await api.delete(tenantPath(tenantSlug, `pricing-tables/${id}`), {
        headers: { Authorization: `Bearer ${idToken}` },
    });
};
export const checkHeaderScript = async (tenantSlug, idToken) => {
    const { data } = await api.get(tenantPath(tenantSlug, 'installation/check-script'), { headers: { Authorization: `Bearer ${idToken}` } });
    return data;
};
export const listSupportRequests = async (tenantSlug, idToken) => {
    const { data } = await api.get(tenantPath(tenantSlug, 'support/requests'), { headers: { Authorization: `Bearer ${idToken}` } });
    return data.requests;
};
export const createSupportRequest = async (tenantSlug, idToken, payload) => {
    const { data } = await api.post(tenantPath(tenantSlug, 'support/requests'), payload, { headers: { Authorization: `Bearer ${idToken}` } });
    return data.request;
};
/**
 * The entries behind the notification bell (PG-228).
 *
 * Unauthenticated on purpose: these are published announcements that also
 * appear on the public changelog page, so there is nothing here a signed-in
 * session would unlock. The backend caps the list, rather than the caller
 * trimming it, so the popup cannot grow past what fits its column.
 */
export const getChangelogForBell = async () => {
    const { data } = await api.get('/api/v1/changelog?bell=1');
    return data.entries;
};
