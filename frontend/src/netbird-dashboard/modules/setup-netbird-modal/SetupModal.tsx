// Modified by netbird-control on 2026-12-04. See NOTICE.md.
"use client";

import Button from "@nb/components/Button";
import Code from "@nb/components/Code";
import { HelpTooltip } from "@nb/components/HelpTooltip";
import InlineLink from "@nb/components/InlineLink";
import { ModalContent, ModalFooter, ModalHeading } from "@nb/components/modal/Modal";
import Paragraph from "@nb/components/Paragraph";
import SmallParagraph from "@nb/components/SmallParagraph";
import { Tabs, TabsList, TabsTrigger } from "@nb/components/Tabs";
import { Mark } from "@nb/components/ui/Mark";
import { cn } from "@nb/utils/helpers";
import { getNetBirdUpCommand, GRPC_API_ORIGIN } from "@nb/utils/netbird";
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  Loader2,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import AndroidIcon from "@nb/assets/icons/AndroidIcon";
import AppleIcon from "@nb/assets/icons/AppleIcon";
import DockerIcon from "@nb/assets/icons/DockerIcon";
import IOSIcon from "@nb/assets/icons/IOSIcon";
import ShellIcon from "@nb/assets/icons/ShellIcon";
import WindowsIcon from "@nb/assets/icons/WindowsIcon";
import useOperatingSystem from "@nb/hooks/useOperatingSystem";
import { OperatingSystem } from "@nb/interfaces/OperatingSystem";
import { copyText } from "@/lib/copyText";
import { useCreateSetupKey } from "@/lib/mutations";
import type { SetupKeyResult } from "@/lib/types";
import AndroidTab from "@nb/modules/setup-netbird-modal/AndroidTab";
import DockerTab from "@nb/modules/setup-netbird-modal/DockerTab";
import IOSTab from "@nb/modules/setup-netbird-modal/IOSTab";
import LinuxTab from "@nb/modules/setup-netbird-modal/LinuxTab";
import MacOSTab from "@nb/modules/setup-netbird-modal/MacOSTab";
import WindowsTab from "@nb/modules/setup-netbird-modal/WindowsTab";

type Props = {
  showClose?: boolean;
  setupKey?: string;
  showOnlyRoutingPeerOS?: boolean;
  className?: string;
  style?: React.CSSProperties;
  // true = user device (mobile, no Docker), false = server (Docker plus key
  // generation), undefined = legacy heuristic keyed off setupKey.
  isUserDevice?: boolean;
  // Preset hostname for the install commands.
  hostname?: string;
};

export default function SetupModal({
  showClose = true,
  setupKey,
  showOnlyRoutingPeerOS = false,
  className,
  style,
  isUserDevice,
  hostname,
}: Readonly<Props>) {
  return (
    <ModalContent
      showClose={showClose}
      className={cn(
        "outline-none focus:outline-none focus-visible:outline-none",
        className,
      )}
      style={style}
      data-testid={"setup-netbird-modal"}
    >
      <SetupModalContent
        setupKey={setupKey}
        showOnlyRoutingPeerOS={showOnlyRoutingPeerOS}
        isUserDevice={isUserDevice}
        hostname={hostname}
      />
    </ModalContent>
  );
}

type SetupModalContentProps = {
  header?: boolean;
  footer?: boolean;
  tabAlignment?: "center" | "start" | "end";
  setupKey?: string;
  showOnlyRoutingPeerOS?: boolean;
  title?: string;
  hostname?: string;
  isUserDevice?: boolean;
};

