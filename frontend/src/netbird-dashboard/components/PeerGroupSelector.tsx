// Modified by netbird-control on 2026-12-05. See NOTICE.md.
import { CommandItem } from "@nb/components/Command";
import { DropdownInfoText } from "@nb/components/DropdownInfoText";
import { Popover, PopoverContent, PopoverTrigger } from "@nb/components/Popover";
import { ScrollArea } from "@nb/components/ScrollArea";
import GroupBadge from "@nb/components/ui/GroupBadge";
import useSortedDropdownOptions from "@nb/hooks/useSortedDropdownOptions";
import { cn } from "@nb/utils/helpers";
import { Command, CommandGroup, CommandInput, CommandList } from "cmdk";
import { sortBy } from "lodash";
import {
  Check,
  ChevronsUpDown,
  Layers3,
  MonitorSmartphoneIcon,
  SearchIcon,
} from "lucide-react";
import * as React from "react";
import { useMemo, useState } from "react";
import { useElementSize } from "@nb/hooks/useElementSize";
import type { Group } from "@nb/interfaces/Group";

const groupsSearchPredicate = (item: Group, query: string) => {
  const lowerCaseQuery = query.toLowerCase();
  if (item.name.toLowerCase().includes(lowerCaseQuery)) return true;
  return item?.id?.toLowerCase().includes(lowerCaseQuery) ?? false;
};

