# Copyright (c) 2026 PayGlue by André Nünninghoff
# Licensed under the Business Source License 1.1, see LICENSE.md
"""The mails this installation sends to its own users.

Ownership transfers, team changes, account deletion and failing deliveries.
Password resets, invitations and confirmation codes use `_send_branded`
directly, because their sender has to know whether the mail went out.
"""
import html as _html
import logging
from string import Template

from django.core.mail import EmailMultiAlternatives

from payglue_backend.authn import mail_markup
from payglue_backend.tenants.models import LifecycleEmailTemplate
from payglue_backend.core.public_urls import app_url
from payglue_backend.installation import config, mail

logger = logging.getLogger(__name__)

# PG-202: wrap every lifecycle email in PayGlue's branded HTML shell (the dark
# card from the Supabase signup email) so they stop looking like raw plain text.
# The body stays plain text -- words are edited in one place,
# never HTML -- and this renders it into the shell at send time. The plain-text
# body is still sent as the fallback part for text-only clients.
# Served by the dashboard, so it only resolves once the dashboard address is
# configured. Empty means the shell renders without a logo rather than with a
# broken image pointing at somebody else's server (PG-238).
_EMAIL_LOGO_PATH = "email-icon.png"

_EMAIL_SHELL = """\
<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>{subject}</title></head>
<body style="margin:0;padding:0;background-color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f172a;padding:48px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
        <tr><td style="padding-bottom:32px;">
          <table cellpadding="0" cellspacing="0"><tr>
            <td style="padding-right:10px;vertical-align:middle;">
              <img src="{logo}" alt="" width="28" height="28" style="display:block;border-radius:6px;" />
            </td>
            <td style="vertical-align:middle;">
              <span style="font-size:18px;font-weight:800;letter-spacing:-0.3px;">
                <span style="color:#818cf8;">Pay</span><span style="color:#ffffff;">Glue</span><span style="color:#94a3b8;font-weight:600;"> OS</span>
              </span>
            </td>
          </tr></table>
        </td></tr>
        <tr><td style="background-color:#1e293b;border-radius:16px;padding:40px;border:1px solid #334155;">
          {content}
        </td></tr>
        <tr><td style="padding-top:28px;">
          <p style="margin:0;font-size:12px;color:#334155;">&copy; 2026 PayGlue &middot; <a href="https://payglue.io" style="color:#475569;text-decoration:none;">payglue.io</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""


def _render_branded_email(subject: str, body: str) -> str:
    """Render a mail body into the branded HTML shell. The body is plain text
    with a few marks for headings, lists, bold and links (see mail_markup), so
    an admin types text and the email still looks designed."""
    return _EMAIL_SHELL.format(
        subject=_html.escape(subject),
        logo=app_url(_EMAIL_LOGO_PATH),
        content=mail_markup.to_html(body),
    )


def _send_branded(
    subject: str,
    body: str,
    recipients: list[str],
    reply_to: list[str] | None = None,
    from_email: str | None = None,
    using: "mail.MailSettings | None" = None,
) -> None:
    """Branded HTML part attached; plain text stays the fallback.

    `reply_to` is for the notifications we send to ourselves. The support alert
    goes from team@ to team@, so without it, hitting Reply in a mail client
    answers us instead of the customer who wrote in. The Resend backend
    forwards the header and its staging redirect leaves it alone.

    `using` sends with other mail settings than the saved ones, for the test
    mail of a form that has not been saved yet.

    `from_email` lets pure system notices come from noreply@ instead of the
    default team@, which invites replies (see SYSTEM_NOTICE_FROM_EMAIL).

    Blank recipients are dropped, and with none left this does nothing. Every
    internal notice goes to config.notice_email(), which is empty unless an
    installation configures it, and handing the mail API an
    empty address would turn "nobody wants these notices" into a logged error
    on every run.
    """
    recipients = [r for r in recipients if r and r.strip()]
    if not recipients:
        return
    message = EmailMultiAlternatives(
        subject,
        mail_markup.to_text(body),
        from_email or (using.sender if using else mail.sender()),
        recipients,
        reply_to=reply_to or None,
    )
    message.attach_alternative(_render_branded_email(subject, body), "text/html")
    mail.deliver(message, using)


# The closing every customer-facing email ends with. Kept in one place so the
# texts below can't drift apart.
_SIGN_OFF = "__\nCheers,\nPayGlue OS"


def send_test_mail(recipient: str, using: mail.MailSettings) -> None:
    _send_branded(
        "Mail from PayGlue OS works",
        "Hi,\n\nthis is the test mail you asked for. PayGlue OS can send invitations, "
        "password links and notices.\n\n" + _SIGN_OFF,
        [recipient],
        using=using,
    )


def _send_templated(
    trigger: str,
    context: dict[str, str],
    recipients: list[str],
    subject_tpl: str,
    body_tpl: str,
    errors: list[str] | None = None,
) -> bool:
    """Fill in the placeholders and send one mail per recipient.

    One each, so nobody's address shows up in somebody else's To header.
    Fail-safe: failures are logged, never raised. Returns True only if every
    recipient was sent to. `trigger` names the mail in the log.

    A caller that needs to know why nothing went out passes `errors`, a list
    this appends one line per reason to. The log line alone is not enough:
    logs expire, and the delivery alert has to say later why a creator was
    never told."""
    subject = Template(subject_tpl).safe_substitute(context)
    body = Template(body_tpl).safe_substitute(context)

    sent_all = True
    # dict.fromkeys dedups while keeping order -- the same person can legitimately
    # be two parties in one transfer (e.g. the owner requesting it themselves).
    for recipient in dict.fromkeys(r for r in recipients if r):
        try:
            _send_branded(subject, body, [recipient])
        except Exception as exc:
            logger.exception("Failed to send %s email to %s", trigger, recipient)
            if errors is not None:
                errors.append(f"{type(exc).__name__}: {exc}")
            sent_all = False
    return sent_all


_GHOST_ALERT_SUBJECT = "PayGlue OS: Your Ghost connection is failing"
_GHOST_ALERT_BODY = (
    "Hi,\n\n"
    "Access delivery to your Ghost site ($tenant) is failing. $count purchase "
    "event(s) since $since could not be delivered, so those buyers have not been "
    "unlocked in Ghost yet.\n\n"
    "Most common causes: your Ghost Admin API key was rotated or has expired, or "
    "your Ghost site is temporarily unreachable.\n\n"
    "Please check your Ghost connection in PayGlue OS:\n"
    "$url\n\n"
    "There you can update the credentials and run the health check. Once the "
    "connection works again, open the event log and use Replay on the failed "
    "events. No purchase is lost, "
    "the events stay in your log.\n\n" + _SIGN_OFF
)


_OWNER_TRANSFER_SUBJECT = "PayGlue OS: Ownership transfer requested for $tenant"
_OWNER_TRANSFER_BODY = (
    "Hi,\n\n"
    "Someone requested to transfer ownership of your publication $tenant to "
    "$new_owner.\n\n"
    "For security, the transfer only takes effect once you confirm it yourself. "
    "Please log in to PayGlue OS and confirm or reject it under Team:\n$url\n\n"
    "If this wasn't you, reject the transfer and check who has access to your "
    "account. After you confirm, you stay on the team as an admin.\n\n" + _SIGN_OFF
)

_OWNER_PROPOSED_SUBJECT = "PayGlue OS: You've been proposed as the owner of $tenant"
_OWNER_PROPOSED_BODY = (
    "Hi,\n\n"
    "You've been proposed as the new owner of the publication $tenant.\n\n"
    "Nothing has changed yet. $previous_owner still has to confirm the transfer, "
    "and you'll get another email as soon as that happens.\n\n"
    "As the owner you would manage the team and the publication itself.\n\n"
    "You can follow the status here:\n$url\n\n" + _SIGN_OFF
)

_OWNER_CONFIRMED_SUBJECT = "PayGlue OS: $new_owner is now the owner of $tenant"
_OWNER_CONFIRMED_BODY = (
    "Hi,\n\n"
    "The ownership transfer for $tenant is complete. $new_owner is now the owner.\n\n"
    "$previous_owner stays on the team as an admin.\n\n"
    "You can review the team here:\n$url\n\n"
    "If you weren't expecting this change, talk to $new_owner right away.\n\n" + _SIGN_OFF
)

_OWNER_REJECTED_SUBJECT = "PayGlue OS: The ownership transfer for $tenant was called off"
_OWNER_REJECTED_BODY = (
    "Hi,\n\n"
    "The requested ownership transfer of $tenant to $new_owner will not go ahead. "
    "It was either rejected by the current owner or cancelled before it was "
    "confirmed.\n\n"
    "Nothing changed. $previous_owner is still the owner and every role stayed as "
    "it was.\n\n"
    "You can review the team here:\n$url\n\n" + _SIGN_OFF
)


def _transfer_context(
    current_owner_email: str, new_owner_email: str, tenant_slug: str
) -> dict[str, str]:
    """Placeholders shared by all four ownership-transfer emails."""
    return {
        "email": current_owner_email,
        "new_owner": new_owner_email,
        "previous_owner": current_owner_email,
        "tenant": tenant_slug,
        "url": app_url(f"/t/{tenant_slug}/team"),
    }


def send_owner_transfer_request_email(
    current_owner_email: str, new_owner_email: str, tenant_slug: str
) -> bool:
    """PG-182: emails the current owner that an ownership transfer to
    `new_owner_email` was requested, asking them to confirm/reject it in the
    dashboard."""
    return _send_templated(
        LifecycleEmailTemplate.Trigger.OWNER_TRANSFER_REQUESTED,
        _transfer_context(current_owner_email, new_owner_email, tenant_slug),
        [current_owner_email],
        _OWNER_TRANSFER_SUBJECT,
        _OWNER_TRANSFER_BODY,
    )


def send_owner_transfer_proposed_email(
    current_owner_email: str, new_owner_email: str, tenant_slug: str
) -> bool:
    """PG-182 follow-up: tells the *proposed* owner that they were nominated,
    and that the current owner still has to confirm. Without this they only
    ever found out by noticing their role had changed."""
    return _send_templated(
        LifecycleEmailTemplate.Trigger.OWNER_TRANSFER_PROPOSED,
        _transfer_context(current_owner_email, new_owner_email, tenant_slug),
        [new_owner_email],
        _OWNER_PROPOSED_SUBJECT,
        _OWNER_PROPOSED_BODY,
    )


def send_owner_transfer_confirmed_email(
    previous_owner_email: str, new_owner_email: str, tenant_slug: str, recipients: list[str]
) -> bool:
    """PG-182 follow-up: confirms a completed transfer. Sent to everyone
    involved -- the new owner needs to know they now hold the publication, and
    the previous owner needs a record that their role changed to admin."""
    return _send_templated(
        LifecycleEmailTemplate.Trigger.OWNER_TRANSFER_CONFIRMED,
        _transfer_context(previous_owner_email, new_owner_email, tenant_slug),
        recipients,
        _OWNER_CONFIRMED_SUBJECT,
        _OWNER_CONFIRMED_BODY,
    )


def send_owner_transfer_rejected_email(
    current_owner_email: str, new_owner_email: str, tenant_slug: str, recipients: list[str]
) -> bool:
    """PG-182 follow-up: tells the other parties that a pending transfer was
    rejected or cancelled, so a proposed owner isn't left waiting on an email
    that will never come. One template covers both outcomes -- from the
    recipient's side the result is identical (nothing changed)."""
    return _send_templated(
        LifecycleEmailTemplate.Trigger.OWNER_TRANSFER_REJECTED,
        _transfer_context(current_owner_email, new_owner_email, tenant_slug),
        recipients,
        _OWNER_REJECTED_SUBJECT,
        _OWNER_REJECTED_BODY,
    )


