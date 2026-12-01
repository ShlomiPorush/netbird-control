# NetBird dashboard code in netbird-control

This folder holds files from the NetBird dashboard:

- Source: <https://github.com/netbirdio/dashboard>
- Commit: `71a66a777d318a92378075df5cfbe61f9536d9b8`
- License: GNU Affero General Public License v3.0. The full text is in [`LICENSE`](LICENSE), copied unchanged from that commit.

The netbird-control frontend, as built, includes these files. The combined frontend is therefore offered under AGPL-3.0. The version number in the app links to the source of that version. netbird-control's own files outside this folder keep the MIT License in the repository's root `LICENSE`.

## How the files are taken

`frontend/scripts/import-netbird-dashboard.mjs <clone> <sha> [out-dir]` reads every path in [`manifest.json`](manifest.json) from the Git objects of that commit, not from a working tree. For each code and style file it does two things:

- It rewrites the upstream path aliases `@/`, `@components/`, `@hooks/` and `@utils/` to `@nb/...`.
- It adds this line at the top, in the file's comment syntax: `Modified by netbird-control on <date>. See NOTICE.md.`

The date of each file comes from `manifest.json`. It is the date of the file's last change, and it is updated whenever the file is changed by hand. Assets (the SVG and PNG files) are copied unchanged.

To move to a newer upstream commit, run the script for the old commit and for the new commit into two scratch folders. Then use `git merge-file` to merge each file in this folder with those two versions. Finally, update `manifest.json` and the list below.

## Changes made by hand after the import

- `app/(dashboard)/peer/page.tsx` (2026-12-01):
  - The page is `/peers/:id` and reads the app's peer detail and viewer instead of the peer, permissions, countries, routes and reverse proxy providers. A failed request shows "Peer Not Found", and loading shows the peer skeleton.
  - The tabs are Overview and Traffic Events, chosen by `?tab=overview|traffic`. Traffic Events shows the app's own traffic view inside an element with the `nb-legacy` class. Removed the network routes, accessible peers, services and remote jobs tabs.
  - The header shows the status dot, the peer's name (or hostname, IP or id), the Login Required and Ephemeral badges, the owner of a user device as a link to `/users/:id`, and Diagnose and View Raw buttons. Removed the rename modal, the Cancel and Save Changes buttons and the settings context.
  - Added the app's compliance callout with a Revoke Bypass button for admins and the device's owner.
  - The information card shows the app's rows: NetBird and public IP, IPv6, network interfaces, domain name, hostname, region, operating system, kernel, SSH server, serial number, registration, last login, session expiry for user devices, last seen and the agent and UI versions. Below `sm` long values wrap in full instead of being cut with a tooltip. Removed the IP edit modals.
  - The second column shows the expiration settings read-only, the assigned groups as badges (links for admins) and the app's notes and tags. Removed the group selector, the SSH toggle and the remote access buttons.
  - The assigned groups leave out the `All` group, as upstream's `hideAllGroup` does, and carry the group's `issued` value for its icon.
  - Uses React Router instead of `next/link` and `next/navigation`.
- `app/(dashboard)/peers/page.tsx` (2026-12-01):
  - The heading shows no count until the peers have loaded.
  - Reads the app's peers list and viewer instead of the peers, users, permissions and bypass providers, and renders the table directly instead of lazily.
  - The heading shows the count and the kind ("N User Devices", "N Servers", or "N Devices" for a device owner) with the app's descriptions.
  - The kind is `?kind=user-device|server`, user devices by default. A device owner sees all their devices without kinds. `?status=online|offline` sets the first status filter once.
  - Removed the page container (the shell provides it), the distributor redirect and the restricted-user install view.
  - Shows the loading state until the first load answers, also while it waits offline, and passes the error of a failed first load to the table, which then shows it instead of the getting-started card.
