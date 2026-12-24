# Automation

Connect an **external HTTP source** that returns IP addresses or open ports and **auto-provision NetBird resources** from it - on a schedule or on demand - so a network's inventory stays in sync with an external source of truth.

*Where:* the **Automation** page (sidebar). *Backed by:* `automations`, `automation_resources`, `automation_runs`, `integration_port_policies`, `port_resources` + a 60-second scheduler.

There are two types of integration:

- **Addresses** - adds the addresses on a list to one network as resources. See [The sync engine](#the-sync-engine-per-run).
- **Ports** - opens only the ports on a list, for the people of one Access Profile. It fits a server farm where many servers share one public address. See [Ports integrations](#ports-integrations).

## Configuring an integration

Both types use the same form. A type shows only the fields it needs.

- **Connection** - endpoint URL + auth (`none` / `bearer` / custom `header`; the secret is **write-only**).
  The source must send its **complete response within 30 seconds** and **at most 10 MiB** (10,485,760 bytes). A slower or larger response stops the request, and the run (or the test) fails with an error before any resource changes.
- **Response mapping** - tells the app where each value is in your response, so the source can use its own field names.
  - **JSON**: an *items path* (dot-path to the array, blank when the response is the array itself) and a field for the **name** and **address** of each record. Addresses integrations also map an optional **description**; Ports integrations map the **port** and an optional **site**. An integration recognizes a record by its address, so a changed address is a new record. IDs from the source are not used.
  - **Text**: one record per line, with an optional name after a space or a comma, and an optional name prefix. Lines that start with `#` are ignored. A line is an address, such as `10.0.0.5 db1`, or for a Ports integration an address with a port, such as `10.0.0.5:443 web1` or `10.0.0.6:all`.
- **Target** - the network and the shared [Access Profiles](access-profiles.md). Resources that an Addresses integration creates join the groups of its profiles and inherit their policy. A Ports integration uses one profile.
- **Schedule** - `interval_minutes` (0 = manual only) + a manual **Sync Now**.
- **Wait For Another Sync** - the syncs of one account run one after another. This is how many minutes a sync waits for its turn (default 1). After that it is skipped, and a scheduled sync tries again within a minute.
- **When An Entry Disappears** - for addresses: disable the resource (default, reversible), leave it, or delete it. For ports: close the port (default) or leave it open.
- **Stop If More Than This Would Be Removed** - a sync that would remove a larger share of what the integration manages stops until someone reviews it (default 20%). An Addresses integration then changes nothing and shows a warning: open **Dry Run** and press **Apply Now** if you expect the change. A resource whose address would be put back counts as removed, because access to the address it has now ends. New addresses and new names don't count. For a Ports integration, open **Review Changes** and approve.

An empty list never removes anything: an Addresses sync is skipped, and a Ports sync fails.

## The sync engine (per run)

1. Fetch + parse the source; map each item to `{ address, name, description }`.
2. Plan the whole sync without writing. **Dry Run** shows this same plan. The sync stops, with the status **Warning**, if the list is empty while resources are managed, if the removals are over the limit, or if this is the [first update](#the-first-update).
3. Diff against the **ownership ledger** (`automation_resources` - every resource this automation created or adopted):
   - **Known address** → update the name in NetBird when it differs from the source, put the address back if someone changed it there, and re-enable the resource if the removal mode had disabled it. Its groups and description stay, and a resource that someone disabled in NetBird stays disabled. A resource that returns while another one uses its address stays disabled, and the item fails.
     - When the source gives no name, a resource keeps its name.
     - A name that another resource uses is not applied; the dry run says so.
     - An address that is on the blocklist, or that another resource uses, is not put back. The item fails.
     - A resource that a Ports integration or another Addresses integration also manages is not moved or renamed.
   - **Known address, but the resource was deleted in NetBird** → create it again. To stop managing an address, remove it from the source.
   - **New address, and a resource already has it (not ours)** → **adopt** it into management (from now on its lifecycle is managed). A resource that is already disabled stays disabled until someone enables it in NetBird; after that, it is managed like any other.
   - **New address** → **create** the resource (joined to the profile groups).
   - **Another server now uses a known address** → the resource stays and gets the new name. Its groups stay too, so check who has access to it.
   - **On the blocklist** for the target network → **skip** (counted `blocked`).
   - **New address that another network already uses**, that overlaps one there, or that resolves to one there by DNS → **skip** (counted `blocked`), unless the target network has **Allow Addresses From Other Networks** on. The dry run lists it as blocked. When DNS doesn't answer for a new domain, the item fails for this run.
   - **New address, and another resource in the account has the name** → create it as `name (address)`. A later sync gives it the plain name once that name is free. If `name (address)` is also taken → **conflict**, skipped.
   - **Ours, not seen this run** → apply the **removal mode**. With `delete`, the ledger row goes only after the delete succeeded or NetBird confirmed the resource is gone (a 404 in the network the row recorded, which may differ from the automation's current target). A refused or unanswered delete keeps the row, counts as failed, and the next run tries again. A resource that a Ports integration opens ports on stays until those ports are closed. A resource that another Addresses integration also manages stays for it, and only the groups of this integration's Access Profiles that the other one doesn't use are removed. The dry run shows both as kept, and a resource that loses groups counts towards the removal limit. A resource that the other integration has already disabled doesn't stay for it.
4. Write an `automation_runs` row (created/adopted/updated/disabled/skipped/conflicts/blocked/failed) + audit `automation.run` (→ Telegram).

**Guarantee:** the automation only ever mutates resources in its **own ledger**, so it never touches manually-added resources it didn't create/adopt.

### The first update

An integration that was created by version 1.19.0 or earlier, or restored from a backup or a settings import, asks once before it changes resources it already manages. The first sync that would update or recreate one changes nothing and shows a warning. Open **Dry Run** to see each old and new value, and press **Apply Now**. If the source or one of these resources changed after you opened the dry run, nothing is applied and you review it again. Later syncs apply such changes on their own. New integrations don't ask.

## Ports integrations

A Ports integration reads a list of servers, each with an address and a port, and keeps one NetBird policy per address with exactly the ports on the list. The policy targets the resource directly, so it gives no access to the other ports of that address.

### The source

This is an example of a JSON source. The field names are yours to choose; set them in the response mapping.

```json
{
  "data": [
    { "name": "Web Server", "site": "North", "address": "203.0.113.10", "port": 22201 },
    { "name": "Dedicated Server", "site": "North", "address": "203.0.113.30", "port": "all" }
  ]
}
```

- The address is an IPv4 address. The source translates hostnames before it answers.
- The port is a number, or `all` for an address that belongs to one server. `all` opens every port and protocol; a number opens TCP.
- The name is shown to people, so put in it whatever they search by, such as an ID. The integration uses it as it is.
- The site decides the network of a new address, when the mapping has a site field.
- A record without a usable address or port is not opened, and is shown as **Needs Fixing** with the reason. Leave such records on the list if you want to see them there.

The source decides what is on the list. Send only what should be open to everyone in the Access Profile.

### Settings

- **Access Profile** - its people and posture checks apply to every port on the list.
- **Network For New Addresses** - one network, or a network per site when the mapping has a site field. **Test** loads the sites from the list. An address that NetBird already has stays in its network.
- **Leave it open**, under When An Entry Disappears - a port that leaves the list stays open. This covers only ports that came from the list; a port added by hand to a managed policy is closed.
- **Run Every** - 15 minutes by default.

### First sync and review

A new integration is off. **Save And Preview** shows what would open, and nothing changes until **Approve And Enable**. If the list changes between the review and the approval, the approval is refused and the review loads again. **Review Changes** in the row menu shows the same view at any time.

### What a sync does

- **Port added or removed** - the policy of the address changes to match. With **Leave it open**, removed ports stay.
- **New address** - a resource is created in the network you set for it, without groups. It is deleted when its last port leaves the list, unless something else, such as another Ports integration, uses it. It takes the name of its server. If several servers share the address, the address is the name. If another resource has the same name, the address is added to it.
- **Name changed** - the request search shows the new name of each server next to its port. A resource that the integration created for one server is renamed too, unless another Ports integration opens ports on it. Other resources keep their names.
- **Already open** - an address that the same people can already reach on every port is left alone.
- **Needs fixing** - a record that can't be opened safely is skipped and reported, and the status is **Warning**. Examples: no network for its site, a hostname in place of an address, a missing port on an address that also has records with ports or a manual policy, or an address that exists twice in NetBird.
- **Source error or empty list** - nothing changes.

Only policies that this integration created are changed or deleted. Manual policies on the same address stay as they are.

The same address can be on the lists of several Ports integrations. It stays one resource, and each integration has its own policy on it with exactly the ports of its own list. A port stays open for the people of an Access Profile as long as one of the integrations opens it for them. Changes made in NetBird to the access of a managed policy (`Managed Ports - <address>`) are overwritten; its description is yours and stays.

Turning the integration off keeps the open ports and stops the syncs. An import brings a Ports integration back turned off.

People can find each open port in the request search by the name of its server. See [Access Requests](access-requests.md).

## Deleting an integration

Delete asks what should happen in NetBird, for both types. Nothing is chosen in advance.

- **Keep** - everything the integration manages stays as it is, open ports included, and nothing is synced anymore. From then on you manage it in NetBird.
- **Delete, for an Addresses integration** - deletes every resource it manages, also one that was in NetBird before the integration took it over, together with the policies that are only about that resource. The dialog shows how many.
- **Delete, for a Ports integration** - closes the ports it opened and deletes the resources that Ports integrations created and nothing uses.

A resource that something else uses stays: another integration, a policy that also covers other resources or a group it is in, a reverse proxy service, or temporary, recurring or requested access. Only the Access Profiles of the deleted integration are taken off it. A group that an earlier Access Profile of the integration left on a resource counts as such a use.

If NetBird doesn't confirm a change, the integration stays, turned off. Delete it again to finish. An integration can't be deleted while a new container takes over during an update; try again in a minute.

## Diagnostics

- **Test connection & mapping** - fetches + maps **without** creating anything; shows a preview of mapped items, marks invalid addresses and **blocklisted** ones, and flags duplicate addresses.
- **Sync Now** - runs immediately and reports counts.
- **Repair / Forget** - reconcile the ledger against reality / stop managing everything (leaves resources in NetBird as-is). The tracking list marks a row as an orphan the same way (an unreadable network shows as unknown, not orphan). Repair checks each row in the network it recorded; if a network's resource list can't be read, it changes nothing. Rows of a network that was deleted are removed as orphans.
- While a sync of an integration runs, editing it, deleting it, Repair and Forget are refused with "A sync is running. Try again in a minute."
- An automation can only be saved with Access Profiles that exist, and a profile an automation uses can't be deleted.
- Per-run history is kept for observability.

## Gotchas

- Blocked entirely in **read-only mode** (the scheduler is disabled and manual runs return 403).
- The scheduler is a single-process 60-second tick with an in-memory guard (no overlapping runs of the same automation) and clears crash-stuck `running` flags on startup.
- Adopting means the automation will later **disable/delete** that resource per the removal mode - only adopt sources you trust to be authoritative.
