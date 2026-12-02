// Modified by netbird-control on 2026-12-02. See NOTICE.md.
"use client";

import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import FancyToggleSwitch from "@nb/components/FancyToggleSwitch";
import HelpText from "@nb/components/HelpText";
import { HelpTooltip } from "@nb/components/HelpTooltip";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
} from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import { PeerGroupSelector } from "@nb/components/PeerGroupSelector";
import { PortSelector } from "@nb/components/PortSelector";
import { SelectDropdown } from "@nb/components/select/SelectDropdown";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import { Textarea } from "@nb/components/Textarea";
import PolicyDirection from "@nb/components/ui/PolicyDirection";
import { cn } from "@nb/utils/helpers";
import {
  AlertCircleIcon,
  ArrowRightLeft,
  Check,
  ClipboardPaste,
  Copy,
  FolderDown,
  FolderInput,
  Layers3,
  PlusCircle,
  Power,
  Share2,
  Shield,
  Text,
  X,
} from "lucide-react";
import { SetStateAction, useMemo, useState } from "react";
import AccessControlIcon from "@nb/assets/icons/AccessControlIcon";
import type { Group } from "@nb/interfaces/Group";
import { PostureCheckTab } from "@nb/modules/posture-checks/ui/PostureCheckTab";
import { PostureCheckTabTrigger } from "@nb/modules/posture-checks/ui/PostureCheckTabTrigger";
import {
  canContinue,
  canSubmit,
  editorRulesLocked,
  editorSource,
  type EditorMode,
  initialForm,
  isEditorProtocol,
  type PolicyForm,
  policyResources,
  policySaveRequest,
  portsApply,
  readPortTokens,
} from "@/components/policies/policyRules";
import { readPolicyClipboard, writePolicyClipboard } from "@/lib/policyClipboard";
import { useSavePolicy } from "@/lib/mutations";
import { useGroups, usePostureChecks } from "@/lib/queries";
import type { Policy } from "@/lib/types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  policy?: Policy;
  duplicateOf?: Policy;
  initialSources?: string[];
  initialTab?: string;
};

export default function AccessControlModal({
  open,
  onOpenChange,
  policy,
  duplicateOf,
  initialSources,
  initialTab,
}: Readonly<Props>) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} key={open ? 1 : 0}>
      {open && (
        <AccessControlModalContent
          onSuccess={() => onOpenChange(false)}
          policy={policy}
          duplicateOf={duplicateOf}
          initialSources={initialSources}
          initialTab={initialTab}
        />
      )}
    </Modal>
  );
}

type ModalProps = {
  onSuccess: () => void;
  policy?: Policy;
  duplicateOf?: Policy;
  initialSources?: string[];
  initialTab?: string;
};

type ClipState = "idle" | "copied" | "pasted" | "fail";

const ProtocolIcon = ({ size = 15 }: { size?: number }) => (
  <Share2 size={size} className={"text-nb-gray-300"} />
);

const PROTOCOL_OPTIONS = [
  { value: "all", label: "ALL", icon: ProtocolIcon },
  { value: "tcp", label: "TCP", icon: ProtocolIcon },
  { value: "udp", label: "UDP", icon: ProtocolIcon },
  { value: "icmp", label: "ICMP", icon: ProtocolIcon },
];

