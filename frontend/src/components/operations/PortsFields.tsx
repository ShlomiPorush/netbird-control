import { useMemo } from 'react';
import { X } from 'lucide-react';
import Button from '@nb/components/Button';
import HelpText from '@nb/components/HelpText';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { FormField } from '@/components/access/AccessFormParts';
import type { NamedRef } from '@/components/forms/EditorModal';

export function PortsAccessFields({ profiles, profileId, onProfile, sites, siteNetworks, networks, onSiteNetworks }: {
  profiles: NamedRef[];
  profileId: string;
  onProfile: (id: string) => void;
  sites: string[];
  siteNetworks: Record<string, string>;
  networks: NamedRef[];
  onSiteNetworks: (next: Record<string, string>) => void;
}) {
  const networkOptions = useMemo(() => networks.map((n) => ({ value: n.id, label: n.name })), [networks]);
  const clear = (site: string) => onSiteNetworks(Object.fromEntries(Object.entries(siteNetworks).filter(([s]) => s !== site)));
  return (
    <>
      <FormField label="Who Gets Access" help="The people and device checks of this Access Profile get every port on the list.">
        {profiles.length ? (
          <SelectDropdown
            value={profileId}
            onChange={onProfile}
            options={profiles.map((p) => ({ value: p.id, label: p.name }))}
            placeholder="Select an Access Profile..."
            showSearch
          />
        ) : (
          <HelpText>No shared Access Profiles yet - create one in Operations → Access Profiles.</HelpText>
        )}
      </FormField>
      <FormField label="Network For New Addresses" help="An address NetBird already has stays in its own network. A new one goes to the network of its site.">
        {sites.length ? (
          <div className="flex flex-col gap-2" data-testid="site-networks">
            {sites.map((site) => (
              <div key={site} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-2">
                <span className="col-span-2 sm:col-span-1 text-sm text-nb-gray-200 truncate" title={site}><bdi>{site}</bdi></span>
                <SelectDropdown
                  value={siteNetworks[site] || ''}
                  onChange={(id) => onSiteNetworks({ ...siteNetworks, [site]: id })}
                  options={networkOptions}
                  placeholder="Select network..."
                  showSearch
                />
                <Button
                  variant="secondary"
                  className="!px-3"
                  onClick={() => clear(site)}
                  disabled={!siteNetworks[site]}
                  aria-label={`Clear the network of ${site}`}
                >
                  <X size={16} className="shrink-0" />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <HelpText>Press Test above to load the sites from the list.</HelpText>
        )}
      </FormField>
    </>
  );
}
