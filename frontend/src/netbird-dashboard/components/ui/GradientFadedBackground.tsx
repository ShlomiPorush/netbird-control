// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { cn } from "@nb/utils/helpers";

type Props = {
  className?: string;
};

export const GradientFadedBackground = ({ className }: Props) => {
  return (
    <div
      className={cn(
        "h-full w-full absolute left-0 top-0 rounded-md overflow-hidden z-0 pointer-events-none",
        className,
      )}
    >
      <div
        className={
          "bg-gradient-to-b from-nb-gray-900/20 via-transparent to-transparent w-full h-full rounded-md"
        }
      ></div>
    </div>
  );
};