- `app/(dashboard)/team/user/page.tsx` (2026-12-02):
  - The page is `/users/:id` and reads the app's user detail and viewer instead of the users list, permissions and logged-in user providers. Loading shows a spinner, and a failed request (403 or 404) shows "User Not Found".
  - The breadcrumb links to Users, or to Service Users for a service user, for admins. Other viewers see "My Account" without a link.
  - The header shows the user's name, and for admins the app's actions instead of Cancel and Save Changes: Check Access (`/access?section=check&user=`, not for service users), Resend Invitation for an invited user, and Delete User for anyone but the owner and the viewer, with the app's confirmation that the user's devices are removed. After a delete the page opens `/users`.
  - The two columns stack below `lg`. Below `sm` the name and e-mail wrap in full instead of being cut with a tooltip.
  - The information card shows Name, E-Mail, Status from the app's status rules, the NetBird MFA row for admins (not for service users), the Block User switch for admins on anyone but the owner and the viewer, and Last login ("Never" when the user never signed in).
  - Auto-assigned groups are a read-only list of group badges for every viewer, linked to the group page for admins, with "Not a member of any group." when empty. The role is the role selector, disabled. Removed the group selector, role editing, the owner-role rule and the save request.
  - The peers come from the user detail. Removed the access tokens tab and its modal, and the tabs.
  - Uses React Router instead of `next/navigation` and `useRedirect`.
- `app/(dashboard)/team/users/page.tsx` (2026-12-02):
  - One page serves both tabs: `/users` for Users and `/users?tab=service-users` for Service Users, with the heading and description of the dashboard's service users page on that tab. `/users?tab=groups` opens `/groups`.
  - Reads the app's users list and groups instead of the users fetches, the groups provider and the permissions provider, and splits the list by `is_service_user`. A failed first load is passed to the table.
  - Refresh asks the app to refresh from NetBird (`POST /api/refresh`) and reloads the users.
  - Removed the page container, the restricted-access view, the identity provider and account MFA cards and the lazy loading.
- `app/globals.css` (2026-12-01):
  - Removed `@import 'tailwindcss'` and `@custom-variant dark`. The app's stylesheet imports Tailwind once, defines its own dark variant, and imports this file.
  - Removed the tokens whose values equal the app's: the text line heights and the `netbird` and `nb-blue` palettes. Removed the Tailwind v3 base rules that the app already has.
  - Moved the tokens whose values differ from the app's onto `.nb-shell` and `.dark .nb-shell`: `--radius-sm`, `--blur-sm`, the `gray`, `red`, `yellow`, `green`, `blue`, `indigo`, `purple`, `pink`, `neutral`, `zinc`, `sky`, `amber` and `orange` palettes, the `nb-gray` ramp with its light and dark channels, and the skeleton colours.
  - Scoped the element rules under `.nb-shell`: the page background, `h1`, `h2`, `p`, the dark heading and paragraph colours, `outline-none`, `[placeholder]`, `.sticky` and `.animate-fade-in`.
  - Added a text colour and colour scheme on `.nb-shell`, and a scoped `shadow-sm` rule, because Tailwind writes the `--shadow-sm` value into the utility.
  - Renamed the `pulse` keyframes to `nb-slow-pulse`. Removed the `ping` keyframes, which equal Tailwind's.
  - Made `.table-fixed-scroll` a block below the `md` breakpoint, so the phone card list cannot widen the page.
  - Excluded elements inside an element with the `nb-legacy` class from the scoped element rules, so the app's own components keep their look there.
  - Removed the rules for modules that are not included: sonner toasts, VNC, xterm, React Flow and the control center, assistant markdown, timescape, the stepper, the animated gradient, and the overlay inset with its `:root` variables.
