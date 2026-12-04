import { OpsPageHeader } from '@/components/operations/OpsParts';
import { SystemHealthView } from '@/components/operations/SystemHealthView';

export default function SystemHealthPage() {
  return (
    <>
      <OpsPageHeader title="System Health">
        The app's own liveness: background jobs, the database, integrations and open exposure. Refreshes every 30 seconds.
      </OpsPageHeader>
      <SystemHealthView />
    </>
  );
}
