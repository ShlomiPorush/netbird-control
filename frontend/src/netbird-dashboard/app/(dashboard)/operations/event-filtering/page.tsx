import { EventFilteringView } from '@/components/operations/EventFilteringView';
import { OpsPageHeader } from '@/components/operations/OpsParts';

export default function EventFilteringPage() {
  return (
    <>
      <OpsPageHeader title="Event Filtering">
        Discard noisy webhook traffic events before they're stored. Matching events are dropped; everything else is kept.
      </OpsPageHeader>
      <EventFilteringView />
    </>
  );
}
