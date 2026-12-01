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

The date of each file comes from `manifest.json`. It is the date of the file's last change, and it is updated whenever the file is changed by hand. Assets (the SVG files) are copied unchanged.

To move to a newer upstream commit, run the script for the old commit and for the new commit into two scratch folders. Then use `git merge-file` to merge each file in this folder with those two versions. Finally, update `manifest.json` and the list below.

## Changes made by hand after the import

- `app/globals.css` (2026-12-01):
  - Removed `@import 'tailwindcss'` and `@custom-variant dark`. The app's stylesheet imports Tailwind once, defines its own dark variant, and imports this file.
  - Removed the tokens whose values equal the app's: the text line heights and the `netbird` and `nb-blue` palettes. Removed the Tailwind v3 base rules that the app already has.
  - Moved the tokens whose values differ from the app's onto `.nb-shell` and `.dark .nb-shell`: `--radius-sm`, `--blur-sm`, the `gray`, `red`, `yellow`, `green`, `blue`, `indigo`, `purple`, `pink`, `neutral`, `zinc`, `sky`, `amber` and `orange` palettes, the `nb-gray` ramp with its light and dark channels, and the skeleton colours.
  - Scoped the element rules under `.nb-shell`: the page background, `h1`, `h2`, `p`, the dark heading and paragraph colours, `outline-none`, `[placeholder]`, `.sticky` and `.animate-fade-in`.
  - Added a text colour and colour scheme on `.nb-shell`, and a scoped `shadow-sm` rule, because Tailwind writes the `--shadow-sm` value into the utility.
  - Renamed the `pulse` keyframes to `nb-slow-pulse`. Removed the `ping` keyframes, which equal Tailwind's.
  - Removed the rules for modules that are not included: sonner toasts, VNC, xterm, React Flow and the control center, assistant markdown, timescape, the stepper, the animated gradient, and the overlay inset with its `:root` variables.
- `cloud/msp/MSPTenantsSwitcher.tsx` (2026-12-01):
  - Takes the tenants, the MSP account, the current account and a select callback as props, instead of reading the MSP, billing and application providers. The caller decides when the switcher shows.
  - Defines `TenantListItem` locally.
  - Removed the trial-expired badge, its tooltip and the subscription lookup.
- `components/DropdownMenu.tsx`, `components/Popover.tsx`, `components/Tooltip.tsx` (2026-12-01): Render their portals into the shell's overlay container (`useNbPortalContainer`).
- `components/NetBirdLogo.tsx` (2026-12-01): Uses `img` instead of `next/image`. Removed the unused React import.
- `components/SidebarItem.tsx` (2026-12-01):
  - Uses React Router's `useLocation` and `useNavigate` instead of `next/navigation` and the navigation guard.
  - A non-exact item is active on its own path and the paths below it, instead of on every path that contains its text.
  - A click is ignored only on the item's own path, so an item still opens its page from a page below it.
- `components/ui/DarkModeToggle.tsx` (2026-12-01): Reads and sets the app's theme (`@/contexts/ThemeContext`, where "System" means no stored choice). Removed the "Beta" badge.
- `components/ui/TextWithTooltip.tsx` (2026-12-01): Removed the unused React default import.
- `components/ui/UserAvatar.tsx` (2026-12-01): Removed the external profile picture, so the initials avatar always shows.
- `components/ui/UserDropdown.tsx` (2026-12-01):
  - Takes the profile path and the logout address as props, and reads the user from the application context. The name and email show only for a signed-in user.
  - Removed the "New: Light Mode" badge, Plans & Billing, Change Password, and the logout hotkey with its shortcut label.
- `contexts/ApplicationProvider.tsx` (2026-12-01): Reduced to a context that the shell fills: the mobile navigation, the collapsed sidebar and the user. Removed the OIDC user, the users preload, the latest-release fetch and the API parameters.
- `layouts/Header.tsx` (2026-12-01):
  - Removed the announcement banner, the help and support menu, the MSP and distributor transfer modals and the assistant button.
  - The logo opens the home page through React Router, and the collapse button shows for every user.
  - The header takes the app's content in `start` and `end` slots, and sticks to the top of the scrolling window.
- `layouts/Navigation.tsx` (2026-12-01):
  - The caller passes the items and the footer, instead of upstream's product sections, permission checks, agent network, billing and version info.
  - The desktop rail sticks below the header in the scrolling window. When collapsed, it still widens over the page on hover.
- `layouts/PageContainer.tsx` (2026-12-01):
  - Removed the inner `overflow-auto`, because the window scrolls.
  - Removed the padding for the collapsed rail, because the rail keeps its width in the layout.
  - Added `min-w-0`.

## Assets

- `assets/netbird.svg`, `assets/netbird-full.svg`, `assets/netbird-full-light.svg`: the NetBird logo files from the same commit, unchanged. "NetBird" and its logo belong to their owner.
- Font: the dashboard's Inter font file is not included. The app uses the Inter font it already bundles (see the root `NOTICE`).
- Flags: no flag files from the dashboard are included.
