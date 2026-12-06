import { AccessProfilesTable } from '@/components/operations/AccessProfilesTable';
import { OpsPageHeader } from '@/components/operations/OpsParts';

export default function AccessProfilesPage() {
  return (
    <>
      <OpsPageHeader title="Access Profiles">
        Reusable access definitions. A Shared profile bundles source groups and protocol/ports into one policy that many resources inherit - edit once, applies to all. A Direct profile is just a protocol/ports preset used when adding a per-resource policy (sources come from the network).
      </OpsPageHeader>
      <AccessProfilesTable />
    </>
  );
}
