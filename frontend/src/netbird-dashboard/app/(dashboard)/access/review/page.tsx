import { FileClock, RotateCcw } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@nb/components/Tabs';
import { AccessPageHeader } from '@/components/access/AccessPageHeader';
import { PastReviewsTable } from '@/components/access/PastReviewsTable';
import { ReviewRoundPanel } from '@/components/access/ReviewRoundPanel';
import { useUrlTab } from '@/lib/useUrlTab';

type ReviewTab = 'current' | 'past';

export default function AccessReviewPage() {
  const [tab, setTab] = useUrlTab<ReviewTab>(['current', 'past'], 'current');

  return (
    <>
      <AccessPageHeader title="Access Review">
        Every standing piece of access - unlimited bypasses, feature permissions, auto-approval rules and
        recurring access - must be explicitly kept or revoked, on a schedule.
      </AccessPageHeader>
      <Tabs value={tab} onValueChange={(v) => setTab(v as ReviewTab)} className="pb-0 mb-0">
        <TabsList justify="start" className="px-4 sm:px-8">
          <TabsTrigger value="current" data-testid="access-review-tab-current">
            <RotateCcw size={14} />
            Current Round
          </TabsTrigger>
          <TabsTrigger value="past" data-testid="access-review-tab-past">
            <FileClock size={14} />
            Past Reviews
          </TabsTrigger>
        </TabsList>
        <TabsContent value="current" className="pb-8">
          <ReviewRoundPanel />
        </TabsContent>
        <TabsContent value="past" className="pb-8">
          <PastReviewsTable />
        </TabsContent>
      </Tabs>
    </>
  );
}
