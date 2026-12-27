# Changelog

All notable changes to NetBird Control. The format is based on
[Keep a Changelog](https://keepachangelog.com/), and the project uses `MAJOR.MINOR.PATCH` versioning.

New changes go under `## [Unreleased]`. A release turns that section into `## [X.Y.Z] - YYYY-MM-DD`,
and the GitHub release for `vX.Y.Z` uses it as its notes.

---

## [Unreleased]

---

## [1.23.0] - 2026-12-27

### Changed
- **The Request Access form is no longer pushed down by your devices.** Bypassed devices moved to a
  Bypassed Devices row at the bottom of the card, which opens a panel to extend or revoke a bypass.
- **Request Bypass is always in sight when a device is blocked.** One row at the top of the card says that
  a device is blocked, also when it has not tried to connect in the last hour. With several blocked
  devices, the button opens a list to choose from.

### Fixed
- **Request Access shows an approved bypass without a reload.** The page now updates your devices every
  20 seconds, like your requests. Before, it offered Request Bypass again for a device that an admin had
  just approved.

---

## [1.22.0] - 2026-12-24

### Added
- **An email when a blocked device is approved automatically.** When an Automatic EDR Bypass rule lets a
  blocked device in, its owner gets an email that asks them to disconnect and connect again in the
  NetBird app. It is sent each time a rule approves a device, in the main account only. It is on by
  default, and you can turn it off in Settings → Email Notifications → Device Approved Automatically.

### Fixed
- **Bypassed devices are not bypassed again when NetBird fails to list them.** Automatic EDR Bypass
  treated a failed answer as "no device is bypassed", applied its rules to the same devices again and
  repeated the Telegram and audit entries. It now waits for the next sync.

---

## [1.21.0] - 2026-12-24

### Added
- **Several Ports integrations in one account.** Each one changes and closes only what is its own, also
  when two of them open ports on the same address.
- **Choose what happens when you delete an integration.** Keep what it manages, or delete it. For
  Addresses the dialog shows how many resources would be deleted.
- **Wait For Another Sync.** The syncs of one account run one after another, and this setting says how
  many minutes a sync waits for its turn (1 by default).

### Changed
- **Resources are tracked by their address.** Key Field is gone, and integrations that used it keep
  managing the same resources. An address that changes in the source is a new resource, and the old one
  is handled like any entry that disappeared.
- **A taken name no longer stops a new address.** An Addresses integration creates the resource as
  `name (address)`, and gives it the plain name once that name is free.
- **Detaching an Access Profile counts towards the removal limit.** An address that another Addresses
  integration still manages stays, and loses only the groups of the integration it left.
- **The API route that deletes an integration is replaced.** Use `DELETE /api/automations/:id/keep` or
  `DELETE /api/automations/:id/delete`.

---

## [1.20.0] - 2026-12-23

### Added
- **Ports integrations read any response.** Map the fields of your own list, or use a text file with one
  `address:port` per line. An existing Ports integration keeps working as it is.
- **Choose what happens to a port that leaves the list.** Close it, or leave it open. New addresses can
  go to one network when the list has no sites.
- **Addresses integrations keep resources up to date.** When the address or the name of a record changes
  in the source, the next sync updates the resource in NetBird. A resource that someone deleted in
  NetBird is created again while it is still in the source.
- **Existing integrations ask before their first update.** The first sync that would update or recreate
  resources stops with a warning. Open Dry Run to see every change, and press Apply Now.

### Changed
- **One form for both types of integration.** Addresses and Ports show the same settings in the same
  places, and Test shows the fields it found in the source.
- **The same removal limit for both types.** An Addresses sync that would remove more than the chosen
  share of its resources (20% by default) stops and shows a warning. Open Dry Run to review it and
  press Apply Now. This replaces the minimum number of items.
- **No added descriptions.** Resources and policies that a Ports integration creates no longer get a
  description, and a description you write on them stays.

### Fixed
- **No "Device Blocked" email for a device that is bypassed automatically.** A new phone covered by an
  Automatic EDR Bypass rule got the email although the rule let it in during the same sync. The email
  now goes only to owners of devices that stay blocked.
- **New phones get in sooner, and blocked owners hear sooner.** The app now checks a device seconds after
  NetBird reports that it was added, signed in or was blocked, instead of waiting up to about 10
  minutes for the next sync. This needs Event Streaming; without it the regular sync still does it.
- **Deleting a resource keeps access to other servers.** A policy that also leads to other destinations
  was deleted together with the resource. It now stays, without the deleted resource and its empty group.
- **An address can pass to a new server.** An Addresses integration did not add a new record when its
  address belonged to a disabled resource whose record left the source. It now creates a new resource
  and leaves the old one disabled, with its groups.

---

## [1.19.0] - 2026-12-23

### Added
- **Automation can open ports from a list.** A new Ports integration reads servers with an address and
  a port, and keeps exactly those ports open for the people of one Access Profile, also on an address
  that many servers share. The first sync runs only after you review and approve what opens. New
  addresses go to the network you chose for their site, records that need fixing are listed with the
  reason, and a sync that would close too many ports stops until you review it. Policies you added by
  hand are never changed.
- **Choose what people can request.** The Access Requests page has a new Request Limits tab for
  admins. Turn off requests for whole networks, for address ranges, or for access profiles, and list
  networks, resources and profiles that nobody can request. Approvers can still add them. Everything
  can be requested until you change it.
- **Read tenants through the public API.** `GET /api/v1/tenants` lists the MSP tenants with their status,
  plan, users and peers. It needs an API key with the new Read Tenants permission, which no existing key
  has. A plan or usage that could not be read is `null`, never 0, and the request fails when the
  tenant list is not complete.

### Changed
- **Find a port by its server.** The access request search shows each port that a Ports integration
  opened with the name of its server.
- **A tenant's API token works only for that tenant.** The app now checks with NetBird that a token
  belongs to the tenant before it uses it, on every page, change and sync. Saving a token of another
  account is refused, and so is saving while NetBird can't be reached for the check. If a tenant's
  saved token belongs to another account, the tenant can't be managed until an administrator replaces
  the token in Tenant API Access.

---

## [1.18.0] - 2026-12-18

### Changed
- **One page for every email setting.** Settings has a new Email Notifications tab that lists every
  email the app sends. Emails to users show whether they are always sent or have a switch, and the
  compliance and sign-in switches moved here from Email (SMTP). Emails to admins show their
  recipients, which you edit in one window: the weekly access review, NetBird Cloud incidents and
  address overlaps moved here from Security, and the MSP weekly digest from the Fleet Report digest
  window. Turning an alert on, its schedule and its Telegram copy stay where they were. Email (SMTP)
  now holds only the mail server connection. Saving on the new tab is recorded in App Changes.

---

## [1.17.0] - 2026-12-18

### Added
- **DNS pages.** A DNS group under Network has the NetBird dashboard's Nameservers, Zones and DNS
  Settings pages. Add nameservers from the Google, Cloudflare or Quad9 template or as custom servers, set
  match domains and distribution groups, and enable, disable or delete them. Zones holds the
  account's DNS zones with their distribution groups and search domain setting, and each zone's A,
  AAAA and CNAME records, which you add, edit and delete in place. DNS Settings picks the
  groups whose peers NetBird leaves out of DNS management. Admins and holders of Manage All Networks
  use them, also while managing an MSP tenant, and every change is recorded in App Changes. When
  NetBird does not confirm a change, the page says so and asks you to refresh before you try again.
  The Nameservers and Zones tabs of a group link to these pages.
- **Addresses from other networks are blocked.** A network refuses a resource whose address another
  network already uses, or overlaps one there, so a network editor can't reach another network's hosts
  through their own network. This covers adding, editing an address, moving, automations, Expose Docker
  Container and launch links, and applies to admins too. Resources that already overlap stay, and can
  be edited while their address stays the same. An admin can allow it for one network with **Allow
  Addresses From Other Networks** in Edit Network. An automation sync skips such items and counts them
  as blocked, and its dry run lists them as blocked.
- **Domain names are checked against other networks too.** A domain is looked up in DNS and refused
  when it resolves into another network's address, or to the same address as a domain there. An IP or
  range that another network's domain resolves to is refused too. When DNS doesn't answer for the new
  domain, nothing is saved. A domain that doesn't exist yet is allowed.
- **Email alerts for addresses used in more than one network.** Every 15 minutes, the app looks for
  resources in different networks that share an address, overlap, or resolve to the same address. It
  emails each new overlap once to the recipients in **Settings → Security → Address Overlap Alerts**,
  for the main account and every MSP tenant. The first scan only records the overlaps that already exist.
- **Only admins and Manage All Networks holders can add a wildcard address.** A network editor sees
  why in the address field. Automations may still add wildcards, and an existing wildcard resource can
  still be edited while its address stays the same.

### Changed
- **Manage All Networks covers DNS.** The permission now also manages the account's DNS:
  nameservers, zones and records, and DNS settings.
- **The address check refuses the write when NetBird can't list the resources.** Before, a failed read
  skipped the duplicate check and let the resource through.

### Fixed
- **An automation item the address check refuses, or can't check, no longer stays pending.** Before,
  the next sync could adopt a matching resource for an item that had already left the source.
- **Editing a network no longer resets an address setting another admin changed meanwhile.** Edit
  Network sends only the settings you changed.

---

## [1.16.0] - 2026-12-17

### Added
- **Column settings in the NetBird tables.** Peers, Users, Groups, Policies, Networks, network
  resources, routing peers, posture checks and MSP tenants have a column settings button that shows, hides
  and reorders columns. Each table keeps its own choice, and Reset brings back the default columns.
  The rows per page menu stays as it was.
- **Newer systems in the OS posture check.** The operating system check offers iOS 26 and 27,
  macOS Tahoe 26 and Golden Gate 27, and Android 17.

### Changed
- **Table columns fit their content.** Columns take the width their content needs, and long names
  are shortened to the column. A group cell shows the groups that fit, then "+N", or "N Groups" when
  none fit. On phones, a list of several groups shows as "N Groups".

---

## [1.15.1] - 2026-12-16

### Fixed
- **System Health reads NetBird Cloud status again when nothing is wrong.** status.netbird.io leaves
  the incidents list out of its answer when no incident is open, and the page showed Status Unknown.
  Such an answer now reads as no open incidents. An answer without the list while the page reports a
  problem still reads as unknown, so it never sends a false "resolved" alert.

---

## [1.15.0] - 2026-12-15

### Added
- **Bookmarks in Remote Access.** An admin can show a server as a bookmark, so users open it with one
  click instead of typing its address. Each user sees only the servers they can reach. See Settings →
  Remote Access → Connection Settings.
- **Settings for a specific server in Remote Access.** An admin can give a server a fixed RDP
  resolution, and have its sign-in form filled with the signed-in user's name (or the same name for
  everyone) and an RDP domain, so users type only their password. See Settings → Remote Access →
  Connection Settings.

---

## [1.14.0] - 2026-12-15

