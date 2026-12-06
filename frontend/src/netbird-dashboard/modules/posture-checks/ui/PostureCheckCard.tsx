// Modified by netbird-control on 2026-12-04. See NOTICE.md.
import { Modal, ModalContent, ModalHeading } from "@nb/components/modal/Modal";
import { IconCircleFilled } from "@tabler/icons-react";
import { cn } from "@nb/utils/helpers";
import { ScaleIcon } from "lucide-react";
import * as React from "react";
import { useRef, useState } from "react";
import { TapTooltip } from "@/components/policies/TapTooltip";
import { InDialogConfirm } from "@/components/posture-checks/InDialogConfirm";

export const PostureCheckCard = ({
  children,
  title,
  description,
  icon,
  iconClass = "bg-gradient-to-tr from-netbird-200 to-netbird-100",
  modalWidthClass = "max-w-xl",
  onClose,
  open,
  setOpen,
  active,
  onReset,
  license,
}: {
  children?: React.ReactNode;
  title?: string;
  description?: string;
  iconClass?: string;
  icon?: React.ReactNode;
  modalWidthClass?: string;
  onClose?: () => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  onReset?: () => void;
  active?: boolean;
  license?: React.ReactNode;
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const pillRef = useRef<HTMLButtonElement>(null);

  const licenseToolTip = (
    <TapTooltip content={license} label={"Data license"}>
      <ScaleIcon
        size={14}
        className={
          "text-nb-gray-400 hover:text-nb-gray-200 transition-all cursor-pointer -top-[1px] relative"
        }
      />
    </TapTooltip>
  );

  return (
    <div className={"w-full"}>
      <div
        onClick={() => setOpen(true)}
        data-testid={`posture-card-${title}`}
        className={
          "hover:bg-nb-gray-920/80 border border-transparent hover:border-nb-gray-900 rounded-md flex flex-col items-center transition-all cursor-pointer w-full"
        }
      >
        <div className={"flex gap-4 items-center w-full px-4 py-3"}>
          <div
            className={cn(
              "h-9 w-9 shrink-0  shadow-xl  rounded-md flex items-center justify-center select-none text-white dark:text-inherit",
              iconClass,
            )}
          >
            {icon}
          </div>
          <div className={"w-full min-w-0"}>
            <div
              className={
                "text-sm font-medium flex gap-2 items-center justify-between"
              }
            >
              <span className={"flex items-center gap-2"}>
                {title}
                {license && licenseToolTip}
              </span>
            </div>
            <div className={"text-xs mt-0.5 text-nb-gray-300"}>
              {description}
            </div>
          </div>
          <div>
            <button
              ref={pillRef}
              type={"button"}
              aria-label={active ? `Turn off ${title}` : `Turn on ${title}`}
              data-testid={`posture-pill-${title}`}
              className={cn(
                "text-[10px] rounded-full px-1 py-1 flex items-center gap-1 w-[50px] justify-center uppercase font-medium",
                active
                  ? "text-green-700 bg-green-100 hover:bg-green-200 hover:text-green-800 transition-all dark:text-green-400 dark:bg-green-900 dark:hover:bg-green-800 dark:hover:text-green-200"
                  : "text-nb-gray-400 bg-nb-gray-900",
              )}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (active) setConfirmOpen(true);
                else setOpen(true);
              }}
            >
              <IconCircleFilled size={7} className={"mt-[0.1px]"} />
              {active ? "On" : "Off"}
            </button>
          </div>
        </div>
      </div>

      <InDialogConfirm
        open={confirmOpen}
        title={"Disable this check?"}
        description={"Are you sure? All settings of this check will be lost."}
        confirmText={"Disable"}
        returnFocusRef={pillRef}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          onReset?.();
        }}
      />

      <Modal
        open={open}
        onOpenChange={(open) => {
          setOpen(open);
          if (onClose && !open) {
            onClose();
          }
        }}
        key={open ? 1 : 0}
      >
        <ModalContent
          maxWidthClass={cn("relative", modalWidthClass)}
          showClose={true}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            pillRef.current?.focus();
          }}
        >
          <div className={"flex gap-4 items-center px-8 pb-5"}>
            <div
              className={cn(
                "h-9 w-9 shrink-0  shadow-xl  rounded-md flex items-center justify-center select-none text-white dark:text-inherit",
                iconClass,
              )}
            >
              {icon}
            </div>
            <div className={"pr-10 min-w-0"}>
              <div className={"text-sm font-medium flex gap-2 items-center"}>
                <ModalHeading>
                  <span>{title}</span>
                </ModalHeading>
                {license && licenseToolTip}
              </div>
              <div className={"text-xs mt-0.5 text-nb-gray-300"}>
                {description}
              </div>
            </div>
          </div>

          {children}
        </ModalContent>
      </Modal>
    </div>
  );
};
