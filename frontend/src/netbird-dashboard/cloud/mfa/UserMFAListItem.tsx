// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import FullTooltip from "@nb/components/FullTooltip";
import InlineLink from "@nb/components/InlineLink";
import {
  ExternalLinkIcon,
  HelpCircle,
  Loader2Icon,
  RotateCcw,
  ShieldCheckIcon,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@nb/components/Popover";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useTapInsteadOfHover } from "@/lib/useTapInsteadOfHover";
import { useResetUserMfa } from "@/lib/mutations";
import type { UserDetail } from "@/lib/types";

type Props = {
  user: UserDetail;
};

const mfaHelpText = (
  <div className={"text-xs max-w-xs"}>
    NetBird MFA is primarily intended for users who log in with email and
    password. You may not need NetBird MFA if your SSO provider (e.g., Google,
    Microsoft) already has MFA enabled.{" "}
    <InlineLink
      href={"https://docs.netbird.io/how-to/multi-factor-authentication"}
      target={"_blank"}
    >
      Learn more
      <ExternalLinkIcon size={10} />
    </InlineLink>
  </div>
);

const MfaHelp = () => {
  const tap = useTapInsteadOfHover();
  const icon = (
    <HelpCircle
      size={14}
      className={
        "text-nb-gray-300 hover:text-nb-gray-100 transition-all cursor-help"
      }
    />
  );
  if (tap) {
    return (
      <Popover>
        <PopoverTrigger asChild>
          <button type={"button"} aria-label={"About NetBird MFA"}>
            {icon}
          </button>
        </PopoverTrigger>
        <PopoverContent side={"top"} className={"w-auto max-w-[90vw]"}>
          {mfaHelpText}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <FullTooltip variant={"lighter"} content={mfaHelpText}>
      {icon}
    </FullTooltip>
  );
};

export const UserMfaListItem = ({ user }: Props) => {
  return (
    <Card.ListItem
      tooltip={false}
      label={
        <>
          <ShieldCheckIcon size={16} />
          <span className={"whitespace-nowrap"}>NetBird MFA</span>
          <MfaHelp />
        </>
      }
      value={<ResetMFAButton user={user} />}
    />
  );
};

const ResetMFAButton = ({ user }: Props) => {
  const resetMfa = useResetUserMfa();
  const confirm = useConfirm();
  const available = user.mfa_supported !== false;

  const resetMFA = async () => {
    const choice = await confirm({
      title: `Reset Multi-factor Authentication?`,
      message:
        "Are you sure you want to reset the current MFA methods for this user? The user will be prompted to set up MFA again on their next login.",
      confirmText: "Reset MFA",
    });
    if (!choice) return;

    try {
      await resetMfa.mutateAsync(user.id);
    } catch (error) {
      await confirm({
        title: "Reset MFA Failed",
        message: (error as Error).message,
        confirmText: "OK",
      });
    }
  };

  return (
    <div
      className={
        "flex gap-x-4 gap-y-1.5 items-center justify-end max-sm:justify-start flex-wrap"
      }
    >
      {!available && (
        <span className={"text-xs text-nb-gray-400 text-right max-sm:text-left max-w-[16rem]"}>
          Reset is not available through the management API on this
          deployment.
        </span>
      )}
      <Button
        size={"xs"}
        variant={"secondary"}
        className={"h-[30px]"}
        onClick={resetMFA}
        disabled={!available || resetMfa.isPending}
      >
        {resetMfa.isPending ? (
          <Loader2Icon size={12} className={"block animate-spin"} />
        ) : (
          <RotateCcw size={12} />
        )}
        Reset MFA
      </Button>
    </div>
  );
};
