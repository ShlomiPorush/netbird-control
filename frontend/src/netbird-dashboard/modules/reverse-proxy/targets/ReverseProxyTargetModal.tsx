// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@nb/components/Accordion";
import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import FancyToggleSwitch from "@nb/components/FancyToggleSwitch";
import FullTooltip from "@nb/components/FullTooltip";
import HelpText from "@nb/components/HelpText";
import { HelpTooltip } from "@nb/components/HelpTooltip";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import { Modal, ModalContent, ModalFooter } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import { SelectDropdown } from "@nb/components/select/SelectDropdown";
import Separator from "@nb/components/Separator";
import {
  AlertTriangle,
  CornerDownLeft,
  PlusCircle,
  Server,
  ShieldXIcon,
} from "lucide-react";
import React, { useState } from "react";
import ReverseProxyTargetAccessControl from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetAccessControl";
import {
  ProxyNetworkPicker,
  ProxyTargetPicker,
  type ListState,
} from "@/components/proxy/ProxyTargetPicker";
import {
  normPath,
  samePick,
  targetFormError,
  targetHost,
  targetLabel,
  targetOs,
  type AccessAction,
  type TargetDraft,
  type TargetPick,
} from "@/lib/proxyEditor";
import type { Network, ProxyCluster, ProxyTargetOptions } from "@/lib/types";

function pickOf(
  target: TargetDraft,
  options: ProxyTargetOptions | undefined,
): TargetPick {
  return {
    kind: target.kind,
    targetType: target.targetType,
    refId: target.refId,
    refLabel: targetLabel(target, options),
    resolvedHost: target.kind === "cluster" ? "" : targetHost(target, options),
    os: targetOs(target, options),
    networkId: target.networkId,
  };
}

const TERM = "underline decoration-dotted decoration-nb-gray-500 underline-offset-4 cursor-help";

function Term({ tip, children }: { tip: string; children: React.ReactNode }) {
  return (
    <FullTooltip
      interactive={false}
      content={<div className={"text-xs max-w-xs"}>{tip}</div>}
    >
      <span className={TERM}>{children}</span>
    </FullTooltip>
  );
}

type Props = {
  onClose: () => void;
  onSave: (target: TargetDraft) => void;
  existing: TargetDraft | null;
  serviceDomain: string;
  clusters: ProxyCluster[];
  taken: string[];
  isPrivate: boolean;
  options: ProxyTargetOptions | undefined;
  optionsState: ListState;
  networks: Network[];
  networksState: ListState;
};

