// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@nb/components/Popover";
import { Table } from "@tanstack/react-table";
import { cn } from "@nb/utils/helpers";
import { Command, CommandGroup, CommandItem, CommandList } from "cmdk";
import { Check, ChevronDown, RowsIcon } from "lucide-react";
import * as React from "react";

interface DataTablePaginationProps<TData> {
  table: Table<TData>;
  disabled?: boolean;
}

const rowsSelection = [10, 25, 50, 100];

export function DataTableRowsPerPage<TData>({
  table,
  disabled,
}: DataTablePaginationProps<TData>) {
  const [open, setOpen] = React.useState(false);
  const commandRef = React.useRef<HTMLDivElement>(null);

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant={"secondary"}
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            data-testid={"rows-per-page"}
            className="w-[200px] !justify-between"
          >
            <RowsIcon size={15} className={"text-nb-gray-300 shrink-0"} />
            <div>
              <span className={"text-nb-gray-100 dark:text-white"}>
                {table.getState().pagination.pageSize}
              </span>
              <span className={"text-nb-gray-300"}> rows per page</span>
            </div>
            <ChevronDown className="h-4 w-4 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[200px] p-0"
          sideOffset={7}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            commandRef.current?.focus();
          }}
        >
          <Command
            ref={commandRef}
            value={`${table.getState().pagination.pageSize}`}
          >
            <CommandList>
              <CommandGroup>
                {rowsSelection.map((val) => (
                  <CommandItem
                    key={val}
                    value={val.toString()}
                    data-testid={`rows-per-page-value`}
                    onSelect={(currentValue) => {
                      table.setPageSize(Number(currentValue));
                      table.resetRowSelection();
                      setOpen(false);
                    }}
                  >
                    <div
                      className={cn(
                        "cursor-pointer",
                        "flex gap-2 px-2 py-1.5 my-1 mx-1 rounded-md items-center hover:bg-gray-100 dark:hover:bg-nb-gray-800 text-nb-gray-400 hover:text-nb-gray-100 dark:hover:text-white",
                        table.getState().pagination.pageSize === val
                          ? "text-nb-gray-100 dark:text-white"
                          : "",
                      )}
                    >
                      <Check
                        size={15}
                        className={cn(
                          "text-nb-gray-100 dark:text-white shrink-0",
                          table.getState().pagination.pageSize === val
                            ? "opacity-100"
                            : "opacity-0",
                        )}
                      />
                      {val}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  );
}
