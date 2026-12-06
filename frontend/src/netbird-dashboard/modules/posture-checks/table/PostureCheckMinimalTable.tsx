// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import { Label } from "@nb/components/Label";
import { FolderSearch, XIcon } from "lucide-react";
import { PostureCheckChecksCell } from "@nb/modules/posture-checks/table/cells/PostureCheckChecksCell";
import { PostureCheckNameCell } from "@nb/modules/posture-checks/table/cells/PostureCheckNameCell";
import { PostureCheckNoChecksInfo } from "@nb/modules/posture-checks/ui/PostureCheckNoChecksInfo";
import type { PostureCheck } from "@/lib/types";

type Props = {
  data: PostureCheck[];
  hasChecks: boolean;
  onBrowseClick: () => void;
  onRemoveClick: (check: PostureCheck) => void;
  onViewClick: (check: PostureCheck) => void;
};

export default function PostureCheckMinimalTable({
  data,
  hasChecks,
  onBrowseClick,
  onRemoveClick,
  onViewClick,
}: Props) {
  return data && data.length > 0 ? (
    <div className={""}>
      <div
        className={
          "flex flex-col sm:flex-row sm:justify-between gap-4 sm:gap-10 mb-5 sm:items-end"
        }
      >
        <div>
          <Label>
            {data.length}{" "}
            {data.length == 1 ? "Posture Check" : "Posture Checks"}
          </Label>
          <HelpText className={"mb-0"}>
            Use posture checks to further restrict access in your network.
          </HelpText>
        </div>
        <div className={"flex items-center gap-4"}>
          <Button variant={"secondary"} size={"xs"} onClick={onBrowseClick}>
            <FolderSearch size={14} />
            Browse Checks
          </Button>
        </div>
      </div>

      <div
        className={
          "rounded-md overflow-hidden border border-nb-gray-900 bg-nb-gray-920/30 py-1 px-1"
        }
      >
        {data.map((check) => {
          return (
            <div
              key={check.id}
              role={"button"}
              tabIndex={0}
              title={"Show what this check enforces"}
              className={
                "flex justify-between gap-3 py-2 items-center hover:bg-nb-gray-900/30 rounded-md cursor-pointer px-4 transition-all min-w-0"
              }
              onClick={() => onViewClick(check)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.target === e.currentTarget)
                  onViewClick(check);
              }}
            >
              <PostureCheckNameCell small={true} check={check} />
              <div className={"flex gap-3 items-center shrink-0"}>
                <PostureCheckChecksCell
                  check={check}
                  className={"max-sm:hidden"}
                />
                <Button
                  variant={"default-outline"}
                  className={"!px-3"}
                  aria-label={`Remove ${check.name} from this policy`}
                  title={"Remove from this policy"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveClick(check);
                  }}
                >
                  <XIcon size={16} className={"shrink-0"} />
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  ) : (
    <PostureCheckNoChecksInfo
      hasChecks={hasChecks}
      onBrowseClick={onBrowseClick}
    />
  );
}
