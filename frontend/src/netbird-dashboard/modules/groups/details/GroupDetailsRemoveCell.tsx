// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { MinusCircle } from "lucide-react";
import * as React from "react";
import Button from "@nb/components/Button";
import { useGroupContext } from "@nb/contexts/GroupProvider";
import { usePermissions } from "@nb/contexts/PermissionsProvider";
import { Peer } from "@nb/interfaces/Peer";
import { User } from "@nb/interfaces/User";

type Props = {
  onRemove: () => void;
};

export function GroupDetailsRemoveCell({ onRemove }: Props) {
  return (
    <div className={"flex justify-end pr-4"}>
      <Button
        variant={"default-outline"}
        size={"sm"}
        onClick={() => onRemove()}
      >
        <MinusCircle size={14} />
        Remove
      </Button>
    </div>
  );
}

export const GroupPeersRemoveCell = ({ peer }: { peer: Peer }) => {
  const { removePeersFromGroup } = useGroupContext();
  const { permission } = usePermissions();
  return (
    permission?.peers?.update &&
    permission?.groups?.update && (
      <GroupDetailsRemoveCell onRemove={() => removePeersFromGroup([peer])} />
    )
  );
};

export const GroupUsersRemoveCell = ({ user }: { user: User }) => {
  const { removeUsersFromGroup } = useGroupContext();
  const { permission } = usePermissions();
  return (
    permission?.users?.update && (
      <GroupDetailsRemoveCell onRemove={() => removeUsersFromGroup([user])} />
    )
  );
};
