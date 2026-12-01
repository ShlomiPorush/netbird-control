// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import React from "react";

type Props = {
  children: React.ReactNode;
  className?: string;
};
export default function SmallParagraph({ children, className }: Props) {
  return (
    <p
      className={cn(
        "text-[.85rem] text-nb-gray-400 dark:text-nb-gray-400",
        className,
      )}
    >
      {children}
    </p>
  );
}
