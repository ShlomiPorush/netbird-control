// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import useCopyToClipboard from "@nb/hooks/useCopyToClipboard";
import { cn } from "@nb/utils/helpers";
import { Check, Copy } from "lucide-react";
import React from "react";

interface Props extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

function Card({ children, className, ...props }: Props) {
  return (
    <div
      {...props}
      className={cn(
        "bg-nb-gray-940 rounded-md border border-nb-gray-700 dark:border-nb-gray-900 w-1/2 overflow-hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}

function CardList({ children }: Props) {
  return <ul className={"flex flex-col h-full justify-between"}>{children}</ul>;
}

type CardListItemProps = {
  label: React.ReactNode;
  value: React.ReactNode;
  valueToCopy?: string;
  className?: string;
  copy?: boolean;
  copyText?: string;
  tooltip?: boolean;
  extraText?: string[];
};

function CardListItem({
  label,
  value,
  valueToCopy,
  className,
  copy = false,
  copyText,
  tooltip = true,
  extraText = [],
}: CardListItemProps) {
  return (
    <li
      className={cn(
        "flex justify-between px-4 border-b border-nb-gray-800 dark:border-nb-gray-900 py-3.5 last:border-b-0 items-center h-full",
        "max-sm:flex-col max-sm:items-start max-sm:gap-1.5",
        className,
      )}
    >
      <div className={"flex gap-2.5 items-center text-[0.84rem]"}>{label}</div>
      <div className={"flex flex-col gap-2 min-w-0 max-sm:w-full"}>
        <CardTextItem
          label={label}
          value={value}
          valueToCopy={valueToCopy}
          copy={copy}
          copyText={copyText}
          tooltip={tooltip}
        />
        {extraText?.map((extraLabel, index) => (
          <CardTextItem
            key={index}
            label={label}
            value={extraLabel}
            copy={copy}
            copyText={copyText}
            tooltip={tooltip}
          />
        ))}
      </div>
    </li>
  );
}

type CardTextItemProps = {
  label: React.ReactNode;
  value: React.ReactNode;
  valueToCopy?: string;
  copy?: boolean;
  copyText?: string;
  tooltip?: boolean;
};

const CardTextItem = ({
  label,
  value,
  copy = false,
  valueToCopy,
  copyText,
  tooltip = true,
}: CardTextItemProps) => {
  const [, copyToClipBoard, copied] = useCopyToClipboard(
    valueToCopy ?? `${value}`,
  );
  const className = cn(
    "text-right text-nb-gray-400 text-[0.84rem] flex items-center justify-end gap-2",
    "min-w-0 max-sm:text-left max-sm:justify-start",
  );
  const content = tooltip ? (
    <TextWithTooltip text={value as string} maxChars={40} />
  ) : (
    value
  );
  if (!copy) return <div className={className}>{content}</div>;
  return (
    <button
      type={"button"}
      title={`Copy ${copyText ?? "to clipboard"}`}
      className={cn(
        className,
        "cursor-pointer hover:text-nb-gray-300 transition-all rounded-sm",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-netbird",
      )}
      onClick={() =>
        copyToClipBoard(
          `${copyText ? copyText : label} has been copied to clipboard.`,
        )
      }
    >
      {content}
      {copied ? (
        <Check size={13} className={"shrink-0"} />
      ) : (
        <Copy size={13} className={"shrink-0"} />
      )}
    </button>
  );
};

Card.List = CardList;
Card.ListItem = CardListItem;

export default Card;
