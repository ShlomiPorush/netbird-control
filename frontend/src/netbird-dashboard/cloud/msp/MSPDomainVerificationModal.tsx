// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import { Modal, ModalContent, ModalFooter } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import Paragraph from "@nb/components/Paragraph";
import Steps from "@nb/components/Steps";
import { GradientFadedBackground } from "@nb/components/ui/GradientFadedBackground";
import { Mark } from "@nb/components/ui/Mark";
import { cn } from "@nb/utils/helpers";
import { GlobeIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useVerifyTenantDomain } from "@/lib/mutations";
import type { MspTenant } from "@/lib/types";

type Props = {
  tenant: MspTenant;
  challenge?: string;
  onVerified: () => void;
  onCancel: () => void;
};

export const MSPDomainVerificationModal = ({
  tenant,
  challenge: initialChallenge,
  onVerified,
  onCancel,
}: Props) => {
  const verify = useVerifyTenantDomain();
  const [challenge, setChallenge] = useState(initialChallenge || "");
  const [error, setError] = useState("");

  const domain = tenant.domain;

  const check = (askedByUser: boolean) => {
    setError("");
    verify.mutate(tenant.id, {
      onSuccess: (out) => {
        if (out.verified) {
          onVerified();
          return;
        }
        if (out.dnsChallenge) setChallenge(out.dnsChallenge);
        if (askedByUser) {
          setError(
            "DNS record not found. DNS changes may take some time to apply - please try again later.",
          );
        }
      },
      onError: (e) => setError(e.message),
    });
  };

  useEffect(() => {
    if (!initialChallenge) check(false);
  }, []);

  return (
    <Modal open={true} onOpenChange={(next) => !next && onCancel()}>
      <ModalContent
        maxWidthClass={cn("relative", "max-w-xl")}
        showClose={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        data-testid={"tenant-domain-verification"}
      >
        <GradientFadedBackground />
        <ModalHeader
          icon={<GlobeIcon size={20} />}
          title={"Verify Domain Ownership"}
          description={domain}
          color={"netbird"}
        />
        <div className={"px-8 pb-6 flex flex-col gap-0"}>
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
                copy={!!challenge}
                copyText={"TXT Value"}
                label={"Value"}
                value={
                  challenge ? (
                    `nb-verification=${challenge}`
                  ) : (
                    <span className={"italic text-nb-gray-400"}>
                      {verify.isPending
                        ? "Checking…"
                        : "Not returned yet - select Start Verification"}
                    </span>
                  )
                }
                valueToCopy={challenge ? `nb-verification=${challenge}` : ""}
              />
            </Card.List>
          </Card>

          <Paragraph className={"text-sm mt-4"}>
            {
              "Note: DNS changes may take some time to apply. If NetBird doesn't find the record immediately, please wait a day and try again."
            }
          </Paragraph>

          {error && (
            <p
              className={"mt-3 text-sm text-amber-600 dark:text-amber-400"}
              data-testid={"tenant-domain-verification-error"}
            >
              {error}
            </p>
          )}
        </div>
        <ModalFooter className={"items-center"}>
          <div className={"flex gap-3 w-full justify-end"}>
            <Button variant={"secondary"} onClick={onCancel}>
              Verify Later
            </Button>
            <Button
              variant={"primary"}
              onClick={() => check(true)}
              disabled={verify.isPending}
              data-testid={"tenant-domain-verification-start"}
            >
              {verify.isPending ? "Verifying…" : "Start Verification"}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
