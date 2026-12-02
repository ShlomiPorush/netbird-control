// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import FullTooltip from "@nb/components/FullTooltip";
import {
  Braces,
  Flag,
  GlobeOff,
  Link2,
  LockOpen,
  Network,
  ShieldAlert,
  ShieldOff,
  ShieldX,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import type { ProxyAccessLog } from "@/lib/types";

type Props = {
  event: Pick<ProxyAccessLog, "auth_method_used">;
  compact?: boolean;
};

const authMethodDisplay = (
  authMethod: string,
): { icon: ReactNode; label: string } => {
  switch (authMethod.toLowerCase()) {
    case "oidc":
    case "sso":
    case "bearer":
      return {
        icon: <Users size={12} />,
        label: "SSO",
      };
    case "password":
      return {
        icon: (
          <span
            className={
              "font-mono text-[9px] font-medium tracking-wider leading-none px-1 py-0.5 rounded border border-current"
            }
          >
            PWD
          </span>
        ),
        label: "Password",
      };
    case "pin":
      return {
        icon: (
          <span
            className={
              "font-mono text-[9px] font-medium tracking-wider leading-none px-1 py-0.5 rounded border border-current"
            }
          >
            PIN
          </span>
        ),
        label: "PIN Code",
      };
    case "header":
      return {
        icon: <Braces size={12} />,
        label: "HTTP Headers",
      };
    case "link":
    case "magic_link":
    case "magic-link":
      return {
        icon: <Link2 size={12} />,
        label: "Magic Link",
      };
    case "ip_restricted":
      return {
        icon: <Network size={12} />,
        label: "IP Restricted",
      };
    case "country_restricted":
      return {
        icon: <Flag size={12} />,
        label: "Country Restricted",
      };
    case "geo_unavailable":
      return {
        icon: <GlobeOff size={12} />,
        label: "Geo Unavailable",
      };
    case "path_bypass":
      return {
        icon: <LockOpen size={12} />,
        label: "Auth Bypassed",
      };
    case "path_block":
      return {
        icon: <ShieldX size={12} />,
        label: "Path Blocked",
      };
    case "crowdsec_ban":
      return {
        icon: <ShieldAlert size={12} />,
        label: "CrowdSec Ban",
      };
    case "crowdsec_captcha":
      return {
        icon: <ShieldAlert size={12} />,
        label: "CrowdSec Captcha",
      };
    case "crowdsec_throttle":
      return {
        icon: <ShieldAlert size={12} />,
        label: "CrowdSec Throttle",
      };
    case "crowdsec_unavailable":
      return {
        icon: <ShieldOff size={12} />,
        label: "CrowdSec Unavailable",
      };
    default:
      return {
        icon: null,
        label: authMethod,
      };
  }
};

export const authMethodLabel = (authMethod?: string) =>
  authMethod ? authMethodDisplay(authMethod).label : "";

export const ReverseProxyEventsAuthMethodCell = ({
  event,
  compact = false,
}: Props) => {
  const authMethod = event.auth_method_used;

  if (!authMethod) {
    if (compact) return null;
    return <span className="text-nb-gray-400 text-sm px-3 py-2">-</span>;
  }

  const { icon, label } = authMethodDisplay(authMethod);

  if (compact) {
    return (
      <FullTooltip
        interactive={false}
        content={
          <span className={"text-xs"}>
            <span className={"text-nb-gray-400"}>Auth: </span>
            <span className={"text-nb-gray-100"}>{label}</span>
          </span>
        }
      >
        <span
          className={
            "inline-flex items-center justify-center text-nb-gray-300 cursor-help"
          }
        >
          {icon}
        </span>
      </FullTooltip>
    );
  }

  return (
    <div className="px-3 py-2">
      <Badge variant="gray" className="gap-1.5">
        {icon}
        {label}
      </Badge>
    </div>
  );
};
