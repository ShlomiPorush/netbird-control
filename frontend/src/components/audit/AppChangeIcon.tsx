import type { ComponentType } from 'react';
import { Building, Cog, HelpCircle, KeyRound, MonitorPlay, Workflow } from 'lucide-react';
import AccessControlIcon from '@nb/assets/icons/AccessControlIcon';
import DNSIcon from '@nb/assets/icons/DNSIcon';
import GroupsIcon from '@nb/assets/icons/GroupsIcon';
import type { IconProps } from '@nb/assets/icons/IconProperties';
import NetworkRoutesIcon from '@nb/assets/icons/NetworkRoutesIcon';
import PeerIcon from '@nb/assets/icons/PeerIcon';
import ReverseProxyIcon from '@nb/assets/icons/ReverseProxyIcon';
import TeamIcon from '@nb/assets/icons/TeamIcon';

type Glyph = { kind: 'svg'; Icon: ComponentType<IconProps> } | { kind: 'lucide'; Icon: ComponentType<{ size?: number; className?: string }> };

const svg = (Icon: ComponentType<IconProps>): Glyph => ({ kind: 'svg', Icon });
const lucide = (Icon: ComponentType<{ size?: number; className?: string }>): Glyph => ({ kind: 'lucide', Icon });

const BY_PREFIX: Record<string, Glyph> = {
  peer: svg(PeerIcon),
  group: svg(GroupsIcon),
  user: svg(TeamIcon),
  policy: svg(AccessControlIcon),
  posture: svg(AccessControlIcon),
  profile: svg(AccessControlIcon),
  network: svg(NetworkRoutesIcon),
  resource: svg(NetworkRoutesIcon),
  router: svg(NetworkRoutesIcon),
  proxy: svg(ReverseProxyIcon),
  dns: svg(DNSIcon),
  settings: lucide(Cog),
  filter: lucide(Cog),
  blocklist: lucide(Cog),
  retention: lucide(Cog),
  backup: lucide(Cog),
  webhook: lucide(Cog),
  apikey: lucide(Cog),
  template: lucide(Cog),
  cleanup: lucide(Cog),
  notice: lucide(Cog),
  events: lucide(Cog),
  request: lucide(KeyRound),
  grant: lucide(KeyRound),
  recert: lucide(KeyRound),
  review: lucide(KeyRound),
  access: lucide(KeyRound),
  recurring: lucide(KeyRound),
  remote_access: lucide(MonitorPlay),
  automation: lucide(Workflow),
  tenant: lucide(Building),
};

export function appChangeIconKey(action: string): string {
  const prefix = (action || '').split('.')[0];
  return Object.prototype.hasOwnProperty.call(BY_PREFIX, prefix) ? prefix : 'unknown';
}

export function AppChangeIcon({ action }: { action: string }) {
  const key = appChangeIconKey(action);
  const glyph = key === 'unknown' ? lucide(HelpCircle) : BY_PREFIX[key];
  return (
    <span className="flex items-center justify-center" data-icon={key}>
      {glyph.kind === 'svg'
        ? <glyph.Icon size={16} className="fill-nb-gray-300 shrink-0" />
        : <glyph.Icon size={16} className="shrink-0" />}
    </span>
  );
}
