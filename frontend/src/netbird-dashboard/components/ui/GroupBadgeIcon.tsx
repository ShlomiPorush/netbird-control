// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { FolderGit2 } from "lucide-react";
import { GroupIssued } from "@nb/interfaces/Group";

export const GroupBadgeIcon = ({
  size = 12,
}: {
  id?: string;
  issued?: GroupIssued;
  size?: number;
}) => {
  return <FolderGit2 size={size} className={"shrink-0"} />;
};
