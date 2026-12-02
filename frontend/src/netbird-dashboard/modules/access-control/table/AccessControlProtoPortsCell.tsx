// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { Share2 } from "lucide-react";
import { TapTooltip } from "@/components/policies/TapTooltip";

// AccessControlProtoPortsCell — single column combining the protocol
// and ports indicators. Protocol is always shown. Ports rendering:
//   - none defined         → ALL
//   - exactly one          → that port
//   - more than one        → `N Ports` badge with hover-card listing all
type Props = {
  protocol: string;
  ports: string[];
};

export default function AccessControlProtoPortsCell({
  protocol,
  ports,
}: Readonly<Props>) {
  const isNetBirdSSH = protocol.toLowerCase() === "netbird-ssh";
  const protocolLabel = isNetBirdSSH ? "NB-SSH" : protocol;
  const protocolBadge = (
    <Badge
      variant={"gray"}
      className={"uppercase tracking-wider font-medium"}
    >
      <Share2 size={12} />
      {protocolLabel}
    </Badge>
  );

  return (
    <div className={"flex items-center gap-2"}>
      {isNetBirdSSH ? (
        <TapTooltip
          label={"NETBIRD-SSH"}
          content={
            <span className={"text-xs text-nb-gray-100"}>NETBIRD-SSH</span>
          }
        >
          <span className={"cursor-help"}>{protocolBadge}</span>
        </TapTooltip>
      ) : (
        protocolBadge
      )}

      {ports.length === 0 && (
        <Badge
          variant={"gray"}
          className={"uppercase tracking-wider font-medium"}
        >
          All
        </Badge>
      )}

      {ports.length === 1 && (
        <Badge
          variant={"gray"}
          className={
            "px-3 whitespace-nowrap uppercase tracking-wider font-medium"
          }
        >
          {ports[0]}
        </Badge>
      )}

      {ports.length > 1 && (
        <TapTooltip
          label={`${ports.length} ports: ${ports.join(", ")}`}
          content={
            <div className={"flex gap-2 items-start flex-wrap max-w-sm p-1"}>
              {ports.map((port) => (
                <Badge key={port} variant={"gray"}>
                  {port}
                </Badge>
              ))}
            </div>
          }
        >
          <Badge
            variant={"gray"}
            className={
              "px-3 whitespace-nowrap uppercase tracking-wider font-medium"
            }
          >
            {ports.length} Ports
          </Badge>
        </TapTooltip>
      )}
    </div>
  );
}