### Changed
- **Emails are readable on a phone.** Every email now fits the width of the screen at full text size
  instead of being shrunk, with a larger heading, the details in their own panel and one clear
  button. Emails have a dark version for mail apps in dark mode. The MSP Weekly Digest shows a block for each
  tenant instead of a ten-column table.

---

## [1.13.0] - 2026-12-07

### Added
- **Images for Arm servers.** The app and remote browser images are now published for `linux/arm64` as
  well as `linux/amd64`, so NetBird Control runs on Arm hosts such as Ampere servers. Docker pulls the
  right one for the host by itself.

---

## [1.12.0] - 2026-12-06

### Added
- **An email when a user signs in to NetBird.** When a user signs in on a device or adds a new
  device, they get an email with the device, location, IP address and time, so they can spot a
  sign-in that wasn't theirs. A device reconnecting does not send it. It is off by default: turn
  it on in **Settings → Email → Email users when they sign in to NetBird**.
- **A warning when NetBird events stop arriving.** The webhook receiver now records when it last
  accepted a delivery. When the Event Streaming integration is on but no delivery has arrived for
  12 hours, Home, Troubleshoot, System Health and Settings → Webhook say so. Change the number of
  hours, or turn the warning off with 0, on the Activity Events card. A failing Traffic or Audit
  Events API pull shows on the same places. Before, a proxy that redirected the webhook stopped all
  events for hours while the page still said **Active** and System Health said **All Healthy**.

### Changed
- **The app now uses NetBird's own dashboard design.** Every page is rebuilt on the code of
  NetBird's dashboard (`netbirdio/dashboard`, AGPL-3.0), so the header, sidebar, tables, filters,
  dialogs and phone layouts look and work like the NetBird dashboard. Each page keeps what it could
  do before. The image ships that code's licence and a list of every change made to it under
  `/app/licenses/netbird-dashboard/`, and the version number at the bottom of the sidebar links to
  the source of the running release.
- **The sidebar is grouped like NetBird's, and some pages moved or were renamed.** Old links and
  bookmarks open the matching new page.
  - Activity is now **Traffic Events**. It shows one row for each flow with a count, and the row
    opens to show its events.
  - Admin is now the **Audit Logs** group: App Changes, NetBird Events, IP History and
    Notifications.
  - **Access Management** and **Operations** are groups with one page for each section. Operations
    → Remote Access is now **Remote Access Health**.
  - **Request Access** is a page of its own, and Tenants has a **Fleet Report** page.

### Removed
- **Images no longer carry the `netbird-control.compose-sha256` label.** The
  `netbird-control.rollout-from` label stays.

### Fixed
- **Emails stay left to right in a right-to-left mail client.** Outlook on the web with a Hebrew
  interface showed them right to left, with labels on the wrong side and full stops at the start of
  sentences. Dates and addresses that a mail client turns into links keep the text colour, and the
  card borders are neutral greys that stay visible in Outlook's dark mode.
- **Settings → Email can be saved when SMTP comes from `SMTP_*` environment variables.** Before,
  the page hid **Save**, so the notification switches could not be changed.
- **Settings → Webhook no longer shows another account's integration as Active.** The check now
  matches this account's exact receiver path, so a tenant whose integration points at the main
  account is not counted. An integration on another host is watched for silence only after it has
  delivered, so another app on the same NetBird account does not warn. A NetBird error now shows
  **Unknown** instead of **Not Configured**.
- **The last result of the Traffic and Audit Events API pulls survives a restart** and is the same
  on every instance.
- **Remove or keep a reverse proxy service's password or PIN.** The Edit dialog of a service with
  a password or PIN now has **Remove**, and saving the service without typing the secret again
  keeps the current one. Before, the dialog offered only **Add**, and any save of such a service
  failed with "a password is required".
- **A new reverse proxy service is never public before its protection applies.** Add Service and
  Expose Docker Container now send the authentication and access rules in the create request.
  Before, the service was created open and protected by a second request, so a failure or a closed
  tab in between left it public. Malformed protection is refused instead of read as none, and the
  audit entry names the protection that was applied.

---

## [1.11.0] - 2026-11-30

### Added
- **Choose the remote browser's search engine.** Settings → Remote Access → Remote Browser has a
  **Search Engine** choice: Google (the default), Bing or DuckDuckGo. The address bar searches with
  it, users can't change it in the browser, and a change applies to open browsers too.

---

## [1.10.1] - 2026-11-29

### Changed
- **update.sh puts the remote browser's host files in place.** The browser image now carries
  `remote-browser/seccomp.json` and `remote-browser/resolv.conf`, which Docker reads from the
  deployment folder. `update.sh` copies them from each new browser image before it updates the
  browser containers, and says when it replaces a copy that differs.

---

## [1.10.0] - 2026-11-29

### Added
- **Web sessions: a remote browser for public websites.** A new **Browser** choice on the Remote
  Access page opens Chromium in the portal. Websites see the office's address, because the browser
  goes out through a route the app creates through the routing peers you choose; it never reaches
  private or internal addresses. A disconnected browser keeps running for 15 minutes (a setting) and
  can be resumed. Each user may have one browser open at a time, and a new browser opens on a start
  page you choose (both settings). Downloads, uploads, printing and developer tools are blocked, and each new
  connection is recorded. Anyone with the Remote Access permission may open one.
  Pasting Hebrew text is not supported yet. Needs the new `remote-browser` Compose profile and
  image: setup in docs/remote-access.md.
- **Files in the remote browser.** Two settings, both off by default: **Files In The Browser** lets
  the browser download files and upload them to websites, and **Transfer Files To And From
  Computers** adds Download and Upload in the session bar's new **Files** panel. Each browser has
  2 GB for its files (a setting, 1 to 10 GB), and its files are deleted when it closes. Files that
  land in the browser and every transfer and delete are recorded. A reverse proxy must allow 1 MiB
  request bodies on the upload route (8 MiB recommended): see docs/remote-access.md.
- **Show in folder shows the downloads.** With **Files In The Browser** on, **Show in folder** on
  a download in the remote browser opens a **Downloads** window with the browser's files, instead
  of a blocked page. A file can be dragged from it onto a website. **Open** shows a PDF or another
  file the browser can display in a tab, from the browser's own folder only, and selects other
  files in the same window. The browser's file dialogs open in its downloads folder and have a
  **Downloads** shortcut.
- **Light and dark.** The session bar, its menus and its panels follow the portal's light or dark
  theme. A new remote browser opens in the same theme, with a dark toolbar, menus and file windows
  in dark, and websites are told the user prefers dark.
- **A language for the remote browser.** The new **Browser Language** setting (English or
  Hebrew; default English) sets the language of the browser's menus and the language
  websites are asked for. It applies to browsers opened after the change.
- **The Browser Gateways' host isolation rules come as a script and a systemd unit.**
  `netbird-docker-compose-files/remote-access-isolation` holds a script that sets the rules and a
  unit that runs it before Docker starts, so the rules survive a reboot. They now block the
  private and special-purpose IPv4 ranges and the host's other Docker bridges, not only the ranges
  you listed by hand, and touch only the gateways' own subnets. They are in the `mangle` table,
  which Docker and ufw (with its default settings) leave alone, and every run ends with a check of
  the active rules. **Before you install them:** they also block a self-hosted NetBird server at an
  internal address, even if an `ACCEPT` rule of yours allows it. Requirements, installation and
  checks: docs/remote-access.md.
- **Add to the home screen.** The portal can be added to a phone's home screen and opens there in its
  own window, without the browser's address bar.

### Changed
- **Remote Access status moved to Operations.** A new **Remote Access** tab in Operations shows the
  gateways' health and warnings, the remote browser gateway, the servers open right now, the active
  sessions, the open remote browsers and the servers launch links added. Settings → Remote Access
  keeps only the settings and one status line.
- **`docker-compose.yml` changed: copy it to the host, and update this release by hand.** The
  repository's file is now the host's file, for a host that runs Traefik on an external `traefik`
  network: it publishes no port, has no `container_name`, and runs
  `ghcr.io/shlomiporush/nbcontrol:${VERSION}` on the host name in `DOMAIN`. In `.env`, set `VERSION`
  and `DOMAIN`, and remove `TAG` and `PORT`. The image now brings its health check (every 5 seconds)
  and the drain label `docker-rollout.pre-stop-hook`, so the Compose file needs neither. This release
  is updated by hand once (docs/deployment.md, "Updating by Hand"; an install that runs under
  another Compose project name first follows "Moving an Existing Install to the Project Name"
  there); later releases roll out without downtime. `scripts/update.sh` no longer has `SETTLE_SECONDS`, and no longer asks for a Traefik
  health check label.
