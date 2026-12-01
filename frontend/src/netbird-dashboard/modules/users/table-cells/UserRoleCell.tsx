// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { cn } from "@nb/utils/helpers";
import {
  Cog,
  CreditCardIcon,
  EyeIcon,
  GaugeIcon,
  NetworkIcon,
  User2,
} from "lucide-react";
import AgentNetworkIcon from "@nb/assets/icons/AgentNetworkIcon";
import NetBirdIcon from "@nb/assets/icons/NetBirdIcon";
import { Role } from "@nb/interfaces/User";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import type { NbUser } from "@/lib/types";

type Props = {
  user: NbUser;
};

export default function UserRoleCell({ user }: Readonly<Props>) {
  const role = user.role;
  if (!role) return <EmptyRow />;

  return (
    <div className={cn("flex gap-3 items-center text-nb-gray-200")}>
      <Badge variant={role == "owner" ? "netbird" : "gray"}>
        {role === Role.User && (
          <>
            <User2 size={14} />
            User
          </>
        )}
        {role === Role.Admin && (
          <>
            <Cog size={14} />
            Admin
          </>
        )}
        {role === Role.Owner && (
          <>
            <NetBirdIcon size={14} />
            Owner
          </>
        )}
        {role === Role.BillingAdmin && (
          <>
            <CreditCardIcon size={14} />
            Billing Admin
          </>
        )}
        {role === Role.Auditor && (
          <>
            <EyeIcon size={14} />
            Auditor
          </>
        )}
        {role === Role.NetworkAdmin && (
          <>
            <NetworkIcon size={14} />
            Network Admin
          </>
        )}
        {role === Role.AgentNetworkAdmin && (
          <>
            <AgentNetworkIcon size={14} />
            Agent Network Admin
          </>
        )}
        {role === Role.UsageViewer && (
          <>
            <GaugeIcon size={14} />
            Usage Viewer
          </>
        )}
      </Badge>
    </div>
  );
}