- `assets/countries/RoundedFlag.tsx` (2026-12-01): Uses `img` with the app's `/flags/4x3` files instead of `next/image`. Removed the unused React import.
- `assets/icons/CircleIcon.tsx`, `components/NoPeersGettingStarted.tsx`, `components/skeletons/SkeletonTable.tsx`, `components/table/DataTableHeadingPortal.tsx`, `components/table/DataTableRefreshButton.tsx`, `components/table/DataTableResetFilterButton.tsx`, `components/table/filters/CheckboxListPicker.tsx`, `components/table/filters/GroupsPicker.tsx`, `components/table/filters/RadioPicker.tsx`, `components/table/filters/StatusPicker.tsx`, `components/table/filters/UsersPicker.tsx`, `components/ui/MemoizedNetBirdIcon.tsx`, `components/ui/NotificationCountBadge.tsx`, `modules/peers/PeerOperatingSystemIcon.tsx`, `modules/users/SmallUserAvatar.tsx` (2026-12-01): Removed the unused React import.
- `assets/icons/NetBirdIcon.tsx`, `modules/peers/PeerOSCell.tsx` (2026-12-01): Use `img` instead of `next/image`.
- `cloud/mfa/UserMFAListItem.tsx` (2026-12-02):
  - Takes the user and resets MFA with the app's `useResetUserMfa` and confirmation dialog. A failed reset shows the server's message. Removed the auth service requests, the account MFA lookup, the status text, the Activate link, the toasts and the permission check; the page decides when the row shows.
  - On a device without hover the help opens on tap in a popover.
  - When the app reports that MFA reset is not available (`mfa_supported: false`), the button is disabled and the reason shows as text beside it.
  - The label stays on one line.
- `cloud/msp/MSPTenantsSwitcher.tsx` (2026-12-01):
  - Takes the tenants, the MSP account, the current account and a select callback as props, instead of reading the MSP, billing and application providers. The caller decides when the switcher shows.
  - Defines `TenantListItem` locally.
  - Removed the trial-expired badge, its tooltip and the subscription lookup.
  - Below `sm` the trigger shows only the avatar and the chevron.
- `components/Breadcrumbs.tsx` (2026-12-01): Uses React Router's `Link` instead of `next/link`.
- `components/Card.tsx` (2026-12-01): Below `sm` a list item shows its value under its label, aligned left. A copyable value is a button with a "Copy ..." title, so the keyboard reaches it. A copied value briefly shows a check instead of the copy icon, only when the copy worked.
- `components/DropdownMenu.tsx`, `components/Popover.tsx`, `components/Tooltip.tsx` (2026-12-01): Render their portals into the shell's overlay container (`useNbPortalContainer`).
- `components/FancyToggleSwitch.tsx` (2026-12-01): Passes `disabled` to the switch, which then keeps its full opacity.
- `components/HoverCard.tsx` (2026-12-01): Renders its portal into the shell's overlay container (`useNbPortalContainer`).
- `components/InlineLink.tsx` (2026-12-01): An internal address uses React Router's `Link`, and an external one a plain `a` with `rel="noopener noreferrer"` for a new tab, instead of `next/link`.
- `components/modal/Modal.tsx` (2026-12-01):
  - Removed the Matomo `ModalInsights` and the `flow` prop.
  - Removed the assistant panel handling: the non-modal mode beside the panel, the focus return and Tab handling, the outside-click and Escape guards, and the overlay marker. Radix Dialog's own focus, outside-click and Escape behaviour applies.
  - Renders its portal into the shell's overlay container, and locks the page scroll with the app's `useScrollLock` while open.
  - The overlay uses `fixed inset-0` instead of `nb-overlay-inset`, whose rule is not included, and the comment about that class is removed.
  - Uses index access instead of `Array.at`, which the app's TypeScript target does not include.
- `components/CopyToClipboardText.tsx` (2026-12-01): Renders a button instead of a `div`, so the keyboard reaches it, and shows its icon on keyboard focus as on hover.
- `components/NetBirdLogo.tsx` (2026-12-01): Uses `img` instead of `next/image`. Removed the unused React import.
- `components/PeerGroupSelector.tsx` (2026-12-02): Reduced to the groups list. It takes the groups as a prop and selects existing groups only. Removed the peers, resources and clusters tabs, the type-and-Enter group creation, the groups provider, the peers and resources requests, the policy, user and route counters, the peer-count badges and the disabled-group tooltip. The search placeholder reads "Search groups...".
- `components/SidebarItem.tsx` (2026-12-01):
  - Uses React Router's `useLocation` and `useNavigate` instead of `next/navigation` and the navigation guard.
  - A non-exact item is active on its own path and the paths below it, instead of on every path that contains its text.
  - A click is ignored only on the item's own path, so an item still opens its page from a page below it.
  - An item with a page renders as a React Router link, so middle-click and "open in new tab" work. A plain click on the item's own path does nothing, and a click in the mobile drawer closes it.
  - In the collapsed rail, the label, the chevron and the child dot follow keyboard focus inside the rail as they follow hover.
