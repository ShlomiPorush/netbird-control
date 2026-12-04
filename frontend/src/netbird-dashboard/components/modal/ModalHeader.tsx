// Modified by netbird-control on 2026-12-04. See NOTICE.md.
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useModalHeading } from "@nb/components/modal/Modal";
import Paragraph from "@nb/components/Paragraph";
import SquareIcon, { IconVariant } from "@nb/components/SquareIcon";
import { cn } from "@nb/utils/helpers";
import React from "react";

interface Props extends IconVariant {
  icon?: React.ReactNode;
  title: string | React.ReactNode;
  description: string | React.ReactNode;
  className?: string;
  margin?: string;
  truncate?: boolean;
  children?: React.ReactNode;
  center?: boolean;
}
export default function ModalHeader({
  icon,
  title,
  description,
  color = "netbird",
  className = "pb-6 px-8",
  margin = "mt-0",
  truncate = false,
  children,
  center,
}: Props) {
  const inModal = useModalHeading();
  const heading = (
    <h2
      className={cn(
        "text-lg my-0 leading-[1.5]",
        center && "text-center",
      )}
    >
      {title}
    </h2>
  );
  return (
    <div className={cn(className, "min-w-0 relative z-[1]")}>
      <div className={"flex items-start gap-5 min-w-0"}>
        {icon && <SquareIcon color={color} icon={icon} />}
        <div className={cn("min-w-0", center && "text-center")}>
          {inModal ? (
            <DialogPrimitive.Title asChild>{heading}</DialogPrimitive.Title>
          ) : (
            heading
          )}
          {children ? (
            <>{children}</>
          ) : (
            <Paragraph
              className={cn("text-sm", margin, truncate && "!block truncate")}
            >
              {description}
            </Paragraph>
          )}
        </div>
      </div>
    </div>
  );
}
