// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import Button from "@nb/components/Button";
import { DropdownInfoText } from "@nb/components/DropdownInfoText";
import { DropdownInput } from "@nb/components/DropdownInput";
import { Popover, PopoverContent, PopoverTrigger } from "@nb/components/Popover";
import { SmallBadge } from "@nb/components/ui/SmallBadge";
import TruncatedText from "@nb/components/ui/TruncatedText";
import { VirtualScrollAreaList } from "@nb/components/VirtualScrollAreaList";
import { useSearch } from "@nb/hooks/useSearch";
import { getAvatarStyle } from "@nb/utils/avatar";
import { cn, generateColorFromString } from "@nb/utils/helpers";
import { ChevronsUpDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export type TenantListItem = {
  id: string;
  name: string;
  domain: string;
  isMSP?: boolean;
};

type SwitcherProps = Props & {
  onSelect: (tenant: TenantListItem) => void;
};

export const MSPTenantsSwitcher = (props: SwitcherProps) => {
  return <TenantDropdown {...props} />;
};

const searchPredicate = (item: TenantListItem, query: string) => {
  const lowerCaseQuery = query.toLowerCase();
  if (item.name.toLowerCase().includes(lowerCaseQuery)) return true;
  return item.domain.toLowerCase().includes(lowerCaseQuery);
};

type Props = {
  currentAccount?: TenantListItem;
  mspAccount: TenantListItem;
  tenants: TenantListItem[];
};

type TenantDropdownProps = Props & {
  onSelect: (tenant: TenantListItem) => void;
};

const TenantDropdown = ({
  tenants,
  currentAccount,
  mspAccount,
  onSelect,
}: TenantDropdownProps) => {
  const [open, setOpen] = useState(false);

  const [filteredItems, search, setSearch] = useSearch(
    tenants,
    searchPredicate,
    { filter: true, debounce: 150 },
  );

  const tenantListItems = useMemo(() => {
    // Remove current account from the list
    let items =
      filteredItems?.filter((i) => {
        return i.id !== currentAccount?.id;
      }) ?? [];

    // Add MSP account to the top of the list if user is in tenant context
    if (currentAccount) {
      items = [mspAccount, ...items];
    }

    return items;
  }, [filteredItems, currentAccount, mspAccount]);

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
      <div className={"relative h-10 left-2"}>
        <PopoverTrigger asChild>
          <Button
            className={"h-12 pr-3 pl-2 relative -top-[0.22rem]"}
            variant={"default-outline"}
          >
            <TenantItem
              tenant={currentAccount ?? mspAccount}
              isMSP={!currentAccount}
              selected={false}
              hideTextOnPhone
            />
            <ChevronsUpDown size={16} className={"shrink-0 text-nb-gray-300"} />
          </Button>
        </PopoverTrigger>
      </div>
      <PopoverContent
        hideWhenDetached={false}
        className={cn(
          "w-full p-0 m-0 shadow-sm shadow-nb-gray-950",
          "w-[360px]",
        )}
        align="end"
        side={"top"}
        sideOffset={10}
        variant={"dark"}
      >
        <div className={"w-full"}>
          <DropdownInput
            value={search}
            onChange={setSearch}
            placeholder={"Search by name or domain..."}
            hideEnterIcon={true}
          />

          {tenantListItems.length == 0 && search == "" && (
            <div className={"max-w-xs mx-auto px-4"}>
              <DropdownInfoText>
                {"Seems like you don't have any customers."}
              </DropdownInfoText>
            </div>
          )}

          {tenantListItems.length == 0 && search != "" && (
            <div className={"max-w-xs mx-auto px-4"}>
              <DropdownInfoText>
                There are no customers matching your search. Try another search
                term.
              </DropdownInfoText>
            </div>
          )}

          {tenantListItems.length > 0 && (
            <VirtualScrollAreaList
              scrollAreaClassName={"py-0"}
              itemWrapperClassName={""}
              itemClassName={"dark:aria-selected:bg-nb-gray-920"}
              items={tenantListItems}
              onSelect={() => {
                return;
              }}
              estimatedItemHeight={56}
              maxHeight={340}
              renderItem={(option, selected) => {
                return (
                  <TenantItem
                    tenant={option}
                    isMSP={option.isMSP}
                    key={option.id}
                    onSelect={() => {
                      onSelect(option);
                      setOpen(false);
                    }}
                    selected={selected}
                  />
                );
              }}
            />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

type TenantItemProps = {
  tenant: TenantListItem;
  isMSP?: boolean;
  onSelect?: (item: TenantListItem) => void;
  selected?: boolean;
  hideTextOnPhone?: boolean;
};

const TenantItem = ({
  tenant,
  isMSP,
  selected,
  onSelect,
  hideTextOnPhone = false,
}: TenantItemProps) => {
  const firstChar = tenant.name.charAt(0);
  const color = generateColorFromString(tenant.name);

  const handleSelect = () => {
    onSelect?.(tenant);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (selected && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      handleSelect();
    }
  };

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [selected]);

  return (
    <div
      className={cn("flex gap-2 items-center w-full group")}
      onClick={handleSelect}
      tabIndex={0}
      role={"button"}
    >
      <div
        className={cn(
          "initials-avatar w-8 h-8 bg-nb-gray-900 border-nb-gray-800 flex items-center shrink-0 rounded-[4px] justify-center text-sm font-medium text-white uppercase",
        )}
        style={getAvatarStyle(color)}
      >
        <span>{firstChar}</span>
      </div>
      <div
        className={cn(
          "flex flex-col items-start justify-center text-xs pr-1 pl-1 relative font-normal top-[2px]",
          hideTextOnPhone && "max-sm:hidden",
        )}
      >
        <span
          className={
            "text-sm text-nb-gray-200 whitespace-nowrap flex items-center"
          }
        >
          <TruncatedText text={tenant.name} maxWidth={"150px"} />
          {isMSP && (
            <div className={"relative -top-[1px] flex items-center"}>
              <SmallBadge
                text={"MSP"}
                className={"ml-2 -top-[.22px]"}
                variant={"white"}
              />
            </div>
          )}
        </span>
        <span
          className={"text-xs text-nb-gray-300 whitespace-nowrap"}
          title={tenant?.id}
        >
          <TruncatedText text={tenant.domain} maxWidth={"150px"} />
        </span>
      </div>
    </div>
  );
};
