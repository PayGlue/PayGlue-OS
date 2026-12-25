// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md
import { fireEvent, render, screen, waitFor, within } from '@testing-library/vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createPinia, setActivePinia } from 'pinia';
import EventsView from '../EventsView.vue';
import { useSessionStore } from '../../stores/session';
import { listAuditEvents, listWebhookEvents, replayWebhookEvent } from '../../lib/api';
vi.mock('../../lib/api', async () => {
    return {
        listWebhookEvents: vi.fn(),
        replayWebhookEvent: vi.fn(),
        listAuditEvents: vi.fn(),
    };
});
const setupSession = (role) => {
    setActivePinia(createPinia());
    const session = useSessionStore();
    session.$patch({
        user: { id: 'test-uid', email: 'user@example.com' },
        accessToken: 'fake-access-token',
        memberships: [{ tenant_id: 'tid-1', tenant_slug: 'tenant-a', tenant_name: 'Tenant A', role }],
    });
    session.activeTenantSlug = 'tenant-a';
};
const makeRouter = async (path = '/t/tenant-a/events') => {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/t/:tenantSlug/events', component: EventsView },
            { path: '/login', component: { template: '<div />' } },
            { path: '/tenant/select', component: { template: '<div />' } },
            { path: '/t/:tenantSlug/mappings', component: { template: '<div />' } },
            { path: '/t/:tenantSlug/team', component: { template: '<div />' } },
            { path: '/t/:tenantSlug/pricing', component: { template: '<div />' } },
            { path: '/t/:tenantSlug/integrations', component: { template: '<div />' } },
            { path: '/t/:tenantSlug/billing', component: { template: '<div />' } },
        ],
    });
    router.push(path);
    await router.isReady();
    return router;
};
const expandEvent = async (providerLabelText) => {
    // The provider name can also appear as a <option> in the provider filter
    // dropdown, so pick the match that's actually inside a row button.
    const labels = screen.getAllByText(providerLabelText);
    const header = labels.map(label => label.closest('button')).find(Boolean);
    if (!header)
        throw new Error(`No expandable header found for ${providerLabelText}`);
    await fireEvent.click(header);
};
describe('EventsView', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(listWebhookEvents).mockResolvedValue([
            {
                id: 10,
                tenant_slug: 'tenant-a',
                provider: 'polar',
                status: 'failed',
                delivery_state: 'needs_you',
                attempts: 3,
                max_attempts: 5,
                next_attempt_at: null,
                last_error: 'upstream timeout',
                endpoint_path: '/t/tenant-a/webhooks/polar/[redacted]/',
                endpoint_metadata: { method: 'POST' },
                payload_snapshot: { event: 'order.paid' },
                headers_snapshot: { 'Content-Type': 'application/json' },
                created_at: '2026-01-02T00:00:00Z',
                updated_at: '2026-01-02T00:00:00Z',
                dead_lettered_at: null,
            },
            {
                id: 11,
                tenant_slug: 'tenant-a',
                provider: 'polar',
                status: 'processed',
                delivery_state: 'delivered',
                attempts: 1,
                next_attempt_at: null,
                last_error: '',
                endpoint_path: '/t/tenant-a/webhooks/polar/[redacted]/',
                endpoint_metadata: { method: 'POST' },
                payload_snapshot: { event: 'order.paid' },
                headers_snapshot: { 'Content-Type': 'application/json' },
                created_at: '2026-01-01T00:00:00Z',
                updated_at: '2026-01-01T00:00:00Z',
                dead_lettered_at: null,
            },
        ]);
        vi.mocked(listAuditEvents).mockResolvedValue([
            {
                id: 101,
                event_type: 'billing_profile_updated',
                target_type: 'billing_profile',
                target_id: 'bp-1',
                actor_membership_id: 1,
                metadata: { updated_fields: ['billing_email'] },
                created_at: '2026-01-01T00:00:00Z',
            },
        ]);
        vi.mocked(replayWebhookEvent).mockResolvedValue({
            status: 'accepted',
            tracking_id: 10,
        });
    });
    it('renders webhook events and audit events', async () => {
        setupSession('owner');
        const router = await makeRouter();
        render(EventsView, { global: { plugins: [router] } });
        await waitFor(() => {
            expect(screen.getByRole('heading', { name: /Webhook events/i })).toBeInTheDocument();
            expect(screen.getByText(/billing_profile_updated/i)).toBeInTheDocument();
        });
    });
    it('replays failed events for owner/admin roles, once the confirmation is accepted', async () => {
        setupSession('admin');
        const router = await makeRouter();
        render(EventsView, { global: { plugins: [router] } });
        await screen.findAllByText('Polar');
        await expandEvent('Polar');
        await waitFor(() => {
            expect(screen.getByRole('button', { name: /replay event/i })).toBeInTheDocument();
        });
        // PG-230: the first click opens the confirmation and must not call out yet.
        await fireEvent.click(screen.getByRole('button', { name: /replay event/i }));
        await screen.findByText(/replay this event\?/i);
        expect(replayWebhookEvent).not.toHaveBeenCalled();
        const [, confirmButton] = screen.getAllByRole('button', { name: /replay event/i });
        await fireEvent.click(confirmButton);
        await waitFor(() => {
            expect(replayWebhookEvent).toHaveBeenCalledWith('tenant-a', 'fake-access-token', 10);
        });
    });
    it('hides replay for read-only roles and applies audit filters', async () => {
        setupSession('billing_admin');
        const router = await makeRouter();
        render(EventsView, { global: { plugins: [router] } });
        await screen.findAllByText('Polar');
        expect(screen.getByText(/your role can inspect events but cannot trigger replays/i)).toBeInTheDocument();
        await expandEvent('Polar');
        expect(screen.queryByRole('button', { name: /replay event/i })).not.toBeInTheDocument();
        await fireEvent.update(screen.getByLabelText('Event type'), 'billing_profile_updated');
        await fireEvent.update(screen.getByLabelText('Target type'), 'billing_profile');
        await fireEvent.update(screen.getByLabelText('From'), '2026-01-01T00:00');
        await fireEvent.update(screen.getByLabelText('To'), '2026-01-02T00:00');
        await fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));
        await waitFor(() => {
            expect(listAuditEvents).toHaveBeenCalled();
        });
        const calls = vi.mocked(listAuditEvents).mock.calls;
        const lastArgs = calls[calls.length - 1];
        expect(lastArgs?.[0]).toBe('tenant-a');
        expect(lastArgs?.[1]).toBe('fake-access-token');
        expect(lastArgs?.[2]?.event_type).toBe('billing_profile_updated');
        expect(lastArgs?.[2]?.target_type).toBe('billing_profile');
        expect(lastArgs?.[2]?.created_at_from).toMatch(/202/);
        expect(lastArgs?.[2]?.created_at_to).toMatch(/202/);
    });
    it('opens on the needs-you filter the dashboard card links to (PG-402)', async () => {
        setupSession('owner');
        const router = await makeRouter('/t/tenant-a/events?state=needs_you');
        render(EventsView, { global: { plugins: [router] } });
        await screen.findAllByText('Polar');
        const chips = screen.getByRole('group', { name: /filter by delivery state/i });
        const chip = within(chips).getByRole('button', { name: /needs you/i });
        expect(chip).toHaveAttribute('aria-pressed', 'true');
        // Only the stuck event shows, with its state and the next step.
        expect(screen.getAllByText('Needs you').length).toBeGreaterThan(0);
        // "Synced" is left only on its filter chip, no row carries it.
        expect(within(chips).getByRole('button', { name: /synced/i })).toBeInTheDocument();
        expect(screen.getAllByText(/^\s*Synced\s*$/).length).toBe(1);
        await expandEvent('Polar');
        expect(screen.getByText('3 of 5')).toBeInTheDocument();
        expect(screen.getByText(/will not try this again by itself/i)).toBeInTheDocument();
    });
    it('shows every state with the dashboard words when the filter is cleared', async () => {
        setupSession('owner');
        const router = await makeRouter();
        render(EventsView, { global: { plugins: [router] } });
        await screen.findAllByText('Polar');
        expect(screen.getAllByText('Synced').length).toBeGreaterThan(0);
        expect(screen.queryByText('processed')).not.toBeInTheDocument();
        expect(screen.queryByText('failed')).not.toBeInTheDocument();
    });
});