- **Release images say whether they can roll out beside the running release.** Each image carries
  the labels `netbird-control.compose-sha256` (the hash of the repository's `docker-compose.yml`) and
  `netbird-control.rollout-from` (the oldest running release it may run beside), for a
  zero-downtime rollout with docker rollout. A version tag is never replaced: a re-run of a failed
  release no longer builds an image that exists, and a deleted image of a published release is
  restored, not rebuilt. What the host's Compose file needs, and how to update by hand:
  docs/deployment.md.
- **Updates roll out without downtime.** The old and the new container can now run together for
  as long as an update takes: background work, notifications and the Telegram webhook stay on one
  instance; changes to one user, grant, automation, access request or device bypass are coordinated
  across instances; a user block, delete or EDR bypass is recorded before NetBird is asked, so a lost
  answer never loses it; settings changed on one instance apply on the other from its next request;
  the sign-in idle timeout is the same on both; a stopping container finishes its running jobs; and
  a tab from the old release reloads into the new one when it needs a file only the old one had.
  Schema changes are now numbered migrations, so a start with nothing to migrate changes nothing in
  the database. **This release itself is updated with a short downtime** (its rollout-from is its
  own version); the releases after it roll out without downtime. Use a rollout timeout of at least
  300 seconds: docs/deployment.md.
- **autoheal can recover guacd after its gateway restarts.** A restarted gateway leaves guacd in the
  old network namespace, unhealthy and unreachable until it restarts too. Both guacd services now
  carry the label `autoheal=true`, so a host that runs
  [autoheal](https://github.com/willfarrell/docker-autoheal) with its default label restarts them.
  Without autoheal the label does nothing.
- **Remote sessions on a phone.** RDP from a phone now asks for a desktop-sized screen at 100% scaling
  (720 pixels on the short side) instead of the phone's own resolution and scaling, which gave Windows
  a desktop about 400 pixels wide. The pointer works like a touchpad by default, with a visible
  pointer, two-finger scrolling and right click, and a **Zoom** button; **Direct Touch Mode** stays in
  **More**. The keyboard button opens the phone's keyboard in one tap, the session ends where the
  keyboard starts, and a row above it adds Esc, Tab, Ctrl, Alt, Win, the arrows and Del. Over SSH a
  finger scrolls the terminal's history and a tap opens the keyboard.

### Fixed
- **During an update without downtime, only the leader cleans up the Remote Access groups.** The
  instance that was not running the background jobs could also remove members added outside the
  app, and its write could undo a target change the leader had just made. Now only the leader
  does it.
- **A block or delete of a user that NetBird did not answer is no longer reported as done.** The
  app now reports the failure and keeps the user's access closed until NetBird shows the change.
- **Restoring settings is all or nothing.** A restore that failed part way could leave some
  settings and tables restored and others not; now it changes nothing when any part fails.
- **Replacing a tenant's token no longer leaves a moment without a valid one.** The new token is
  saved before the old one is revoked, and an old token whose revoke failed is revoked again later.
- **A stop no longer skips a day's digest, backup or retention purge.** These were marked done
  before they ran; they are now marked done only after they ran.

---

## [1.9.1] - 2026-11-24

### Added
- **NetBird Cloud status on Troubleshoot.** The Troubleshoot page, which every user can open, now starts
  with NetBird Cloud's state: the same banner as the **Overview** while NetBird reports an incident or a
  degraded service, and otherwise a short line that says there are no known issues, or that the status
  page could not be read. Someone checking a connection problem sees right away whether NetBird itself
  is the cause.

---

## [1.9.0] - 2026-11-24

### Added
- **NetBird Cloud status.** The app reads [status.netbird.io](https://status.netbird.io/) for accounts on
  NetBird Cloud. While NetBird reports an incident or a degraded service, the **Overview** shows a banner
  with the affected services, NetBird's latest update and a link to the incident. **Operations > System
  Health** shows the overall state, every service and the open incidents, or says when the page can't be
  read. Admins get an alert when an incident opens and when it closes, in the Security Alerts Telegram
  topic and to optional email recipients. The first check after an update only records what is already
  open, so it sends nothing. **Settings > Security > NetBird Cloud Status** turns the check and the
  alerts on or off (both on by default) and holds the email recipients.

---

## [1.8.0] - 2026-11-24

### Added
- **The public API in the app's API reference.** The interactive reference at `/api/docs` (admins
  only) now lists `POST /api/v1/remote-access/launch` first, with every field (`createResource`
  included), the API key sign-in (**Authorize**) and the answers and error codes. **Settings > API
  Keys** links to it (**API Documentation**).
- **The launch API can create a missing resource.** A launch request with `"createResource": true` and the
  new API key permission **Create Missing Resources** (`remote-access:create-resource`) adds a public
  server that NetBird has no resource for, as a temporary host resource. In **Settings > Remote
  Access > Servers From Launch Links**, the **Choose Network** window creates the network for them
  (**Create New**: `Remote Access Resources (<application name>)`, with the routing peers you
  choose), or takes a network that has no resources (**Use Existing**; **Clear In Networks** links to
  a network that still has some). The app never deletes such a network: a failure says what to do. You also
  choose a Shared **Access Profile**: the servers join its group, and its policy decides who reaches
  them; the app never creates a policy. While chosen it can't be deleted. While creating is on, or servers
  launch links added are still in use, the stored network stays open to the gateway and out of
  access requests, recurring access, auto-approval and automations. **Change Network** and **Stop
  Using This Network** replace or clear it while none are in use; they change only this setting,
  never anything in NetBird.
  Only public IPv4 addresses (a host name
  only when every address it resolves to is public), never one on the blocklist, and at most the
  configured number at a time (50 by default). The answer says whether the request made the
  resource (`resource.created`), and a refusal after the resource was made says so
  (`resourceCreated`). The leader removes such a resource once its hold time has passed and no
  session uses it, and keeps one that someone changed. An admin can delete any of them (the resource
  only), or the whole network (adding servers is turned off first, and the setting lets go of it),
  from the Networks pages, and only an admin can change the network's name, description and routing
  peers. The app changes that network's servers no other way,
  and the Networks page labels it **Managed By Remote Access**. Off by default: turn
  it on only after every instance runs this version. A settings import never turns it on.

### Changed
- **A more polished look across the app.** Dialogs, Home, the Settings tabs and the panels on
  the other pages now use the finish of the Remote Access page: softer corners, soft shadows and
  an orange icon tile. Page titles use one bold style, the side menus of Settings, Operations and
  Access Management show the open section more clearly, and empty lists show their icon in a tile.
  Tables and the page layout are unchanged. Links that look like buttons are now one control each,
  so the keyboard stops on them once. A few narrow-screen overflows (the Network tabs, the Admin
  audit cards on phones, the Blocklist header) and three secret fields that were too narrow are
  fixed.
- **Browser sessions count policies with posture checks.** Remote Access and the launch API now
  accept a policy that has posture checks like any other policy. The checks themselves are not
  applied to a browser session, because they run on the NetBird client and a browser session has
  none. The `POSTURE_REQUIRED` refusal is gone. Sign-in, an unblocked user, a policy that opens the
  port and drop rules still apply. Access Check still shows such access as **Authorized If Posture
  Checks Pass**, which is what the NetBird client gets.
- **The exit node's isolation survives reboots and covers all private ranges.** The reference
  exit node (`netbird-docker-compose-files`) now comes with a script and a `docker.service`
  drop-in in `exit-node-isolation/` instead of one manual `iptables` rule, which was lost on
  reboot. The rules block the exit node from the private IPv4 ranges (RFC 1918), the shared
  address space and 9 other reserved ranges listed in the script, and from its own VM. They
  match its bridge interface (now pinned as `br-nb-exit`, with IPv6 off), and are in place
  every time before Docker starts. The Compose project name is pinned too, and the exit node
  uses public DNS servers, so its lookups never reach an internal DNS server. If you run the
  reference exit node, stop it, install the rules and start it again as described in
  `netbird-docker-compose-files/README.md`.
- **Dependency updates** since 1.7.0: `ws` and `nodemailer` in the backend, and `lucide-react` in the
  frontend.

### Fixed
- **A bulk resource delete that fails for some rows says so.** On a network's page, **Delete** of
  selected resources used to clear the selection even when NetBird refused some of them. Now the
  rows that couldn't be deleted stay selected, and the page names them with the
  reason, for example "2 resources couldn't be deleted: Web: used by a policy".
- **An Access Profile in use can no longer be deleted, and its NetBird group and policy are no
  longer destroyed by other changes.** Delete used to remove the profile's group and policy
  whatever used them. Now a profile that has resources or peers, is referenced in NetBird, or is
  used by a grant, a recurring rule, a pending request, an auto-approval rule, a network default,
  an automation or Remote Access launch links can't be deleted: the Delete button is muted and **Can't Delete Profile** lists
  the uses. When NetBird doesn't confirm removing an unused profile's group or policy, the page says
  which one to delete in NetBird. Deleting a profile's last resource no longer deletes the profile's
  group and policy. Saving a resource's Access Control tab updates its existing policies in place
  instead of deleting and recreating them, so a profile's policy keeps its id; removing a profile's
  policy there is refused, and the profile follows a change made to it there or on the Policies page.
  Saving a
  network default, an automation, a recurring rule, an auto-approval rule, a grant or a request
  with a profile that no longer exists is refused. See
  [Access Profiles](docs/access-profiles.md#deleting-a-profile).
- **Deletes that NetBird doesn't answer are no longer counted as done.** A resource, network or
  policy change without an answer (or with a server error) says NetBird didn't confirm it. An
  automation keeps tracking a resource until the delete succeeded or NetBird confirmed the
  resource is gone in the network the automation recorded; Repair changes nothing when it can't
  read a network. A move whose delete got no answer is never rolled back: it keeps the copy and
  says to check whether the original is still there.

### Security
- **A browser session can no longer exhaust the server's memory with Pings.** `ws` 8.23.0 fixes a
  denial of service: a peer that sent Ping frames without reading the answers made the server keep
  them in memory until the process stopped. Opening a Remote Access session takes a signed-in user,
  so an anonymous client could not reach it. Update if you use Remote Access.

---

## [1.7.0] - 2026-11-24

### Added
- **Add a missing server as a resource.** When the Remote Access check finds that nothing in
  NetBird covers the address, and the user may edit a network that Remote Access uses, the page
  offers **Add As Resource** on the failed step. It opens a modal: the network (when there is more
  than one to choose from), then the same Add Resource form as the Networks page, filled in with the
  address. After the save, the page checks the server
  again and shows **Ready To Connect**; it never opens a session by itself. Troubleshoot offers the
  same button for an address that nothing in NetBird covers. The save uses the network's own
  permission, blocklist and duplicate checks.
- **Clear answers when a new resource is only partly saved.** If the resource was added but not all
  of its access rules were, or NetBird didn't confirm the save, or the answer never reached the
  browser, the Add Resource form says so, keeps **Create** off and links to the network. A resource
  whose access rules failed is recorded in the audit log as created, with `policiesSaved: false`.
- **Service status on the connect page.** One line shows whether NetBird and the Browser Gateways
  are online (one item for all gateways: Online, Offline or Partly Online), with a refresh button. It is checked when the page opens, when a check starts and
  when you press refresh, never on a timer.

### Changed
- **The sidebar is grouped by topic.** Under Home and Activity, pages sit in **Identity**,
  **Network**, **Access** and **Administration**. A group with no page you may open is not shown.
- **Shorter connection step names.** The steps read **Checking Path**, **Opening Route To Server**
  and **Connecting To Server**.
- **Clearer error messages when a connection fails.** Remote Access says in plain words what went
  wrong and what to do next, for example "NetBird has no resource for this address. Check the
  address, or ask an administrator to add it as a resource." A launch link that failed now says to
  start the connection again from the system that sent you, since the link is used up.

### Fixed
- **A session limit reached at the last moment now shows a sentence, not a code.** The page showed
  `TOO_MANY`, and also used it when the limit for all users was full. It now says which limit was
  reached. A host name whose resource was removed while a session opened showed
  `NO_DOMAIN_MATCH`; it now says that NetBird has no resource for the name. An answer without a
  message (such as a proxy's 502) no longer shows as `HTTP 502`.
- **Actions in a tenant use the tenant's own API token.** The MSP Provisioning Token is used in a
  tenant only to create or renew that token and to send invitations. The main API token is no longer
  used in a tenant: a tenant without its own token can't be managed until an administrator creates one
  (Tenants, the key icon). Each token is checked against the account it answers from before it is
  used. When the check fails, nothing is sent and the action says why. The data-retention purge now
  also runs for a tenant without a token.

---

## [1.6.0] - 2026-11-19

### Added
- **Special keys in a session.** A menu in the session bar sends the key combinations the local
  system keeps for itself or a phone has no key for: over RDP Ctrl+Alt+Del, the Windows key,
  Alt+Tab, Task Manager, Run, Lock, Alt+F4 and Print Screen; over SSH Ctrl+C, Ctrl+D, Ctrl+Z,
  Ctrl+L, Esc and Tab. It replaces the Ctrl+Alt+Del button.
- **An on-screen keyboard.** The official Guacamole on-screen keyboard opens at the bottom of a
  session, with Ctrl, Alt, the Windows key, function keys and arrows. On a phone or a tablet the
  device's own keyboard can type into the session as well, in any language.
- **Touch control.** On a touch screen a tap clicks and a long press right-clicks; a tap followed
  at once by a touch that moves drags.
- **Screenshot and SSH text size.** The session bar's More menu saves the remote screen as a PNG,
  and over SSH it makes the terminal text smaller or larger.

### Changed
- **Remote Access opens as a page of its own.** The page no longer shows the portal's sidebar and
  top bar: one centered card holds the connection form, with **Back To Portal**, the theme switch
  and the account menu above it. RDP and SSH are now two buttons instead of a list, and the large
  heading steps aside while a connection is checked. The address stays `/remote-access`, so launch
  links keep working, and open sessions stay open while you move between this page and the portal.
- **The rest of the connection flow has the same look.** The SSH sign-in, a failed check, and the
  session view's cards (connecting, the server asking to sign in, a failed sign-in, a connection
  that failed, a session that ended) are now one centered card each, with a short heading, large
  fields and full-width buttons; while a session connects or signs in, its card also names the
  server. On the page, Try Again runs the same connection again instead of going back to the form.
- **The session bar floats above the session.** It is a rounded bar at the top center with the
  tabs, the session tools and Disconnect, and it still hides itself, shows from its handle and can
  be pinned. The NetBird mark at its start is the way back to the portal. Pinned, the bar now stays
  on top of the session instead of moving the session down, so the remote screen keeps the whole
  window. The Clipboard panel is larger, has no explanation text and opens right under its
  button. The browser's right-click menu no longer opens on the Remote Access page or in the
  session view, except in text fields.
- **A connection checks Remote Access itself first.** The new first step, **Checking
  Environment**, shows when Remote Access is not ready, instead of reporting it under Checking
  Permissions. While it is getting ready after a restart or a change (about a minute), the page
  waits and checks again by itself, for about two and a half minutes, with a way to cancel; when
  NetBird can't be reached, the step fails at once. A launch link also waits until Remote Access is ready
  before it is used, so it is normally not spent while Remote Access is getting ready (a change
  that starts at the very moment it opens still uses it up, with a message to open it again); a
  link that gave up waiting stays in the address, and reloading the page tries it again. An
  access refusal is never reported from data that changed during the check.

### Fixed
- **A NetBird rate limit no longer fails a bulk change at the first refusal.** When NetBird answers
  "too many requests" (HTTP 429), the app pauses all its NetBird calls and sends the call again, up
  to 5 attempts. The pause follows NetBird's `Retry-After` when present (at most 10 minutes),
  otherwise it backs off exponentially with jitter. A change waits at most 30 seconds and a page
  read at most 5 seconds; a call that cannot wait out the pause is not sent and fails at once. If
  NetBird still refuses, the action fails the same way it did before, and a background job
  continues on its next run. Timeouts, network errors and server errors are not retried.
- **A NetBird answer cut off in the middle no longer leaves the action waiting forever.** When the
  connection closes while NetBird sends its answer, the call ends as a network error.

---

## [1.5.0] - 2026-11-18

### Changed
- **Remote Access opens a server to the Browser Gateway only when someone connects to it.** The
  selected networks now only say which resources may become targets. A resource joins its gateway's
  target group when a user who may reach it starts a session, and stays for **Keep Opened Servers
  Available For** (Settings → Remote Access, 10 hours by default, 1 to 72); an open session keeps
  it. The session start adds the target group to that one resource (never by rewriting the group's
  list), and only while the resource still has the network, address and type it was checked with.
  The session waits until the route has reached the gateway (2 seconds after the resource was
  added, shown as **Opening The Route To The Server**), then is approved again from a fresh read of
  NetBird before it opens, with the gateway's policy opening the port. The checks before a session
  write nothing to NetBird, and refuse a session when the gateway's policy is missing, disabled or
  doesn't open the port. The target sync never adds a resource: it takes out every member without
  a valid hold for its current network and address, also while Remote Access is turned off, and
  deletes holds that expired (and, after 10 minutes, holds whose resource is not a member). A
  session closes at the next check when the gateway has no real route to its resource any more,
  or the resource got another network or address. Resource edits never add a target group, and keep one only while the network is
  selected and the address doesn't change; new or moved resources never get one. The first sync
  after the upgrade takes the whole networks that 1.4.x put into the target groups out, in one
  write per group. To roll back, use 1.4.1, not
  1.4.0.
- **The gateways keep their NetBird connections open** (`NB_LAZY_CONN=false` in
  `netbird-docker-compose-files/docker-compose-remote-access.yml`). With lazy connections, the first
  session to a server that was just opened woke the server's routing peers, and NetBird switched
  between them in the middle of the connection, so that first session failed. Now the gateway opens
  its tunnels to a server's routing peers as soon as the route arrives. **Upgrade:** take the new
  compose file and re-create the gateway containers and their guacd containers.
- **A policy that points at a Browser Gateway target group no longer gives a user access** through
  it. A drop rule through such a group still blocks.
- **A read-only instance** (`NETBIRD_READONLY=true`) connects only to servers that are already open
  to the gateway, and says so for any other. It checks and approves a session start the same way as
  any instance, without writing to NetBird.

### Added
- **Settings → Remote Access lists the servers open to the gateways**, as in use or with the time
  they close.

---

## [1.4.1] - 2026-11-18

### Fixed
- **Opening a large network to Remote Access no longer takes a NetBird request per resource.** The
  target sync read and wrote every resource separately, so a network with hundreds of resources
  failed part way with "too many requests" and left NetBird half updated. It now reads each
  Browser Gateway target group and writes it as a whole, whatever the number of resources, and
  writes nothing when a group is already right. When a resource changes in NetBird during the
  sync, it reads again and writes once more; if NetBird still differs, or the write's answer is
  not a success, new sessions wait for the follow-up sync about 90 seconds later. A resource in a target group that no open network
  accounts for is now taken out too, and so is a device: target groups hold resources only, and
  every write to one leaves it without devices. Each write is recorded in the audit log with the
  resources it added and removed.

---

## [1.4.0] - 2026-11-17

### Added
- **Updates without downtime.** `scripts/update.sh` updates the app with the docker rollout plugin:
  the new container starts beside the old one, and the old one is removed only once the new one is
  healthy. It finds the NetBird Control services of the Compose project by their image and leaves
  every other service alone. The deployment needs a reverse proxy, a drain label and a few other
  settings, listed in the README under "Upgrading Without Downtime". When one is missing, the
  script recreates the app with a short downtime and says why. The first update to this version
  always recreates the app. The image tag can come from `TAG` or `VERSION` in `.env`, and the
  script's settings are at its top.
- **System Health shows whether this instance runs the background jobs** (leader or standby).

### Changed
- **Only one instance runs the background jobs.** The instance that holds a PostgreSQL advisory
  lock runs the schedulers, the start-up recovery and the Remote Access target sync. Another
  instance waits and takes over once the first one exits. The lock needs a direct PostgreSQL
  connection or a pooler in session mode, not a transaction-mode pooler such as PgBouncer in
  transaction mode.
- **The app shuts down cleanly on `docker stop`.** It stops starting jobs and remote sessions,
  closes open remote sessions with a reason, sends the Telegram messages it can, lets requests in
  flight finish and exits within 8 seconds.
- **A start waits at most 5 seconds for a table lock** when it updates the database schema. If a
  long query holds the table, the start fails and Docker tries again, instead of blocking every
  query on that table.

### Fixed
- **Clearing the NetBird API URL or token, or the webhook token, in the database now also clears
  it in memory when the settings are read again,** for example after a settings import.

---

## [1.3.1] - 2026-11-13

### Changed
- **The Browser Remote Access compose file moved.** It was `docker-compose.remote-access.yml` in the
  repository root and is now `netbird-docker-compose-files/docker-compose-remote-access.yml`. If you
  run the Browser Gateways, change the old path to the new one wherever you use it: in `-f`, in
  `COMPOSE_FILE`, and in your own scripts. Run it from the repository root, after the main file:
  `docker compose -f docker-compose.yml -f netbird-docker-compose-files/docker-compose-remote-access.yml up -d`.
  The project name, volumes and networks stay the same, so the gateways keep their NetBird identity.
  `netbird-docker-compose-files/README.md` describes every Compose file in that folder.
- **Dependency updates** since 1.3.0: `nodemailer` and `express-rate-limit` in the backend, and
  `lucide-react` 1.x, `react-day-picker` 10, TanStack Query, React Router and the Vite React
  plugin in the frontend.

### Removed
- **The one-shot `db-password-check` container is gone from `docker-compose.yml`.** It only stopped
  the database container from starting with the old `.env.example` password, and stayed behind as an
  exited container. The app still refuses to start with that password, a missing one, or an empty one.
  An install that ran it keeps the exited container after the upgrade. Once the upgraded install is
  up, list the check containers with their Compose project:

  ```sh
  docker ps -a --filter label=com.docker.compose.service=db-password-check --format 'table {{.Names}}\t{{.Label "com.docker.compose.project"}}\t{{.Status}}'
  ```

  Then remove the one of the install you upgraded, by the name in the first column:
  `docker rm <name>`. `docker rm` does not remove a running container.

  Do not use `--remove-orphans` for this unless your command includes every compose file you run:
  it also removes the Browser Gateways when the remote access file is left out.

---

## [1.3.0] - 2026-11-12

### Added
- **Browser Remote Access (RDP and SSH).** Users open sessions from the new Remote Access page,
  with no NetBird client on their device or on the server. Sessions go through the Browser Gateway,
  a NetBird peer with Apache Guacamole's guacd that runs next to the app
  (`docker-compose.remote-access.yml`, added on top of the main compose file; existing
  deployments are unchanged without it). A user reaches only servers their own NetBird access
  already reaches, on ports their policies open. Policies with posture checks do not count. Every
  open session is checked again each minute and closes when access ends. Sessions appear on the
  Activity page. Off by default; turn it on in **Settings → Remote Access**. The host firewall rules
  in [docs/remote-access.md](docs/remote-access.md) are required.
  - **Host names.** A user can type a host name. A name of a NetBird domain resource is checked
    against that resource's policies and connects through the optional names gateway (profile
    `remote-names`); any other name is looked up and each address is checked like a typed one.
    A pasted link keeps only its host, and its port moves to the port field.
  - **Tabs.** Several sessions stay open as tabs in one full-screen view and keep running while the
    user moves around the portal. The session bar hides itself and comes back from its handle at
    the top; pinned, it stays and the session moves down below it. Copy and paste work both ways
    where the browser allows it. Sessions Per User defaults to 5.
  - **Sign-in retry.** A wrong user name or password shows the sign-in form again in the same tab
    instead of ending there. Password fields can show what was typed.
  - **Request Access.** When a user has no access to a server, Request Access opens with that
    server's resource already chosen.
  - **Display settings.** Settings → Remote Access sets the RDP colors, keyboard layout, font
    smoothing and desktop effects, and the SSH font size and colors. RDP sessions default to full
    color with font smoothing on. On a scaled screen (125%, 150%) the session uses the screen's
    real resolution, so it stays sharp.
  - **The gateway's objects belong to the app.** Resource edits, grants, recurring rules and
    routing peers can't add, remove or reuse the Browser Gateway groups, policies or peers, and
    setup never takes over an existing group or policy with one of their names. Wildcard domain
    resources and special addresses (loopback, link-local, NetBird peers, multicast, the gateways'
    own networks) are never targets. A policy rule whose source the app can't read blocks sessions
    until it is changed. After a restart, new sessions wait about a minute and a half.
  - **Members added outside the app are removed.** A user, or a device a user enrolled, that
    someone adds to a Browser Gateway group in the NetBird dashboard is taken out again when the
    app next reads users or devices; each removal is in the audit log. The Groups page,
    invitations and setup keys can't add anyone to these groups, rename them or delete them.
  - **The gateway's objects carry the installation name**, from the Application Name in
    **Settings → General**, such as *Browser Gateway (NetBird Control DEV)*, so installations that
    share a NetBird account never collide. Existing objects are renamed on the next save.
  - **What the browser may send.** The app passes to guacd only input, the screen size, the
    clipboard and the sign-in values that guacd asks for. The server address and port never come
    from the browser. A browser message is limited to 16 KiB; a larger or malformed one closes the
    session.
- **API keys and a public API.** Admins create API keys in **Settings → API Keys**. A key does only
  what its permissions allow, can be limited to addresses and an expiry date, is shown once, and is
  stored only as a hash. The audit log records keys being created and revoked, every connection
  link a key makes or that is opened, and link requests it refuses (collapsed per key and error
  code). The first action,
  `POST /api/v1/remote-access/launch`, lets another system, such as a customer file, open a browser
  RDP or SSH session with stored credentials: it returns a one-time link that expires after five
  minutes, the credentials never reach the browser, and the user's own access is checked as for a
  manual connection. See [docs/api.md](docs/api.md) and
  [docs/remote-launch-integration.md](docs/remote-launch-integration.md). Each client address may
  make 300 public API calls a minute, counted before the key is checked, so guessed keys can't
  flood the database; each key may make 30.
- **Access Check.** A new section in Access Management answers two questions from a fresh read
  of NetBird: is this user authorized for a resource or a network, and who is. The answer uses
  the same authorization model as Remote Access: the user's groups, their devices' groups and All
  (temporary-grant groups only while the grant is valid) against the policies, with drop rules
  winning and Browser Gateway policies never granting; a policy with posture checks makes it
  "Authorized If Posture Checks Pass". It names the policy, group and ports behind the answer, and
  needs no device. Collapsed Device Details show what each device can reach right now, following
  what NetBird enforces (each device's own groups, the most specific route when resources overlap,
  accept rules minus drop rules on the routing peer), and why a device cannot connect (compliance,
  an expired sign-in, a blocked user). A temporary grant that has ended but is still in NetBird is
  flagged there. Admins and holders of Manage Temporary Access, Manage All Networks
  or Troubleshoot All Peers can use it, and Tenant Support users inside a tenant. The user page has
  a **Check Access** button and the resource editor a **Who Has Access** button. It is not part of
  the public API.


### Changed
- **A revoke now marks the temporary grant before it touches NetBird**, and the mark is never
  cleared. Browser Remote Access does not count a grant once its revoke has started, even if the
  revoke fails. On upgrade, active grants with a recorded error are marked once.
- **Correct credentials always work from an address that failed too often.** The webhook receivers
  and the Telegram callback check the token or secret first. While an address is blocked after
  repeated failures, only its failed attempts get `429`; the correct webhook token and the correct
  Telegram secret are accepted as usual.

---

## [1.2.2] - 2026-11-08

### Changed
- **Traffic Events opens on today.** The page shows what is happening now, so it opens on Today
  instead of the last 7 days, and it loads much faster on a large event store. Longer ranges and
  All Time are still in the date picker.
- **The Traffic Events toolbar fits on one row on a desktop screen.** The search box narrows
  when space runs short, the rows-per-page menu shows just the number, and Clear is an icon. Each
  keeps its full name as a tooltip.

### Fixed
- **Clear Filters on Traffic Events no longer switches to All Time.** It reset the date range to
  All Time, so the page then summarized the whole event history and was very slow. Clear now
  returns to Today, and the button is shown as active only when something differs from that.

---

## [1.2.1] - 2026-11-08

### Fixed
- **Traffic Events opens and searches faster.** On a large event store the page was very slow to
  open and to search:
  - The user filter read every event ever stored to find a few dozen users, which took about 3
    seconds on each visit. It now looks up one user at a time on the existing index.
  - Summary and Detailed counted their rows with a second pass over the whole date range. They
    now count in the same pass that builds the page.
  - Summary spent most of its time extracting the port list. It now uses a much cheaper method
    that gives the same ports.
  - When you change a search or a filter while the previous one is still loading, the browser
    cancels that request and the server stops its database query. Before, every pause while
    typing started another full scan, and all of them ran to the end.
  The results, totals and sorting are unchanged.
- **A tab in the background no longer starts a sign-in**, so it can't hold up the tab you are
  using. When a background tab's session ended, it went to the Microsoft sign-in page on its own
  and stayed there unseen, and the tab in front showed "Signing in - another tab is already
  signing you in" for up to two minutes. Now a background tab waits until you switch to it. By
  then the tab you use has usually signed in, so it just continues. The waiting page, still shown
  while another visible tab signs in, now says only "Signing in…" and reloads only while you can
  see it.
- **The P2P and Routed traffic filters show traffic again.** NetBird's event stream now sends the
  source and destination type as `UNKNOWN`, even for real peers and network resources, so both
  filters came back empty and every destination showed a generic icon. The app now recovers the
  type from the endpoint id: a network resource id gets its resource type and a peer id gets
  `PEER`. It reads this account's peers and network resources every 10 minutes. Events already
  stored are fixed by the same job in the background, old ones included, in small batches. Rows
  whose peer or resource no longer exists in NetBird keep `UNKNOWN`. The raw JSON of each event
  stays exactly as NetBird sent it.
- **Routed now covers every network resource kind.** It showed only single-host resources and
  left out domain and subnet resources. The event description and the Router column treat all
  three as routed too.
- **A streamed event's state comes from its counters.** NetBird now sends `TYPE_UNKNOWN` with
  start, end and drop counters, and every such event read as a stopped connection. The app sets
  the state from the counters, the same way as for the Traffic Events API pull. When no counter
  shows anything, the state stays `TYPE_UNKNOWN`.

---

## [1.2.0] - 2026-11-08

### Changed
- **The database password has no default any more.** The app does not start when `DB_PASSWORD` is
  missing or empty, or still holds the old `.env.example` value `change-me-to-a-strong-password`,
  and the log says what to set. With `docker compose`, the database container does not start with
  that old example value either, so a new database is never created with it. `.env.example` now
  leaves `DB_PASSWORD` empty, and the README quick start generates one.

  **Check before you upgrade:** an install whose `.env` sets its own `DB_PASSWORD` needs nothing.
  An install that relied on the old built-in password `netbird`, or kept the example value, stops
  starting. Both values were public, so change the database user's password in PostgreSQL first
  and then set the same value in `.env`; changing `.env` alone does not change an existing
  database's password. The steps are in the README, under Upgrading.

### Fixed
- **A tab whose session ended goes straight to sign-in** instead of waiting up to two minutes on
  "Signing in - another tab is already signing you in", even with only one tab open. The page's
  background requests (scripts, images, the browser icon) were taken for sign-ins. Each one
  marked a sign-in as in progress, and the page's real sign-in waited for it. Now only opening a
  page starts a sign-in. Any other signed-out request gets `401` at once and does not count
  against the sign-in limit. A client other than a browser that sends only `Accept: */*`, such as
  `curl`, now gets `401` instead of a redirect to the identity provider.

---

## [1.1.1] - 2026-10-31

### Fixed
- **An open page whose session ended goes to sign-in again** instead of stopping at "Too many
  requests - try again in a moment". The API answered its requests with an internal server error
  instead of `401`, so the page never started the sign-in and kept retrying until it was rate
  limited. These requests now get `401` and are no longer logged as errors. They also no longer
  count against the sign-in limit (30 per minute per address), so several open tabs can't use it
  up before the sign-in starts.

---

## [1.1.0] - 2026-10-31

### Fixed
- **Temporary access stays consistent with NetBird.** Changes to one NetBird user (grant,
  revoke, the reconcile job, group edits, block and unblock) now run one at a time, from a fresh
  read of the user. The reconcile job re-checks each grant first, so it never puts back a group
  of a grant that was revoked or expired in the meantime.
- **A NetBird call that gets no answer counts as failed.** A revoke whose membership removal or
  delete got no answer leaves the grant active with the error, and the next run retries it.
- **A failed grant creation keeps its recovery record** until every NetBird object it made is
  confirmed removed. The cleanup job keeps the record when it cannot read NetBird, and it leaves
  a group in place when another active grant of the same user holds it. Deleting such a row
  first removes what it left in NetBird. If that fails, or the grant may still be setting up,
  the row is kept and the delete request fails with the reason.
- **A timed device bypass is not left on silently without its end time.** If the end time
  cannot be saved, the approval fails, the bypass is removed again and the request stays pending.
  If that removal fails too, the error says the device is still bypassed.
- **Ending a recurring rule's window reports failures.** Disabling or deleting a rule, or
  revoking it in Access Review, shows an error when the active window could not be torn down, and
  the review item stays pending. A rule disabled while its window is opening ends that window.
- **Access Review revokes the right auto-approval entry**, even after it was edited. Each
  trusted-requester entry and self-service rule now has a stable `id` in the auto-approval
  config.
- **Telegram messages that fail to send for a temporary reason are retried.** A network error
  or a timeout no longer counts as sent. Only a 2xx answer from Telegram counts as sent. After a
  network error, a timeout, a rate limit or a Telegram server error, the queue waits 1 minute,
  or longer if Telegram asks for it, and sends the message again, up to 5 attempts. An invalid
  message or a configuration problem, such as a wrong bot token or a removed bot, still fails at
  once. **Send test** now reports a network error as a failure. After a timeout, a retry can post
  a message twice.
- **An automation no longer enables a disabled resource that it adopts.** The resource stays
  disabled on later syncs until someone enables it in NetBird. A sync re-enables only the resources
  that its own removal mode disabled.
- **Temporary access keeps the target's posture checks.** A grant to an Access Profile or a
  resource now carries the profile's posture checks, or those of the resource policy it mirrors,
  so only compliant devices get access during the grant. Targets with different posture checks
  get separate temporary policies.
- **New requirement:** a temporary grant to resources or networks is refused when the app
  cannot read the existing policies or the resource list it mirrors, or when a chosen resource
  is gone. A grant to a profile that no longer matches an Access Profile is refused too.
- **Blocked resources and networks of a trusted auto-approval entry also cover related targets.**
  A blocked resource also sends its network and any access profile whose group contains it to
  review. A blocked network also sends its resources and the access profiles that contain them to
  review.
- **Access requests use the server's catalogue for every target.** Only resources, networks and
  shared access profiles can be requested. When a request is submitted and again when it is
  approved, the server sets each target's name, network, profile group and port scope from the
  catalogue that the typeahead uses. A port scope must be one of the resource's port-policy
  entries, or a scope that an auto-approval rule pinned on that request.
- **New requirement on upgrade:** a pending request whose target or port scope is not in the
  current catalogue can no longer be approved as it is. The approver gets "no longer offered -
  pick it again from search". They can pick the target again in the review modal or deny the
  request. This also applies to a request that went to review after an auto-approval rule pinned
  its ports and the grant could not be created, if the request was pending before the upgrade.
  The user can submit that request again, and the rule approves it as before.
- **Editing or deleting a resource acts only on a resource of the network in the request.** A
  resource from another network gets a 404 response, and nothing is changed, including its access
  policies. When NetBird can't return the resource, the edit or delete stops with an error before
  any change. Deleting a network then stops before the network is deleted, and an automation keeps
  the resource and retries its removal on the next run.
- **A session ended by the idle timeout stays ended.** Every later request with the same session
  cookie is refused, even after the idle timeout in Settings → Security is raised or turned off, and
  only a new sign-in gets back in. When a session ends, the response also removes the session
  cookie, and signing in again starts a new session.
- **Restoring a settings file keeps the current NetBird API URL and SMTP server.** When the file
  has a different NetBird API URL, or a different SMTP host, port, security or user, the restore
  keeps the current values and lists those settings as skipped in its result. Change them in
  Settings → NetBird API or Settings → Email (SMTP). On a new server, enter the NetBird API URL
  there after the restore. The restore discards any Telegram callback secret in the file and
  skips a Telegram config that is not a JSON object.
- **Saving Settings → Approvals saves the delegation list.** Adding a delegation now grants
  approval rights, and removing one and saving ends it at once. A failed save no longer changes
  who can approve.
- **Tenant Support users follow the Admin Session Cap while they manage a tenant.** Inside a
  tenant they act as admins, so once their sign-in is older than the Admin Session Cap
  (Settings - Security), they are asked to sign in again, as admins are. Their use of the main
  account still follows the User Session Cap.

### Changed
- **New requirement:** a trusted entry with blocked targets reads the current networks and
  resources from NetBird when a request is submitted. If NetBird can't be read completely, that
  entry sends network, resource and access-profile requests to review instead of auto-approving
  them.
- **Only network editors can read the access profiles, posture checks and blocklist.** A network
  editor is an admin, a Manage All Networks holder, or a member of a group with an edit grant on an
  existing network. Manage Temporary Access holders can also read the access profiles. Other
  signed-in users get `403` from these three lists. No screen they use changes.
- **SSO settings are all or nothing.** **New requirement:** when any of `OIDC_ISSUER_BASE_URL`,
  `OIDC_CLIENT_ID` or `OIDC_CLIENT_SECRET` is set, all three and `BASE_URL` must be set. Otherwise
  the app does not start, and the log names the missing variables. **Check before you upgrade:**
  set the missing variables, or clear every `OIDC_*` variable to keep running without SSO.
  `BASE_URL` alone does not turn SSO on.
- **The Telegram callback needs a registered webhook.** Approve and Deny presses and denial-reason
  replies are accepted only after this deployment has registered the Telegram webhook, which
  stores its secret. Until then every update is rejected. A deployment with Telegram enabled, a
  bot token and `BASE_URL` registers the webhook on start, so nothing changes for it. After
  importing settings into a new deployment, save **Settings → Telegram** in the main account to
  register it. See [Telegram notifications](docs/telegram-notifications.md#inbound-approving-from-telegram).
- **New requirement: an automation source must send its complete response within 30 seconds
  and at most 10 MiB.** A slower or larger response stops the request, and the run fails with an
  error before any resource changes. Telegram API calls use the same limits. See
  [Automation](docs/automation.md).
- **Regex event filter rules run with a time limit.** They are checked outside the main server
  thread, so a slow pattern no longer delays other work. When the regex rules for an event take
  longer than 25 ms, the event is kept. A rule that is too slow twice is skipped for that account
  for 10 minutes, and the server log names the rule.
- **New requirement: reverse-proxy actions that change a network need edit rights on it.** Attaching
  a routing peer, creating the resource for a Docker container target, and deleting, disabling or
  enabling the network resources a service targets now require an `edit` grant on that network,
  **Manage All Networks**, or admin, in addition to **Manage Reverse Proxy**. Without them the
  action is refused and nothing changes. Admins and Manage All Networks holders are unaffected.
- **A user blocked in NetBird has no role, groups or permissions when signed in to the app.** This
  includes admin rights through `ADMIN_GROUP_ID`, approval rights and feature permissions. Unblocking
  restores them.
- **Direct feature permissions and approval delegations apply only to an existing, unblocked NetBird
  user.** Permissions granted through Entra groups and admin rights through `ADMIN_GROUP_ID` still
  apply to people without a NetBird user.
- **Deleting a user in the main account also removes them** from directly granted feature
  permissions, approval delegations and the Telegram approver mapping.
- **A Telegram approver acts only while their system user exists in NetBird and is not blocked.**
  Button presses and denial replies from a blocked or deleted user are refused. An approver entry
  that is not tied to a system user keeps working.

---

## [1.0.5] - 2026-10-30

### Changed
- **The web interface is styled with Tailwind CSS 4.** Layout and spacing stay as they were.
  Some status colors, such as the red, green and amber badges, are a little more vivid.
- **The web interface needs a browser from 2023 or later:** Chrome or Edge 111, Safari 16.4 or
  Firefox 128. Older browsers show the pages without their layout.

---

## [1.0.4] - 2026-10-30

### Changed
- **The web interface runs on React 19.** Nothing changes for users. The frontend is now
  type-checked with TypeScript 7.

---

## [1.0.3] - 2026-10-30

### Changed
- **The backend runs on Express 5.** Express 4 only receives maintenance fixes. Nothing changes for
  users or settings.
- **The Inter font ships inside the image.** The web interface no longer loads it from Google
  Fonts, so the app loads no assets from external services. The Content Security Policy no
  longer allows the Google Fonts origins.

### Fixed
- **No path is exempt from the Content Security Policy.** A leftover exemption skipped it for paths
  under `/api-docs`, where the app page loaded without one. The API docs at `/api/docs` always
  had the policy and work unchanged.

---

## [1.0.2] - 2026-10-30

### Changed
- **Sign-in uses `express-openid-connect` 3** (`openid-client` 6). Existing sessions stay valid, so
  nobody is signed out by the upgrade, and no setting changes.

### Fixed
- **A sign-in that races another one no longer ends on an error page.** When two tabs sign in at
  the same time, one of them can lose its login: a state mismatch, a code the identity provider
  rejects, or a missing login cookie. This also happens when a session expires while several tabs
  are open, because they all sign in again at once. Now only one tab signs in at a time: the
  others show "Signing in" until it finishes and then continue with its session, or the user picks
  "Sign in here instead". A login that still fails
  restarts, up to three times. If it keeps failing, the app shows "Sign-in failed" with a link to
  try again, instead of looping through the identity provider.

---

## [1.0.1] - 2026-10-30

### Changed
- **The image runs on Node.js 24 (LTS).** Node.js 20 stopped receiving security fixes in April 2026.
  The image is now based on `node:24-alpine`, and CI tests on Node.js 24.
  **Check before you upgrade:** Node.js 24 refuses weak TLS keys on the servers the app connects to
  (the NetBird API, SMTP, the OIDC provider and PostgreSQL over TLS). There are two cases:
  - A certificate with an RSA key shorter than 2048 bits fails with `EE certificate key too weak`.
    Public certificate authorities don't issue such keys, but an old internal or self-signed
    certificate may use one. Replace the certificate.
  - A server that offers Diffie-Hellman (DHE) parameters shorter than 2048 bits fails with
    `dh key too small`, even when its certificate is valid. Update the server's DH settings.
- **Dependency updates** since 1.0.0: `nodemailer`, `pg` and `dotenv` 18 in the backend, and
  `vite`, TanStack Query and other minor updates in the frontend.

---

## [1.0.0] - 2026-10-29 - First public release

The first public version of NetBird Control. Versions before it were private; their history is
summarized under [Before the public release](https://github.com/shlomiporush/netbird-control/blob/main/CHANGELOG.md#before-the-public-release). The entries below are
the changes since the last private version (2.1.2).

### Added
- **Reverse Proxy - per-path access.** Each HTTP target has an **Access** setting under Optional
  Settings: Use Service Authentication, **Bypass Authentication** or **Block Access** (NetBird
  `access_action`). Targets that override the service's authentication get a badge in the editor, in
  the Targets sub-table and on the service row. A bypass shows which path opens without login and
  asks for confirmation; a bypass on `/` with no access-control rules counts as "No Protection"
  (CrowdSec **Observe** only logs, so it no longer counts as protection - Enforce does).
  NetBird's own rules are checked before saving: HTTP services only, and a NetBird-Only service
  allows Block but not Bypass. Every proxy in the cluster must run v0.81+ to enforce it.
- **Certificate posture check.** Paste one or more root or intermediate CA certificates (PEM); each
  one is parsed on the server and shown with its subject and SHA-256 fingerprint, and flagged when
  it is expired or not a CA. The policy editor's posture-check details show the same. Mobile clients
  (iOS / Android) always fail this check; management and clients need v0.81+.
- **Duplicate policy** (Policies row menu). Opens the create dialog prefilled from the source;
  nothing is saved until **Add Policy**. When the source has rules the single-rule editor can't
  reproduce exactly (several rules, a disabled or Drop rule, an SSH rule, a source resource), the
  duplicate copies those rules verbatim on the server.
- **Peer search by MAC address** (any separator style, digits-only MACs included), and a **Network Interfaces** row (IP + MAC)
  on the peer detail page - from NetBird v0.81 `network_addresses`.
- **Reject Hostname Collisions** account setting (NetBird Settings, Clients). Shown only when the
  account's NetBird exposes it. In Tenant Defaults it is **Keep Tenant Setting** / On / Off - saved
  profiles keep it unmanaged, tenants on an older NetBird are skipped and their drift row reads
  "Not Supported" instead of counting as drift.
- **CrowdSec verdicts in proxy access logs** - a CrowdSec badge (Ban / Captcha / Throttle /
  Unavailable) with an **Observe** marker when the request was only logged, read from the log
  metadata so it also shows on rows without an identified user.

### Changed
- **The image is now published as `ghcr.io/shlomiporush/nbcontrol`.** `docker-compose.yml` pulls the
  new name; update the `image:` line of an existing deployment when you upgrade.
- **The NetBird compose templates are generic.** Container names are neutral, and the reverse proxy's
  LAN egress (`proxy-egress`) is set with `PROXY_EGRESS_PARENT`, `PROXY_EGRESS_SUBNET`,
  `PROXY_EGRESS_GATEWAY` and `PROXY_EGRESS_IP`. The exit-node LAN isolation rule is unchanged.
- Third-party notices are in `NOTICE`, and the flag-icons MIT license ships with the flags.

### Fixed
- **Tenant mode is per browser tab.** The managed MSP tenant was kept in `localStorage`, which all
  tabs share, so switching the tenant in one tab sent another open tab's next changes to a different
  account. The app now keeps only the tenant id in the tab's `sessionStorage`, reads the tenant name
  from the tenant list, and ignores the old shared value. A reload or a new sign-in in the same tab
  keeps the tenant, and a page that is switching accounts sends no more requests. A new, empty tab
  starts in the main account; some browsers copy the tenant into a tab opened from a link. See
  [MSP Tenants](docs/msp-tenants.md#managing-a-customers-network-tenant-mode).
- **`docker-compose.yml` works with any `PORT`.** `PORT` in `.env` was also passed to the app, so any
  value other than 3000 made it listen on a port the mapping did not publish. The app now always
  listens on 3000 inside the container, and `PORT` sets only the host port.
- **Saving through the app no longer erases NetBird fields it doesn't edit.** Reverse-proxy target
  fields (e.g. a path's access action, custom options), unknown posture-check types, and policy rule
  fields (SSH authorized groups, source resource, rule descriptions) are now kept on save, rename,
  merge and move. A target is matched to its stored version by upstream host and path; when two
  stored targets are indistinguishable but differ in such fields, the save is refused with a clear
  message instead of guessing.
- **Editing a policy no longer changes rules the editor can't show.** An SSH rule (`netbird-ssh`) was
  rebuilt as allow-all, a single Drop rule as Accept, and a disabled rule was switched on. Such
  policies (and multi-rule ones) now save their name, description, status and posture checks only,
  with the rule fields shown read-only, and the server refuses a rebuild that would change them. A
  policy save also stops, with nothing written, when its current rules can't be read from NetBird.
  The same applies to the **resource editor** (it replaces a resource's policies, and now refuses -
  before saving anything - when one of them is such a policy, and sends the policy list only when it
  changed), and to **copy / paste**: a protocol the editor can't express is refused instead of being
  saved as allow-all. **Duplicate Resource** no longer copies such policies (a Drop rule came back as
  Accept) and says which ones it skipped, and when a resource is saved but its policy update fails,
  the error says so - including when the update was only partly applied.
- **Merge / Move resources** are refused, before any change, when a policy uses one of the affected
  resources as its **source** (those references are not re-pointed yet, so the policy would be left
  pointing at a deleted resource).
- **Rules with a source resource** are sent with that source only (NetBird rejects a rule carrying
  both a source resource and source groups).
- **Changing a user's groups no longer unblocks a blocked user** (or re-blocks an unblocked one). The
  user's role, groups and block state are read fresh from NetBird right before the write; if they
  can't be read, nothing is changed.
- **Policies** - Edit, Duplicate, Add and Tidy Names are shown to Tenant Support users managing a
  tenant (the server already allowed them).

### Security
- **Rate limits.** Sign-in (`/login`, `/callback`, `/logout` and every automatic sign-in start) is
  limited to 30 requests a minute per client address, the API to 600 and the pages to 300 a minute
  per signed-in user (per client address without one). Over the limit the app answers 429 with
  `Retry-After`. The webhook receivers, the Telegram callback and `/api/health` are not limited.
- **The client address is no longer taken from `X-Forwarded-For` by default.** The app trusted one
  proxy hop, so a client that reached the app port directly could choose its own address and get
  around the per-address throttle on failed webhook tokens. The new `TRUST_PROXY` setting names the
  proxy to trust. **Behind a reverse proxy, set `TRUST_PROXY`** to the proxy's address or CIDR, or
  every visitor shares the proxy's address and its sign-in limit.
- Closed the open Dependabot alerts: nodemailer 10.1.4 (a major upgrade; Node.js 20 or newer, which
  the image already uses), express 4.22.3 with body-parser 1.20.9, proxy-addr 2.0.8 and qs 6.16.2,
  joi 17.13.9, brace-expansion 5.0.12, vite 8.1.6, source-map-js 1.2.2 and postcss-selector-parser
  6.1.5. The `qs` npm override is removed, because express and body-parser now require a fixed `qs`
  themselves.
- Hardened input handling flagged by code scanning: the `/login` return address is checked against
  a fixed origin after URL normalization (paths such as `/a/..//evil.example` now go to Home), a
  backup upload must be raw file bytes, and the e-mail, Telegram subject and routing peer name checks
  run in linear time.

---

## Before the public release

The project was developed privately before its first public version. These entries were
reconstructed from that history; each one summarizes a minor cycle of the private versions (its
patch releases are rolled up), and its dates are the first and last release of that cycle. The
private version numbers are unrelated to the public ones.

### Private 2.1 - Audit Events API pull - 2026-07-29 → 2026-09-11

#### Added
- **Audit Events API pull** (opt-in, per account, Settings → Webhook). For accounts whose plan has no
  event streaming, the app polls `GET /api/events/audit` every 5 minutes and feeds the admin events
  through the same ingest path as the webhook, so the Change Audit Log, its filters and retention work
  on them unchanged. Off by default; the first run backfills existing history without notifications.
  The card shows an On / Off pill, and says so when the account's plan does not expose the endpoint.
  New endpoint: `GET`/`PUT /api/audit-pull`.

#### Fixed
- **Admin events in a managed tenant name the right person.** The initiator is looked up in the
  active tenant's users first, then in the main account, and finally from the name and email that the
  audit pull carries on the event itself.

#### Security
- Closed all open Dependabot alerts (#4): nodemailer 9.1.1, qs 6.16.0 (through an npm override),
  joi 17.13.7, brace-expansion 5.0.9, react-router 7.18.3, browserslist 4.28.9, nanoid 3.3.19 and
  baseline-browser-mapping 2.11.22.

---

### Private 2.0 - MSP multi-tenancy - 2026-07-22 → 2026-07-29

The largest cycle: the app became a full **MSP platform** where a managed customer tenant behaves
*exactly* like the main account - same pages, same synced-to-DB pipeline, same features - with every
row tenant-scoped so nothing from one tenant can surface in another. Alongside the MSP work, this
cycle added the official NetBird onboarding flows (Add Peer, Invite/Delete User), an encrypted backup
tier, an API-pull ingestion fallback, automatic EDR bypass, and a large performance pass on the log
tables.

#### Added - MSP Tenants
- **Tenants page** replicating the official NetBird Cloud MSP portal (auto-hidden on non-MSP accounts):
  create/manage customer tenants, TXT-record domain verification, per-tenant permission groups, usage
  and **Plan** columns, and a per-tenant **Readiness** checklist (`N/5` chip: domain verified, service
  user, events webhook, notifications webhook, Telegram).
- **Manage** switches the whole app onto a customer's account - every page, background job and settings
  surface operates on that tenant, framed by an orange top bar, with full DB isolation via a `tenant`
  column on every relevant table.
- **Tenant Defaults profile** (Settings → Tenant Defaults, MSP only) - an explicit admin-defined
  reference that new tenants are seeded from on creation: event-filter rules, blocklist, retention, and
  the **full official NetBird account-settings set** (peer/user approval, cloud MFA with remember-browser,
  peer session + reconnect expiration, groups propagation, JWT group sync, restrict-regular-users,
  routing-peer DNS, traffic events + kernel reporting, automatic updates, peer expose, lazy connections,
  optional DNS domain / network ranges). Curated per field, so what suits your own account never leaks
  onto customers; falls back to copying main's live config when no profile is saved.
- **Add Tenant → Initial Setup** checklist - optional, re-runnable steps that run right after creation:
  sync from defaults, provision the managed service user, configure account notifications (on by
  default) and configure activity events (off; needs a Business plan).
- **Apply Defaults + Settings Sync drift** per tenant (replace semantics) - re-seed one tenant and see
  exactly which setting differs from the profile; **Apply to All Tenants** from main pushes event-filter
  rules or the blocklist to every tenant at once.
- **Plan tab** on the tenant editor - the official Team / Business plan cards (price per user/month in
  your MSP billing currency, limits, feature list); **Upgrade** is a real billing change on your MSP
  account, behind an explicit confirmation and audited (`tenant.plan`).
- **Self-managed tenant credentials** - the app provisions a service user + 365-day token inside each
  tenant and rotates it hourly; a separate **MSP Provisioning Token** (a real admin's PAT) is used for
  provisioning and for issuing user invitations.
- **Fleet Report** tab - a one-screen snapshot of every tenant (peers total/online/offline-30d, outdated
  clients, known issues, webhook/Telegram/service-user status, last event), built entirely from the
  local DB so it is instant.
- **Weekly Digest** (Fleet Report → Digest) - a per-tenant summary to main's Telegram and/or emails on a
  chosen day/hour, disabled by default with a **Send Now** action.
- **Tenant Support** feature permission - lets a non-admin switch into tenants and manage each one like
  an admin *inside* that tenant, with no admin rights on the main account and no tenant create/delete.
- Per-tenant **Telegram** (own bot/chat/topics), with a main-account **Tenant Activity** toggle that
  mirrors managed tenants' audit + scheduler alerts into main's group, tagged per tenant.
- Per-tenant **event ingestion** - each tenant's activity-events and account-notifications webhooks
  carry the tenant id in the endpoint URL (`/api/webhook/t/<id>`), routing straight into its own rows.

#### Added - NetBird onboarding flows (official replicas)
- **Add Peer** - the official install dialog in two modes: **User Device** (Linux/Windows/macOS/iOS/
  Android, opening on your browser's OS) and **Server** (Linux/Windows/macOS/Docker with an inline
  one-off setup-key generator), exact per-OS commands + copy buttons. Empty accounts show a "Get Started
  with NetBird" screen.
- **Invite User** - invite by name + email with a role and auto-assigned groups; NetBird Cloud sends the
  email. Sent as the provisioning token's real user (NetBird refuses service-user invitations), with a
  **Resend Invitation** action and per-account **Save Selection As Default** for the groups.
- **Delete User** - row action + detail-page button, with the official "also removes their devices"
  warning; the owner, your own account and the app's service user are never deletable.
- **Create Group** - the official Create Group dialog; plus a **Refresh** button on the Users & Groups page.

#### Added - Ingestion, backup, security
- **Traffic Events API pull** (opt-in, per account) - for plans without event streaming, polls
  `GET /api/events/network-traffic` every 5 minutes and stores flows exactly like streamed events, so
  every Activity view/filter/retention rule works on them unchanged. Off by default.
- **Internal encrypted backup** (Tier 2) - a complete backup (all config **plus every secret**) written
  to a mounted folder on a daily schedule and **envelope-encrypted**: a server-held public key encrypts
  each backup, but only the admin **passphrase** (set in the UI, never in env) can decrypt it - the
  server cannot open its own backups. The settings export (Tier 1) also grew to include the
  app-configuration tables across all tenants (filter rules, blocklist, automations, recurring access,
  access profiles + defaults, network grants, templates, cleanup ignores) and stays secret-free.
- **Automatic EDR bypass by OS** (Settings → Security, off by default, per account) - devices that can
  never run the EDR agent are bypassed automatically per platform, timed or unlimited, using the exact
  same mechanism/bookkeeping as a manual bypass (unlimited ones enter recertification). Capped at 25
  devices/sync, audited and Telegram-alerted; explicitly revoking one excludes that device permanently.
- **One-click "Configure In NetBird Automatically"** on both webhook cards - creates/updates the NetBird
  event-streaming integration and the account-notifications channel for the current account.

#### Changed
- **Log-table performance** - big log tables are now indexed on `(tenant, timestamp DESC)`, built after
  boot and `CONCURRENTLY` (no boot delay, no write lock); paginated lists cap the count at `50,000+`
  so a page load never pays for a full count. The Activity default window is now the last 7 days.
- **Branded log loading** - the log pages show an animated network panel with an estimated progress
  percentage, plus a slim top-of-window progress bar during heavy queries (both light/dark and
  reduced-motion aware).
- **Peers Online** dashboard tile deep-links to the Peers page pre-filtered to online devices;
  breadcrumbs added to the Users & Groups, Admin and Reverse Proxy pages.
- The tenant-mode indicator became an orange tint on the top bar (no extra banner), account switching
  hard-reloads for an atomic switch, and the Tenants row actions collapsed into a `⋯` menu to keep the
  table from scrolling horizontally.

#### Fixed
- Cross-tenant data-isolation audit fixes (the largest: tenant NetBird notices were being stored under
  the main account; several user/group/peer read paths were reading the main account in tenant mode).
- Migration safety: PK rebuilds on large event tables are now atomic and self-healing; a scheduler-side
  honored-switch guard stops a tokenless tenant from mirroring main's inventory; a background overlap
  guard prevents a slow job from running concurrently with itself.
- Secret-handling: the Telegram callback secret and the backup keypair are excluded from the plaintext
  export; per-tenant webhook receivers require a token; empty-token open ingestion closed.
- Scheduled backup/digest jobs now fire at the configured hour regardless of boot time (were drifting by
  the boot minute).
- Weekly Digest email field now commits a typed address on blur (was lost if you clicked Save directly).
- Tenant usage counts and the "User Not Found" detail bug both traced to the silently-ignored `?account=`
  switch - now resolved by using each tenant's own token.
- **Troubleshoot - client-version check is now per operating system.** NetBird versions its desktop
  and mobile clients on separate tracks, so an Android 0.71 was being flagged as "behind" a Windows
  0.75. The check now compares a device only against other clients of the **same** OS, and names the
  platform in the verdict.
- **Troubleshoot - the downloadable diagnostics script is offered only for Windows devices.** It is a
  Windows PowerShell script, so it is now hidden when a non-Windows device (Android, macOS, Linux, iOS)
  is selected instead of being shown to everyone.

---

### Private 1.4 - Operations & Access hubs - 2026-07-17 → 2026-07-21

#### Added
- **Troubleshoot page** (every user) - guided diagnostics: server-side device checks (connection,
  session, compliance, version, groups), browser-side network checks (management/signal reachability,
  real WebRTC STUN with triage) and an access-path analysis for a chosen resource or free-typed
  `IP:port`, with a plain-language verdict and a Request Access shortcut. Downloadable Windows
  diagnostics script for the local checks a browser can't run.
- **Cleanup page** (Operations) - report-only hygiene sweep for orphaned/ineffective policies, unused
  groups, unreachable resources and stale devices; nothing deleted automatically, findings can be
  marked Ignored (audited, excluded from the digest).
- **Outbound notifications log** (Admin → Notifications) - every email/Telegram message the app sends,
  with recipient, feature, subject and sent/failed status.
- **NetBird account notifications** - ingests NetBird's own notification webhook (routing peer
  down/deleted, IdP/EDR sync expiry, pending approvals) with its own Bearer token; forwarded to
  Telegram and shown as a self-clearing Known Issues banner on Troubleshoot and in Needs Attention.
- **Background job alerts** - Telegram alert when a scheduled job fails 3 consecutive runs, and a
  recovery notice once it succeeds (transition-only).
- **Blocklist Limit mode** - protect a range's width instead of its contents (e.g. `10.0.0.0/8` max
  `/24`).
- Two feature permissions: **Manage Reverse Proxy** and **Troubleshoot All Peers**.
- **Grantable source groups** - an admin-curated short list editors may pick as policy sources without
  seeing the full group directory.

#### Changed
- **Navigation reorganized** into an **Operations hub** (System Health, Automation, Access Profiles,
  Posture Checks, Network Access, Blocklist, Event Filtering, Cleanup) and an **Access Management hub**
  (Requests, Temporary Access, Access Review), leaving Settings to pure configuration.
- **Telegram sends go through a FIFO queue** that pauses and retries in place on rate limits (429), so
  bursts like the weekly digest are never dropped.
- **Weekly review digest** expanded with a This Week section (new devices, request outcomes,
  billed-users change) and a Hygiene section (Cleanup counters, conflicts), plus a Send Now button.
- **Admins may knowingly override a blocklist block** (warned inline, audited as `blocklist.override`);
  automations and non-admin editors are still always blocked.
- **Reverse Proxy** gained a Clusters & Domains tab and can target a Docker container by DNS name on edit.
- **Data Retention** purge now also covers reverse-proxy access logs and the outbound notifications log.

---

### Private 1.3 - Resource moves & conflict detection - 2026-07-15 → 2026-07-17

#### Added
- **Move To Network** - relocate selected resources to another network; each is recreated with its
  groups and enabled state, policies follow, and the original is removed (per-resource rollback on
  failure).
- **Merge Into One** - collapse duplicate resources sharing an identical address into a chosen survivor;
  policies re-point, group memberships combine, the rest are deleted.
- **Address-conflict detection** - when one user can reach the same address through two resources, a red
  banner names the address, the resources and the affected users with a one-click Merge fix; surfaces on
  the Networks list and in Needs Attention, and works across networks.
- **Automatic compliance-block email** - a device that fails compliance on a login attempt emails its
  owner (once per attempt) with the reason and a Request-a-Bypass button; fires only on a real-time
  login so deploys never mass-mail. Kill switch under Settings → Email.
- **Per-port-policy access requests** - each of a resource's port policies becomes its own requestable
  entry that scopes the grant to exactly that policy's protocol/ports.
- Peer detail now shows the device's SSO session expiry.

#### Changed
- Dashboard fleet tiles split peers online into **servers vs end-user devices** and show the account's
  current **billed-users** count.
- Access Requests record **how** each was decided (App / Telegram / Auto-approval); the approver table
  gains Type and For (granted vs requested) columns.
- Telegram outcome messages show requested vs granted duration on approvals and the deny reason on denials.

---

### Private 1.2 - Reverse Proxy management - 2026-07-15

A short, same-day cycle focused on reverse-proxy service management.

#### Added
- **Create Reverse Proxy services** from the app - an Add Service dialog with a searchable domain picker
  and a configurable Default Proxy Domain setting.
- **Expose Docker Container wizard** - automates the full recipe (attach routing peer, create domain
  resource, create the service) with full rollback if any step fails.
- **Manage existing services** - per-row Edit / Enable-Disable / Delete with linked network resources
  following the service, and a full tabbed editor (targets, Authentication incl. HTTP headers, Access
  Control by country/IP with CrowdSec, Advanced Settings).
- **Manage Reverse Proxy** feature permission gating all proxy writes (audited, blocked in read-only mode).

#### Changed
- Command palette now jumps to reverse-proxy services; My Requests shows the duration actually granted;
  country flags are served locally as bundled SVGs.

---

### Private 1.1 - Recertification, Reverse Proxy, Retention - 2026-07-12 → 2026-07-14

#### Added
- **Device Tags & Notes** - app-side tags and a note per device, filterable/searchable and bulk-taggable.
- **Access Recertification** - periodic (default 90-day) review rounds on a new Access Review page where
  every standing grant, permission, bypass and rule must be explicitly kept or revoked, with full
  decision context, audit trail and Past Reviews history.
- **Approval Delegation** - time-boxed approval rights to cover an approver's absence.
- **Reverse Proxy page** (NetBird Cloud) - a Services table plus an Access Logs tab that ingests
  NetBird's reverse-proxy access logs into the app's DB every 5 minutes.
- **Automation Dry Run** - a full zero-write report of what a sync would do, with per-item verdicts and
  CSV export.
- **System Health** tab, **Data Retention** (optional daily purge), and **Backup & Restore** of the whole
  configuration as JSON (secrets excluded).

#### Changed
- **One policy editor everywhere**; policy **copy/paste**, name templates and a **Tidy Names** bulk-rename.
- Blocklist bulk entry (Add From Network); auto-approval rules can pin exact ports.
- Consistent sortable/paginated tables across the app; Settings restructured into vertical tabs;
  accessible dialogs and menus throughout.

#### Fixed / Hardening
- Route-level code splitting for a fast first load; constant-time webhook-token compare + per-IP
  throttling; hardened HTTP security headers; crash-safe temporary-grant cleanup; a backend unit-test
  suite (`npm test`).

---

### Private 1.0 - Foundation - 2026-06-29 → 2026-07-09

The initial release: a self-hosted NetBird companion that ingests activity events into PostgreSQL and
adds a delegated management UI on top of the NetBird API.

#### Activity & audit
- **Webhook receiver** for NetBird Generic HTTP event streaming (traffic flows + management events) into
  PostgreSQL.
- **Activity log** with search, filters (type / protocol / date / user), flow grouping with aggregated
  RX/TX, raw-JSON inspector and pagination; plus a server-side **Summary view** (one row per
  source→destination conversation).
- **Change audit log** of every action taken through the app, with IDs resolved to names.
- **IP History** forensics - who held each NetBird IP and when, searchable at a point in time.
- **Event filtering** rules to drop noise before storage, plus a gated **purge** tool.

#### Network & access management (delegated via the NetBird API)
- Browse/manage **Networks, Peers, Users & Groups** with detail pages; create/edit/delete networks.
- **Resources** - create/edit/duplicate/enable-disable/delete, bulk delete, and duplicate/overlapping
  address blocking.
- **Access Profiles** (Shared/Direct), per-network default profiles, **Posture Checks**, per-network edit
  grants with policy-source separation, and an **Address Blocklist**.

#### Temporary access & requests
- **Temporary Access** - time-boxed least-privilege grants auto-revoked on expiry, with countdown, revoke
  and extend.
- **Access Requests** - self-service request/approve/deny, approvable in-app or from Telegram, with
  Entra-group approvers.
- **Device bypass requests**, request escalation, recurring access schedules, and auto-approval.

#### Automation, notifications, interface
- **Automation engine** - auto-provision resources from an external HTTP source with adopt/disable/delete
  lifecycle.
- **Telegram** and **Email/SMTP** notifications, anomaly alerts, and a weekly access-review digest.
- **Overview dashboard** (fleet tiles, Needs Attention, 24h traffic chart), global **⌘K** command palette,
  and a Reverse Proxy health card.

#### Auth, config & platform
- Optional **Azure AD / Entra SSO** (OIDC), **feature permissions** for non-admins, short session
  timeouts, **read-only NetBird mode**, and webhook bearer auth.
- DB-backed settings editable without redeploy, interactive **Swagger** docs at `/api/docs`, container
  healthchecks, and per-feature docs under `docs/`.
