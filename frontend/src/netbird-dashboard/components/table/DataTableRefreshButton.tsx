// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Button from "@nb/components/Button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nb/components/Tooltip";
import { motion } from "framer-motion";
import { RefreshCcw } from "lucide-react";
import { useState } from "react";

type Props = {
  onClick: () => void;
  isDisabled?: boolean;
  isRefreshing?: boolean;
};
export default function DataTableRefreshButton({
  onClick,
  isDisabled,
  isRefreshing = false,
}: Props) {
  const [rotate, setRotate] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [hovered, setHovered] = useState(false);

  const triggerRefresh = () => {
    setDisabled(true);
    setRotate(!rotate);
    onClick();
    setTimeout(() => {
      setDisabled(false);
    }, 5000);
  };

  return (
    <Tooltip delayDuration={1}>
      <TooltipTrigger
        asChild={true}
        onMouseOver={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={(e) => {
          e.preventDefault();
          !isDisabled && triggerRefresh();
        }}
      >
        <Button
          className={"h-[42px]"}
          variant={"secondary"}
          disabled={isDisabled == true ? true : disabled}
        >
          <motion.div
            key={isRefreshing ? "refreshing" : rotate ? "rotate" : "no-rotate"}
            animate={{ rotate: -360 }}
            transition={
              isRefreshing
                ? { duration: 0.8, repeat: Infinity, ease: "linear" }
                : { duration: 0.8 }
            }
            data-refreshing={isRefreshing || undefined}
          >
            <RefreshCcw size={16} />
          </motion.div>
        </Button>
      </TooltipTrigger>

      <TooltipContent
        sideOffset={10}
        className={"px-3 py-2"}
        onPointerDownOutside={(event) => {
          if (hovered) event.preventDefault();
        }}
      >
        <span className={"text-xs text-nb-gray-300 dark:text-neutral-300"}>
          {disabled ? "You can refresh it again in 5 seconds" : "Refresh"}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
