"""The Polar billing subscription route is read-only.

It used to accept a POST with any subscription_id and send a cancellation to
Polar with the platform API key, without checking who owned the subscription.
Nothing in the dashboard called it (hosted billing cancels through Creem), so
the handler was removed. These tests keep it from coming back.
"""
from payglue_backend.tenants.views import PolarSubscriptionView


def test_polar_subscription_view_has_no_post_handler() -> None:
    assert not hasattr(PolarSubscriptionView, "post")


def test_polar_subscription_view_only_allows_reads() -> None:
    allowed = set(PolarSubscriptionView()._allowed_methods())
    assert allowed <= {"GET", "HEAD", "OPTIONS"}
