import type { ReactNode } from 'react';
import { ShieldCheck, Hexagon, Disc3, Flag, Network, ServerCog, FileKey2 } from 'lucide-react';
import type { PostureChecks as Checks, CaCertInfo } from '@/lib/types';
import { CERT_MOBILE_NOTE, CERT_VERSION_NOTE, checkKeyTitle, unknownCheckKeys } from '@/components/policies/postureCheckKinds';

export { CERT_MOBILE_NOTE, CERT_VERSION_NOTE };

export type Meta = { icon: ReactNode; iconClass: string; title: string; desc: string };
export const META: Record<'nb' | 'os' | 'geo' | 'net' | 'proc' | 'cert', Meta> = {
  nb: { icon: <Hexagon size={18} />, iconClass: 'bg-linear-to-tr/srgb from-netbird-200 to-netbird-100 text-netbird-950', title: 'NetBird Client Version', desc: 'Restrict access to peers with a specific NetBird client version.' },
  os: { icon: <Disc3 size={16} />, iconClass: 'bg-linear-to-tr/srgb from-nb-gray-500 to-nb-gray-300 text-nb-gray-900', title: 'Operating System', desc: 'Restrict access in your network based on the operating system.' },
  geo: { icon: <Flag size={16} />, iconClass: 'bg-linear-to-tr/srgb from-indigo-500 to-indigo-400 text-white', title: 'Country & Region', desc: 'Restrict access in your network based on country or region.' },
  net: { icon: <Network size={16} />, iconClass: 'bg-linear-to-tr/srgb from-blue-500 to-blue-400 text-white', title: 'Peer Network Range', desc: 'Restrict access by allowing or blocking peer network ranges.' },
  proc: { icon: <ServerCog size={18} />, iconClass: 'bg-linear-to-tr/srgb from-nb-gray-500 to-nb-gray-300 text-nb-gray-900', title: 'Process', desc: 'Restrict access in your network based on running processes of a peer.' },
  cert: { icon: <FileKey2 size={16} />, iconClass: 'bg-linear-to-tr/srgb from-emerald-500 to-emerald-400 text-white', title: 'Certificate', desc: 'Restrict access to peers holding a certificate issued by your own certificate authority.' },
};

export function CertInfoLine({ info }: { info?: CaCertInfo }) {
  if (!info) return null;
  if (!info.ok) return <span className="text-xs text-red-500">{info.error}</span>;
  return (
    <span className="flex flex-col gap-0.5 text-xs text-nb-gray-500 dark:text-nb-gray-400 min-w-0">
      <span className="truncate" title={info.subject}>{info.subject}</span>
      <span className="font-mono break-all text-nb-gray-400">SHA-256 {info.fingerprint256}</span>
      {info.expired && <span className="text-red-500">Expired on {new Date(info.validTo || '').toLocaleDateString()}</span>}
      {!info.isCA && <span className="text-amber-600 dark:text-amber-400">Not marked as a CA certificate - peers' certificates won't chain to it unless it is the issuing CA.</span>}
    </span>
  );
}

export const activeMetas = (c: Checks): Meta[] => {
  const out: Meta[] = [];
  if (c.nb_version_check) out.push(META.nb);
  if (c.os_version_check) out.push(META.os);
  if (c.geo_location_check) out.push(META.geo);
  if (c.peer_network_range_check) out.push(META.net);
  if (c.process_check) out.push(META.proc);
  if (c.certificate_check) out.push(META.cert);
  for (const k of unknownCheckKeys(c)) out.push({ icon: <ShieldCheck size={16} />, iconClass: META.os.iconClass, title: checkKeyTitle(k), desc: '' });
  return out;
};
