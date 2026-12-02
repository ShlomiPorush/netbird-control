import { Layers } from 'lucide-react';
import Badge from '@nb/components/Badge';
import { TapTooltip } from './TapTooltip';

export function ProfileBadge({ profileName }: { profileName: string }) {
  return (
    <TapTooltip
      label={`Managed by the "${profileName}" Access Profile`}
      content={
        <div className="max-w-xs text-xs">
          Managed by the &quot;{profileName}&quot; Access Profile - edit it under Operations → Access Profiles.
        </div>
      }
    >
      <Badge variant="blueDark" className="gap-1.5 shrink-0" data-testid="policy-profile-badge">
        <Layers size={11} />
        Profile
      </Badge>
    </TapTooltip>
  );
}
