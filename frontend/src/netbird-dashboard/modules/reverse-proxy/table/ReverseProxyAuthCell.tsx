// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@nb/components/HoverCard";
import { ListItem } from "@nb/components/ListItem";
import GroupBadge from "@nb/components/ui/GroupBadge";
import {
  Binary,
  CircleUser,
  FileCode2Icon,
  HelpCircle,
  Link2,
  LockKeyhole,
  LockOpenIcon,
  LucideIcon,
  RectangleEllipsis,
  Users,
  Settings,
} from "lucide-react";
import FullTooltip from "@nb/components/FullTooltip";
import { isL4Service } from "@nb/modules/reverse-proxy/table/ReverseProxyTypeCell";
import type { ProxyService } from "@/lib/types";

type AuthMethod = NonNullable<ProxyService["authMethods"]>[number];

const AUTH_ICONS: Record<string, LucideIcon> = {
  netbird: CircleUser,
  sso: Users,
  password: RectangleEllipsis,
  pin: Binary,
  link: Link2,
  headers: FileCode2Icon,
};

const authValue = (method: AuthMethod) => {
  const groups = method.groups?.length ?? 0;
  if (groups > 0) return `${groups} Group${groups === 1 ? "" : "s"}`;
  if (method.headers)
    return `${method.headers} Header${method.headers === 1 ? "" : "s"}`;
  if (method.kind === "sso") return "All Users";
  if (method.kind === "netbird") return "No Groups";
  return "Enabled";
};

type Props = {
  reverseProxy: ProxyService;
  onConfigure: () => void;
};

export default function ReverseProxyAuthCell({
  reverseProxy,
  onConfigure,
}: Readonly<Props>) {
  if (isL4Service(reverseProxy)) {
    return (
      <div className={"flex"} data-auth-cell>
        <FullTooltip
          content={
            <div className={"flex text-xs max-w-[340px]"}>
              Auth methods are not supported for TCP/UDP and TLS passthrough
              services.
            </div>
          }
        >
          <Badge variant={"gray"} className={"!h-[34px] cursor-help"}>
            N/A
            <HelpCircle size={12} />
          </Badge>
        </FullTooltip>
      </div>
    );
  }

  const methods = reverseProxy.authMethods ?? [];
  const authCount = reverseProxy.authCount ?? 0;

  const authBadge = (
    <Badge
      variant={"gray"}
      useHover={false}
      className={
        "cursor-pointer !rounded-r-none !border-r-0 !h-[34px] !px-2 min-w-[50px] hover:bg-nb-gray-930 dark:hover:bg-nb-gray-930 transition-all"
      }
    >
      {authCount > 0 ? (
        <LockKeyhole size={12} className="text-green-500" />
      ) : (
        <LockOpenIcon size={12} className="text-red-500" />
      )}
      <span className={"font-medium text-xs"}>{authCount}</span>
    </Badge>
  );

  return (
    <div
      className={"flex"}
      data-auth-cell
      onClick={(e) => {
        e.stopPropagation();
        onConfigure();
      }}
    >
      <div className={"flex items-center"}>
        <HoverCard openDelay={200} closeDelay={100}>
          <HoverCardTrigger asChild={true}>{authBadge}</HoverCardTrigger>
          {methods.length > 0 && (
            <HoverCardContent
              className={"p-0"}
              sideOffset={14}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={"text-xs"}>
                {methods.map((method, i) => {
                  const Icon = AUTH_ICONS[method.kind] ?? FileCode2Icon;
                  return (
                    <ListItem
                      key={`${method.kind}-${i}`}
                      className={"py-0.5"}
                      icon={<Icon size={14} />}
                      label={method.label}
                      value={
                        <div className={"text-green-500"}>
                          {authValue(method)}
                        </div>
                      }
                    >
                      {(method.groups?.length ?? 0) > 0 && (
                        <div
                          className={
                            "flex flex-col items-start gap-2 px-4 pt-1 pb-3"
                          }
                        >
                          {method.groups!.map((name) => (
                            <GroupBadge key={name} group={{ name }} />
                          ))}
                        </div>
                      )}
                    </ListItem>
                  );
                })}
              </div>
            </HoverCardContent>
          )}
        </HoverCard>
        <Button
          size={"xs"}
          variant={"secondary"}
          className={"!rounded-l-none !px-2 !h-[34px]"}
          onClick={(e) => {
            e.stopPropagation();
            onConfigure();
          }}
          aria-label="Configure Authentication"
        >
          <Settings size={12} />
        </Button>
      </div>
    </div>
  );
}
