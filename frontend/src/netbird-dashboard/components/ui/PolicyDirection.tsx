// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { cn } from "@nb/utils/helpers";
import { useMemo } from "react";
import LongArrowLeftIcon from "@nb/assets/icons/LongArrowLeftIcon";

type Props = {
  disabled?: boolean;
  value: Direction;
  onChange: (value: Direction) => void;
  className?: string;
};

export type Direction = "bi" | "in";

export default function PolicyDirection({
  disabled = false,
  value,
  onChange,
  className,
}: Readonly<Props>) {
  const toggleDirection = () => {
    if (disabled) return;
    onChange(value == "bi" ? "in" : "bi");
  };

  const topBadgeClass = useMemo(() => {
    if (value === "bi") return "green";
    return "blueDark";
  }, [value]);

  const topArrowClass = useMemo(() => {
    if (value === "bi") return "fill-green-500";
    return "fill-sky-500";
  }, [value]);

  const bottomBadgeClass = useMemo(() => {
    if (value === "bi") return "green";
    return "gray";
  }, [value]);

  const bottomArrowClass = useMemo(() => {
    if (value === "bi") return "fill-green-500";
    return "fill-gray-500";
  }, [value]);

  return (
    <button
      type={"button"}
      className={cn(
        "flex flex-col gap-2 mt-[23px] cursor-pointer select-none",
        disabled && "opacity-50 pointer-events-none",
        "hover:opacity-80 transition-all",
        className,
      )}
      onClick={toggleDirection}
      disabled={disabled}
      aria-label={
        value === "bi"
          ? "Bidirectional, traffic in both directions. Switch to one-way."
          : "One-way, from source to destination. Switch to bidirectional."
      }
      title={value === "bi" ? "Bidirectional" : "One-way"}
      data-testid={"policy-direction"}
    >
      <Badge variant={topBadgeClass} className={"px-4 py-1"}>
        <LongArrowLeftIcon
          size={40}
          autoHeight={true}
          className={cn(topArrowClass, "rotate-180")}
        />
      </Badge>
      <Badge variant={bottomBadgeClass} className={"px-4 py-1"}>
        <LongArrowLeftIcon
          size={40}
          autoHeight={true}
          className={cn(bottomArrowClass)}
        />
      </Badge>
    </button>
  );
}
