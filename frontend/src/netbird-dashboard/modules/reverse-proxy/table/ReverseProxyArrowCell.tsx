// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import { ArrowRight } from "lucide-react";

type Props = {
  disabled?: boolean;
};

export default function ReverseProxyArrowCell({ disabled }: Readonly<Props>) {
  return (
    <ArrowRight
      size={16}
      className={cn("text-nb-gray-300", disabled && "opacity-50")}
    />
  );
}
