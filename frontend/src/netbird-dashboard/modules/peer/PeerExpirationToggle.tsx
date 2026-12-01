// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import FancyToggleSwitch, {
  FancyToggleSwitchVariants,
} from "@nb/components/FancyToggleSwitch";
import * as React from "react";
import { cn } from "@nb/utils/helpers";

type Props = {
  value: boolean;
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  className?: string;
} & FancyToggleSwitchVariants;

export const PeerExpirationToggle = ({
  value,
  title = "Session Expiration",
  description = "When enabled, SSO-login peers must re-authenticate after their session expires.",
  icon,
  className,
  variant = "default",
}: Props) => {
  return (
    <FancyToggleSwitch
      className={cn("opacity-100", className)}
      disabled={true}
      value={value}
      onChange={() => undefined}
      variant={variant}
      label={
        <>
          {icon}
          {title}
        </>
      }
      helpText={description}
    />
  );
};
