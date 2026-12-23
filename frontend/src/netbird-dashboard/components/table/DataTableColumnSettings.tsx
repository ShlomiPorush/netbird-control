// Modified by netbird-control on 2026-12-17. See NOTICE.md.
"use client";

import { type DraftColumn } from "@nb/components/table/DataTableColumnSettingsList";
import { DataTableColumnSettingsPopover } from "@nb/components/table/DataTableColumnSettingsPopover";
import { useOptimistic, useState, useTransition } from "react";
import {
  type ColumnLayoutState,
  orderConfigurable,
} from "@nb/hooks/useColumnLayout";

type Props = {
  state: ColumnLayoutState;
  onReset: () => void;
};

/**
 * The button at the right end of a table's header row that opens the
 * columns to show, hide and reorder.
 */
export function DataTableColumnSettings({ state, onReset }: Readonly<Props>) {
  const { labels, configurableIds, layout, setLayout, columnVisibility } =
    state;
  const [open, setOpen] = useState(false);
  const toDraft = (ids: string[], useHidden: boolean): DraftColumn[] =>
    ids.map((id) => ({
      id,
      label: labels[id],
      visible: !useHidden || columnVisibility[id] !== false,
    }));

  const columns = toDraft(
    orderConfigurable(configurableIds, layout.order),
    true,
  );
  const defaultColumns = toDraft(configurableIds, false);

  // Re-rendering a long table takes a moment, so the popover shows a change
  // straight away and the table follows in a transition,
  // which keeps switches and drags responsive while the rows render.
  const [, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(columns);

  if (configurableIds.length === 0) return null;

  const apply = (next: DraftColumn[]) =>
    startTransition(() => {
      setShown(next);
      setLayout({
        order: next.map((c) => c.id),
        hidden: next.filter((c) => !c.visible).map((c) => c.id),
      });
    });

  const reset = () =>
    startTransition(() => {
      setShown(defaultColumns);
      onReset();
    });

  return (
    <DataTableColumnSettingsPopover
      open={open}
      onOpenChange={setOpen}
      columns={shown}
      defaultColumns={defaultColumns}
      onChange={apply}
      onReset={reset}
    />
  );
}
