import { CalendarClock, Clock } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@nb/components/Tabs';
import { AccessPageHeader } from '@/components/access/AccessPageHeader';
import { GrantsTable } from '@/components/access/GrantsTable';
import { RecurringPanel } from '@/components/access/RecurringPanel';
import { useUrlTab } from '@/lib/useUrlTab';

type TemporaryTab = 'grants' | 'recurring';

export default function TemporaryAccessPage() {
  const [tab, setTab] = useUrlTab<TemporaryTab>(['grants', 'recurring'], 'grants');

  return (
    <>
      <AccessPageHeader title="Temporary Access">
        Grant a user time-boxed access to resources - applied now, automatically revoked when it expires.
      </AccessPageHeader>
      <Tabs value={tab} onValueChange={(v) => setTab(v as TemporaryTab)} className="pb-0 mb-0">
        <TabsList justify="start" className="px-4 sm:px-8">
          <TabsTrigger value="grants" data-testid="temporary-access-tab-grants">
            <Clock size={14} />
            Grants
          </TabsTrigger>
          <TabsTrigger value="recurring" data-testid="temporary-access-tab-recurring">
            <CalendarClock size={14} />
            Recurring
          </TabsTrigger>
        </TabsList>
        <TabsContent value="grants" className="pb-8">
          <GrantsTable />
        </TabsContent>
        <TabsContent value="recurring" className="pb-8">
          <RecurringPanel />
        </TabsContent>
      </Tabs>
    </>
  );
}