export function SetupModalContent({
  header = true,
  footer = true,
  tabAlignment = "center",
  setupKey,
  showOnlyRoutingPeerOS,
  title,
  hostname,
  isUserDevice,
}: Readonly<SetupModalContentProps>) {
  const os = useOperatingSystem();

  // Lifted here so every OS tab and the banner see the same generated key.
  const [generatedKey, setGeneratedKey] = useState<
    SetupKeyResult | undefined
  >();
  const createSetupKey = useCreateSetupKey();
  const [generateError, setGenerateError] = useState<string>();
  const generateSetupKey = async () => {
    if (createSetupKey.isPending || generatedKey) return;
    setGenerateError(undefined);
    try {
      setGeneratedKey(await createSetupKey.mutateAsync({}));
    } catch (e) {
      setGenerateError(
        (e as Error).message || "Failed to create the setup key.",
      );
    }
  };
  const effectiveSetupKey = setupKey ?? generatedKey?.key;

  // Legacy callers that already have a setupKey (routing peers) hide mobile.
  const hideDocker = isUserDevice === true;
  const hideMobile = isUserDevice === false || !!setupKey;
  const showKeyGenerator = isUserDevice === false && !setupKey;

  // Keeps the `--setup-key SETUP_KEY` token visible before a key exists.
  const setupKeyPlaceholder = showKeyGenerator ? "SETUP_KEY" : undefined;

  const setupKeyContent = showKeyGenerator ? (
    <>
      <div className={"flex items-center gap-1.5 flex-wrap"}>
        Generate a setup key
        <HelpTooltip
          content={
            <>
              A setup key is a one-time, pre-authentication token used to
              enroll an unattended machine with NetBird. Pass it to{" "}
              <code>netbird up</code> via <code>--setup-key</code> and the
              peer registers without an interactive login.
            </>
          }
        />
        <InlineLink
          href={
            "https://docs.netbird.io/how-to/register-machines-using-setup-keys"
          }
          target={"_blank"}
        >
          Learn more
          <ExternalLinkIcon size={12} />
        </InlineLink>
      </div>
      <SetupKeyGenerator
        generatedKey={generatedKey}
        isGenerating={createSetupKey.isPending}
        error={generateError}
        onGenerate={generateSetupKey}
      />
    </>
  ) : undefined;

  const titleMessage = useMemo(() => {
    if (title) return title;

    return effectiveSetupKey || isUserDevice === false
      ? "Install NetBird with Setup Key"
      : "Install NetBird";
  }, [effectiveSetupKey, isUserDevice, title]);

  return (
    <>
      {header && (
        <div className={"text-center pb-5 pt-4 px-8"}>
          <ModalHeading>
            <h2
              className={cn(
                "max-w-lg mx-auto",
                setupKey ? "text-2xl" : "text-3xl",
              )}
            >
              {titleMessage}
            </h2>
          </ModalHeading>
          <Paragraph
            className={cn(
              "mx-auto mt-3",
              effectiveSetupKey ? "max-w-sm" : "max-w-xs",
            )}
          >
            {isUserDevice === false || effectiveSetupKey
              ? "To get started, install and run NetBird with the setup key as a parameter."
              : "To get started, install NetBird and log in with your email account."}
          </Paragraph>
        </div>
      )}

      <Tabs
        defaultValue={String(
          isUserDevice === false || setupKey ? OperatingSystem.LINUX : os,
        )}
      >
        <TabsList justify={tabAlignment} className={"pt-2 px-3"}>
          <TabsTrigger value={String(OperatingSystem.LINUX)}>
            <ShellIcon
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            Linux
          </TabsTrigger>

          <TabsTrigger value={String(OperatingSystem.WINDOWS)}>
            <WindowsIcon
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            Windows
          </TabsTrigger>
          <TabsTrigger value={String(OperatingSystem.APPLE)}>
            <AppleIcon
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            macOS
          </TabsTrigger>

          {!hideMobile && (
            <>
              <TabsTrigger value={String(OperatingSystem.IOS)}>
                <IOSIcon
                  className={
                    "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
                  }
                />
                iOS
              </TabsTrigger>
              <TabsTrigger value={String(OperatingSystem.ANDROID)}>
                <AndroidIcon
                  className={
                    "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
                  }
                />
                Android
              </TabsTrigger>
            </>
          )}

          {!hideDocker && (
            <TabsTrigger value={String(OperatingSystem.DOCKER)}>
              <DockerIcon
                className={
                  "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
                }
              />
              Docker
            </TabsTrigger>
          )}
        </TabsList>

        <LinuxTab
          setupKey={effectiveSetupKey}
          setupKeyContent={setupKeyContent}
          setupKeyPlaceholder={setupKeyPlaceholder}
          showSetupKeyInfo={showOnlyRoutingPeerOS}
          hostname={hostname}
        />
        <WindowsTab
          setupKey={effectiveSetupKey}
          setupKeyContent={setupKeyContent}
          setupKeyPlaceholder={setupKeyPlaceholder}
          showSetupKeyInfo={showOnlyRoutingPeerOS}
          hostname={hostname}
        />
        <MacOSTab
          setupKey={effectiveSetupKey}
          setupKeyContent={setupKeyContent}
          setupKeyPlaceholder={setupKeyPlaceholder}
          showSetupKeyInfo={showOnlyRoutingPeerOS}
          hostname={hostname}
        />

        {!hideMobile && (
          <>
            <AndroidTab />
            <IOSTab />
          </>
        )}

        {!hideDocker && (
          <DockerTab
            setupKey={effectiveSetupKey}
            setupKeyContent={setupKeyContent}
            setupKeyPlaceholder={setupKeyPlaceholder}
            showSetupKeyInfo={showOnlyRoutingPeerOS}
            hostname={hostname}
          />
        )}
      </Tabs>
      {footer && (
        <ModalFooter variant={"setup"}>
          <div>
            <SmallParagraph>
              After that you should be connected. Add more devices to your
              network or manage your existing devices in the admin panel. If you
              have further questions check out our{" "}
              <InlineLink
                href={
                  "https://docs.netbird.io/how-to/getting-started#installation"
                }
                target={"_blank"}
              >
                Installation Guide
                <ExternalLinkIcon size={12} />
              </InlineLink>
            </SmallParagraph>
          </div>
        </ModalFooter>
      )}
    </>
  );
}

type SetupKeyParameterProps = {
  setupKey?: string;
  // Shown in place of a real key before one is generated.
  placeholder?: string;
};

