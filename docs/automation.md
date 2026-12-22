# Automation

Connect an **external HTTP source** that returns IP addresses and **auto-provision NetBird resources** from it - on a schedule or on demand - so a network's inventory stays in sync with an external source of truth.

*Where:* the **Automation** page (sidebar). *Backed by:* `automations`, `automation_resources`, `automation_runs`, `port_policies`, `port_resources` + a 60-second scheduler.

There are two types of integration:

- **Addresses** - adds the addresses on a list to one network as resources. The sections below describe this type, up to [Ports integrations](#ports-integrations).
- **Ports** - opens only the ports on a list, for the people of one Access Profile. It fits a server farm where many servers share one public address. See [Ports integrations](#ports-integrations).

## Configuring an integration

- **Connection** - endpoint URL + auth (`none` / `bearer` / custom `header`; the secret is **write-only**).
  The source must send its **complete response within 30 seconds** and **at most 10 MiB** (10,485,760 bytes). A slower or larger response stops the request, and the run (or the test) fails with an error before any resource changes.
- **Source format** -
  - **JSON**: an *items path* (dot-path to the array) + field mapping (**address**, name, description, and a **key** = stable external id used for dedupe; falls back to the address).
  - **Text**: one IP per line (`#` comments ignored), optional name prefix.
- **Target** - one network + one or more shared [Access Profiles](access-profiles.md); created resources join those profiles' groups and inherit their policy.
- **Schedule** - `interval_minutes` (0 = manual only) + a manual **Sync Now**.
- **Removal mode** - what to do when an item **disappears** from the source: `disable` (default, reversible) · `none` (leave) · `delete`.
- **Safety floor** (`min_items`) - if the source returns fewer than N valid items (or 0 while resources are managed), the **entire sync is skipped** so a broken/partial response can't wipe the inventory.

## The sync engine (per run)

1. Fetch + parse the source; map each item to `{ key, address, name, description }`.
2. Apply the **safety floor** - bail out entirely if the response looks broken.
3. Diff against the **ownership ledger** (`automation_resources` - every resource this automation created or adopted):
   - **Known key** → keep in sync; re-enable if the removal mode had disabled it.
   - **New key, address already exists (not ours)** → **adopt** it into management (from now on its lifecycle is managed). A resource that is already disabled stays disabled until someone enables it in NetBird; after that, it is managed like any other.
   - **New key, new address** → **create** the resource (joined to the profile groups).
   - **On the blocklist** for the target network → **skip** (counted `blocked`).
   - **New address that another network already uses**, that overlaps one there, or that resolves to one there by DNS → **skip** (counted `blocked`), unless the target network has **Allow Addresses From Other Networks** on. The dry run lists it as blocked. When DNS doesn't answer for a new domain, the item fails for this run.
   - **Name already taken** by a different resource → **conflict**, skipped.
   - **Ours, not seen this run** → apply the **removal mode**. With `delete`, the ledger row goes only after the delete succeeded or NetBird confirmed the resource is gone (a 404 in the network the row recorded, which may differ from the automation's current target). A refused or unanswered delete keeps the row, counts as failed, and the next run tries again.
4. Write an `automation_runs` row (created/adopted/updated/disabled/skipped/conflicts/blocked/failed) + audit `automation.run` (→ Telegram).

**Key guarantee:** the automation only ever mutates resources in its **own ledger**, so it never touches manually-added resources it didn't create/adopt.

## Ports integrations

A Ports integration reads a list of servers, each with an address and a port, and keeps one NetBird policy per address with exactly the ports on the list. The policy targets the resource directly, so it gives no access to the other ports of that address. An account can have one Ports integration.

### The source

The endpoint answers a `GET` with JSON:

```json
{
  "status": "OK",
  "data": [
    { "id": "vm-1", "name": "Web Server", "site": "North", "address": "203.0.113.10", "port": 22201 },
    { "id": "vm-2", "name": "Dedicated Server", "site": "North", "address": "203.0.113.30", "port": "all" }
  ],
  "rejected": [
    { "id": "vm-3", "name": "Old Server", "value": "gone.example.com:33762", "reason": "HOSTNAME_NOT_FOUND" }
  ]
}
```

- `address` is an IPv4 address. The source translates hostnames before it answers.
- `port` is a number, or `"all"` for an address that belongs to one server. `"all"` opens every port and protocol; a number opens TCP.
- `name` is shown to people, so put in it whatever they search by, such as an ID. The integration uses it as it is.
- `site` decides the network of a new address.
- `rejected` is optional. Its records are shown as **Needs Fixing**.

The source decides what is on the list. Send only what should be open to everyone in the Access Profile.

### Settings

- **Who Gets Access** - one shared Access Profile. Its people and posture checks apply to every port on the list.
- **Network For New Addresses** - a network per site. An address that NetBird already has stays in its network. **Test** loads the sites from the list.
- **Stop If More Than This Would Close** - a sync that would close a larger share of the open ports changes nothing until someone reviews it (default 20%).
- **Run Every** - 15 minutes by default.

### First sync and review

A new integration is off. **Save And Preview** shows what would open, and nothing changes until **Approve And Enable**. If the list changes between the review and the approval, the approval is refused and the review loads again. **Review Changes** in the row menu shows the same view at any time.

### What a sync does

- **Port added or removed** - the policy of the address changes to match.
- **New address** - a resource is created in the network of its site, without groups. It is deleted when its last port leaves the list, unless something else uses it. It takes the name of its server. If several servers share the address, the address is the name. If another resource has the same name, the address is added to it.
- **Name changed** - the request search shows the new name of each server next to its port. A resource that the integration created for one server is renamed too. Other resources keep their names.
- **Already open** - an address that the same people can already reach on every port is left alone.
- **Needs fixing** - a record that can't be opened safely is skipped and reported, and the status is **Warning**. Examples: no network for its site, a missing port on an address that also has records with ports or a manual policy, or an address that exists twice in NetBird.
- **Source error or empty list** - nothing changes.

Only policies that this integration created are changed or deleted. Manual policies on the same address stay as they are. Changes made in NetBird to a managed policy (`Managed Ports - <address>`) are overwritten.

Turning the integration off keeps the open ports and stops the syncs. **Deleting it closes every port it opened.** An import brings a Ports integration back turned off.

On an address where specific ports are open, people can request a specific port, not the whole address. An address that is open on every port can be requested like any other resource. See [Access Requests](access-requests.md).

## Diagnostics

- **Test connection & mapping** - fetches + maps **without** creating anything; shows a preview of mapped items, marks invalid addresses and **blocklisted** ones, and flags duplicate keys.
- **Sync Now** - runs immediately and reports counts.
- **Repair / Forget** - reconcile the ledger against reality / stop managing everything (leaves resources in NetBird as-is). The tracking list marks a row as an orphan the same way (an unreadable network shows as unknown, not orphan). Repair checks each row in the network it recorded; if a network's resource list can't be read, it changes nothing. Rows of a network that was deleted are removed as orphans.
- An automation can only be saved with Access Profiles that exist, and a profile an automation uses can't be deleted.
- Per-run history is kept for observability.

## Gotchas

- Blocked entirely in **read-only mode** (the scheduler is disabled and manual runs return 403).
- The scheduler is a single-process 60-second tick with an in-memory guard (no overlapping runs of the same automation) and clears crash-stuck `running` flags on startup.
- Adopting means the automation will later **disable/delete** that resource per the removal mode - only adopt sources you trust to be authoritative.