_PROVIDER_ALERT_SUBJECT = "PayGlue OS: $provider webhooks for $tenant are being rejected"
_PROVIDER_ALERT_BODY = (
    "Hi,\n\n"
    "$provider is sending purchase events for $tenant, but PayGlue OS cannot verify "
    "them. $count event(s) since $since were rejected, and those buyers have not "
    "been unlocked in Ghost yet.\n\n"
    "The usual cause is a webhook secret that does not match: the secret saved in "
    "PayGlue OS is not the one $provider uses for this endpoint. Please compare both "
    "here:\n"
    "$url\n\n"
    "The failed events stay in your event log and can be replayed once the "
    "cause is fixed, so no purchase is lost.\n\n" + _SIGN_OFF
)

_CONNECTION_PATHS = {
    "polar": "polar",
    "paypal": "paypal",
    "gumroad": "gumroad",
    "paddle": "paddle",
    "kofi": "kofi",
    "creem": "creem",
    "patreon": "patreon",
    "dodo": "dodo",
    "digistore24": "digistore24",
}


def send_delivery_failure_alert(
    owner_email: str,
    *,
    tenant_slug: str,
    kind: str,
    provider_key: str,
    count: int,
    since: str,
    errors: list[str] | None = None,
) -> bool:
    """PG-192/PG-319: the creator's purchase stopped reaching Ghost. Sent by
    the worker on the first terminal failure of an incident, once.

    `kind` picks the template: "ghost" when PayGlue could not write to the
    creator's Ghost site (GHOST_DELIVERY_FAILING, links the Ghost connection
    page), anything else when the provider's webhook could not be trusted or
    read (PROVIDER_WEBHOOK_FAILING, links that provider's connection page).
    Both are admin-editable; disabling one silences it, a missing row falls
    back to the built-in copy. Placeholders: $email, $tenant, $url, $provider,
    $count, $since. Fail-safe, returns True only if the send succeeded."""
    from payglue_backend.webhooks.delivery_alerts import KIND_GHOST, provider_display_name

    if kind == KIND_GHOST:
        trigger = LifecycleEmailTemplate.Trigger.GHOST_DELIVERY_FAILING
        url = app_url(f"/t/{tenant_slug}/connection/ghost")
        fallback = (_GHOST_ALERT_SUBJECT, _GHOST_ALERT_BODY)
    else:
        trigger = LifecycleEmailTemplate.Trigger.PROVIDER_WEBHOOK_FAILING
        path = _CONNECTION_PATHS.get(provider_key, "")
        url = app_url(f"/t/{tenant_slug}/connection/{path}" if path else f"/t/{tenant_slug}/connections")
        fallback = (_PROVIDER_ALERT_SUBJECT, _PROVIDER_ALERT_BODY)

    return _send_templated(
        trigger,
        {
            "email": owner_email,
            "tenant": tenant_slug,
            "url": url,
            "provider": provider_display_name(provider_key),
            "count": str(count),
            "since": since,
        },
        [owner_email],
        *fallback,
        errors=errors,
    )


