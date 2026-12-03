import Badge from '@nb/components/Badge';
import { tenantStatus } from '@/lib/mspTenants';

export function TenantStatusBadge({ status }: { status: string }) {
  const view = tenantStatus(status);
  return (
    <Badge variant={view.variant} className="whitespace-nowrap" data-testid="tenant-status">
      {view.label}
    </Badge>
  );
}
