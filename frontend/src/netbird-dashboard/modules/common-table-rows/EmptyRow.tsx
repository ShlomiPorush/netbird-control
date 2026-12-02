// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { cn } from "@nb/utils/helpers";

type Props = {
  className?: string;
};

export default function EmptyRow({ className }: Readonly<Props>) {
  return <div className={cn("text-nb-gray-600", className)}>-</div>;
}