export const SetupKeyParameter = ({
  setupKey,
  placeholder,
}: SetupKeyParameterProps) => {
  const display = setupKey ?? placeholder;
  if (!display) return null;
  return (
    <>
      {" "}
      --setup-key <span className={"text-netbird"}>{display}</span>
    </>
  );
};

type NetBirdUpCommandProps = {
  setupKey?: string;
  setupKeyPlaceholder?: string;
  hostname?: string;
  // Line-continuation char for the visual display (Unix "\", Windows cmd "^").
  // The copied command is always a clean single line.
  continuation?: string;
};

export const NetBirdUpCommand = ({
  setupKey,
  setupKeyPlaceholder,
  hostname,
  continuation = "\\",
}: NetBirdUpCommandProps) => {
  const keyValue = setupKey ?? setupKeyPlaceholder;
  const hasKey = !!keyValue;
  const hasHostname = !!hostname;

  // Single-line form for the clipboard, whatever the visual layout below.
  const copyCommand = [
    getNetBirdUpCommand(),
    hasKey && `--setup-key ${keyValue}`,
    hasHostname && `--hostname '${hostname}'`,
  ]
    .filter(Boolean)
    .join(" ");

  if (!hasKey && !hasHostname) {
    return (
      <Code codeToCopy={copyCommand}>
        <Code.Line>{getNetBirdUpCommand()}</Code.Line>
      </Code>
    );
  }

  return (
    <Code codeToCopy={copyCommand}>
      <Code.Line>
        {getNetBirdUpCommand()} {continuation}
      </Code.Line>
      {hasKey && (
        <Code.Line>
          {"  --setup-key "}
          <span className={"text-netbird"}>{keyValue}</span>
          {hasHostname && ` ${continuation}`}
        </Code.Line>
      )}
      {hasHostname && (
        <Code.Line>
          {"  --hostname "}
          <span className={"text-netbird"}>{`'${hostname}'`}</span>
        </Code.Line>
      )}
    </Code>
  );
};

type ManagementUrlStepProps = {
  // "System tray" on Windows, "menu bar" on macOS.
  trayName: string;
};

export const ManagementUrlStep = ({ trayName }: ManagementUrlStepProps) => {
  return (
    <>
      <p>
        On first launch, NetBird asks where to connect. Select{" "}
        <Mark>Self-hosted</Mark> and enter the following{" "}
        <Mark>Management server URL</Mark>
      </p>
      <Code>
        <Code.Line>{GRPC_API_ORIGIN}</Code.Line>
      </Code>
      <p className={"mt-2 text-xs text-nb-gray-300 font-normal"}>
        Already past that screen? Click the NetBird icon in your {trayName},
        open <Mark>Settings</Mark> and set <Mark>Management Server</Mark> to{" "}
        <Mark>Self-hosted</Mark> under <Mark>General</Mark>.
      </p>
    </>
  );
};

export const HostnameParameter = ({ hostname }: { hostname?: string }) => {
  return (
    hostname && (
      <>
        {" "}
        --hostname{" "}
        <span className={"text-netbird"}>
          {"'"}
          {hostname}
          {"'"}
        </span>
      </>
    )
  );
};

export const RoutingPeerSetupKeyInfo = () => {
  return (
    <div
      className={
        "flex gap-2 mt-1 items-center text-xs text-nb-gray-300 font-normal mb-1"
      }
    >
      This setup key can be used only once within the next 24 hours.
      <br />
      When expired, the same key can not be used again.
    </div>
  );
};

type SetupKeyGeneratorProps = {
  generatedKey?: SetupKeyResult;
  isGenerating: boolean;
  error?: string;
  onGenerate: () => void;
};

function SetupKeyGenerator({
  generatedKey,
  isGenerating,
  error,
  onGenerate,
}: SetupKeyGeneratorProps) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!generatedKey?.key) return;
    if (!(await copyText(generatedKey.key))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  if (!generatedKey) {
    return (
      <div className={"mt-2"}>
        <Button
          variant={"primary"}
          onClick={onGenerate}
          disabled={isGenerating}
          data-testid={"setup-generate-key"}
        >
          {isGenerating ? (
            <Loader2 size={14} className={"animate-spin"} />
          ) : (
            <KeyRoundIcon size={14} />
          )}
          Generate Key
        </Button>
        {error && <p className={"mt-2 text-sm text-red-500"}>{error}</p>}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex justify-between items-center rounded-lg border border-nb-gray-900 px-5 py-3 mt-2",
      )}
    >
      <div className={"min-w-0"}>
        <div
          className={
            "text-nb-gray-100 font-normal text-sm flex items-center gap-2"
          }
        >
          <KeyRoundIcon size={12} />
          Setup Key
        </div>
        <div
          className={"text-nb-gray-300 text-[0.8rem] text-left mt-0.5 truncate"}
        >
          {generatedKey.key}
        </div>
        <div
          className={
            "text-nb-gray-400 text-[0.72rem] flex items-center gap-1"
          }
        >

          This setup key can be used only once and expires in 24 hours.
        </div>
      </div>
      <Button variant={"secondary"} onClick={copy} title={"Copy Setup Key"}>
        {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
      </Button>
    </div>
  );
}