def send_delivery_escalation_notice(*, tenant_slug: str, owner_email: str, state: dict) -> bool:
    """PG-319: internal only. A tenant has been failing for two days and no
    event has gone through since. Not a copy of the creator's alert and not
    sent at the same time as it: the operator gets one line to decide whether
    to ask the creator how things are going. Silent when no internal address
    is configured. Fail-safe."""
    recipient = config.notice_email()
    if not recipient:
        return False
    from payglue_backend.webhooks.delivery_alerts import provider_display_name

    provider = provider_display_name(state.get("provider") or "")
    kind = state.get("kind") or "ghost"
    cause = (
        "PayGlue OS could not write to their Ghost site"
        if kind == "ghost"
        else f"{provider} webhooks could not be verified"
    )
    subject = f"Delivery still failing for {tenant_slug} after two days"
    notified = (state.get("notified_at") or "")[:10]
    if notified:
        opening = (
            f"{tenant_slug} was told on {notified} that purchases "
            f"are not reaching Ghost ({cause}). Nothing has been processed since.\n\n"
        )
    else:
        # PG-326: the creator's mail never went out. The operator has to know
        # that before writing to them, and why, so the cause gets fixed too.
        opening = (
            f"Purchases for {tenant_slug} are not reaching Ghost ({cause}), and the "
            f"creator has NOT been told: {state.get('send_error') or 'the alert mail could not be sent'}. "
            "Nothing has been processed since.\n\n"
        )
    body = (
        opening
        + f"Provider: {provider}\n"
        f"Failed events: {state.get('count', '?')}, first on {state.get('since', '?')}\n"
        f"Owner: {owner_email}\n"
        f"Event log: {app_url(f'/t/{tenant_slug}/events')}\n\n"
        "This is the one internal notice for this incident. The creator was not "
        "copied on it. Consider asking them how things are going."
    )
    try:
        _send_branded(subject, body, [recipient])
        return True
    except Exception:
        logger.exception("Failed to send delivery escalation notice for %s", tenant_slug)
        return False

