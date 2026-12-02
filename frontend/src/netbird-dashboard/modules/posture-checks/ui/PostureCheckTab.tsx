// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { Callout } from "@nb/components/Callout";
import { TabsContent } from "@nb/components/Tabs";
import { useMemo, useState } from "react";
import Skeleton from "react-loading-skeleton";
import { PostureCheckBrowseModal } from "@nb/modules/posture-checks/modal/PostureCheckBrowseModal";
import PostureCheckMinimalTable from "@nb/modules/posture-checks/table/PostureCheckMinimalTable";
import { PostureCheckDetailModal } from "@/components/policies/PostureCheckDetailModal";
import type { PostureCheck } from "@/lib/types";

type Props = {
  checks: PostureCheck[];
  attachedIds: string[];
  setAttachedIds: (ids: string[]) => void;
  isLoading: boolean;
  loadError?: string;
  onRefresh: () => void;
};

export const PostureCheckTab = ({
  checks,
  attachedIds,
  setAttachedIds,
  isLoading,
  loadError,
  onRefresh,
}: Props) => {
  const [browseModal, setBrowseModal] = useState(false);
  const [detailCheck, setDetailCheck] = useState<PostureCheck | null>(null);

  const attached = useMemo(
    () =>
      attachedIds
        .map((id) => checks.find((check) => check.id === id))
        .filter((check): check is PostureCheck => !!check),
    [attachedIds, checks],
  );
  const unknownIds = useMemo(
    () => attachedIds.filter((id) => !checks.some((check) => check.id === id)),
    [attachedIds, checks],
  );

  const unavailable = loadError !== undefined && checks.length === 0;

  const removePostureCheck = (check: PostureCheck) => {
    setAttachedIds(attachedIds.filter((id) => id !== check.id));
  };

  return (
    <TabsContent value={"posture_checks"} className={"px-8 pb-8 mt-3 relative"}>
      {isLoading && (
        <div className={"flex flex-col gap-2"}>
          <Skeleton width={"100%"} height={41} />
          <Skeleton width={"100%"} height={42} />
          <Skeleton width={"100%"} height={42} />
          <Skeleton width={"100%"} height={41} />
        </div>
      )}

      {!isLoading && loadError !== undefined && (
        <Callout variant={"error"} className={"mb-4"}>
          {`The posture checks couldn't be loaded (${loadError}). The attached checks are kept.`}{" "}
          <button
            type={"button"}
            className={"underline font-normal"}
            onClick={onRefresh}
          >
            Try again
          </button>
        </Callout>
      )}

      {!isLoading && !unavailable && (
        <>
          <PostureCheckBrowseModal
            open={browseModal}
            onOpenChange={setBrowseModal}
            checks={checks}
            selectedIds={attached.map((check) => check.id)}
            onRefresh={onRefresh}
            onView={setDetailCheck}
            onSuccess={(ids) => setAttachedIds([...ids, ...unknownIds])}
          />

          <PostureCheckDetailModal
            check={detailCheck}
            onClose={() => setDetailCheck(null)}
          />

          <div className={"flex flex-col gap-3"}>
            <PostureCheckMinimalTable
              data={attached}
              hasChecks={checks.length > 0}
              onViewClick={setDetailCheck}
              onBrowseClick={() => setBrowseModal(true)}
              onRemoveClick={removePostureCheck}
            />
          </div>
        </>
      )}
    </TabsContent>
  );
};
