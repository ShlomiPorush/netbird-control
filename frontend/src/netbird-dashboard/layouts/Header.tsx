// Modified by netbird-control on 2026-12-01. See NOTICE.md.
"use client";

import Button from "@nb/components/Button";
import { NetBirdLogo } from "@nb/components/NetBirdLogo";
import { cn } from "@nb/utils/helpers";
import { MenuIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import React from "react";
import { useNavigate } from "react-router-dom";
import { useApplicationContext } from "@nb/contexts/ApplicationProvider";

export const headerHeight = 61;

type Props = {
  homeTitle?: string;
  start?: React.ReactNode;
  end?: React.ReactNode;
};

export default function NavbarWithDropdown({
  homeTitle,
  start,
  end,
}: Readonly<Props>) {
  const navigate = useNavigate();
  const { toggleMobileNav } = useApplicationContext();

  return (
    <div
      data-header
      className={"top-0 z-50 shrink-0"}
      style={{ height: headerHeight, position: "sticky" }}
    >
      <div
        className={cn(
          "bg-nb-gray px-2 dark:border-gray-700 backdrop-blur-lg sm:px-6",
          "border-b dark:border-zinc-700/40 px-3 md:px-4 w-full",
          "flex justify-between items-center transition-colors",
        )}
        style={{ height: headerHeight }}
      >
        <div className={"flex items-center gap-4 md:hidden"}>
          <Button
            className={"!px-3 md:hidden"}
            variant={"default-outline"}
            onClick={toggleMobileNav}
            title={"Open menu"}
          >
            <div>
              <MenuIcon size={20} className={"relative"} />
            </div>
          </Button>
        </div>
        <div className={"flex gap-4 mr-auto items-center min-w-0"}>
          <button
            onClick={() => navigate("/")}
            title={homeTitle}
            className={"cursor-pointer hover:opacity-70 transition-all mr-auto"}
          >
            <NetBirdLogo />
          </button>
          <ToggleCollapsableNavigationButton />
          {start}
        </div>

        <div className="flex md:order-2 gap-5 items-center">{end}</div>
      </div>
    </div>
  );
}

const ToggleCollapsableNavigationButton = () => {
  const { toggleNavigation, isNavigationCollapsed } = useApplicationContext();

  return (
    <button
      onClick={toggleNavigation}
      data-navbar-colappse-toggle
      title={isNavigationCollapsed ? "Expand sidebar" : "Collapse sidebar"}
      className={cn(
        "h-10 w-10 hover:text-nb-gray-50 dark:hover:text-white flex items-center justify-center text-nb-gray-300 transition-all ml-2",
        "hidden md:block",
      )}
    >
      {isNavigationCollapsed ? (
        <PanelLeftOpenIcon size={16} />
      ) : (
        <PanelLeftCloseIcon size={16} />
      )}
    </button>
  );
};
