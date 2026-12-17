// Modified by netbird-control on 2026-12-17. See NOTICE.md.
import { GroupBadgeIcon } from "@nb/components/ui/GroupBadgeIcon";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { useNavigate } from "react-router-dom";
import CircleIcon from "@nb/assets/icons/CircleIcon";
import { Group } from "@nb/interfaces/Group";

type Props = {
  active: boolean;
  group: Group;
};
export default function GroupsNameCell({ active, group }: Readonly<Props>) {
  const navigate = useNavigate();
  return (
    <div className={"min-w-0"}>
      <div
        className={
          "inline-flex items-center justify-start text-nb-gray-300 dark:text-neutral-300 gap-2.5 py-2 px-3 pr-4 hover:bg-nb-gray-800/60 cursor-pointer rounded-md max-w-full min-w-0"
        }
        onClick={(e) => {
          e.stopPropagation();
          navigate("/groups/" + encodeURIComponent(group.id ?? ""));
        }}
      >
        <div className={"flex items-center justify-center h-full shrink-0"}>
          <GroupBadgeIcon id={group?.id} issued={group?.issued} />
        </div>

        <div
          className={"flex flex-col min-w-0 cursor-pointer"}
          aria-label={`View details of group ${group.name}`}
        >
          <div
            className={
              "font-medium flex gap-2 items-center justify-center min-w-0"
            }
          >
            <TextWithTooltip text={group?.name} fluid={true} />
          </div>
        </div>
        <CircleIcon
          size={8}
          active={active}
          inactiveDot={"gray"}
          className={"shrink-0"}
        />
      </div>
    </div>
  );
}
