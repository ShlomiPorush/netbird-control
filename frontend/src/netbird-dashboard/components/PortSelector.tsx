// Modified by netbird-control on 2026-12-04. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { Callout } from "@nb/components/Callout";
import { Checkbox } from "@nb/components/Checkbox";
import { CommandItem } from "@nb/components/Command";
import { DropdownInfoText } from "@nb/components/DropdownInfoText";
import { Popover, PopoverContent, PopoverTrigger } from "@nb/components/Popover";
import { IconArrowBack } from "@tabler/icons-react";
import { cn } from "@nb/utils/helpers";
import { Command, CommandGroup, CommandInput, CommandList } from "cmdk";
import { trim } from "lodash";
import {
  Check,
  ChevronsUpDown,
  ClipboardPaste,
  Copy,
  SearchIcon,
  XIcon,
} from "lucide-react";
import * as React from "react";
import { useMemo, useState } from "react";
import { useElementSize } from "@nb/hooks/useElementSize";
import { copyText } from "@/components/ui/CopyButton";
import {
  isValidPortToken,
  mergePorts,
  parsePortList,
} from "@/components/policies/policyRules";

interface MultiSelectProps {
  value: string[];
  onChange: (ports: string[]) => void;
  disabled?: boolean;
  popoverWidth?: "auto" | number;
  showAll?: boolean;
}

type FlashState = "idle" | "copied" | "copyFailed" | "pasted" | "failed";

