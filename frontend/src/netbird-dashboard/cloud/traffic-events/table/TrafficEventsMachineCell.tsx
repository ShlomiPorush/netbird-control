// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import FullTooltip from "@nb/components/FullTooltip";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { getOperatingSystem } from "@nb/hooks/useOperatingSystem";
import { IconDirectionSign } from "@tabler/icons-react";
import { cn } from "@nb/utils/helpers";
import {
  FlagIcon,
  GlobeIcon,
  MailIcon,
  MapPin,
  MonitorIcon,
  NetworkIcon,
  RouteIcon,
  UserIcon,
  WorkflowIcon,
} from "lucide-react";
import * as React from "react";
import { useNavigate } from "react-router-dom";
import RoundedFlag from "@nb/assets/countries/RoundedFlag";
import {
  type TrafficEventMachine,
  TrafficEventMachineType,
} from "@nb/cloud/traffic-events/interfaces/TrafficEvent";
import { OperatingSystem } from "@nb/interfaces/OperatingSystem";
import { countryName } from "@nb/modules/peers/PeerAddressTooltipContent";
import { OSLogo } from "@nb/modules/peers/PeerOSCell";
import { getPortServiceName } from "@/lib/logfmt";
import {
  addressPort,
  machinePeerLink,
  RESOURCE_MACHINE_TYPES,
  type TrafficRow,
} from "@/lib/trafficEvents";

type Props = {
  event: TrafficRow;
  isSource?: boolean;
};

const machineLabel = (machine: TrafficEventMachine) => {
  if (machine.name?.includes("Exit Node")) return "Exit Node";
  if (RESOURCE_MACHINE_TYPES.has(machine.type)) return "Resource";
  if (machine.type === TrafficEventMachineType.ROUTE) return "Route";
  return "Peer";
};

export const TrafficEventsMachineCell = ({
  event,
  isSource = false,
}: Props) => {
  const navigate = useNavigate();
  const machine = isSource ? event.source : event.destination;
  const link = machinePeerLink(machine);

  const region = [
    countryName(machine.geo_location.country_code),
    machine.geo_location.city_name,
  ]
    .filter(Boolean)
    .join(", ");

  const showUser = isSource && !!event.user.id;
  const address = machine.address || "-";

  return (
    <FullTooltip
      delayDuration={250}
      skipDelayDuration={100}
      contentClassName={"p-0"}
      interactive={true}
      content={
        <div
          className={"text-xs flex flex-col"}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          <ListItem
            icon={
              <ResourceIcon size={14} type={machine.type} name={machine.name} />
            }
            label={machineLabel(machine)}
            value={
              <CopyToClipboardText
                iconAlignment={"right"}
                message={"Name has been copied to your clipboard"}
                alwaysShowIcon={true}
              >
                {machine.name || "Unknown"}
              </CopyToClipboardText>
            }
          />

          {machine.dns_label && (
            <ListItem
              icon={<GlobeIcon size={14} />}
              label={"Domain"}
              value={
                <CopyToClipboardText
                  iconAlignment={"right"}
                  message={"Domain has been copied to your clipboard"}
                  alwaysShowIcon={true}
                >
                  {machine.dns_label}
                </CopyToClipboardText>
              }
            />
          )}

          {showUser && (
            <>
              <ListItem
                icon={<UserIcon size={14} />}
                label={"User"}
                value={
                  <CopyToClipboardText
                    iconAlignment={"right"}
                    message={"User has been copied to your clipboard"}
                    alwaysShowIcon={true}
                  >
                    {event.user.name}
                  </CopyToClipboardText>
                }
              />
              {event.user.email && (
                <ListItem
                  icon={<MailIcon size={14} />}
                  label={"User E-Mail"}
                  value={
                    <CopyToClipboardText
                      iconAlignment={"right"}
                      message={"E-Mail has been copied to your clipboard"}
                      alwaysShowIcon={true}
                    >
                      {event.user.email}
                    </CopyToClipboardText>
                  }
                />
              )}
            </>
          )}

          <ListItem
            icon={<MapPin size={14} />}
            label={isSource ? "Source" : "Destination"}
            value={
              <CopyToClipboardText
                iconAlignment={"right"}
                message={"IP has been copied to your clipboard"}
                alwaysShowIcon={true}
              >
                {address}
              </CopyToClipboardText>
            }
          />

          {region && (
            <ListItem
              icon={<FlagIcon size={14} />}
              label={"Region"}
              value={
                <CopyToClipboardText
                  iconAlignment={"right"}
                  message={"Region has been copied to your clipboard"}
                  alwaysShowIcon={true}
                >
                  <div className={"flex gap-2 items-center"}>{region}</div>
                </CopyToClipboardText>
              }
            />
          )}
        </div>
      }
    >
      <MachineCard
        machine={machine}
        onClick={link ? () => navigate(link) : undefined}
      />
    </FullTooltip>
  );
};

