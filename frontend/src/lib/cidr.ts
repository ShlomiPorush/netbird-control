const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const CIDR = /^([^/\s]+)\/(\d{1,3})$/;

export function isIPv6(address: string): boolean {
  if (!address.includes(':') || !/^[0-9a-fA-F:.]+$/.test(address)) return false;
  try {
    new URL(`http://[${address}]/`);
    return true;
  } catch {
    return false;
  }
}

export function isValidCidr(value: string): boolean {
  const match = CIDR.exec(value.trim());
  if (!match) return false;
  const [, address, bits] = match;
  const prefix = Number(bits);
  if (IPV4.test(address)) return prefix <= 32;
  return isIPv6(address) && prefix <= 128;
}

export function isValidIp(value: string): boolean {
  const address = value.trim();
  return IPV4.test(address) || isIPv6(address);
}

export function wrapIPv6(address: string): string {
  return isIPv6(address) ? `[${address}]` : address;
}

export function toCidr(value: string): string {
  const address = value.trim();
  if (IPV4.test(address)) return `${address}/32`;
  if (isIPv6(address)) return `${address}/128`;
  return address;
}

export function singleAddressOf(cidr: string): string | null {
  const match = CIDR.exec(cidr.trim());
  if (!match) return null;
  const [, address, bits] = match;
  if (IPV4.test(address)) return bits === '32' ? address : null;
  return isIPv6(address) && bits === '128' ? address : null;
}
