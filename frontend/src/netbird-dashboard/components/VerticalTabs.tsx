// Modified by netbird-control on 2026-12-04. See NOTICE.md.
import { ScrollArea, ScrollAreaViewport } from "@nb/components/ScrollArea";
import { TabContext, useTabContext } from "@nb/components/Tabs";
import * as Tabs from "@radix-ui/react-tabs";
import { TabsTrigger } from "@radix-ui/react-tabs";
import { cn } from "@nb/utils/helpers";
import React, { useSyncExternalStore } from "react";
import { useScrollEdges } from "@nb/hooks/useScrollEdges";
import { headerHeight } from "@nb/layouts/Header";

type Props = {
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
};

const DESKTOP_LIST = "(min-width: 1024px)";

function subscribeDesktopList(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_LIST);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function isDesktopList() {
  return window.matchMedia(DESKTOP_LIST).matches;
}

function VerticalTabs({ value, onChange, children }: Props) {
  const desktop = useSyncExternalStore(subscribeDesktopList, isDesktopList);
  return (
    <TabContext.Provider value={value || ""}>
      <Tabs.Root
        orientation={desktop ? "vertical" : "horizontal"}
        className={"block lg:flex bg-nb-gray"}
        value={value}
        onValueChange={onChange}
      >
        {children}
      </Tabs.Root>
    </TabContext.Provider>
  );
}

function List({ children }: { children: React.ReactNode }) {
  const viewport = React.useRef<HTMLDivElement>(null);
  const overflows = useScrollEdges(viewport);

  const fade =
    "absolute top-0 bottom-2.5 w-16 pointer-events-none transition-opacity lg:hidden";

  return (
    <Tabs.List
      className={cn(
        "shrink-0 bg-nb-gray",
        "border-b lg:border-b-0 lg:border-r border-nb-gray-800 dark:border-nb-gray-930",
        "h-auto lg:h-[calc(100vh_-_var(--nb-tabs-offset))] lg:sticky lg:top-[var(--nb-tabs-offset)] lg:overflow-y-auto",
      )}
      style={
        {
          "--nb-tabs-offset": `${headerHeight}px`,
        } as React.CSSProperties
      }
    >
      <ScrollArea className={"w-full lg:contents"} withoutViewport>
        <ScrollAreaViewport ref={viewport} className={"lg:contents"}>
          <div
            className={cn(
              "flex flex-nowrap gap-[1px] whitespace-nowrap items-start",
              "px-4 pt-3 pb-3 lg:px-3 lg:pt-2.5 lg:pb-4 lg:flex-col lg:gap-0.75",
            )}
          >
            {children}
          </div>
        </ScrollAreaViewport>

        <div
          aria-hidden
          className={cn(
            fade,
            "left-0 bg-gradient-to-r from-nb-gray to-transparent",
            overflows.start ? "opacity-100" : "opacity-0",
          )}
        />
        <div
          aria-hidden
          className={cn(
            fade,
            "right-0 bg-gradient-to-l from-nb-gray to-transparent",
            overflows.end ? "opacity-100" : "opacity-0",
          )}
        />
      </ScrollArea>
    </Tabs.List>
  );
}

function Trigger({
  children,
  value,
  disabled = false,
  "data-testid": dataTestId,
}: {
  children: React.ReactNode;
  value: string;
  disabled?: boolean;
  "data-testid"?: string;
}) {
  const currentValue = useTabContext();
  return (
    <TabsTrigger
      data-settings-tab={value}
      disabled={disabled}
      data-testid={dataTestId}
      className={cn(
        "py-1.25 text-smd rounded-md w-full transition-all data-[disabled]:opacity-10",
        "lg:pl-3.5 lg:pr-6.5 px-3 text-center lg:text-left",
        value == currentValue
          ? "bg-nb-gray-920"
          : disabled
          ? ""
          : "text-nb-gray-500/85 dark:text-nb-gray-400/90 hover:bg-nb-gray-900/50",
      )}
      value={value}
    >
      <div
        className={
          "flex items-center w-full justify-center lg:justify-start gap-2.5"
        }
      >
        {children}
      </div>
    </TabsTrigger>
  );
}

VerticalTabs.Trigger = Trigger;
VerticalTabs.List = List;

export { VerticalTabs };
