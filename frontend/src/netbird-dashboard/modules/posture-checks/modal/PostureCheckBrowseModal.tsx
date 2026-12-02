// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { Modal, ModalContent } from "@nb/components/modal/Modal";
import { cn } from "@nb/utils/helpers";
import PostureCheckBrowseTable from "@nb/modules/posture-checks/table/PostureCheckBrowseTable";
import type { PostureCheck } from "@/lib/types";

type Props = {
  onSuccess: (ids: string[]) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  checks: PostureCheck[];
  selectedIds: string[];
  onRefresh: () => void;
  onView: (check: PostureCheck) => void;
};
export const PostureCheckBrowseModal = ({
  onSuccess,
  open,
  onOpenChange,
  checks,
  selectedIds,
  onRefresh,
  onView,
}: Props) => {
  return (
    <Modal open={open} onOpenChange={onOpenChange} key={open ? 1 : 0}>
      {open && (
        <ModalContent
          maxWidthClass={cn("relative", "max-w-2xl")}
          className={"pb-0"}
        >
          <PostureCheckBrowseTable
            checks={checks}
            selectedIds={selectedIds}
            onRefresh={onRefresh}
            onView={onView}
            onSave={(ids) => {
              onSuccess(ids);
              onOpenChange(false);
            }}
          />
        </ModalContent>
      )}
    </Modal>
  );
};
