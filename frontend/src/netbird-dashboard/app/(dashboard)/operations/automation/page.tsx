import { AutomationTable } from '@/components/operations/AutomationTable';
import { OpsPageHeader } from '@/components/operations/OpsParts';

export default function AutomationPage() {
  return (
    <>
      <OpsPageHeader title="Automation">
        Connect an external HTTP API that returns IP addresses or open ports, and keep NetBird in line with it - on a schedule or on demand.
      </OpsPageHeader>
      <AutomationTable />
    </>
  );
}
