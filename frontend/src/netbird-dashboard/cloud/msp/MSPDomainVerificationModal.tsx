// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import InlineLink from "@nb/components/InlineLink";
import { Modal, ModalContent, ModalFooter } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import Paragraph from "@nb/components/Paragraph";
import Steps from "@nb/components/Steps";
import { GradientFadedBackground } from "@nb/components/ui/GradientFadedBackground";
import { Mark } from "@nb/components/ui/Mark";
import { cn } from "@nb/utils/helpers";
import { ExternalLinkIcon, GlobeIcon } from "lucide-react";
import * as React from "react";
import { useState } from "react";
import { useTenants } from "@nb/cloud/msp/contexts/TenantsProvider";
import { Tenant } from "@nb/cloud/msp/interfaces/Tenant";

type Props = {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  tenant: Tenant;
  token: string;
  onSuccess: () => void;
  onCancel: () => void;
};

export const MSPDomainVerificationModal = ({
  open,
  setOpen,
  tenant,
  token,
  onSuccess,
  onCancel,
}: Props) => {
  const { verifyDomain } = useTenants();
  const [isLoading, setIsLoading] = useState(false);

  const domain = tenant.domain;

  const verify = async () => {
    setIsLoading(true);
    verifyDomain(tenant, false)
      .then(() => onSuccess())
      .finally(() => setIsLoading(false));
  };

  return (
    <Modal open={open} onOpenChange={setOpen}>
      <ModalContent
        maxWidthClass={cn("relative", "max-w-xl")}
        showClose={false}
        className={""}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <GradientFadedBackground />
        <ModalHeader
          icon={<GlobeIcon size={20} />}
          title={"Verify Domain Ownership"}
          description={domain}
          color={"netbird"}
        />
        <div className={"px-8 flex flex-col gap-0"}>
          <Steps className={"pt-0"}>
            <Steps.Step step={1}>
              <p className={"font-normal"}>
                Sign in to your domain name provider (e.g. cloudflare.com or
                godaddy.com)
              </p>
            </Steps.Step>
            <Steps.Step step={2} line={false}>
              <p className={"font-normal"}>
                Copy the <Mark>TXT record</Mark> below and add it to your DNS
                configuration for <Mark>{domain}</Mark>
              </p>
            </Steps.Step>
          </Steps>
          <Card className={"w-full"}>
            <Card.List>
              <Card.ListItem
                copy
                copyText={"TXT Host"}
                label={"Host"}
                value={domain}
              />
              <Card.ListItem
                copy
                copyText={"TXT Value"}
                label={"Value"}
                value={`nb-verification=${token}`}
              />
            </Card.List>
          </Card>

          <Paragraph className={"text-sm mt-4"}>
            {
              "Note: DNS changes may take some time to apply. If NetBird doesn't find the record immediately, please wait a day and try again."
            }
          </Paragraph>

          <div
            className={
              "bg-nb-gray-900/70 px-4 py-3 rounded-md border border-nb-gray-800/70 my-6 !text-nb-gray-300 text-sm"
            }
          >
            If you do not have access to your DNS configuration, you can also
            verify your domain by sending us an email to{" "}
            <InlineLink
              href={"mailto:support@netbird.io"}
              className={"inline font-medium"}
            >
              {" "}
              support@netbird.io
            </InlineLink>
            . The email should be sent from the domain you are trying to verify.
          </div>
        </div>
        <ModalFooter className={"items-center"}>
          <div className={"w-full"}>
            <Paragraph className={"text-sm mt-auto"}>
              Learn more about
              <InlineLink href={"#"} target={"_blank"}>
                Domain Verification
                <ExternalLinkIcon size={12} />
              </InlineLink>
            </Paragraph>
          </div>
          <div className={"flex gap-3 w-full justify-end"}>
            <Button variant={"secondary"} onClick={onCancel}>
              Verify Later
            </Button>
            <Button variant={"primary"} onClick={verify} disabled={isLoading}>
              Start Verification
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
