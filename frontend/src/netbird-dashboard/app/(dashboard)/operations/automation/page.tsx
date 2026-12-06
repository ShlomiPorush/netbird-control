import { AutomationTable } from '@/components/operations/AutomationTable';
import { OpsPageHeader } from '@/components/operations/OpsParts';

export default function AutomationPage() {
  return (
    <>
      <OpsPageHeader title="Automation">
        Connect an external HTTP API that returns IP addresses and auto-provision NetBird resources from it - on a schedule or on demand.
      </OpsPageHeader>
      <AutomationTable />
    </>
  );
}
