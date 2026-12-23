import { X } from 'lucide-react';
import Button from '@nb/components/Button';
import HelpText from '@nb/components/HelpText';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';

export function SiteNetworks({ sites, siteNetworks, networkOptions, onChange }: {
  sites: string[];
  siteNetworks: Record<string, string>;
  networkOptions: { value: string; label: string }[];
  onChange: (next: Record<string, string>) => void;
}) {
  if (!sites.length) return <HelpText margin={false}>Press Test to load the sites from the list.</HelpText>;
  const clear = (site: string) => onChange(Object.fromEntries(Object.entries(siteNetworks).filter(([s]) => s !== site)));
  return (
    <div className="flex flex-col gap-2" data-testid="site-networks">
      {sites.map((site) => (
        <div key={site} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-2">
          <span className="col-span-2 sm:col-span-1 text-sm text-nb-gray-200 truncate" title={site}><bdi>{site}</bdi></span>
          <SelectDropdown
            value={siteNetworks[site] || ''}
            onChange={(id) => onChange({ ...siteNetworks, [site]: id })}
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
  );
}