_MEMBER_REMOVED_SUBJECT = "You were removed from $tenant on PayGlue OS"
_MEMBER_REMOVED_BODY = (
    "Hi,\n\n"
    "$actor removed your access to the publication \"$tenant\" on PayGlue OS.\n\n"
    "You can no longer see its connections, paywalls or events. Any other "
    "publications you belong to are unaffected.\n\n"
    "If you did not expect this, contact whoever runs that publication. We "
    "cannot restore access on their behalf.\n\n"
    f"{_SIGN_OFF}"
)

_MEMBER_REMOVED_NOTICE_SUBJECT = "$member was removed from $tenant"
_MEMBER_REMOVED_NOTICE_BODY = (
    "Hi,\n\n"
    "$actor removed $member ($role) from the publication \"$tenant\" on PayGlue OS.\n\n"
    "You are getting this because you are responsible for that publication. "
    "If this was not expected, review your team now:\n\n"
    "$url\n\n"
    f"{_SIGN_OFF}"
)


def send_team_member_removed_emails(
    removed_email: str,
    removed_role: str,
    actor_email: str,
    tenant_slug: str,
    notice_recipients: list[str],
) -> bool:
    """Tells everyone who matters that somebody lost access to a publication.

    Until this existed, removal was silent: the person simply stopped being
    able to see the publication, with nothing saying why or by whom, and
    nobody responsible for the publication was told either. Access changes
    that leave no trace are how quiet takeovers work, which is the whole
    reason the ownership transfer already emails every party.

    Two separate templates on purpose. The removed person is reading about
    something that happened *to* them; the owners are reading a receipt about
    somebody else. One shared wording would be wrong for one of them.

    Fail-safe like the rest of `_send_templated`: a failed send is logged, not
    raised, so a mail outage cannot block a removal the caller already
    committed. Returns True only if every send succeeded.
    """
    context = {
        "member": removed_email,
        "role": removed_role,
        "actor": actor_email,
        "tenant": tenant_slug,
        "url": app_url(f"/t/{tenant_slug}/team"),
    }
    to_removed = _send_templated(
        LifecycleEmailTemplate.Trigger.TEAM_MEMBER_REMOVED,
        context,
        [removed_email],
        _MEMBER_REMOVED_SUBJECT,
        _MEMBER_REMOVED_BODY,
    )
    # The removed person must never also receive the owners' receipt, which
    # would tell them who else was informed.
    recipients = [r for r in notice_recipients if r and r != removed_email]
    to_notice = (
        _send_templated(
            LifecycleEmailTemplate.Trigger.TEAM_MEMBER_REMOVED_NOTICE,
            context,
            recipients,
            _MEMBER_REMOVED_NOTICE_SUBJECT,
            _MEMBER_REMOVED_NOTICE_BODY,
        )
        if recipients
        else True
    )
    return to_removed and to_notice


