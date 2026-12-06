// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Label } from "@nb/components/Label";
import { ModalClose, ModalFooter } from "@nb/components/modal/Modal";
import Paragraph from "@nb/components/Paragraph";
import { Textarea } from "@nb/components/Textarea";
import { uniqueId } from "lodash";
import {
  ExternalLinkIcon,
  FileKey2Icon,
  MinusCircleIcon,
  PlusCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { CertificateLine } from "@/components/policies/PostureCheckDetailModal";
import {
  CERT_MOBILE_NOTE,
  CERT_VERSION_NOTE,
} from "@/components/policies/postureCheckKinds";
import { useCaCertInspection } from "@/lib/queries";
import type { PostureChecks } from "@/lib/types";
import { useDebounced } from "@/lib/useDebounced";
import { PostureCheckCard } from "@nb/modules/posture-checks/ui/PostureCheckCard";

type Props = {
  value?: PostureChecks["certificate_check"];
  onChange: (value: PostureChecks["certificate_check"]) => void;
  disabled?: boolean;
};

export const PostureCheckCertificate = ({
  value,
  onChange,
  disabled,
}: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <PostureCheckCard
      open={open}
      setOpen={setOpen}
      key={open ? 1 : 0}
      active={!!value}
      title={"Certificate"}
      description={
        "Restrict access to peers holding a certificate issued by your own certificate authority."
      }
      icon={<FileKey2Icon size={18} />}
      iconClass={"bg-gradient-to-tr from-purple-500 to-purple-400"}
      modalWidthClass={"max-w-2xl"}
      onReset={() => onChange(undefined)}
    >
      <CheckContent
        value={value}
        onChange={(v) => {
          onChange(v);
          setOpen(false);
        }}
        disabled={disabled}
      />
    </PostureCheckCard>
  );
};

type CACertificate = {
  id: string;
  pem: string;
};

const newCertificate = (pem = ""): CACertificate => ({
  id: uniqueId("ca-certificate"),
  pem,
});

const rowsFor = (pem: string) =>
  Math.min(Math.max(pem.split("\n").length + 1, 6), 32);

const CheckContent = ({ value, onChange, disabled }: Props) => {
  const [certificates, setCertificates] = useState<CACertificate[]>(
    value?.ca_certificates?.length
      ? value.ca_certificates.map((pem) => newCertificate(pem))
      : [newCertificate()],
  );

  // Debounce a string: a fresh array every render would restart (and re-fire) the timer forever.
  const pemsKey = useDebounced(
    JSON.stringify(certificates.map((c) => c.pem)),
    300,
  );
  const pems = useMemo(() => JSON.parse(pemsKey) as string[], [pemsKey]);
  const inspection = useCaCertInspection(pems);
  const current =
    pems.length === certificates.length &&
    pems.every((pem, index) => pem === certificates[index].pem);
  const infos = current ? inspection.data : undefined;
  const ready =
    current &&
    !inspection.isFetching &&
    !!infos &&
    certificates.length > 0 &&
    certificates.every((c, index) => c.pem.trim() && infos[index]?.ok);

  const updateCertificate = (id: string, pem: string) => {
    setCertificates(certificates.map((c) => (c.id === id ? { ...c, pem } : c)));
  };

  const removeCertificate = (id: string) => {
    setCertificates(certificates.filter((c) => c.id !== id));
  };

  return (
    <>
      <div className={"flex flex-col px-8 gap-2 pb-6"}>
        <div className={"flex justify-between items-start gap-10 mt-2"}>
          <div>
            <Label>CA Certificates</Label>
            <HelpText className={""}>
              Paste the PEM encoded public certificate of the root or
              intermediate CA that issues your device certificates. Peers will
              only be allowed to connect if they hold a certificate issued by
              one of these CAs and prove possession of its private key.{" "}
              {CERT_VERSION_NOTE}
            </HelpText>
          </div>
        </div>
        <Callout variant={"warning"} className={"mb-2"}>
          {CERT_MOBILE_NOTE}
        </Callout>
        {inspection.isError && (
          <div className={"text-xs text-red-500"}>
            Couldn&apos;t check the certificates -{" "}
            {(inspection.error as Error).message}
          </div>
        )}
        {certificates.length > 0 && (
          <div className={"mb-2 flex flex-col gap-4 w-full"}>
            {certificates.map((c, index) => {
              const info = c.pem.trim() ? infos?.[index] : undefined;
              return (
                <div key={c.id} className={"flex gap-2 items-start min-w-0"}>
                  <div className={"w-full flex flex-col gap-1.5 min-w-0"}>
                    <Textarea
                      value={c.pem}
                      rows={rowsFor(c.pem)}
                      placeholder={
                        "-----BEGIN CERTIFICATE-----\nMIIB...\n-----END CERTIFICATE-----"
                      }
                      error={info && !info.ok ? info.error : undefined}
                      spellCheck={false}
                      data-testid={"certificate-pem"}
                      className={
                        "w-full font-mono text-xs leading-5 overflow-auto"
                      }
                      onChange={(e) => updateCertificate(c.id, e.target.value)}
                      disabled={disabled}
                    />
                    {info?.ok && <CertificateLine info={info} />}
                  </div>

                  <Button
                    className={"h-[42px]"}
                    variant={"default-outline"}
                    onClick={() => removeCertificate(c.id)}
                    disabled={disabled}
                  >
                    <MinusCircleIcon size={15} />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        <Button
          variant={"dotted"}
          size={"sm"}
          onClick={() => setCertificates([...certificates, newCertificate()])}
          className={"mt-1"}
          disabled={disabled}
        >
          <PlusCircle size={16} />
          Add CA Certificate
        </Button>
      </div>
      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink
              href={
                "https://docs.netbird.io/how-to/manage-posture-checks#certificate-check"
              }
              target={"_blank"}
            >
              Certificate Check
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"}>Cancel</Button>
          </ModalClose>
          <Button
            variant={"primary"}
            disabled={!ready || disabled}
            data-testid={"certificate-save"}
            onClick={() =>
              onChange({
                ca_certificates: certificates
                  .map((c) => c.pem.replace(/\r\n?/g, "\n").trim())
                  .filter(Boolean),
              })
            }
          >
            Save
          </Button>
        </div>
      </ModalFooter>
    </>
  );
};
