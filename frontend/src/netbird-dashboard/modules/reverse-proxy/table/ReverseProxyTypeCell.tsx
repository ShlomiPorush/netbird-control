// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import type { ProxyService } from "@/lib/types";

const MODE_LABELS: Record<string, string> = {
  http: "HTTPS",
  tls: "TLS Passthrough",
  tcp: "TCP",
  udp: "UDP",
};

export const serviceMode = (service?: ProxyService) => {
  const mode = String(service?.mode || "").toLowerCase();
  return MODE_LABELS[mode] ? mode : "http";
};

export const isL4Service = (service?: ProxyService) =>
  serviceMode(service) !== "http";

type Props = {
  reverseProxy?: ProxyService;
  compact?: boolean;
};

export const ReverseProxyTypeCell = ({ reverseProxy, compact }: Props) => {
  const serviceModeLabel = MODE_LABELS[serviceMode(reverseProxy)];

  if (compact) {
    return <span className={"truncate"}>{serviceModeLabel}</span>;
  }

  return (
    <div className={"flex"}>
      <Badge variant={"gray"} className={"font-normal"}>
        {serviceModeLabel}
      </Badge>
    </div>
  );
};
