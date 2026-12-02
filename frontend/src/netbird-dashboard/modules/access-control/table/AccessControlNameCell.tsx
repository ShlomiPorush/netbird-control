// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import DescriptionWithTooltip from "@nb/components/ui/DescriptionWithTooltip";
import ActiveInactiveRow from "@nb/modules/common-table-rows/ActiveInactiveRow";
import { ProfileBadge } from "@/components/policies/ProfileBadge";
import type { PolicyRow } from "@/components/policies/policyRules";

type Props = {
  row: PolicyRow;
  fluid?: boolean;
};

export default function AccessControlNameCell({
  row,
  fluid = false,
}: Readonly<Props>) {
  return (
    <ActiveInactiveRow
      active={row.enabled}
      inactiveDot={"gray"}
      text={row.name || "-"}
      data-testid={row.name}
      fluid={fluid}
      additionalInfo={
        row.profileName ? (
          <ProfileBadge profileName={row.profileName} />
        ) : undefined
      }
    >
      <DescriptionWithTooltip
        className={"mt-1"}
        text={row.description}
        fluid={fluid}
      />
    </ActiveInactiveRow>
  );
}