export const ListItem = ({
  icon,
  label,
  value,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | React.ReactNode;
  className?: string;
}) => {
  return (
    <div
      className={cn(
        "flex justify-between gap-12 border-b border-nb-gray-920 py-2 px-4 last:border-b-0",
        className,
      )}
    >
      <div className={"flex items-center gap-2 text-nb-gray-100 font-medium"}>
        {icon}
        {label}
      </div>
      <div className={"text-nb-gray-300"}>{value}</div>
    </div>
  );
};

type MachineCardProps = {
  machine: TrafficEventMachine;
  onClick?: () => void;
};
export const MachineCard = ({ machine, onClick }: MachineCardProps) => {
  const isPeer = machine.type === TrafficEventMachineType.PEER;
  const address = machine.address || "-";
  const service = getPortServiceName(addressPort(machine.address));

  return (
    <button
      type={"button"}
      className={cn(
        "flex shrink-0 items-center gap-2.5 text-nb-gray-300 text-left py-0.5 pl-2 pr-3 rounded-md group/machine",
        "hover:bg-nb-gray-920",
        onClick ? "cursor-pointer" : "cursor-default",
      )}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
      data-peer-link={onClick ? "true" : undefined}
    >
      <div
        className={cn(
          "flex items-center justify-center rounded-md h-9 w-9 shrink-0 bg-nb-gray-900 transition-all",
          "group-hover:bg-nb-gray-800 relative",
        )}
      >
        {isPeer && machine.os ? (
          <PeerOSIcon os={machine.os} />
        ) : (
          <ResourceIcon type={machine.type} name={machine.name} />
        )}
        {machine.geo_location.country_code && (
          <div className={"absolute -bottom-[4px] -right-[4px]"}>
            <div
              className={cn(
                "flex items-center justify-center rounded-full border-[3px] shrink-0",
                "border-nb-gray-950",
                "group-hover/table-row:border-nb-gray-940",
                "group-hover/machine:!border-nb-gray-920",
              )}
            >
              <RoundedFlag
                country={machine.geo_location.country_code}
                size={10}
              />
            </div>
          </div>
        )}
      </div>
      <div className={"flex flex-col gap-0 leading-none justify-center mt-1"}>
        <span
          className={cn(
            "mb-1 font-normal text-[0.85rem] text-nb-gray-100 flex items-center gap-2",
            onClick && "group-hover/machine:underline",
          )}
        >
          <TextWithTooltip
            text={machine.name || "Unknown"}
            maxChars={20}
            hideTooltip={true}
          />
        </span>
        <span
          className={
            "flex items-baseline gap-1.5 text-sm font-normal text-nb-gray-400 -top-[0.2rem] relative"
          }
        >
          {address}
          {service && (
            <span className={"text-[0.7rem] leading-none text-netbird"}>
              {service}
            </span>
          )}
        </span>
      </div>
    </button>
  );
};

const PeerOSIcon = ({ os }: { os: string }) => {
  const osType = getOperatingSystem(os);
  return (
    <div
      className={cn(
        "flex items-center justify-center grayscale brightness-[100%] contrast-[40%]",
        "w-4 h-4 shrink-0",
        osType === OperatingSystem.WINDOWS && "p-[2.5px]",
        osType === OperatingSystem.APPLE && "p-[2.7px]",
        osType === OperatingSystem.FREEBSD && "p-[1.5px]",
      )}
    >
      <OSLogo os={os} />
    </div>
  );
};

const ResourceIcon = ({
  type,
  size = 15,
  name,
}: {
  type: TrafficEventMachineType;
  size?: number;
  name?: string;
}) => {
  if (name?.includes("Exit Node")) {
    return <IconDirectionSign size={size} className={"text-yellow-400"} />;
  }

  switch (type) {
    case TrafficEventMachineType.DOMAIN_RESOURCE:
      return <GlobeIcon size={size} />;
    case TrafficEventMachineType.SUBNET_RESOURCE:
      return <NetworkIcon size={size} />;
    case TrafficEventMachineType.HOST_RESOURCE:
      return <WorkflowIcon size={size} />;
    case TrafficEventMachineType.ROUTE:
      return <RouteIcon size={size} />;
    default:
      return <MonitorIcon size={size} />;
  }
};
