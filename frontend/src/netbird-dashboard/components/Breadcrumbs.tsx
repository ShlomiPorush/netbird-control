// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import { ChevronRightIcon } from "lucide-react";
import React from "react";
import { Link } from "react-router-dom";

type Props = {
  children: React.ReactNode;
};
function Breadcrumbs({ children }: Props) {
  return <div className={"flex items-center mb-6 gap-2"}>{children}</div>;
}

type ItemProps = {
  href?: string;
  label: string;
  icon?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
};

export const Item = ({
  href,
  label,
  icon,
  active,
  disabled = false,
}: ItemProps) => {
  return (
    <div
      className={cn(
        "flex items-center gap-2 group",
        disabled && "pointer-events-none",
      )}
    >
      <ChevronRightIcon
        size={16}
        className={"text-nb-gray-400 group-first:hidden"}
      />
      <div
        className={cn(
          "flex items-center gap-2.5 text-nb-gray-400  transition-all cursor-pointer",
          active ? "text-nb-gray-300" : "hover:text-nb-gray-300",
        )}
      >
        {icon && icon}
        {href ? (
          <Link to={href} data-testid={"breadcrumb-item"}>
            {label}
          </Link>
        ) : (
          label
        )}
      </div>
    </div>
  );
};

Breadcrumbs.Item = Item;

export default Breadcrumbs;