_ACCOUNT_DELETED_SUBJECT = "Your PayGlue OS account has been deleted"
_ACCOUNT_DELETED_BODY = (
    "Hi,\n\n"
    "Your PayGlue OS account has been deleted. This is your confirmation.\n\n"
    "It has already happened, not scheduled: your profile, the publications "
    "you solely owned, their connections, paywalls, buy buttons, pricing "
    "tables, product mappings, stored provider credentials and webhook history "
    "were removed when you confirmed, along with your sign-in account.\n\n"
    "Your Ghost site is untouched. Member access lives in your own Ghost "
    "instance, not in PayGlue OS, so nobody loses access because you closed this "
    "account.\n\n"
    f"{_SIGN_OFF}"
)


def send_account_deleted_email(email: str) -> bool:
    """Confirms a completed self-service deletion.

    Deliberately worded in the past tense. The deletion is synchronous: by the
    time this sends, the rows are gone. A "within 24 hours" or "within 30 days"
    phrasing would understate what actually happened and invent a deadline none
    of our documents carry -- the DPA's 30 days is an outer bound on the same
    promise, not a queue this sits in.

    Fail-safe like every other lifecycle mail: a send failure is logged, never
    raised. The account is already gone at this point, so throwing here would
    turn a successful deletion into a 500 for something that did succeed.
    """
    return _send_templated(
        LifecycleEmailTemplate.Trigger.ACCOUNT_DELETED,
        {"email": email},
        [email],
        _ACCOUNT_DELETED_SUBJECT,
        _ACCOUNT_DELETED_BODY,
    )
