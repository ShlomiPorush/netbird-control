import { CleanupView } from '@/components/operations/CleanupView';
import { OpsPageHeader } from '@/components/operations/OpsParts';

export default function CleanupPage() {
  return (
    <>
      <OpsPageHeader title="Cleanup">
        Leftovers that accumulate over time - dangling policies, unused groups, unreachable resources and long-offline devices. Nothing is deleted automatically; review and clean what you recognize - or mark a finding as ignored when it is deliberate (e.g. a resource kept without default policies, reachable only via access requests).
      </OpsPageHeader>
      <CleanupView />
    </>
  );
}
