// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { DropdownInfoText } from "@nb/components/DropdownInfoText";
import { DropdownInput } from "@nb/components/DropdownInput";
import { Popover, PopoverContent, PopoverTrigger } from "@nb/components/Popover";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { VirtualScrollAreaList } from "@nb/components/VirtualScrollAreaList";
import { useSearch } from "@nb/hooks/useSearch";
import { cn } from "@nb/utils/helpers";
import { CheckIcon, ChevronsUpDown, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useElementSize } from "@nb/hooks/useElementSize";
import { PeerOperatingSystemIcon } from "@nb/modules/peers/PeerOperatingSystemIcon";
import type { Peer } from "@/lib/types";

interface MultiSelectProps {
  peers: Peer[];
  values: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}

export const peerLabel = (peer: Peer) =>
  peer.name || peer.dns_label || peer.ip || peer.id;

const searchPredicate = (item: Peer, query: string) => {
  const lowerCaseQuery = query.toLowerCase();
  if (peerLabel(item).toLowerCase().includes(lowerCaseQuery)) return true;
  if (item.hostname?.toLowerCase().includes(lowerCaseQuery)) return true;
  return !!item.ip?.toLowerCase().startsWith(lowerCaseQuery);
};

export function PeerSelector({
  peers,
  values,
  onChange,
  disabled = false,
}: MultiSelectProps) {
  const [inputRef, { width }] = useElementSize<HTMLButtonElement>();
  const items = useMemo(
    () => [...peers].sort((a, b) => peerLabel(a).localeCompare(peerLabel(b))),
    [peers],
  );
  const [filteredItems, search, setSearch] = useSearch(items, searchPredicate, {
    filter: true,
    debounce: 150,
  });
  const [open, setOpen] = useState(false);
  const byId = useMemo(() => new Map(peers.map((p) => [p.id, p])), [peers]);

  const togglePeer = (peer: Peer) => {
    onChange(
      values.includes(peer.id)
        ? values.filter((id) => id !== peer.id)
        : [...values, peer.id],
    );
  };

  return (
    <Popover
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setTimeout(() => {
            setSearch("");
          }, 100);
        }
        setOpen(isOpen);
      }}
    >
      <PopoverTrigger asChild>
        <button
          className={cn(
            "min-h-[46px] w-full relative items-center group",
            "border border-neutral-200 dark:border-nb-gray-700 justify-between py-2 px-3",
            "rounded-md bg-white text-sm dark:bg-nb-gray-900/40 flex dark:text-neutral-400/70 text-neutral-500 cursor-pointer enabled:hover:dark:bg-nb-gray-900/50",
            "disabled:opacity-40 disabled:cursor-default",
          )}
          disabled={disabled}
          ref={inputRef}
          data-testid="peer-selector"
        >
          <div
            className={
              "flex items-center w-full gap-2 border-nb-gray-700 flex-wrap h-full"
            }
          >
            {values.length > 0 ? (
              values.map((id) => {
                const peer = byId.get(id);
                return (
                  <Badge
                    key={id}
                    variant={"gray-ghost"}
                    useHover={true}
                    className={"gap-1.5 whitespace-nowrap"}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onChange(values.filter((v) => v !== id));
                    }}
                  >
                    {peer && <PeerOperatingSystemIcon os={peer.os || ""} />}
                    <TextWithTooltip
                      text={peer ? peerLabel(peer) : id}
                      maxChars={22}
                    />
                    <XIcon size={12} className={"shrink-0"} />
                  </Badge>
                );
              })
            ) : (
              <span>Select a peer...</span>
            )}
          </div>

          <ChevronsUpDown size={18} className={"shrink-0"} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        hideWhenDetached={false}
        className="w-full p-0 shadow-sm dark:shadow-nb-gray-950"
        style={{
          width: width,
        }}
        align="start"
        side={"top"}
        sideOffset={10}
      >
        <div className={"w-full"}>
          <DropdownInput
            value={search}
            onChange={setSearch}
            placeholder={"Search for peers by name or ip..."}
          />

          {items.length == 0 && !search && (
            <div className={"max-w-xs mx-auto"}>
              <DropdownInfoText>{"No peers available to select."}</DropdownInfoText>
            </div>
          )}

          {filteredItems.length == 0 && search != "" && (
            <DropdownInfoText>
              There are no peers matching your search.
            </DropdownInfoText>
          )}

          {filteredItems.length > 0 && (
            <VirtualScrollAreaList
              items={filteredItems}
              estimatedItemHeight={37}
              onSelect={togglePeer}
              renderItem={(option) => {
                const selected = values.includes(option.id);
                return (
                  <div className={"w-full flex items-center justify-between"}>
                    <div
                      className={cn(
                        "flex items-center gap-2.5 text-sm min-w-0",
                        selected
                          ? "text-nb-gray-100 dark:text-white"
                          : "text-nb-gray-300",
                      )}
                    >
                      <PeerOperatingSystemIcon os={option.os || ""} />
                      <TextWithTooltip text={peerLabel(option)} maxChars={22} />
                    </div>

                    <div
                      className={cn(
                        "font-medium flex items-center gap-2 font-mono text-[10px]",
                        selected
                          ? "text-nb-gray-100 dark:text-white"
                          : "text-nb-gray-300",
                      )}
                    >
                      {option.ip}
                      <CheckIcon
                        size={14}
                        className={cn(
                          "text-netbird shrink-0",
                          !selected && "invisible",
                        )}
                      />
                    </div>
                  </div>
                );
              }}
            />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
