import { Inbox, SlidersHorizontal, Zap } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@nb/components/Tabs';
import { AccessPageHeader } from '@/components/access/AccessPageHeader';
import { AutoApprovalPanel } from '@/components/access/AutoApprovalPanel';
import { RequestLimitsPanel } from '@/components/access/RequestLimitsPanel';
import { RequestsTable } from '@/components/access/RequestsTable';
import { useViewer } from '@/contexts/ViewerContext';
import { requestsTabs, type RequestsTab } from '@/lib/accessManagement';
import { useUrlTab } from '@/lib/useUrlTab';

export default function AccessRequestsPage() {
  const { isAdmin } = useViewer();
  const [tab, setTab] = useUrlTab<RequestsTab>(requestsTabs(isAdmin), 'requests');

  return (
    <>
      <AccessPageHeader title="Access Requests">
        Review requests for temporary access. Approving creates a time-boxed grant that auto-expires; you can
        also approve or deny from the Telegram group.
      </AccessPageHeader>
      {isAdmin ? (
        <Tabs value={tab} onValueChange={(v) => setTab(v as RequestsTab)} className="pb-0 mb-0">
          <TabsList justify="start" className="px-4 sm:px-8">
            <TabsTrigger value="requests" data-testid="access-requests-tab-requests">
              <Inbox size={14} />
              Requests
            </TabsTrigger>
            <TabsTrigger value="auto" data-testid="access-requests-tab-auto">
              <Zap size={14} />
              Auto-Approval
            </TabsTrigger>
            <TabsTrigger value="limits" data-testid="access-requests-tab-limits">
              <SlidersHorizontal size={14} />
              Request Limits
            </TabsTrigger>
          </TabsList>
          <TabsContent value="requests" className="pb-8">
            <RequestsTable />
          </TabsContent>
          <TabsContent value="auto" className="pb-8">
            <AutoApprovalPanel />
          </TabsContent>
          <TabsContent value="limits" className="pb-8">
            <RequestLimitsPanel />
          </TabsContent>
        </Tabs>
      ) : (
        <div className="pb-8">
          <RequestsTable />
        </div>
      )}
    </>
  );
}