- `components/SidebarItemGroup.tsx` (2026-12-01): In the collapsed rail, the section heading and its divider follow keyboard focus inside the rail as they follow hover.
- `components/skeletons/SkeletonPeerDetail.tsx` (2026-12-01): The title and header skeletons shrink to the screen width.
- `components/table/DataTable.tsx` (2026-12-01):
  - Uses React Router's `useLocation` instead of `next/navigation`. Removed the match-sorter `itemRank` filter meta and the unused `addMeta` parameter.
  - New props: `keepFiltersInLocalStorage` (the Peers page keeps only sorting and paging between visits), `globalFilterFn`, `noResultsTitle` and `noResultsDescription`, and `mobileRows`, which renders a list from the same row model below `md` and hides the table there.
  - The page index moves to the last page whenever the rows shrink below it, for example after a delete.
  - A search that does not change the text keeps the page index, so the page kept in local storage survives the search box mounting.
  - The toolbar wraps onto more lines when it does not fit.
  - Setting the search to empty through the table, as a Reset button does, also remounts the search box, so the typed text and a pending debounced search are dropped.
- `components/table/DataTableGlobalSearch.tsx` (2026-12-01): Removed the Mod+K shortcut and its label, because Mod+K opens the app's search.
- `components/table/DataTableHeader.tsx` (2026-12-01): Removed the server-pagination sort sync and its `name` prop. Imports `Column` from `@tanstack/react-table`.
- `components/table/DataTableRowsPerPage.tsx` (2026-12-01): Offers 10, 25, 50 and 100 rows. The items sit in a `CommandList`, and opening the menu focuses the command root, so the arrow keys and Enter work.
- `components/ui/AddPeerDropdown.tsx` (2026-12-01): Offers User Device and Server only. Removed the peers fetch, the OIDC user and the first-run flag. The menu closes when an item opens the modal, so Escape and the trigger act on the modal and the menu as expected. Closing the modal asks the app to refresh and reloads the peers.
- `components/ui/DarkModeToggle.tsx` (2026-12-01): Reads and sets the app's theme (`@/contexts/ThemeContext`, where "System" means no stored choice). Removed the "Beta" badge.
- `components/ui/GroupBadge.tsx` (2026-12-01): The group page is a React Router link to `/groups/:id` (with `?tab=`) instead of a push to `/group?id=`. The click handler runs only when one is given.
- `components/ui/GroupBadgeIcon.tsx` (2026-12-01): Identifies the group from the `id` and `issued` it is given. Removed the groups provider lookup and the unused React import.
- `components/ui/LoginExpiredBadge.tsx` (2026-12-01): Reads "Login Required".
- `components/ui/MultipleGroups.tsx` (2026-12-01): Links follow `disableRedirect` instead of the permissions provider. Removed the users stack, the resources count and the description prop. On a device without hover the list opens on tap in a popover.
- `components/ui/NoResults.tsx` (2026-12-01): The reset button calls `onResetFilters` only, without rewriting the address.
- `components/ui/PageNotFound.tsx` (2026-12-01): Renders in the page flow without its own page container. Go Back uses React Router and opens the home page when there is no page to go back to. The card is full width below `md`.
- `components/ui/PeerCountBadge.tsx` (2026-12-01): Shows the group's `peers_count` and links to `/groups/:id?tab=peers` through React Router. Removed the groups provider, the resource count and the exception that kept the `All` group from linking.
- `components/ui/TextWithTooltip.tsx` (2026-12-01): Removed the unused React default import.
- `components/ui/UserAvatar.tsx` (2026-12-01): Removed the external profile picture, so the initials avatar always shows.
- `components/ui/UserDropdown.tsx` (2026-12-01):
  - Takes the profile path and the logout address as props, and reads the user from the application context. The name and email show only for a signed-in user.
  - Removed the "New: Light Mode" badge, Plans & Billing, Change Password, and the logout hotkey with its shortcut label.
