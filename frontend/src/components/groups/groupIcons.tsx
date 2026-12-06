import type { ReactNode } from 'react';
import { Layers3Icon } from 'lucide-react';
import AccessControlIcon from '@nb/assets/icons/AccessControlIcon';
import DNSIcon from '@nb/assets/icons/DNSIcon';
import DNSZoneIcon from '@nb/assets/icons/DNSZoneIcon';
import NetworkRoutesIcon from '@nb/assets/icons/NetworkRoutesIcon';
import PeerIcon from '@nb/assets/icons/PeerIcon';
import SetupKeysIcon from '@nb/assets/icons/SetupKeysIcon';
import TeamIcon from '@nb/assets/icons/TeamIcon';
import type { GroupTab } from './groupRules';

export const GROUP_TAB_ICONS: Record<GroupTab, (size: number, className?: string) => ReactNode> = {
  users: (size, className) => <TeamIcon size={size} className={className} />,
  peers: (size, className) => <PeerIcon size={size} className={className} />,
  policies: (size, className) => <AccessControlIcon size={size} className={className} />,
  resources: (size) => <Layers3Icon size={size} />,
  routes: (size, className) => <NetworkRoutesIcon size={size} className={className} />,
  nameservers: (size, className) => <DNSIcon size={size} className={className} />,
  zones: (size, className) => <DNSZoneIcon size={size + 4} className={className} />,
  'setup-keys': (size, className) => <SetupKeysIcon size={size} className={className} />,
};
