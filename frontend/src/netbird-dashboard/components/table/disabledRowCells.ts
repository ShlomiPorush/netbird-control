// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { Cell } from "@tanstack/react-table";

export const ENABLED_COLUMN_ID = "enabled";

export const ACTIONS_COLUMN_ID = "actions";

export const SELECT_COLUMN_ID = "select";

const ALWAYS_VISIBLE_COLUMN_IDS: ReadonlyArray<string> = [
  ENABLED_COLUMN_ID,
  ACTIONS_COLUMN_ID,
  SELECT_COLUMN_ID,
];

const FADED_CELL_CLASS = "opacity-50";

type Toggleable = { enabled?: boolean };

export const fadeDisabledRowCells = <TData extends Toggleable>(
  cell: Cell<TData, unknown>,
): string => {
  if (cell.row.original.enabled !== false) return "";
  if (ALWAYS_VISIBLE_COLUMN_IDS.includes(cell.column.id)) return "";
  return FADED_CELL_CLASS;
};