- `contexts/ApplicationProvider.tsx` (2026-12-01): Reduced to a context that the shell fills: the mobile navigation, the collapsed sidebar and the user. Removed the OIDC user, the users preload, the latest-release fetch and the API parameters.
- `hooks/useCopyToClipboard.ts` (2026-12-01): Removed the toast and the `options` parameter. Copies with the app's `copyText`, which falls back to a hidden text area where the clipboard API is not available, and reports a copy only when it worked. The wrapper's element type is a type parameter.
- `interfaces/User.ts` (2026-12-02): Reduced to the `Role` enum. The app's own user types describe the data.
- `layouts/Header.tsx` (2026-12-01):
  - Removed the announcement banner, the help and support menu, the MSP and distributor transfer modals and the assistant button.
  - The logo opens the home page through React Router, and the collapse button shows for every user.
  - The header takes the app's content in `start` and `end` slots, and sticks to the top of the scrolling window.
- `layouts/Navigation.tsx` (2026-12-01):
  - The caller passes the items and the footer, instead of upstream's product sections, permission checks, agent network, billing and version info.
  - The desktop rail sticks below the header in the scrolling window. When collapsed, it still widens over the page on hover, and also while an element inside it has keyboard focus.
- `layouts/PageContainer.tsx` (2026-12-01):
  - Removed the inner `overflow-auto`, because the window scrolls.
  - Removed the padding for the collapsed rail, because the rail keeps its width in the layout.
  - Added `min-w-0`.
- `modules/common-table-rows/LastTimeRow.tsx` (2026-12-01): Accepts a date string.
- `modules/peer/MinimalPeersTable.tsx` (2026-12-02):
  - Takes the app's peers and a refresh callback instead of SWR and the permissions provider. A row opens `/peers/:id`.
  - Search covers name, IP and DNS label. The Online and Offline buttons use a filter that keeps the false value, and All shows every peer.
  - The OS column is a Version column with the version and OS, as on the Peers page.
  - Shows 25 rows per page. Below `md` the rows show as the app's cards. Removed the selection column.
