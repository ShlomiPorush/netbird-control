import { useViewer } from '@/contexts/ViewerContext';
import { getTenantMode } from '@/lib/api';
import { accessPages, type AccessPage } from '@/lib/accessManagement';

export function useAccessPages(): AccessPage[] {
  const { restricted, canApprove, can, canCheckAccess } = useViewer();
  return accessPages({
    restricted,
    canApprove,
    canManageTemp: can('temp.manage'),
    canCheckAccess,
    inTenant: !!getTenantMode(),
  });
}
