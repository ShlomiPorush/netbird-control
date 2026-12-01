// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { CommandItem } from "@nb/components/Command";
import { Popover, PopoverContent, PopoverTrigger } from "@nb/components/Popover";
import { ScrollArea } from "@nb/components/ScrollArea";
import { cn } from "@nb/utils/helpers";
import { Command, CommandGroup, CommandList } from "cmdk";
import { trim } from "lodash";
import {
  ChevronsUpDown,
  Cog,
  CreditCard,
  EyeIcon,
  GaugeIcon,
  NetworkIcon,
  User2,
  UsersIcon,
} from "lucide-react";
import * as React from "react";
import { useState } from "react";
import AgentNetworkIcon from "@nb/assets/icons/AgentNetworkIcon";
import NetBirdIcon from "@nb/assets/icons/NetBirdIcon";
import { useElementSize } from "@nb/hooks/useElementSize";
import { Role } from "@nb/interfaces/User";

interface MultiSelectProps {
  value?: Role;
  onChange: (item: Role) => void;
  disabled?: boolean;
  popoverWidth?: "auto" | number;
  hideOwner?: boolean;
  hideBillingAdmin?: boolean;
  customTrigger?: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
}

// Roles are grouped by the product surface they grant access to, so the list
// stays readable as more surfaces ship their own delegated roles. Add a
// category here (and a `category` on the roles) when the next surface lands.
export type UserRoleCategory = "general" | "agent-network";

type IconComponent = React.ComponentType<{
  size?: number;
  width?: number;
  className?: string;
}>;

export const UserRoleCategories: {
  value: UserRoleCategory;
  name: string;
  icon: IconComponent;
}[] = [
  { value: "general", name: "General", icon: UsersIcon },
  { value: "agent-network", name: "Agent Network", icon: AgentNetworkIcon },
];

export const UserRoles: {
  name: string;
  // Label used inside the role's own tab, where the category is already in the
  // tab title — "Agent Network Admin" reads as just "Admin" under Agent Network.
  shortName?: string;
  value: Role;
  icon: IconComponent;
  category: UserRoleCategory;
  description: string;
}[] = [
  {
    name: "Owner",
    value: Role.Owner,
    icon: NetBirdIcon,
    category: "general",
    description: "Full access, including transferring ownership.",
  },
  {
    name: "Admin",
    value: Role.Admin,
    icon: Cog,
    category: "general",
    description: "Manages users, peers, networks and account settings.",
  },
  {
    name: "Network Admin",
    value: Role.NetworkAdmin,
    icon: NetworkIcon,
    category: "general",
    description: "Manages peers, networks and access control.",
  },
  {
    name: "Billing Admin",
    value: Role.BillingAdmin,
    icon: CreditCard,
    category: "general",
    description: "Manages the subscription and billing details.",
  },
  {
    name: "Auditor",
    value: Role.Auditor,
    icon: EyeIcon,
    category: "general",
    description: "Read-only access to the configuration and audit events.",
  },
  {
    name: "User",
    value: Role.User,
    icon: User2,
    category: "general",
    description: "Access to their own peers only.",
  },
  {
    name: "Agent Network Admin",
    shortName: "Admin",
    value: Role.AgentNetworkAdmin,
    icon: AgentNetworkIcon,
    category: "agent-network",
    description: "Manages AI providers, agent policies and guardrails.",
  },
  {
    name: "Usage Viewer",
    value: Role.UsageViewer,
    icon: GaugeIcon,
    category: "agent-network",
    description: "Read-only access to usage and logs.",
  },
];