- `modules/peer/PeerExpirationSettings.tsx` (2026-12-01): Shows the peer's Session Expiration and Require login after disconnect settings read-only, with the app's descriptions. Removed the update request, the toasts, the account settings and the permissions provider.
- `modules/peer/PeerExpirationToggle.tsx` (2026-12-01): A read-only switch that takes the value, title and description. Removed the permission, setup-key and global-setting tooltips.
- `modules/peer/PeerIssueIcon.tsx` (2026-12-01): Takes the state and message from the app's compliance rules, with the bypass expiry, the temporary device note and the reason. Removed the bypass, integrations and disapproval-reason modules.
- `modules/peers/PeerActionCell.tsx` (2026-12-01): Takes the row and the allowed actions as props. Offers View Details, Diagnose (`/troubleshoot?peer=`), Revoke Bypass and Delete. Removed approval, bypass, SSH, RDP, VNC, session expiration and exit node items with their providers and dialogs.
- `modules/peers/PeerAddressCell.tsx` (2026-12-01): Uses the app's peer type. On a device without hover the details open on tap in a popover.
- `modules/peers/PeerAddressTooltipContent.tsx` (2026-12-01): The region is the row's `geo`, or the country name from `Intl.DisplayNames` with the city. Removed the IPv6 and extra DNS label rows and the country provider. Exports `countryName`.
- `modules/peers/PeerLastSeenCell.tsx` (2026-12-01): Uses the app's peer type, shows "-" for a peer never seen, and shows the session expiry tag of a user device below.
- `modules/peers/PeerNameCell.tsx` (2026-12-01): Shows the owner from the row, up to three tags with "+N" and the note as their tooltip, and "Blocked: reason" for a non-compliant peer. Opens `/peers/:id`. Removed the users provider and the exit node, ephemeral and expiration indicators. Exports `PeerTags`.
- `modules/peers/PeersTable.tsx` (2026-12-01):
  - Takes the rows, the kind and the viewer's rights as props, and calls the app's delete, bulk delete and revoke-bypass mutations with the app's confirm dialogs. Removed SWR, the peer, users, permissions and bypass providers, the integrations hook and the browser-client toggle.
  - Columns: the select column for admins, name, address, groups, last seen (a connected peer counts as now) and version, with the row menu. A row click opens the peer.
  - The groups column leaves out the `All` group, as upstream's peer group cell does, and sorts by the remaining count. The groups carry their `issued` value for the icon.
  - The refresh button is always enabled. When the first load fails, the table shows the error with a Refresh button instead of the getting-started card.
  - The header checkbox selects the current page only, and selection clears when the kind or a filter changes and after a bulk action.
  - Filters: status, OS, groups, tags, inactive days and owner, plus the Non-Compliant and Bypassed toggles, each of which sets only its own filter. Search covers name, IP, DNS label, owner, groups, tags, note and MAC.
  - The kind switch always has one kind selected and resets the status, OS, groups and compliance filters. Rows per page sit in the toolbar, and the Add Peer menu always shows.
  - The bulk bar offers Add Tags (the app's tag modal) and Delete N. Below `md` the rows show as the app's cards, and the pagination uses the page padding and wraps.
- `modules/peers/PeerVersionCell.tsx` (2026-12-01): Removed the update-available hint, which needs the release fetch, and the `ephemeral` prop.
- `modules/setup-netbird-modal/AndroidTab.tsx`, `modules/setup-netbird-modal/DockerTab.tsx`, `modules/setup-netbird-modal/IOSTab.tsx`, `modules/setup-netbird-modal/MacOSTab.tsx`, `modules/setup-netbird-modal/WindowsTab.tsx` (2026-12-01): Use `a` with `rel="noopener noreferrer"` instead of `next/link`, and `img` instead of `next/image`. Removed the unused React import.
- `modules/setup-netbird-modal/SetupModal.tsx` (2026-12-01):
  - The setup key comes from the app's `useCreateSetupKey`, held in `SetupModalContent`: one key per opened modal, with the pending state and the error shared by every tab. The error shows in the modal.
  - Removed the toasts, the first-run greeting, the OIDC user, the auto-group and key-name props and the Matomo flow.
  - The server flow is titled "Install NetBird with Setup Key" before a key exists. The copy button uses the app's `copyText` and shows a check only when the copy worked.
- `modules/users/table-cells/UserActionCell.tsx` (2026-12-02): Shows Resend for an invited user and the menu with Delete when the caller allows it. Delete uses the app's confirmation text and `useDeleteUser`, and a failure shows the server's message. Removed approve, reject, block and unblock, the toasts and the permission provider.
- `modules/users/table-cells/UserBlockCell.tsx` (2026-12-02): Blocks and unblocks with the app's `useSetUserBlocked`. Both directions ask for confirmation, and a refusal shows the server's message. The page decides when the switch shows. Removed the toasts and the permission provider.
- `modules/users/table-cells/UserNameCell.tsx` (2026-12-02): Uses the app's user and status rules and takes `isCurrent` from the caller. Shows the e-mail as the name when there is no name. The cell is at most 300 pixels wide and truncates. Removed the identity provider lookup and its badge.
- `modules/users/table-cells/UserRoleCell.tsx` (2026-12-02): Uses the app's user type and shows "-" when there is no role. Removed the unused React import.
- `modules/users/table-cells/UserStatusCell.tsx` (2026-12-02): Uses the app's status rules. Only the Invited status has a help tooltip, which opens on tap in a popover on a device without hover. Removed the local-auth and pending-approval tooltips and the account provider.
- `modules/users/UserInviteModal.tsx` (2026-12-02):
  - Sends the invitation with the app's `useInviteUser` (name, e-mail, role and auto-assigned groups). A failed invitation shows the server's message in the modal, and the button shows the pending state.
  - The groups come from the app's groups list without `All`. The modal preselects the account's saved default groups once, dropping groups that no longer exist, and offers "Save Selection As Default" when the selection differs (`useSaveInviteDefaultGroups`).
  - The role list offers Admin, Network Admin, Auditor and User.
  - The name is limited to 100 characters, the e-mail is checked with the app's looser pattern instead of `validator.isValidEmail`, and Enter in the e-mail field sends the invitation. A line under the fields says that NetBird e-mails the invitation.
  - Removed the self-hosted create-user and invite-link modes, the success modal, the toasts, the Matomo `flow` prop and the group helper.
  - Uses `img` instead of `next/image`.
- `modules/users/UserPeersSection.tsx` (2026-12-02): Takes the user's peers and a refresh callback instead of fetching every peer.
- `modules/users/UserResendInviteButton.tsx` (2026-12-02): Takes the user id, e-mail, label and size, and resends with the app's `useResendInvite`. It shows "Sent" for 2 seconds after success and "Failed" with the server's message as its title for 4 seconds after a failure. Removed the toast and the permission check; the caller decides when it shows.
- `modules/users/UserRoleSelector.tsx` (2026-12-02): Lists the general roles only, without the category tabs. Removed the ownership transfer confirmation, the MSP, logged-in user and Agent Network providers and the `currentUser` prop. A disabled selector keeps full opacity and hides the chevron, and a role without an entry shows its name.
- `modules/users/UsersTable.tsx` (2026-12-02):
  - Serves the Users and Service Users tabs with the same columns, search, filter and sorting. Takes the app's users and groups and a refresh callback instead of SWR and the providers.
  - Status, its filter and its sorting use the app's status rules (Blocked, then Pending, then Invited, then Active). The only filter is Status; removed the Role and Groups filters and the pending-approval filter.
  - Search covers name, e-mail and role. The viewer's own row is matched by user id or e-mail.
  - The Groups column shows the auto-assigned groups with `MultipleGroups` and sorts by their count. Last Login shows "-" for a user who never signed in.
  - The row actions are Resend for an invited user and a menu with Delete for anyone but the owner and the viewer.
  - Each tab keeps its own sorting and paging in local storage; filters and search are not kept. Rows per page sit in the toolbar, and below `md` the rows show as the app's cards.
  - The Invite User button shows on the Users tab only. The empty Service Users tab says that service users created in NetBird appear there. A failed first load shows the error with a Refresh button.
  - Removed the invites table and its toggle, the add-user mode, the local-auth tooltip, the identity providers and the selection column.
- `modules/users/UsersTabs.tsx` (2026-12-02): The tabs link to `/users` and `/users?tab=service-users` through React Router. Removed the permission check and the navigation guard. Uses the `p-default` padding.
- `utils/helpers.ts` (2026-12-01): Removed `validator.isValidUrl`, which no retained file calls and whose pattern can backtrack exponentially.
- `utils/netbird.ts` (2026-12-01): Reduced to the `netbird up` command and the package links, with no management URL, because the app manages NetBird Cloud.

## Assets

- `assets/avatars/009.jpg`, `assets/avatars/030.jpg`, `assets/avatars/063.jpg`, `assets/avatars/086.jpg`: the avatar pictures of the Invite User modal, from the same commit, unchanged.
- `assets/netbird.svg`, `assets/netbird-full.svg`, `assets/netbird-full-light.svg`: the NetBird logo files from the same commit, unchanged. "NetBird" and its logo belong to their owner.
- `assets/app-store-badge.png`, `assets/google-play-badge.png`, `assets/os-icons/apple.svg`, `assets/os-icons/FreeBSD.png`: the store badges and operating system logos from the same commit, unchanged. They belong to their owners.
- Font: the dashboard's Inter font file is not included. The app uses the Inter font it already bundles (see the root `NOTICE`).
- Flags: `RoundedFlag` shows the app's own flag files in `frontend/public/flags`, which hold the same 270 country flags as the dashboard, under their own license in that folder. No flag files from the dashboard are included.
