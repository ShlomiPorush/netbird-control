// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { FolderGit2 } from "lucide-react";
import * as React from "react";
import EntraIcon from "@nb/assets/icons/EntraIcon";
import GoogleIcon from "@nb/assets/icons/GoogleIcon";
import JumpcloudIcon from "@nb/assets/icons/JumpcloudIcon";
import JWTIcon from "@nb/assets/icons/JWTIcon";
import OIDCIcon from "@nb/assets/icons/OIDCIcon";
import OktaIcon from "@nb/assets/icons/OktaIcon";
import { useGroups } from "@nb/contexts/GroupsProvider";
import { GroupIssued } from "@nb/interfaces/Group";
import { useGroupIdentification } from "@nb/modules/groups/useGroupIdentification";

export const GroupBadgeIcon = ({
  id,
  issued,
  size = 12,
}: {
  id?: string;
  issued?: GroupIssued;
  size?: number;
}) => {
  const { groups } = useGroups();
  const group = groups?.find((g) => g.id === id);

  const {
    isAzureGroup,
    isGoogleGroup,
    isOktaGroup,
    isJWTGroup,
    isJumpcloudGroup,
    isOIDCGroup,
  } = useGroupIdentification({ id, issued: issued ?? group?.issued });

  if (isGoogleGroup)
    return <GoogleIcon size={size - 1} className={"shrink-0 mr-0.5"} />;
  if (isAzureGroup)
    return <EntraIcon size={size + 1} className={"shrink-0 mr-0.5"} />;
  if (isOktaGroup)
    return <OktaIcon size={size - 1} className={"shrink-0 mr-0.5"} />;
  if (isJumpcloudGroup)
    return <JumpcloudIcon size={size + 2} className={"shrink-0 mr-0.5"} />;
  if (isOIDCGroup)
    return <OIDCIcon size={size} className={"shrink-0 mr-0.5"} />;
  if (isJWTGroup) return <JWTIcon size={size} className={"shrink-0"} />;

  return <FolderGit2 size={size} className={"shrink-0"} />;
};