const RoleList = ({
  roles,
  onSelect,
  useShortNames = false,
  fixedHeight = false,
}: {
  roles: typeof UserRoles;
  onSelect: (role: Role) => void;
  useShortNames?: boolean;
  // Reserve the same height for every tab. Tabs hold different numbers of
  // roles, and a popover that changes height mid-interaction gets re-positioned
  // by the collision handling — it would open downwards on a short tab and flip
  // upwards on a long one.
  fixedHeight?: boolean;
}) => {
  return (
    <ScrollArea
      className={cn(
        "overflow-y-auto flex flex-col gap-1 pl-2 py-2 pr-3",
        fixedHeight ? "h-[240px]" : "max-h-[320px]",
      )}
    >
      <CommandGroup>
        <div className={"grid grid-cols-1 gap-1"}>
          {roles.map((item) => (
            <CommandItem
              key={item.value}
              value={item.value}
              data-testid={"user-role-selector-item"}
              className={"py-1 px-2"}
              onSelect={() => onSelect(item.value)}
              onClick={(e) => e.preventDefault()}
            >
              <div className={"flex items-start gap-2.5 p-1"}>
                <div className={"pt-[3px]"}>
                  <item.icon size={14} width={14} />
                </div>
                <div className={"flex flex-col text-sm font-medium"}>
                  <span className={"text-nb-gray-200 whitespace-nowrap"}>
                    {useShortNames ? (item.shortName ?? item.name) : item.name}
                  </span>
                  <span className={"text-xs font-normal text-nb-gray-400"}>
                    {item.description}
                  </span>
                </div>
              </div>
            </CommandItem>
          ))}
        </div>
      </CommandGroup>
    </ScrollArea>
  );
};

export function UserRoleSelector({
  onChange,
  value,
  disabled = false,
  popoverWidth = "auto",
  hideOwner = false,
  hideBillingAdmin = false,
  customTrigger,
  side = "bottom",
  align = "start",
}: Readonly<MultiSelectProps>) {
  const [inputRef, { width }] = useElementSize<
    HTMLButtonElement | HTMLDivElement
  >();

  const toggle = async (item: Role) => {
    const isSelected = value == item;
    if (!isSelected) onChange && onChange(item);
    setOpen(false);
  };

  const [open, setOpen] = useState(false);

  const selectedRole = UserRoles.find((role) => role.value === value);

  const roles = UserRoles.filter((role) => {
    if (role.category !== "general") return false;
    if (hideOwner && role.value === Role.Owner) return false;
    if (hideBillingAdmin && role.value === Role.BillingAdmin) return false;
    return true;
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild={true}>
        {customTrigger ? (
          <div ref={inputRef} className={"group/user-role-selector"}>
            {customTrigger}
          </div>
        ) : (
          <Button
            variant={"input"}
            disabled={disabled}
            ref={inputRef}
            className={cn(
              "w-full group/user-role-selector",
              disabled && "disabled:!opacity-100 disabled:cursor-default",
            )}
            data-testid={"user-role-selector"}
          >
            <div
              className={
                "w-full flex justify-between items-center gap-2 min-w-0"
              }
            >
              <div className={"flex items-center gap-2.5 min-w-0"}>
                {selectedRole && (
                  <div className={"shrink-0 flex items-center"}>
                    <selectedRole.icon size={14} width={14} />
                  </div>
                )}
                <div className={"flex flex-col text-sm font-medium min-w-0"}>
                  {/* Truncate instead of overflowing the button: role names
                      can be longer than the column they sit in. */}
                  <span className={"text-nb-gray-200 truncate capitalize"}>
                    {selectedRole?.name ?? value?.replace(/_/g, " ")}
                  </span>
                </div>
              </div>

              {!disabled && (
                <div className={"pl-2 shrink-0"}>
                  <ChevronsUpDown size={18} className={"shrink-0"} />
                </div>
              )}
            </div>
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        className="w-full p-0 shadow-sm dark:shadow-nb-gray-950"
        style={{
          width: popoverWidth === "auto" ? width : popoverWidth,
        }}
        align={align}
        side={side}
        sideOffset={10}
        collisionPadding={12}
      >
        <Command
          className={"w-full flex"}
          loop
          filter={(value, search) => {
            const formatValue = trim(value.toLowerCase());
            const formatSearch = trim(search.toLowerCase());
            if (formatValue.includes(formatSearch)) return 1;
            return 0;
          }}
        >
          <CommandList className={"w-full"}>
            <RoleList roles={roles} onSelect={toggle} />
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
