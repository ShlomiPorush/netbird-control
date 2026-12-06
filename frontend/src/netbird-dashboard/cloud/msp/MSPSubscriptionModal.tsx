// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import { InlineButtonLink } from "@nb/components/InlineLink";
import { Modal, ModalContent } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import Paragraph from "@nb/components/Paragraph";
import { CreditCardIcon, KeyRound } from "lucide-react";
import { TenantPlanCards } from "@nb/cloud/msp/MSPTenantPlanTab";
import { PLAN_PICKER_WORDS } from "@/lib/mspTenants";
import type { MspTenant } from "@/lib/types";

type Props = {
  tenant: MspTenant;
  onClose: () => void;
  onSetUpAccess: () => void;
};

export const MSPSubscriptionModal = ({
  tenant,
  onClose,
  onSetUpAccess,
}: Props) => {
  const hasAccess = !!tenant.hasApiToken;
  const locked = !hasAccess || !tenant.plan;

  return (
    <Modal open={true} onOpenChange={(next) => !next && onClose()}>
      <ModalContent
        maxWidthClass={"max-w-3xl"}
        showClose={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        data-testid={"tenant-plan-picker"}
      >
        <ModalHeader
          icon={<CreditCardIcon size={18} />}
          title={`NetBird Plan for ${tenant.name || tenant.domain}`}
          description={"Select the plan that best fits your tenant's needs."}
          color={"netbird"}
        />
        <div className={"px-8 pb-1 flex flex-col gap-4"}>
          {locked && (
            <Callout
              variant={"warning"}
              data-testid={"tenant-plan-picker-no-access"}
            >
              <div className={"flex flex-wrap items-center gap-3"}>
              <span className={"flex-1 min-w-[200px]"}>
                {hasAccess
                  ? "The current plan could not be read yet. Check Tenant API Access, or continue with the trial."
                  : "Set up Tenant API Access to choose a plan now, or continue with the trial."}
              </span>
              <Button
                variant={"secondary"}
                size={"xs"}
                onClick={onSetUpAccess}
                data-testid={"tenant-plan-picker-access"}
              >
                <KeyRound size={14} />
                Tenant API Access
              </Button>
              </div>
            </Callout>
          )}
          <TenantPlanCards
            tenant={tenant}
            words={PLAN_PICKER_WORDS}
            disabled={locked}
            onChanged={onClose}
          />
        </div>
        <div className={"px-8 pt-6 pb-8 flex items-center justify-center"}>
          <Paragraph className={"inline text-sm"}>
            Haven’t decided for a plan yet?{" "}
            <InlineButtonLink
              variant={"white"}
              onClick={onClose}
              data-testid={"tenant-plan-picker-trial"}
            >
              Continue With Trial
            </InlineButtonLink>
          </Paragraph>
        </div>
      </ModalContent>
    </Modal>
  );
};
