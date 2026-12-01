// Modified by netbird-control on 2026-12-01. See NOTICE.md.
"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import DarkModeToggle from "@nb/components/ui/DarkModeToggle";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { UserAvatar } from "@nb/components/ui/UserAvatar";
import { LogOutIcon, User2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApplicationContext } from "@nb/contexts/ApplicationProvider";

type Props = {
  profilePath?: string;
  logoutHref?: string;
};

export default function UserDropdown({
  profilePath,
  logoutHref,
}: Readonly<Props>) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const { user } = useApplicationContext();
  const navigate = useNavigate();

  return (
    <DropdownMenu
      modal={false}
      open={dropdownOpen}
      onOpenChange={setDropdownOpen}
    >
      <DropdownMenuTrigger
        data-testid="user-dropdown"
        aria-label={"Profile and theme settings"}
        className={"flex cursor-pointer items-center gap-2"}
      >
        <UserAvatar size={"medium"} />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end" forceMount>
        {user && (
          <>
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-0.5 px-1">
                <div className="text-sm font-medium leading-none dark:text-gray-300">
                  <TextWithTooltip
                    text={user.name}
                    maxChars={20}
                    hideTooltip={true}
                  />
                </div>
                <div className="text-xs leading-none dark:text-gray-400">
                  <TextWithTooltip
                    text={user.email}
                    maxChars={28}
                    hideTooltip={true}
                  />
                </div>
              </div>
            </DropdownMenuLabel>

            <DropdownMenuSeparator />
          </>
        )}

        {profilePath && (
          <DropdownMenuItem
            onClick={() => {
              setDropdownOpen(false);
              navigate(profilePath);
            }}
          >
            <div className={"flex gap-3 items-center"}>
              <User2 size={14} />
              Profile Settings
            </div>
          </DropdownMenuItem>
        )}

        {logoutHref && (
          <DropdownMenuItem onClick={() => window.location.assign(logoutHref)}>
            <div className={"flex gap-3 items-center"}>
              <LogOutIcon size={14} />
              Log out
            </div>
          </DropdownMenuItem>
        )}

        {(profilePath || logoutHref) && <DropdownMenuSeparator />}

        <DarkModeToggle />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
