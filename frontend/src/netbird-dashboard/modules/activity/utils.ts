// Modified by netbird-control on 2026-12-03. See NOTICE.md.
export type ActionColor = "green" | "red" | "blue-darker" | "netbird";

const ACTION_COLOR_MAPPING = new Map<string, ActionColor>(Object.entries({
  create: "green",
  created: "green",
  add: "green",
  added: "green",
  join: "green",
  joined: "green",
  invite: "green",
  invited: "green",
  approve: "green",
  approved: "green",
  accept: "green",
  accepted: "green",
  activate: "green",
  activated: "green",

  delete: "red",
  deleted: "red",
  bulk_delete: "red",
  remove: "red",
  removed: "red",
  revoke: "red",
  revoked: "red",
  block: "red",
  blocked: "red",
  reject: "red",
  rejected: "red",
  expire: "red",
  expired: "red",
  purge: "red",
  purged: "red",

  overuse: "netbird",
}) as [string, ActionColor][]);

export function getColorFromCode(code: string): ActionColor {
  const action = (code || "").split(".").pop() || "";
  return ACTION_COLOR_MAPPING.get(action) ?? "blue-darker";
}
