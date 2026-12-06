import { OpsPageHeader } from '@/components/operations/OpsParts';
import { RemoteAccessHealthView } from '@/components/operations/RemoteAccessHealthView';

export default function RemoteAccessHealthPage() {
  return (
    <>
      <OpsPageHeader title="Remote Access Health">
        The gateways' health, the sessions and remote browsers open right now, and the servers launch links added. Remote Access is set up in Settings → Remote Access.
      </OpsPageHeader>
      <RemoteAccessHealthView />
    </>
  );
}