interface MultiSelectProps {
  groups: Group[] | undefined;
  values: Group[];
  onChange: React.Dispatch<React.SetStateAction<Group[]>>;
  disabled?: boolean;
  popoverWidth?: "auto" | number;
  hideAllGroup?: boolean;
  "data-testid"?: string;
  showResourceCounter?: boolean;
  showPeerCounter?: boolean;
  placeholder?: React.ReactNode | string;
  align?: "start" | "end";
  side?: "top" | "bottom";
  placeholderForSearch?: string;
  customTrigger?: React.ReactNode;
}
export function PeerGroupSelector({
  groups,
  onChange,
  values,
  disabled = false,
  popoverWidth = "auto",
  hideAllGroup = false,
  "data-testid": dataTestId = "group-selector-dropdown",
  showResourceCounter = true,
  showPeerCounter = true,
  placeholder = "Select group(s)...",
  align = "start",
  side = "bottom",
  placeholderForSearch = "Search groups...",
  customTrigger,
}: Readonly<MultiSelectProps>) {
  const searchRef = React.useRef<HTMLInputElement>(null);

  const [inputRef, { width }] = useElementSize<
    HTMLButtonElement | HTMLDivElement
  >();

  const [open, setOpen] = useState(false);

  const visibleDropdownOptions = useMemo(() => {
    const options = sortBy([...(groups ?? [])], "name");
    return hideAllGroup ? options.filter((g) => g.name !== "All") : options;
  }, [groups, hideAllGroup]);

  const sortedDropdownOptions = useSortedDropdownOptions(
    visibleDropdownOptions,
    values,
    open,
  );

  const [search, setSearch] = useState("");
  const filteredGroups = useMemo(() => {
    const query = search.trim();
    return query
      ? sortedDropdownOptions.filter((g) => groupsSearchPredicate(g, query))
      : sortedDropdownOptions;
  }, [sortedDropdownOptions, search]);

  const toggleGroup = (option: Group) => {
    const isSelected =
      values.find((group) => group.id == option.id) != undefined;
    if (isSelected) {
      onChange((previous) => previous.filter((g) => g.id != option.id));
    } else {
      onChange((previous) => [...previous, option]);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(isOpen) => {
        if (isOpen) setSearch("");
        setOpen(isOpen);
      }}
    >
      <PopoverTrigger asChild>
        {customTrigger ? (
          <div ref={inputRef} className={"w-full"}>
            {customTrigger}
          </div>
        ) : (
        <button
          type={"button"}
          className={cn(
            "min-h-[46px] w-full relative items-center group",
            "border border-neutral-200 dark:border-nb-gray-700 justify-between py-2 px-3",
            "rounded-md bg-white text-sm dark:bg-nb-gray-900/40 flex dark:text-neutral-400/70 text-neutral-500 cursor-pointer enabled:hover:bg-nb-gray-900 enabled:hover:border-nb-gray-600 dark:enabled:hover:bg-nb-gray-900/50 dark:enabled:hover:border-nb-gray-700",
            "disabled:pointer-events-none disabled:opacity-60 transition-all",
          )}
          disabled={disabled}
          data-testid={dataTestId}
          ref={inputRef}
        >
          <div
            className={
              "flex items-center gap-2 border-nb-gray-700 flex-wrap h-full min-w-0"
            }
          >
            {values.map((group) => {
              return (
                <GroupBadge
                  className={"py-[3px]"}
                  group={group}
                  key={group.id ?? group.name}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleGroup(group);
                  }}
                  showX={true}
                />
              );
            })}

            {values.length == 0 && (
              <span className={cn(typeof placeholder === "string" && "pl-1")}>
                {placeholder}
              </span>
            )}
          </div>

          <div className={"pl-2"} data-testid={`${dataTestId}-open-close`}>
            <ChevronsUpDown
              size={18}
              className={"shrink-0 group-hover:text-nb-gray-300 transition-all"}
            />
          </div>
        </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        className="w-full max-w-[calc(100vw-2rem)] p-0 shadow-sm dark:shadow-nb-gray-950"
        style={{
          width: popoverWidth === "auto" ? width : popoverWidth,
        }}
        align={align}
        side={side}
        sideOffset={10}
      >
        <Command className={"w-full flex"} loop shouldFilter={false}>
          <CommandList className={"w-full"}>
            <div className={"relative"}>
              <CommandInput
                data-testid={`${dataTestId}-search`}
                className={cn(
                  "min-h-[42px] w-full relative",
                  "border-b-0 border-t-0 border-r-0 border-l-0 border-neutral-200 dark:border-nb-gray-700 items-center",
                  "bg-transparent text-sm outline-none focus-visible:outline-none ring-0 focus-visible:ring-0",
                  "dark:placeholder:text-nb-gray-400 font-light placeholder:text-neutral-500 pl-10",
                )}
                ref={searchRef}
                value={search}
                onValueChange={setSearch}
                placeholder={placeholderForSearch}
              />
              <div
                className={
                  "absolute left-0 top-0 h-full flex items-center pl-4"
                }
              >
                <div className={"flex items-center"}>
                  <SearchIcon size={14} />
                </div>
              </div>
            </div>

            <CommandGroup>
              <ScrollArea
                className={cn(
                  "max-h-[195px] flex flex-col gap-1 pl-2 py-2 pr-3",
                  filteredGroups.length == 0 && !search && "py-0",
                )}
              >
                {filteredGroups.length === 0 && (
                  <DropdownInfoText className={"mt-5 mb-5 max-w-sm mx-auto"}>
                    {search !== ""
                      ? "There are no groups matching your search. Please try a different search term."
                      : "There are no groups yet."}
                  </DropdownInfoText>
                )}

                {filteredGroups.map((option) => {
                  const isSelected =
                    values.find((group) => group.id == option.id) !=
                    undefined;

                  return (
                    <CommandItem
                      key={option.id ?? option.name}
                      value={option.name + option.id}
                      onSelect={() => {
                        toggleGroup(option);
                        searchRef.current?.focus();
                      }}
                      onClick={(e) => e.preventDefault()}
                    >
                      <div className={"flex items-center gap-2 w-0 flex-1 min-w-[40%]"}>
                        <GroupBadge group={option} className={"h-7 max-w-full"} />
                      </div>

                      <div className={"flex flex-wrap items-center justify-end gap-x-4 gap-y-1"}>
                        {showResourceCounter && (
                          <ResourcesCounter group={option} />
                        )}

                        <div className={"flex gap-4 items-center"}>
                          {showPeerCounter && (
                            <PeerCounter
                              group={option}
                              showResourceCounter={showResourceCounter}
                            />
                          )}
                          <span
                            aria-hidden
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border",
                              isSelected
                                ? "border-netbird bg-netbird text-neutral-50"
                                : "border-nb-gray-700 dark:border-nb-gray-900 dark:bg-nb-gray-950",
                            )}
                          >
                            {isSelected && <Check size={14} />}
                          </span>
                        </div>
                      </div>
                    </CommandItem>
                  );
                })}
              </ScrollArea>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const PeerCounter = ({
  group,
  showResourceCounter,
}: {
  group: Group;
  showResourceCounter?: boolean;
}) => {
  const peerCount = group.peers?.length ?? group?.peers_count ?? 0;
  const resourcesCount = group?.resources_count ?? 0;
  const hidePeerCounter =
    showResourceCounter && peerCount === 0 && resourcesCount > 0;

  return (
    <div
      className={cn(
        "text-neutral-500 dark:text-nb-gray-300 font-medium flex items-center gap-2 whitespace-nowrap",
        hidePeerCounter && "hidden",
      )}
    >
      <MonitorSmartphoneIcon size={14} className={"shrink-0"} />
      {peerCount} Peer(s)
    </div>
  );
};

const ResourcesCounter = ({ group }: { group: Group }) => {
  return group?.resources_count && group.resources_count > 0 ? (
    <div
      className={
        "text-nb-gray-300 font-medium flex items-center gap-2 transition-all whitespace-nowrap"
      }
    >
      <Layers3 size={14} className={"shrink-0"} />
      {group.resources_count} Resource(s)
    </div>
  ) : null;
};
