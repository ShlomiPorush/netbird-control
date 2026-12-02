import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import RoundedFlag from '@nb/assets/countries/RoundedFlag';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { PostureCheckChecksCell } from '@nb/modules/posture-checks/table/cells/PostureCheckChecksCell';
import { useCaCertInspection, useCountries } from '@/lib/queries';
import type { CaCertInfo, OsVersionCheck, PostureCheck } from '@/lib/types';
import { CERT_MOBILE_NOTE, CERT_VERSION_NOTE, CHECK_TITLES, checkKeyTitle, type KnownCheckKey, unknownCheckKeys } from './postureCheckKinds';

const OS_ROWS: { key: keyof OsVersionCheck; label: string; kernel: boolean }[] = [
  { key: 'android', label: 'Android', kernel: false },
  { key: 'darwin', label: 'macOS', kernel: false },
  { key: 'ios', label: 'iOS', kernel: false },
  { key: 'linux', label: 'Linux', kernel: true },
  { key: 'windows', label: 'Windows', kernel: true },
];

const versionOrAny = (version?: string) => (!version || version === '0' ? 'Any version' : version);

function Section({ kind, title, action, children }: {
  kind?: KnownCheckKey;
  title?: string;
  action?: 'allow' | 'deny';
  children: ReactNode;
}) {
  const heading = kind ? CHECK_TITLES[kind] : { title: title || '', description: '' };
  return (
    <div className="rounded-md border border-nb-gray-900 bg-nb-gray-920/30 p-4 min-w-0">
      <div className="flex items-start justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <div className="text-sm font-medium text-nb-gray-100">{heading.title}</div>
          {heading.description && <div className="text-xs text-nb-gray-400 mt-0.5">{heading.description}</div>}
        </div>
        {action && (
          <Badge variant={action === 'allow' ? 'green' : 'red'} className="shrink-0">
            {action === 'allow' ? 'Allow Only' : 'Block'}
          </Badge>
        )}
      </div>
      <div className="mt-3 text-sm text-nb-gray-300 min-w-0">{children}</div>
    </div>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <Badge variant="gray" className="font-mono text-[0.74rem] max-w-full break-all whitespace-normal text-left">
      {children}
    </Badge>
  );
}

export function CertificateLine({ info }: { info?: CaCertInfo }) {
  if (!info) return null;
  if (!info.ok) return <span className="text-xs text-red-500">{info.error}</span>;
  return (
    <span className="flex flex-col gap-0.5 text-xs text-nb-gray-400 min-w-0">
      <span className="break-words text-nb-gray-300">{info.subject}</span>
      <span className="font-mono break-all">SHA-256 {info.fingerprint256}</span>
      {info.expired && <span className="text-red-500">Expired on {new Date(info.validTo || '').toLocaleDateString()}</span>}
      {!info.isCA && <span className="text-yellow-500">Not marked as a CA certificate - peers' certificates won't chain to it unless it is the issuing CA.</span>}
    </span>
  );
}