export default function ReverseProxyTargetModal({
  onClose,
  onSave,
  existing,
  serviceDomain,
  clusters,
  taken,
  isPrivate,
  options,
  optionsState,
  networks,
  networksState,
}: Readonly<Props>) {
  const [existingPick] = useState<TargetPick | null>(() =>
    existing ? pickOf(existing, options) : null,
  );
  const [picked, setPicked] = useState<TargetPick | null>(existingPick);
  const [host, setHost] = useState(
    existing?.kind === "cluster" ? existing.resolvedHost : "",
  );
  const [containerNetworkId, setContainerNetworkId] = useState(
    existing?.kind === "container" ? existing.networkId || "" : "",
  );
  const [containerDomain, setContainerDomain] = useState(
    existing?.kind === "container" ? existing.resolvedHost : "",
  );
  const [protocol, setProtocol] = useState(existing?.protocol || "http");
  const [port, setPort] = useState(existing?.port || "");
  const [path, setPath] = useState(existing?.path || "");
  const [skipTls, setSkipTls] = useState(existing?.skipTlsVerify || false);
  const [preservePath, setPreservePath] = useState(
    existing?.preservePath || false,
  );
  const [accessAction, setAccessAction] = useState<AccessAction | undefined>(
    existing?.accessAction,
  );
  const [error, setError] = useState("");

  const isCluster = picked?.kind === "cluster";
  const isContainer = picked?.kind === "container";
  const hasTarget = !!picked;
  const hasLocation = !!path.trim() && path.trim() !== "/";
  const isPathDuplicate = taken.includes(normPath(path));

  const pickAction = (value: AccessAction) =>
    setAccessAction(
      value === "inherit" && !existing?.accessAction ? undefined : value,
    );

  const handleSave = () => {
    setError("");
    const problem = targetFormError({
      pick: picked,
      clusterHost: host,
      containerNetworkId,
      containerDomain,
      protocol,
      port,
      path,
      accessAction,
      taken,
      isPrivate,
    });
    if (problem || !picked) {
      setError(problem);
      return;
    }
    const keep = existing && samePick(existingPick, picked) ? existing : null;
    const domain = containerDomain.trim().toLowerCase();
    const portNumber = port.trim()
      ? Number(port)
      : protocol === "https"
        ? 443
        : 80;
    onSave({
      kind: picked.kind,
      targetType: picked.targetType,
      refId: picked.refId,
      refLabel: isContainer ? domain : keep ? keep.refLabel : picked.refLabel,
      resolvedHost: isCluster
        ? host.trim()
        : isContainer
          ? domain
          : keep
            ? keep.resolvedHost
            : picked.resolvedHost,
      os: picked.os,
      networkId: isContainer ? containerNetworkId : picked.networkId,
      protocol,
      port: String(portNumber),
      path: path.trim(),
      enabled: existing?.enabled ?? true,
      skipTlsVerify: protocol === "https" && skipTls,
      preservePath: preservePath && hasLocation,
      accessAction,
      ...(keep?.stored && !isCluster && !isContainer
        ? { stored: keep.stored }
        : {}),
    });
    onClose();
  };

  return (
    <Modal
      open={true}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <ModalContent maxWidthClass="max-w-2xl" data-testid="target-modal">
        <ModalHeader
          icon={<Server size={16} />}
          title={existing ? "Edit Target" : "Add Target"}
          description="Configure the target for your reverse proxy."
          color="netbird"
        />

        <Separator />

        <div className="px-4 sm:px-8 pt-5 pb-4 flex flex-col gap-6">
          <div>
            <Label>
              <span>
                Select{" "}
                <Term tip="A peer is a machine (e.g., laptop, server, container) running NetBird. Select a peer if your service runs directly on it.">
                  Peer
                </Term>
                {", "}
                <Term tip="A resource is a destination (IP, subnet, or domain) that can't run NetBird directly. Resources are part of a network and are reached through a routing peer that forwards traffic to them.">
                  Resource
                </Term>
                {", "}
                <Term tip="A proxy cluster forwards inbound traffic to an upstream the proxy reaches without WireGuard. Useful for external APIs and services co-located with the proxy.">
                  Proxy Cluster
                </Term>
                {" or "}
                <Term tip="A Docker container reached by its DNS name through a network's routing peer - a domain resource is created (or reused) for it automatically.">
                  Container
                </Term>
              </span>
            </Label>
            <HelpText>
              Choose where the proxy should forward incoming requests.
            </HelpText>
            <ProxyTargetPicker
              value={picked}
              onChange={setPicked}
              clusters={clusters}
              options={options}
              state={optionsState}
            />
          </div>

          {isContainer && (
            <div>
              <Label>Container</Label>
              <HelpText>
                The network whose routing peer resolves the container&apos;s
                DNS name - a domain resource is created in it (or reused)
                automatically.
              </HelpText>
              <div className="flex flex-col gap-2.5">
                <ProxyNetworkPicker
                  value={containerNetworkId}
                  onChange={setContainerNetworkId}
                  networks={networks}
                  state={networksState}
                />
                <Input
                  value={containerDomain}
                  onChange={(e) => setContainerDomain(e.target.value)}
                  placeholder="Container DNS name, e.g. grafana.internal"
                  maxWidthClass="w-full"
                  data-testid="container-domain-input"
                />
              </div>
            </div>
          )}

          <div>
            <Label>Location (Optional)</Label>
            <HelpText>
              Specify an optional path from where requests are routed to your
              service.
            </HelpText>
            <div className="flex w-full min-w-0">
              <div
                className={`bg-nb-gray-900 rounded-l-md border text-nb-gray-300 border-r-0 text-sm border-nb-gray-700 flex items-center whitespace-nowrap px-4 max-w-[55%] min-w-0 ${
                  !hasTarget ? "opacity-50" : "opacity-80"
                }`}
              >
                <span className="truncate">
                  {serviceDomain || "domain.example.com"}
                </span>
              </div>
              <Input
                placeholder="/"
                data-testid="target-location-input"
                value={path}
                className={"rounded-l-none"}
                maxWidthClass="w-full min-w-0"
                disabled={!hasTarget}
                onChange={(e) => {
                  const value = e.target.value;
                  setPath(value && !value.startsWith("/") ? `/${value}` : value);
                }}
              />
            </div>
            {isPathDuplicate && hasTarget && (
              <Callout
                variant="warning"
                className="mt-3"
                icon={
                  <AlertTriangle
                    size={14}
                    className="shrink-0 relative top-[3px]"
                  />
                }
              >
                This location is already used by another target and cannot be
                added. <br /> Please use a different location.
              </Callout>
            )}
            {hasLocation && hasTarget && !isPathDuplicate && (
              <FancyToggleSwitch
                value={preservePath}
                onChange={setPreservePath}
                className={"mt-3.5"}
                data-testid="toggle-preserve-path"
                label={
                  <>
                    <CornerDownLeft size={15} />
                    Preserve Full Path
                  </>
                }
                helpText={`Keep the original full request path when forwarding (${path.trim()}/users stays ${path.trim()}/users). When disabled the matched prefix path is stripped.`}
              />
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:gap-0 mt-1">
            <div className="flex-1 min-w-0">
              <Label>Protocol &amp; Host / IP</Label>
              <div className="flex items-center mt-2 min-w-0">
                <div className="w-[110px] sm:w-[120px] shrink-0">
                  <SelectDropdown
                    value={protocol}
                    onChange={(v) => {
                      setProtocol(v);
                      if (v !== "https") setSkipTls(false);
                    }}
                    options={[
                      { value: "http", label: "http://" },
                      { value: "https", label: "https://" },
                    ]}
                    className="!rounded-r-none !border-r-0"
                    disabled={!hasTarget}
                    data-testid="target-protocol-select"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <Input
                    value={isCluster ? host : picked?.resolvedHost || ""}
                    onChange={(e) => setHost(e.target.value)}
                    readOnly={hasTarget && !isCluster}
                    disabled={!hasTarget}
                    className="!rounded-l-none sm:!rounded-r-none"
                    maxWidthClass="w-full"
                    placeholder={
                      isCluster ? "e.g., 127.0.0.1 or backend.lan" : "e.g., 192.168.0.10"
                    }
                    data-testid="target-host-input"
                  />
                </div>
              </div>
            </div>
            <div className="w-full sm:w-[150px] shrink-0">
              <Label>
                Port
                <HelpTooltip
                  content={
                    "Enter the port where your service is currently listening. If left empty, defaults to port 80 for HTTP or 443 for HTTPS."
                  }
                />
              </Label>
              <div className="mt-2">
                <Input
                  inputMode="numeric"
                  data-testid="target-port-input"
                  className={"sm:rounded-l-none sm:border-l-0"}
                  value={port}
                  onChange={(e) => setPort(e.target.value.replace(/\D/g, ""))}
                  placeholder={protocol === "https" ? "443" : "80"}
                  disabled={!hasTarget}
                />
              </div>
            </div>
          </div>

          <Accordion
            type={"multiple"}
            className={"flex flex-col gap-2 -mt-2"}
            defaultValue={
              existing?.accessAction && existing.accessAction !== "inherit"
                ? ["optional-settings"]
                : []
            }
          >
            <AccordionItem value={"optional-settings"}>
              <AccordionTrigger
                className={
                  "text-[0.8rem] tracking-wider text-nb-gray-200 py-4 my-0 leading-none gap-2 flex items-center"
                }
                data-testid={"target-optional-settings"}
              >
                <span className={"relative top-[1px]"}>Optional Settings</span>
              </AccordionTrigger>
              <AccordionContent>
                <div className={"flex flex-col gap-6 pb-6 pt-2"}>
                  <ReverseProxyTargetAccessControl
                    value={accessAction || "inherit"}
                    onChange={pickAction}
                    privateService={isPrivate}
                    serviceDomain={serviceDomain}
                    path={path}
                  />
                  {protocol === "https" && (
                    <FancyToggleSwitch
                      value={skipTls}
                      onChange={setSkipTls}
                      data-testid="toggle-skip-tls"
                      label={
                        <>
                          <ShieldXIcon size={15} />
                          Skip TLS Verification
                        </>
                      }
                      helpText="Skip certificate verification when connecting to this target. Useful if your service already uses a self-signed certificate."
                    />
                  )}
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          {error && (
            <Callout variant={"error"} data-testid={"target-save-error"}>
              {error}
            </Callout>
          )}
        </div>

        <ModalFooter className={"items-center"}>
          <div className="flex gap-3 w-full justify-end">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              data-testid="submit-target"
              onClick={handleSave}
              disabled={!hasTarget}
            >
              {existing ? (
                "Save Changes"
              ) : (
                <>
                  <PlusCircle size={16} />
                  Add Target
                </>
              )}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
