// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { cn } from "@nb/utils/helpers";
import { CheckIcon, Loader2, MailIcon } from "lucide-react";
import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { useResendInvite } from "@/lib/mutations";

type Props = {
  userId: string;
  email?: string;
  label?: string;
  size?: "xs" | "sm";
};
export const UserResendInviteButton = ({
  userId,
  email,
  label = "Resend",
  size = "xs",
}: Props) => {
  const resend = useResendInvite();
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const inviteUser = async (e: React.MouseEvent) => {
    e.stopPropagation();
    clearTimeout(timer.current);
    setSent(false);
    setFailure("");
    try {
      await resend.mutateAsync(userId);
      setSent(true);
      timer.current = setTimeout(() => setSent(false), 2000);
    } catch (error) {
      setFailure(
        (error as Error).message || "Failed to resend the invitation.",
      );
      timer.current = setTimeout(() => setFailure(""), 4000);
    }
  };

  const LoadingMessage = () => (
    <>
      <Loader2 size={14} className={"animate-spin block"} />
      Sending...
    </>
  );

  const SentMessage = () => (
    <>
      <CheckIcon size={14} className={"text-green-500"} />
      Sent
    </>
  );

  const DefaultMessage = () => (
    <>
      <MailIcon size={13} />
      {label}
    </>
  );

  return (
    <Button
      disabled={resend.isPending}
      variant={"secondary"}
      size={size}
      onClick={inviteUser}
      title={
        failure ||
        (sent
          ? "Invitation sent"
          : `Resend the invitation to ${email || "this user"}`)
      }
      aria-label={"Resend Invitation"}
      className={cn(
        "!px-3",
        resend.isPending && "animate-pulse",
        failure && "!border-red-500/50 !text-red-500",
      )}
    >
      {resend.isPending ? (
        <LoadingMessage />
      ) : failure ? (
        <>
          <MailIcon size={13} />
          Failed
        </>
      ) : sent ? (
        <SentMessage />
      ) : (
        <DefaultMessage />
      )}
    </Button>
  );
};
