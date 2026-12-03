// Modified by netbird-control on 2026-12-03. See NOTICE.md.
export function parseAddressPort(address?: string): {
  ip: string;
  port: string | undefined;
} {
  if (!address) return { ip: "", port: undefined };

  const bracketMatch = address.match(/^\[(.+)\]:(\d+)$/);
  if (bracketMatch) {
    return { ip: bracketMatch[1], port: bracketMatch[2] };
  }

  const lastColon = address.lastIndexOf(":");
  if (
    lastColon > 0 &&
    address.indexOf(":") === lastColon &&
    /^\d+$/.test(address.slice(lastColon + 1))
  ) {
    return {
      ip: address.slice(0, lastColon),
      port: address.slice(lastColon + 1),
    };
  }

  return { ip: address, port: undefined };
}

export function stripZeroPort(address: string): string {
  const { ip, port } = parseAddressPort(address);
  if (port === "0" || port === undefined) return ip;
  return address;
}
