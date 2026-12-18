export const recordHostname = (name: string, zoneDomain: string): string => {
  const suffix = `.${zoneDomain}`;
  if (name === zoneDomain) return "";
  if (!name.endsWith(suffix)) return name;
  return name.slice(0, -suffix.length);
};
