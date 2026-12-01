// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import React from "react";

type Props = {
  children: React.ReactNode;
  className?: string;
};
export default function PageContainer({
  children,
  className,
}: Readonly<Props>) {
  return (
    <div
      className={cn(
        className,
        "relative flex-auto min-w-0 bg-nb-gray z-1 focus:outline-none",
      )}
    >
      {children}
    </div>
  );
}
