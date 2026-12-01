// Modified by netbird-control on 2026-12-01. See NOTICE.md.
"use client";

import { ScrollArea } from "@nb/components/ScrollArea";
import { cn } from "@nb/utils/helpers";
import type { ReactNode } from "react";
import { useApplicationContext } from "@nb/contexts/ApplicationProvider";
import { headerHeight } from "@nb/layouts/Header";

type Props = {
  fullWidth?: boolean;
  hideOnMobile?: boolean;
  children: ReactNode;
  footer?: ReactNode;
};

const railHeight = `calc(100vh - ${headerHeight}px)`;

export default function Navigation({
  fullWidth = false,
  hideOnMobile = false,
  children,
  footer,
}: Readonly<Props>) {
  const { isNavigationCollapsed } = useApplicationContext();

  const panel = (
    <div
      data-navigation
      className={cn(
        "whitespace-nowrap md:border-r dark:border-zinc-700/40 bg-nb-gray relative group/navigation transition-all",
        fullWidth
          ? "w-auto max-w-[22rem]"
          : "w-[14rem] max-w-[14rem] min-w-[14rem] overflow-hidden",
        isNavigationCollapsed &&
          !fullWidth &&
          "md:w-[60px] md:min-w-[60px] md:absolute md:left-0 md:top-0 md:overflow-hidden md:hover:w-[14rem] md:hover:max-w-[14rem] md:hover:min-w-[14rem] md:has-[:focus-visible]:w-[14rem] md:has-[:focus-visible]:max-w-[14rem] md:has-[:focus-visible]:min-w-[14rem] md:z-50",
      )}
      style={{ height: fullWidth ? "100%" : railHeight }}
    >
      <div className={cn(fullWidth ? "w-10/12 h-full" : "relative z-0")}>
        <ScrollArea
          scrollbars={"vertical"}
          style={{ height: fullWidth ? "100%" : railHeight }}
        >
          <div
            className={cn(
              "flex flex-col pt-2 w-[14rem] max-w-[14rem] min-w-[14rem] overflow-x-clip transition-all",
              isNavigationCollapsed &&
                !fullWidth &&
                "md:w-[60px] md:min-w-[60px] md:group-hover/navigation:w-[14rem] md:group-hover/navigation:max-w-[14rem] md:group-hover/navigation:min-w-[14rem] md:group-has-[:focus-visible]/navigation:w-[14rem] md:group-has-[:focus-visible]/navigation:max-w-[14rem] md:group-has-[:focus-visible]/navigation:min-w-[14rem]",
            )}
            style={{ minHeight: fullWidth ? "100%" : railHeight }}
          >
            {children}

            <div className={"flex-1"} />

            {footer}
          </div>
        </ScrollArea>
      </div>
    </div>
  );

  if (fullWidth) return panel;

  return (
    <div
      className={cn(
        "shrink-0 z-40",
        hideOnMobile ? "hidden md:block" : "",
        isNavigationCollapsed ? "w-[60px]" : "w-[14rem]",
      )}
      style={{ position: "sticky", top: headerHeight, height: railHeight }}
    >
      {panel}
    </div>
  );
}
