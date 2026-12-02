import type { OsVersionCheck, PostureChecks } from '@/lib/types';

export const KNOWN_CHECK_KEYS = [
  'nb_version_check',
  'geo_location_check',
  'os_version_check',
  'peer_network_range_check',
  'process_check',
  'certificate_check',
] as const;

export type KnownCheckKey = (typeof KNOWN_CHECK_KEYS)[number];

export const CHECK_TITLES: Record<KnownCheckKey, { title: string; description: string }> = {
  nb_version_check: { title: 'NetBird Client Version', description: 'Restrict access to peers with a specific NetBird client version.' },
  geo_location_check: { title: 'Country & Region', description: 'Restrict access in your network based on country or region.' },
  os_version_check: { title: 'Operating System', description: 'Restrict access in your network based on the operating system.' },
  peer_network_range_check: { title: 'Peer Network Range', description: 'Restrict access by allowing or blocking peer network ranges.' },
  process_check: { title: 'Process', description: 'Restrict access in your network based on running processes of a peer.' },
  certificate_check: { title: 'Certificate', description: 'Restrict access to peers holding a certificate issued by your own certificate authority.' },
};

export const CERT_MOBILE_NOTE = 'This check is not supported on mobile devices. Peers running the NetBird iOS or Android app will always fail this check and be denied access.';
export const CERT_VERSION_NOTE = 'Requires NetBird management and clients v0.81 or newer.';

export function unknownCheckKeys(checks: PostureChecks | undefined): string[] {
  return Object.entries(checks || {})
    .filter(([key, value]) => !(KNOWN_CHECK_KEYS as readonly string[]).includes(key) && value)
    .map(([key]) => key);
}

export function checkKeyTitle(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function isCheckActive(checks: PostureChecks | undefined, key: string): boolean {
  return Boolean((checks as Record<string, unknown> | undefined)?.[key]);
}

export function hasActiveCheck(checks: PostureChecks | undefined): boolean {
  return Object.keys(checks || {}).some((key) => isCheckActive(checks, key));
}

export function withCheck<K extends KnownCheckKey>(checks: PostureChecks, key: K, value: PostureChecks[K] | undefined): PostureChecks {
  const next = { ...checks };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}

const OS_PLATFORMS: { key: keyof OsVersionCheck; label: string; kernel: boolean }[] = [
  { key: 'android', label: 'Android', kernel: false },
  { key: 'darwin', label: 'macOS', kernel: false },
  { key: 'ios', label: 'iOS', kernel: false },
  { key: 'linux', label: 'Linux (Kernel)', kernel: true },
  { key: 'windows', label: 'Windows (Kernel)', kernel: true },
];

export const versionOrAny = (version?: string) => (!version || version === '0' ? 'Any version' : version);

export function osVersionRows(check: OsVersionCheck): { key: string; label: string; value: string }[] {
  return OS_PLATFORMS.map((platform) => {
    const entry = check[platform.key] as { min_version?: string; min_kernel_version?: string } | undefined;
    const version = platform.kernel ? entry?.min_kernel_version : entry?.min_version;
    return { key: platform.key, label: platform.label, value: entry ? versionOrAny(version) : 'Blocked' };
  });
}
