// Modified by netbird-control on 2026-12-02. See NOTICE.md.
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
import { InfoIcon, LogOutIcon, User2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApplicationContext } from "@nb/contexts/ApplicationProvider";

type Props = {
  profilePath?: string;
  logoutHref?: string;
  creditsPath?: string;
  version?: { label: string; href: string; title: string };
};

export default function UserDropdown({
  profilePath,
  logoutHref,
  creditsPath,
  version,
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

        {(creditsPath || version) && <DropdownMenuSeparator />}

        {creditsPath && (
          <DropdownMenuItem
            onClick={() => {
              setDropdownOpen(false);
              navigate(creditsPath);
            }}
          >
            <div className={"flex gap-3 items-center"}>
              <InfoIcon size={14} />
              Credits
            </div>
          </DropdownMenuItem>
        )}

        {version && (
          <DropdownMenuItem
            title={version.title}
            onClick={() => {
              setDropdownOpen(false);
              window.open(version.href, "_blank", "noopener,noreferrer");
            }}
          >
            <div className={"flex w-full justify-between gap-3 items-center text-xs text-nb-gray-400"}>
              <span>Version</span>
              <span className={"font-medium text-nb-gray-300"}>{version.label}</span>
            </div>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
