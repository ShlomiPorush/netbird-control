import { NetworkAccessTable } from '@/components/operations/NetworkAccessTable';
import { OpsPageHeader } from '@/components/operations/OpsParts';

export default function NetworkAccessPage() {
  return (
    <>
      <OpsPageHeader title="Network Access">
        Choose which AD groups may edit or view (read-only) each network, and an optional default Access Profile for new resources there.
      </OpsPageHeader>
      <NetworkAccessTable />
    </>
  );
}
