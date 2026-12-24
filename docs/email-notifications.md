# Email Notifications

Telegram reaches the **approvers**. Email closes the loop with the **user**: it tells a requester when their access request is approved or denied, and tells anyone given temporary access when it starts and when it ends. Optional - nothing is sent until SMTP is configured.

*Where:* **Settings → Email Notifications** lists every email the app sends, with its switch or its recipients. **Settings → Email (SMTP)** holds only the mail server connection, or the `SMTP_*` environment variables set it. Both are admin-only and main account only.

## When emails are sent

**Emails to users** go to the person the event is about. The first six are always sent while SMTP is on; the last three have a switch.

| Event | Recipient | Subject | Setting |
|---|---|---|---|
| Temporary access **granted** (a direct grant **or** an approved request) | the user who received access | `Access granted: <targets>` | Always on |
| Temporary access **ends** (expiry **or** manual revoke) | the user who had access | `Temporary access ended: <targets>` | Always on |
| Access request **denied** | the requester | `Access request denied: <targets>` | Always on |
| Access request **expired** undecided | the requester | `Access request expired: <targets>` | Always on |
| Device bypass **approved** | the device's owner | `Device approved: <device>` | Always on |
| Device bypass **expired or removed**, or a temporary device deleted | the device's owner | `Device bypass expired: <device>` and similar | Always on |
| Device **blocked by compliance** on a login attempt | the device's owner | `Device blocked by compliance: <device>` | Switch, on by default |
| Blocked device **approved by an Automatic EDR Bypass rule** | the device's owner | `Device approved, please reconnect: <device>` | Switch, on by default |
| User **signs in to NetBird** on a device | the device's owner | `New sign-in to NetBird: <device>` | Switch, off by default |

**Emails to admins** go to the recipient lists on the same page. With no recipients, nothing is sent by email. Whether and when each alert runs, and its Telegram copy, stay with its feature.

| Event | Subject | Turned on and scheduled in |
|---|---|---|
| **Weekly access review** | `Weekly Access Review` | **Settings → Security → Weekly Access Review** |
| **NetBird Cloud incident** opens or closes | `NetBird Cloud incident: <name>` | **Settings → Security → NetBird Cloud Status** |
| A **new address overlap** between two networks | `New address overlap between networks [<tenant>]` | **Settings → Security → Address Overlap Alerts** |
| **MSP weekly digest** (MSP accounts only) | `MSP Weekly Digest` | **Tenants → Fleet Report → Digest** |

The compliance email includes the block reason, both ways forward (**request a bypass**, or tick **Temporary device** for a loaner that auto-removes when its period ends) and a button to the Request Access page. It fires **only around a login** - a transition between two peer syncs: an existing device whose `last_login` just changed, a brand-new device enrolling, or a device that became blocked within 15 minutes of its login. A device that an Automatic EDR Bypass rule lets in gets no such email; it has its own, described below. Pure state ("this device is blocked") never emails, so deploys/restarts can never mass-mail the backlog. Kill switch: **Settings → Email Notifications → Device Blocked By Compliance**.

The automatic approval email tells the owner of a blocked device that an [Automatic EDR Bypass](permissions-and-security.md#automatic-edr-bypass-by-os) rule approved it, and asks them to disconnect and connect again in the NetBird app, because a connection that was blocked stays blocked until then. It is sent each time a rule approves a device: a new device, devices that were already blocked when an admin turns the rule on (up to 25 per sync), and a timed bypass that ended and was applied again. Devices without a user never email. If the sign-in email is on, a new device gets both. Main account only. Kill switch: **Settings → Email Notifications → Device Approved Automatically**.

The sign-in email tells a user that their account signed in to NetBird, so they can spot a sign-in that wasn't theirs. It shows the device, its operating system, location, IP address and the sign-in time, and asks the user to contact IT if they don't recognize it. It uses the same trigger as the compliance email: a device's `last_login` changed between two peer syncs, or a new device enrolled. NetBird changes `last_login` only when the user signs in (for example with SSO when the session expires), not when a device reconnects after sleep or a network change. With a login expiration of a few hours, expect about one email per device per workday. Devices without a user (setup keys) never email, and a device that is blocked by compliance gets the compliance email instead. If the block comes only after the sign-in email was sent, the user gets both. NetBird's sign-in event starts a peer sync within seconds; without Event Streaming, both emails can arrive about 10 minutes after the sign-in. Main account only. Turn it on or off in **Settings → Email Notifications → New Sign-In**; it is off until an admin turns it on. A waiting email is sent only if its switch is still on when its turn comes, so turning a switch off also stops emails that are waiting for a retry.

An **approved** request doesn't send a separate email - approval creates the temporary grant, and the "Access granted" email (with the resources and the expiry time) *is* the notification. Denials, which create no grant, get their own email.

The recipient address is captured when the grant is created (`user_email` on the grant), so the "ended" email needs no live lookup. It's resolved from the request's requester email, else the user's device owner email, else the NetBird user's email.

## Configuration

Two ways, mutually exclusive:

- **In-app** (default): fill in **Settings → Email (SMTP)** - host, port, implicit-TLS toggle, username, password (write-only, never returned), and a From address. A **Send Test** button emails a chosen address (or yourself) using the current settings.
- **Environment**: set `SMTP_HOST` (and the other `SMTP_*` vars). When `SMTP_HOST` is set, the **whole** connection config is env-managed and its fields are read-only. **Settings → Email Notifications** stays editable.

| Variable | Meaning |
|---|---|
| `SMTP_HOST` | SMTP server hostname. **Setting this switches to env-managed mode.** |
| `SMTP_PORT` | Port (default `587`, or `465` when `SMTP_SECURE=true`). |
| `SMTP_SECURE` | `true` = implicit TLS (port 465); `false`/empty = STARTTLS (port 587). |
| `SMTP_USER` / `SMTP_PASS` | Auth credentials. Leave empty for an unauthenticated relay. |
| `SMTP_FROM` | Sender shown to recipients (e.g. `NetBird Control <notifier@example.com>`). Defaults to `SMTP_USER`. |

## Formatting

Every email has the app's logo, a heading, one sentence that says what happened, panels with the details and, when `BASE_URL` is set, a button. The automatic approval email has no button, because the user has to open the NetBird app and not this one. The email fills a phone screen and is at most 560 pixels wide on a computer, and it has light and dark colours. The logo is attached to the email, so it shows without access to the app's server. Times are rendered in the app's configured **time zone / format** (the same as everywhere else). Every email declares left to right on the `<html>`, the `<body>` and the outer tables, because Outlook on the web drops the first two and would otherwise follow its interface direction. Links that a mail client adds to dates or addresses take the text colour; the app's own links set their colour with `!important`.

## Security & gotchas

- The password is **write-only** - stored on the server, never returned to the browser; an env value locks the field.
- Admin-only to configure. Saving the connection is audited as `settings.smtp`, and saving a switch or a recipient list as `settings.email-notifications`. Send-test is admin-only.
- Sends are **fire-and-forget**: a mail failure is logged and never blocks the grant/approval/denial itself.
- Uses [nodemailer](https://nodemailer.com). The transport is cached and rebuilt only when the connection settings change.

## Related

- [Access Requests](access-requests.md) - the request → approve/deny flow these emails accompany.
- [Temporary Access](temporary-access.md) - grants, expiry and revoke.
- [Telegram Notifications](telegram-notifications.md) - the approver-facing side.