export function PortSelector({
  value,
  onChange,
  disabled = false,
  popoverWidth = "auto",
  showAll = false,
}: Readonly<MultiSelectProps>) {
  const searchRef = React.useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [inputRef, { width }] = useElementSize<HTMLButtonElement>();
  const [search, setSearch] = useState("");
  const [flash, setFlash] = useState<FlashState>("idle");

  const hasRanges = value.some((token) => token.includes("-"));

  const toggle = (token: string) => {
    if (disabled) return;
    const trimmed = trim(token);
    if (value.includes(trimmed)) onChange(value.filter((e) => e !== trimmed));
    else if (isValidPortToken(trimmed)) onChange([...value, trimmed]);
    setSearch("");
  };

  const notFound = useMemo(() => {
    const trimmed = trim(search);
    return !!trimmed && !value.includes(trimmed) && isValidPortToken(trimmed);
  }, [search, value]);

  const showFlash = (state: FlashState) => {
    setFlash(state);
    window.setTimeout(() => setFlash("idle"), 1500);
  };

  const copyPorts = async () => {
    showFlash((await copyText(value.join(", "))) ? "copied" : "copyFailed");
  };

  const pastePorts = async () => {
    try {
      const merged = mergePorts(
        value,
        parsePortList(await navigator.clipboard.readText()),
      );
      if (merged.length > value.length) {
        onChange(merged);
        showFlash("pasted");
      } else showFlash("failed");
    } catch {
      showFlash("failed");
    }
  };

  return (
    <>
      <div className={"relative"}>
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
              type={"button"}
              className={cn(
                "min-h-[48px] w-full relative items-center",
                "border border-neutral-200 dark:border-nb-gray-700 justify-between py-2 pl-3 pr-[5.75rem]",
                "rounded-md bg-white text-sm dark:bg-nb-gray-900/40 flex dark:text-neutral-400/70 text-neutral-500 cursor-pointer hover:dark:bg-nb-gray-900/50",
              )}
              data-testid={"port-selector"}
              disabled={disabled}
              ref={inputRef}
            >
              <div
                className={
                  "flex items-center gap-2 border-nb-gray-700 flex-wrap h-full min-w-0"
                }
              >
                {value.length === 0 && showAll && (
                  <Badge
                    variant={"gray"}
                    className={"uppercase tracking-wider font-medium py-1"}
                  >
                    All
                  </Badge>
                )}

                {value.map((x) => (
                  <Badge
                    key={x}
                    variant={"gray"}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggle(x);
                    }}
                    className={"uppercase tracking-wider font-medium py-1"}
                  >
                    {x}
                    <XIcon
                      size={12}
                      className={"cursor-pointer group-hover:text-black"}
                    />
                  </Badge>
                ))}
                {value.length == 0 && <span>Select ports...</span>}
              </div>

              <ChevronsUpDown
                size={18}
                className={"shrink-0 absolute right-3 top-1/2 -translate-y-1/2"}
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="w-full p-0 shadow-sm  dark:shadow-nb-gray-950"
            style={{
              width: popoverWidth === "auto" ? width : popoverWidth,
            }}
            align="start"
            side={"top"}
            sideOffset={10}
          >
            <Command
              className={"w-full flex"}
              loop
              filter={(itemValue, itemSearch) => {
                const formatValue = trim(itemValue.toLowerCase());
                const formatSearch = trim(itemSearch.toLowerCase());
                if (formatValue.includes(formatSearch)) return 1;
                return 0;
              }}
            >
              <CommandList className={"w-full"}>
                <div className={"relative"}>
                  <CommandInput
                    className={cn(
                      "min-h-[42px] w-full relative",
                      "border-b-0 border-t-0 border-r-0 border-l-0 border-neutral-200 dark:border-nb-gray-700 items-center",
                      "bg-transparent text-sm outline-none focus-visible:outline-none ring-0 focus-visible:ring-0",
                      "dark:placeholder:text-nb-gray-400 font-light placeholder:text-neutral-500 pl-10 pr-12",
                    )}
                    data-testid={"port-input"}
                    ref={searchRef}
                    value={search}
                    onValueChange={setSearch}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !trim(search)) e.preventDefault();
                    }}
                    placeholder={
                      'Add a port or a range e.g. 80 or 1-1023 and press "Enter" to add...'
                    }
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
                  <div
                    className={
                      "absolute right-0 top-0 h-full flex items-center pr-4"
                    }
                  >
                    <div
                      className={
                        "flex items-center bg-nb-gray-800 py-1 px-1.5 rounded-[4px] border border-nb-gray-500"
                      }
                    >
                      <IconArrowBack size={10} />
                    </div>
                  </div>
                </div>

                <div
                  className={cn(
                    "flex flex-col gap-2",
                    value.length != 0 && "p-2",
                    notFound && "p-2",
                  )}
                >
                  {!notFound && trim(search) && !value.includes(trim(search)) && (
                    <div className={"text-sm"}>
                      <DropdownInfoText className={"mb-[18px] pt-[4px]"}>
                        {
                          "Please add a valid port or port range (e.g. 80, 443, 1-1023)"
                        }
                      </DropdownInfoText>
                    </div>
                  )}

                  {notFound && (
                    <CommandGroup>
                      <div
                        className={cn(
                          "max-h-[180px] overflow-y-auto flex flex-col gap-1",
                        )}
                      >
                        <CommandItem
                          key={search}
                          onSelect={() => {
                            toggle(search);
                            searchRef.current?.focus();
                          }}
                          value={search}
                          onClick={(e) => e.preventDefault()}
                        >
                          <Badge
                            variant={"gray"}
                            className={
                              "uppercase tracking-wider font-medium py-1"
                            }
                          >
                            {trim(search)}
                          </Badge>
                          <div
                            className={"text-neutral-500 dark:text-nb-gray-300"}
                          >
                            Add this port or range by pressing{" "}
                            <span className={"font-bold text-netbird"}>
                              {"'Enter'"}
                            </span>
                          </div>
                        </CommandItem>
                      </div>
                    </CommandGroup>
                  )}

                  <CommandGroup>
                    <div
                      className={cn(
                        "max-h-[180px] overflow-y-auto flex flex-col gap-1",
                      )}
                    >
                      {value.map((option) => (
                        <CommandItem
                          key={option}
                          value={option}
                          onSelect={() => {
                            toggle(option);
                            searchRef.current?.focus();
                          }}
                          onClick={(e) => e.preventDefault()}
                        >
                          <div className={"flex items-center gap-2"}>
                            <Badge
                              variant={"gray"}
                              className={
                                "uppercase tracking-wider font-medium py-1"
                              }
                            >
                              {option}
                            </Badge>
                          </div>

                          <div
                            className={
                              "text-neutral-500 dark:text-nb-gray-300 font-medium flex items-center gap-2"
                            }
                          >
                            <Checkbox checked={true} />
                          </div>
                        </CommandItem>
                      ))}
                    </div>
                  </CommandGroup>
                </div>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <div
          className={
            "absolute right-9 top-1/2 -translate-y-1/2 flex items-center gap-0.5"
          }
        >
          <button
            type={"button"}
            onClick={copyPorts}
            disabled={disabled || value.length === 0}
            title={"Copy all ports"}
            aria-label={"Copy all ports"}
            className={
              "p-1.5 rounded-md text-nb-gray-400 hover:text-nb-gray-100 hover:bg-nb-gray-900 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            }
          >
            {flash === "copied" ? (
              <Check size={15} className={"text-green-500"} />
            ) : flash === "copyFailed" ? (
              <XIcon size={15} className={"text-red-500"} />
            ) : (
              <Copy size={15} />
            )}
          </button>
          <button
            type={"button"}
            onClick={pastePorts}
            disabled={disabled}
            title={"Paste ports (e.g. 80, 443, 8000-8010)"}
            aria-label={"Paste ports"}
            className={
              "p-1.5 rounded-md text-nb-gray-400 hover:text-nb-gray-100 hover:bg-nb-gray-900 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            }
          >
            {flash === "pasted" ? (
              <Check size={15} className={"text-green-500"} />
            ) : flash === "failed" ? (
              <XIcon size={15} className={"text-red-500"} />
            ) : (
              <ClipboardPaste size={15} />
            )}
          </button>
        </div>
      </div>
      {hasRanges && (
        <Callout variant={"info"} className={"mt-4"}>
          Port ranges requires NetBird client{" "}
          <span className={"text-nb-gray-100 dark:text-white font-normal"}>v0.48</span> or higher.
        </Callout>
      )}
    </>
  );
}
