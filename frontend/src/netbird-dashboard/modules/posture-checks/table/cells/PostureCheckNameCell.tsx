// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import DescriptionWithTooltip from "@nb/components/ui/DescriptionWithTooltip";
import ActiveInactiveRow from "@nb/modules/common-table-rows/ActiveInactiveRow";
import type { PostureCheck } from "@/lib/types";

type Props = {
  check: PostureCheck;
  small?: boolean;
  active?: boolean;
  fluid?: boolean;
};
export const PostureCheckNameCell = ({
  check,
  small,
  active = false,
  fluid = false,
}: Props) => {
  return !small ? (
    <ActiveInactiveRow
      active={active}
      inactiveDot={"gray"}
      text={check.name}
      fluid={fluid}
    >
      <DescriptionWithTooltip
        className={"mt-1"}
        text={check.description}
        maxChars={30}
        fluid={fluid}
      />
    </ActiveInactiveRow>
  ) : (
    <div className={"flex items-center gap-4 min-w-0 sm:min-w-[350px]"}>
      <div className={"flex flex-col gap-0.5 min-w-0 max-w-[300px]"}>
        <div className={"text-sm text-nb-gray-100 truncate"}>{check.name}</div>
        <DescriptionWithTooltip
          className={"text-xs"}
          text={check.description}
          maxChars={30}
        />
      </div>
    </div>
  );
};