export function AccessControlModalContent({
  onSuccess,
  policy,
  duplicateOf,
  initialSources,
  initialTab,
}: Readonly<ModalProps>) {
  const mode = useMemo<EditorMode>(
    () =>
      policy
        ? { kind: "edit", policy }
        : duplicateOf
        ? { kind: "duplicate", source: duplicateOf }
        : { kind: "create" },
    [policy, duplicateOf],
  );
  const [form, setForm] = useState<PolicyForm>(() =>
    initialForm(mode, initialSources),
  );
  const update = <K extends keyof PolicyForm>(key: K, value: PolicyForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const groupsQuery = useGroups();
  const postureQuery = usePostureChecks();
  const save = useSavePolicy();
  const [error, setError] = useState("");

  const source = editorSource(mode);
  const locked = editorRulesLocked(mode);
  const resources = policyResources(source);
  const resourceTargeted = resources.length > 0;
  const multiRule = (source?.rules?.length || 0) > 1;
  const isCreate = mode.kind !== "edit";
  const portDisabled = !portsApply(form.protocol);
  const postureChecks = useMemo(
    () => postureQuery.data || [],
    [postureQuery.data],
  );

  const groupOptions = useMemo<Group[]>(
    () =>
      (groupsQuery.data || []).map((group) => ({
        id: group.id,
        name: group.name,
        peers_count: group.peers_count,
        resources_count: group.resources_count,
        issued: group.issued as Group["issued"],
      })),
    [groupsQuery.data],
  );

  const groupsById = useMemo(() => {
    const byId = new Map<string, Group>();
    for (const rule of source?.rules || [])
      for (const ref of [...(rule.sources || []), ...(rule.destinations || [])])
        if (ref?.id) byId.set(ref.id, { ...ref });
    for (const group of groupOptions) if (group.id) byId.set(group.id, group);
    return byId;
  }, [groupOptions, source]);

  const toGroups = (ids: string[]) =>
    ids.map((id) => groupsById.get(id) ?? { id, name: id });

  const groupSetter =
    (key: "sources" | "destinations") => (next: SetStateAction<Group[]>) =>
      setForm((current) => {
        const previous = toGroups(current[key]);
        const value = typeof next === "function" ? next(previous) : next;
        return {
          ...current,
          [key]: value.map((group) => group.id).filter(Boolean) as string[],
        };
      });

  const sourceGroups = toGroups(form.sources);
  const destinationGroups = toGroups(form.destinations);
  const destinationHasResources = destinationGroups.some(
    (group) => (group.resources_count ?? 0) > 0,
  );

  const continueAllowed = canContinue(mode, form);
  const submitAllowed = canSubmit(mode, form);

  const [tab, setTab] = useState(() =>
    initialTab && initialTab !== "" ? initialTab : "policy",
  );

  const [clip, setClip] = useState<ClipState>("idle");
  const flash = (state: Exclude<ClipState, "idle">) => {
    setClip(state);
    window.setTimeout(() => setClip("idle"), 1500);
  };

  const copyPolicy = async () => {
    try {
      await writePolicyClipboard({
        name: form.name.trim(),
        description: form.description.trim(),
        enabled: form.enabled,
        sources: form.sources,
        destinations: form.destinations,
        protocol: form.protocol,
        ports: form.ports,
        bidirectional: form.bidirectional,
        postureChecks: form.postureChecks,
      });
      flash("copied");
    } catch {
      flash("fail");
    }
  };

  const pastePolicy = async () => {
    const pasted = await readPolicyClipboard();
    if (!pasted) {
      flash("fail");
      return;
    }
    const knownGroup = (id: string) => groupOptions.some((g) => g.id === id);
    const knownCheck = (id: string) => postureChecks.some((c) => c.id === id);
    const pastedPorts =
      !locked && Array.isArray(pasted.ports) ? readPortTokens(pasted.ports) : undefined;
    if (pastedPorts && pastedPorts.unreadable.length > 0) {
      setError(
        `The copied policy wasn't pasted. These ports aren't valid: ${pastedPorts.unreadable.join(", ")}.`,
      );
      flash("fail");
      return;
    }
    setError("");
    setForm((current) => {
      const next = { ...current };
      if (typeof pasted.name === "string" && pasted.name) next.name = pasted.name;
      if (typeof pasted.description === "string")
        next.description = pasted.description;
      if (typeof pasted.enabled === "boolean") next.enabled = pasted.enabled;
      if (Array.isArray(pasted.postureChecks))
        next.postureChecks = pasted.postureChecks.map(String).filter(knownCheck);
      if (locked) return next;
      if (typeof pasted.protocol === "string" && isEditorProtocol(pasted.protocol))
        next.protocol = pasted.protocol;
      if (pastedPorts) next.ports = pastedPorts.ports;
      if (typeof pasted.bidirectional === "boolean")
        next.bidirectional = pasted.bidirectional;
      if (Array.isArray(pasted.sources))
        next.sources = pasted.sources.map(String).filter(knownGroup);
      if (Array.isArray(pasted.destinations) && !resourceTargeted)
        next.destinations = pasted.destinations.map(String).filter(knownGroup);
      return next;
    });
    flash("pasted");
  };

  const submit = async () => {
    if (save.isPending) return;
    if (!submitAllowed) {
      setError("A name, at least one source and one destination are required.");
      return;
    }
    setError("");
    try {
      await save.mutateAsync(policySaveRequest(mode, form));
      onSuccess();
    } catch (e) {
      setError("Failed: " + (e as Error).message);
    }
  };

  const protocolOptions = isEditorProtocol(form.protocol)
    ? PROTOCOL_OPTIONS
    : [
        ...PROTOCOL_OPTIONS,
        {
          value: form.protocol,
          label: form.protocol.toUpperCase(),
          icon: ProtocolIcon,
          disabled: true,
        },
      ];

  return (
    <ModalContent maxWidthClass={"max-w-3xl"}>
      <ModalHeader
        icon={<AccessControlIcon className={"fill-current"} />}
        title={
          <span
            data-testid={
              isCreate ? "create-policy-title" : "update-policy-title"
            }
          >
            {isCreate
              ? "Create New Access Control Policy"
              : "Update Access Control Policy"}
          </span>
        }
        description={
          "Use this policy to restrict access to groups of resources."
        }
        color={"netbird"}
      />

      <Tabs defaultValue={tab} onValueChange={(v) => setTab(v)} value={tab}>
        <TabsList justify={"start"} className={"px-8"}>
          <TabsTrigger value={"policy"}>
            <ArrowRightLeft size={16} />
            Policy
          </TabsTrigger>
          <PostureCheckTabTrigger disabled={!continueAllowed} />
          <TabsTrigger value={"general"} disabled={!continueAllowed}>
            <Text
              size={16}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            Name & Description
          </TabsTrigger>
        </TabsList>

        <TabsContent value={"policy"} className={"pb-8"}>
          <div className={"px-8 flex-col flex gap-6"}>
            {locked && (
              <Callout variant={"info"} data-testid={"policy-rules-locked"}>
                This policy has rules this editor can&apos;t reproduce exactly
                (several rules, a disabled or Drop rule, an SSH rule, or
                source-resource settings).{" "}
                {mode.kind === "duplicate"
                  ? "The duplicate keeps all of them as they are"
                  : "Saving here keeps them as they are"}{" "}
                - you can change the name, description, status and posture
                checks here, and edit the rules in the NetBird dashboard.
              </Callout>
            )}

            {groupsQuery.isError && (
              <Callout variant={"error"}>
                {`The groups couldn't be loaded (${groupsQuery.error.message}). Close the editor and try again.`}
              </Callout>
            )}

            <fieldset
              disabled={locked}
              aria-disabled={locked || undefined}
              className={cn(
                "flex flex-col gap-6 min-w-0",
                locked && "opacity-60 select-none",
              )}
            >
              <div
                className={
                  "flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-10"
                }
                data-testid={"protocol-wrapper"}
              >
                <div className={"w-full"}>
                  <Label>Protocol</Label>
                  <HelpText className={"max-w-sm"}>
                    Allow only specified network protocols. To change traffic
                    direction and ports, select{" "}
                    <b className={"text-nb-gray-100 dark:text-white"}>TCP</b>{" "}
                    or{" "}
                    <b className={"text-nb-gray-100 dark:text-white"}>UDP</b>{" "}
                    protocol.
                  </HelpText>
                </div>
                <div
                  className={"w-full sm:w-[280px] shrink-0"}
                  data-testid={"protocol-select-button"}
                >
                  <SelectDropdown
                    value={form.protocol}
                    onChange={(value) => update("protocol", value)}
                    options={protocolOptions}
                    showSearch={false}
                    disabled={locked}
                    popoverWidth={"auto"}
                  />
                </div>
              </div>

              <div
                className={
                  "flex flex-col md:flex-row gap-4 md:gap-6 md:items-center"
                }
              >
                <div className={"w-full self-start min-w-0"}>
                  <Label className={"mb-2"}>
                    <FolderDown size={15} />
                    Source
                    <HelpTooltip
                      content={
                        <>
                          Typically a group of user devices (e.g., Developers,
                          Marketing) that will access the destination.
                        </>
                      }
                    />
                  </Label>
                  <PeerGroupSelector
                    data-testid={"source-group-selector"}
                    popoverWidth={"auto"}
                    placeholder={"Select source(s)..."}
                    showResourceCounter={false}
                    groups={groupOptions}
                    values={sourceGroups}
                    onChange={groupSetter("sources")}
                    disabled={locked}
                  />
                </div>
                <PolicyDirection
                  className={"self-center md:mt-[23px] mt-0"}
                  value={form.bidirectional ? "bi" : "in"}
                  onChange={(direction) =>
                    update("bidirectional", direction === "bi")
                  }
                  disabled={locked}
                />

                <div className={"w-full self-start min-w-0"}>
                  <Label className={"mb-2"}>
                    <FolderInput size={15} />
                    Destination
                    <HelpTooltip
                      content={
                        <>
                          Typically a group of peers or resources (e.g.,
                          Servers, Databases, Internal Services) that will be
                          accessed by the source.
                        </>
                      }
                    />
                  </Label>
                  {resourceTargeted ? (
                    <>
                      <div
                        className={
                          "min-h-[48px] w-full flex items-center flex-wrap gap-2 rounded-md border border-neutral-200 dark:border-nb-gray-700 bg-white dark:bg-nb-gray-900/40 py-2 px-3"
                        }
                        data-testid={"destination-resources"}
                      >
                        {resources.map((resource) => (
                          <Badge
                            key={resource.id}
                            variant={"gray"}
                            className={"gap-1.5 max-w-full"}
                          >
                            <Layers3 size={12} className={"shrink-0"} />
                            <span className={"truncate"}>
                              {resource.name || resource.id}
                            </span>
                          </Badge>
                        ))}
                      </div>
                      <HelpText className={"mt-2 mb-0"}>
                        {multiRule
                          ? "Targets these specific resources (managed automatically) - only the name and status are saved here."
                          : "This policy targets a specific resource, not groups."}
                      </HelpText>
                    </>
                  ) : (
                    <PeerGroupSelector
                      data-testid={"destination-group-selector"}
                      popoverWidth={"auto"}
                      placeholder={"Select destination(s)..."}
                      showResourceCounter={true}
                      groups={groupOptions}
                      values={destinationGroups}
                      onChange={groupSetter("destinations")}
                      disabled={locked}
                    />
                  )}
                </div>
              </div>

              {destinationHasResources &&
                !resourceTargeted &&
                form.bidirectional && (
                  <Callout
                    variant={"warning"}
                    icon={
                      <AlertCircleIcon
                        size={14}
                        className={"shrink-0 relative top-[3px] text-netbird"}
                      />
                    }
                  >
                    Some destination groups contain resources. Resources only
                    support incoming traffic and cannot initiate connections.
                  </Callout>
                )}

              <div
                className={cn(
                  "mb-2 mt-2",
                  portDisabled && "opacity-30 pointer-events-none",
                )}
              >
                <div>
                  <Label className={"flex items-center gap-2"}>
                    <Shield size={14} />
                    Ports
                  </Label>
                  <HelpText>
                    Allow network traffic and access only to specified ports.
                    Select ports or port ranges between 1 and 65535.
                  </HelpText>
                </div>
                <PortSelector
                  showAll={true}
                  value={form.ports}
                  onChange={(ports) => update("ports", ports)}
                  disabled={portDisabled || locked}
                />
              </div>
            </fieldset>

            <FancyToggleSwitch
              value={form.enabled}
              onChange={(enabled) => update("enabled", enabled)}
              label={
                <>
                  <Power size={15} />
                  Enable Policy
                </>
              }
              helpText={"Use this switch to enable or disable the policy."}
            />
          </div>
        </TabsContent>
        <PostureCheckTab
          checks={postureChecks}
          isLoading={postureQuery.isPending}
          loadError={
            postureQuery.isError ? postureQuery.error.message : undefined
          }
          onRefresh={() => void postureQuery.refetch()}
          attachedIds={form.postureChecks}
          setAttachedIds={(ids) => update("postureChecks", ids)}
        />
        <TabsContent value={"general"} className={"px-8 pb-6"}>
          <div className={"flex flex-col gap-6"}>
            <div>
              <Label>Name of the Rule</Label>
              <HelpText>
                Set an easily identifiable name for your policy.
              </HelpText>
              <Input
                autoFocus={true}
                tabIndex={0}
                value={form.name}
                data-testid={"policy-name"}
                onChange={(e) => update("name", e.target.value)}
                placeholder={"e.g., Devs to Servers"}
              />
            </div>
            <div>
              <Label>Description (optional)</Label>
              <HelpText>
                Write a short description to add more context to this policy.
              </HelpText>
              <Textarea
                value={form.description}
                data-testid={"policy-description"}
                onChange={(e) => update("description", e.target.value)}
                placeholder={
                  "e.g., Devs are allowed to access servers and servers are allowed to access Devs."
                }
                rows={3}
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {error && (
        <div className={"px-8 pb-6"}>
          <Callout variant={"error"} data-testid={"policy-save-error"}>
            {error}
          </Callout>
        </div>
      )}

      <ModalFooter className={"items-center gap-3"}>
        <div className={"w-full flex items-center gap-2"}>
          <Button
            variant={"secondary"}
            size={"xs"}
            onClick={() => void copyPolicy()}
            disabled={locked}
            title={
              locked
                ? "This policy's rules can't be copied from here - duplicate it from the Policies list instead"
                : "Copy this policy's full configuration"
            }
          >
            {clip === "copied" ? (
              <Check size={14} className={"text-green-500"} />
            ) : (
              <Copy size={14} />
            )}
            Copy
          </Button>
          <Button
            variant={"secondary"}
            size={"xs"}
            onClick={() => void pastePolicy()}
            title={"Paste a copied policy configuration"}
          >
            {clip === "pasted" ? (
              <Check size={14} className={"text-green-500"} />
            ) : clip === "fail" ? (
              <X size={14} className={"text-red-500"} />
            ) : (
              <ClipboardPaste size={14} />
            )}
            Paste
          </Button>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          {isCreate ? (
            <>
              {tab == "policy" && (
                <>
                  <ModalClose asChild={true}>
                    <Button variant={"secondary"}>Cancel</Button>
                  </ModalClose>
                  <Button
                    variant={"primary"}
                    onClick={() => setTab("posture_checks")}
                    disabled={!continueAllowed}
                    data-testid="policy-continue"
                  >
                    Continue
                  </Button>
                </>
              )}

              {tab == "posture_checks" && (
                <>
                  <Button
                    variant={"secondary"}
                    onClick={() => setTab("policy")}
                  >
                    Back
                  </Button>
                  <Button
                    variant={"primary"}
                    onClick={() => setTab("general")}
                    disabled={!continueAllowed}
                    data-testid="policy-continue"
                  >
                    Continue
                  </Button>
                </>
              )}

              {tab == "general" && (
                <>
                  <Button
                    variant={"secondary"}
                    onClick={() => setTab("posture_checks")}
                  >
                    Back
                  </Button>

                  <Button
                    variant={"primary"}
                    disabled={!submitAllowed || save.isPending}
                    onClick={() => void submit()}
                    data-testid={"submit-policy"}
                  >
                    <PlusCircle size={16} />
                    {save.isPending ? "Adding..." : "Add Policy"}
                  </Button>
                </>
              )}
            </>
          ) : (
            <>
              <ModalClose asChild={true}>
                <Button variant={"secondary"}>Cancel</Button>
              </ModalClose>
              <Button
                variant={"primary"}
                disabled={!submitAllowed || save.isPending}
                onClick={() => void submit()}
                data-testid={"submit-policy"}
              >
                {save.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </>
          )}
        </div>
      </ModalFooter>
    </ModalContent>
  );
}
