// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { Modal, ModalContent } from "@nb/components/modal/Modal";
import { cn } from "@nb/utils/helpers";
import * as React from "react";
import { PostureCheck } from "@nb/interfaces/PostureCheck";
import PostureCheckBrowseTable from "@nb/modules/posture-checks/table/PostureCheckBrowseTable";

type Props = {
  onSuccess: (checks: PostureCheck[]) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};
export const PostureCheckBrowseModal = ({
  onSuccess,
  open,
  onOpenChange,
}: Props) => {
  return (
    <Modal open={open} onOpenChange={onOpenChange} key={open ? 1 : 0}>
      <ModalContent
        maxWidthClass={cn("relative", "max-w-2xl")}
        className={"pb-0"}
        showClose={false}
      >
        <PostureCheckBrowseTable
          onAdd={(checks) => {
            onSuccess(checks);
            onOpenChange(false);
          }}
        />
      </ModalContent>
    </Modal>
  );
};
