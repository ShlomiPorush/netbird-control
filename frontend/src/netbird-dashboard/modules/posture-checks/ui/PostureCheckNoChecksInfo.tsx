// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import Paragraph from "@nb/components/Paragraph";
import { cn } from "@nb/utils/helpers";
import { FolderSearch } from "lucide-react";

export function PostureCheckNoChecksInfo({
  hasChecks,
  onBrowseClick,
}: {
  hasChecks: boolean;
  onBrowseClick: () => void;
}) {
  return (
    <div>
      <div
        className={
          "mx-auto text-center flex flex-col items-center justify-center"
        }
      >
        <h2 className={"text-lg my-0 leading-[1.5 text-center]"}>
          {"You haven't added any posture checks yet"}
        </h2>
        <Paragraph className={cn("text-sm text-center max-w-md mt-1")}>
          Add various posture checks to further restrict access in your network.
          E.g., only clients with a specific NetBird client version, operating
          system or location are allowed to connect.
        </Paragraph>
        <Paragraph className={cn("text-sm text-center max-w-md mt-2")}>
          {hasChecks
            ? "Browse the existing checks to attach one. Create new checks in Operations → Posture Checks."
            : "There are no posture checks yet. Create them in Operations → Posture Checks."}
        </Paragraph>
      </div>
      <div className={"flex items-center justify-center gap-4 mt-5"}>
        <Button
          variant={"secondary"}
          size={"xs"}
          disabled={!hasChecks}
          onClick={onBrowseClick}
        >
          <FolderSearch size={14} />
          Browse Checks
        </Button>
      </div>
    </div>
  );
}