function PostureCheckDetails({ check }: { check: PostureCheck }) {
  const checks = check.checks || {};
  const countries = useCountries(!!checks.geo_location_check).data || [];
  const countryName = (code: string) => countries.find((c) => c.country_code === code)?.country_name || code;
  const pems = checks.certificate_check?.ca_certificates || [];
  const certificates = useCaCertInspection(pems);
  const unknown = unknownCheckKeys(checks);

  return (
    <div className="px-8 pb-6 flex flex-col gap-3 min-w-0">
      {checks.nb_version_check && (
        <Section kind="nb_version_check">
          Minimum client version: <span className="font-medium text-nb-gray-100">{versionOrAny(checks.nb_version_check.min_version)}</span>
        </Section>
      )}

      {checks.geo_location_check && (
        <Section kind="geo_location_check" action={checks.geo_location_check.action}>
          <div className="flex flex-col gap-1.5">
            {(checks.geo_location_check.locations || []).map((location, index) => (
              <div key={index} className="flex items-center gap-2 min-w-0">
                <span className="shrink-0 border-2 border-nb-gray-900/50 rounded-full">
                  <RoundedFlag country={location.country_code} size={20} />
                </span>
                <span className="min-w-0 break-words">
                  <span className="font-medium text-nb-gray-100">{countryName(location.country_code)}</span>
                  {location.city_name ? `, ${location.city_name}` : ''}
                </span>
              </div>
            ))}
            {!(checks.geo_location_check.locations || []).length && <span className="text-nb-gray-400">No locations listed.</span>}
          </div>
        </Section>
      )}

      {checks.os_version_check && (
        <Section kind="os_version_check">
          <div className="flex flex-col gap-1.5">
            {OS_ROWS.filter((row) => checks.os_version_check?.[row.key]).map((row) => {
              const entry = checks.os_version_check![row.key] as { min_version?: string; min_kernel_version?: string };
              return (
                <div key={row.key} className="flex items-center justify-between gap-4">
                  <span>{row.label}{row.kernel ? ' (Kernel)' : ''}</span>
                  <Chip>{versionOrAny(row.kernel ? entry.min_kernel_version : entry.min_version)}</Chip>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {checks.peer_network_range_check && (
        <Section kind="peer_network_range_check" action={checks.peer_network_range_check.action}>
          <div className="flex flex-wrap gap-1.5">
            {(checks.peer_network_range_check.ranges || []).map((range, index) => <Chip key={index}>{range}</Chip>)}
            {!(checks.peer_network_range_check.ranges || []).length && <span className="text-nb-gray-400">No ranges listed.</span>}
          </div>
        </Section>
      )}

      {checks.process_check && (
        <Section kind="process_check">
          <div className="flex flex-col gap-2">
            {(checks.process_check.processes || []).map((process, index) => (
              <div key={index} className="flex flex-col gap-1 min-w-0">
                {process.windows_path && <div className="flex items-center gap-2 min-w-0"><span className="w-16 shrink-0 text-xs text-nb-gray-400">Windows</span><Chip>{process.windows_path}</Chip></div>}
                {process.mac_path && <div className="flex items-center gap-2 min-w-0"><span className="w-16 shrink-0 text-xs text-nb-gray-400">macOS</span><Chip>{process.mac_path}</Chip></div>}
                {process.linux_path && <div className="flex items-center gap-2 min-w-0"><span className="w-16 shrink-0 text-xs text-nb-gray-400">Linux</span><Chip>{process.linux_path}</Chip></div>}
              </div>
            ))}
            {!(checks.process_check.processes || []).length && <span className="text-nb-gray-400">No processes listed.</span>}
          </div>
        </Section>
      )}

      {checks.certificate_check && (
        <Section kind="certificate_check">
          <div className="flex flex-col gap-2.5">
            {pems.map((_, index) => (
              <div key={index} className="flex flex-col gap-0.5 min-w-0">
                <span className="text-xs text-nb-gray-400">CA Certificate {pems.length > 1 ? index + 1 : ''}</span>
                {certificates.data
                  ? <CertificateLine info={certificates.data[index]} />
                  : <span className="text-xs text-nb-gray-400">{certificates.isError ? "Couldn't read the certificate." : 'Reading...'}</span>}
              </div>
            ))}
            <span className="text-xs text-yellow-500">{CERT_MOBILE_NOTE} {CERT_VERSION_NOTE}</span>
          </div>
        </Section>
      )}

      {unknown.map((key) => (
        <Section key={key} title={checkKeyTitle(key)}>
          <span className="text-nb-gray-400">This check type can't be shown here. It is kept as it is.</span>
        </Section>
      ))}
    </div>
  );
}

export function PostureCheckDetailModal({ check, onClose }: { check: PostureCheck | null; onClose: () => void }) {
  return (
    <Modal open={!!check} onOpenChange={(open) => { if (!open) onClose(); }}>
      {check && (
        <ModalContent maxWidthClass="max-w-xl">
          <ModalHeader
            icon={<ShieldCheck size={18} />}
            title={check.name}
            description={check.description?.trim() || 'Read-only view of this posture check.'}
            color="netbird"
          />
          <div className="px-8 pb-4">
            <PostureCheckChecksCell check={check} disableHover />
          </div>
          <PostureCheckDetails check={check} />
          <ModalFooter className="items-center">
            <div className="flex gap-3 w-full justify-end">
              <ModalClose asChild>
                <Button variant="secondary">Close</Button>
              </ModalClose>
            </div>
          </ModalFooter>
        </ModalContent>
      )}
    </Modal>
  );
}
