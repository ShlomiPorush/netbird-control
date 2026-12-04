import { BlocklistTable } from '@/components/operations/BlocklistTable';
import { OpsPageHeader } from '@/components/operations/OpsParts';

export default function BlocklistPage() {
  return (
    <>
      <OpsPageHeader title="Blocklist">
        Addresses that may not be added as resources - by anyone (admins and editors) or by automations. Scope each entry to specific networks (or all but some). Set an entry to Disable or Delete existing to also act on resources that already exist, then run Enforce On Existing to apply it.
      </OpsPageHeader>
      <BlocklistTable />
    </>
  );
}
