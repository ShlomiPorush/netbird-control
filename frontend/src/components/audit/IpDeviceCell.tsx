import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { FlagIcon, GlobeIcon, MailIcon, MapPin, MonitorIcon, User2 } from 'lucide-react';
import CopyToClipboardText from '@nb/components/CopyToClipboardText';
import FullTooltip from '@nb/components/FullTooltip';
import { TrafficEventMachineType } from '@nb/cloud/traffic-events/interfaces/TrafficEvent';
import { ListItem, MachineCard } from '@nb/cloud/traffic-events/table/TrafficEventsMachineCell';
import type { IpAssignment } from '@/lib/types';

function Copy({ children, what }: { children: string; what: string }) {
  return (
    <CopyToClipboardText iconAlignment="right" message={`${what} has been copied to your clipboard`} alwaysShowIcon={true}>
      {children}
    </CopyToClipboardText>
  );
}

function deviceFields(r: IpAssignment): { icon: ReactNode; label: string; value: string; what: string }[] {
  const fields = [
    { icon: <MonitorIcon size={14} />, label: 'Peer', value: r.peerName || r.peerId, what: 'Name' },
    { icon: <GlobeIcon size={14} />, label: 'Domain', value: r.dnsLabel, what: 'Domain' },
    { icon: <User2 size={14} />, label: 'User', value: r.userName, what: 'User' },
    { icon: <MailIcon size={14} />, label: 'User E-Mail', value: r.userEmail, what: 'E-Mail' },
    { icon: <MapPin size={14} />, label: 'NetBird IP', value: r.ip, what: 'IP' },
    { icon: <GlobeIcon size={14} />, label: 'External IP', value: r.connectionIp, what: 'IP' },
    { icon: <FlagIcon size={14} />, label: 'Region', value: r.region, what: 'Region' },
  ];
  return fields.filter((f) => !!f.value);
}

export function IpDeviceCell({ row }: { row: IpAssignment }) {
  const navigate = useNavigate();
  const link = row.peerId ? `/peers/${encodeURIComponent(row.peerId)}` : undefined;
  return (
    <FullTooltip
      delayDuration={250}
      skipDelayDuration={100}
      contentClassName="p-0"
      interactive={true}
      content={
        <div className="text-xs flex flex-col" onClick={(e) => { e.stopPropagation(); e.preventDefault(); }}>
          {deviceFields(row).map((f) => (
            <ListItem key={f.label} icon={f.icon} label={f.label} value={<Copy what={f.what}>{f.value}</Copy>} />
          ))}
        </div>
      }
    >
      <MachineCard
        machine={{
          id: row.peerId,
          name: row.peerName || row.peerId,
          os: '',
          type: TrafficEventMachineType.PEER,
          address: row.ip,
          dns_label: row.dnsLabel,
          geo_location: { city_name: '', country_code: '' },
        }}
        onClick={link ? () => navigate(link) : undefined}
      />
    </FullTooltip>
  );
}
