// Modified by netbird-control on 2026-12-04. See NOTICE.md.
"use client";

import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
} from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import Paragraph from "@nb/components/Paragraph";
import { HelpTooltip } from "@nb/components/HelpTooltip";
import { PeerGroupSelector } from "@nb/components/PeerGroupSelector";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import {
  AlertTriangle,
  ExternalLinkIcon,
  Loader2,
  PlusCircle,
  ScanSearch,
  ShieldCheck,
  WorkflowIcon,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@nb/components/Accordion";
import { type SetStateAction, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Group } from "@nb/interfaces/Group";
import NetworkResourceAccessControl from "@nb/modules/networks/resources/NetworkResourceAccessControl";
import {
  addressFormatError,
  ResourceSingleAddressInput,
} from "@nb/modules/networks/resources/ResourceSingleAddressInput";
import { useNetworkRights } from "@/components/networks/networkRules";
import type { ResourceEditorTab } from "@/components/networks/resourceActions";
import {
  createOutcome,
  type CreateOutcome,
  OUTCOME_TEXT,
  policiesFromResource,
} from "@/components/networks/stagedPolicies";
import { useViewer } from "@/contexts/ViewerContext";
import { ACCESS_PATHS } from "@/lib/accessManagement";
import { addressBlockedForNetwork, addressesOverlap } from "@/lib/blocklist";
import { useSaveResource } from "@/lib/mutations";
import {
  useAccessProfiles,
  useAppConfig,
  useBlocklist,
  usePolicyOptions,
} from "@/lib/queries";
import type {
  AccessProfile,
  NetworkDetail,
  PolicyInput,
  PolicyOptions,
  Resource,
} from "@/lib/types";

export type ResourceEditorProps = {
  networkId: string;
  resource: Resource | null;
  duplicate?: boolean;
  initialTab?: ResourceEditorTab;
  otherResources: { name: string; address: string }[];
  allowDuplicates?: boolean;
  initialAddress?: string;
  policiesLoaded: boolean;
  onReload: () => Promise<NetworkDetail | undefined>;
  onCreated?: (resourceId: string) => void;
  onUncertain?: () => void;
};

type Props = ResourceEditorProps & {
  open: boolean;
  onClose: () => void;
};

const EMPTY_OPTIONS: PolicyOptions = {
  groups: [],
  policySources: { canChoose: true, groups: [], defaultIds: [] },
};

export default function NetworkResourceModal({
  open,
  onClose,
  ...props
}: Readonly<Props>) {
  const save = useSaveResource(props.networkId);
  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next && !save.isPending) onClose();
      }}
    >
      {open && (
        <ResourceModalContent {...props} save={save} onClose={onClose} />
      )}
    </Modal>
  );
}

type ContentProps = ResourceEditorProps & {
  save: ReturnType<typeof useSaveResource>;
  onClose: () => void;
};

const titleOf = (resource: Resource | null, duplicate: boolean) =>
  duplicate ? "Duplicate Resource" : resource ? "Edit Resource" : "Add Resource";

function ResourceModalContent(props: ContentProps) {
  const options = usePolicyOptions(props.networkId);
  const profiles = useAccessProfiles();

  if (options.isLoading || profiles.isLoading) {
    return (
      <ModalContent maxWidthClass={"max-w-[680px]"}>
        <ModalHeader
          icon={<WorkflowIcon size={20} />}
          title={titleOf(props.resource, !!props.duplicate)}
          description={"Add a resource to this network and control which peers can access it."}
          color={"yellow"}
        />
        <div className={"flex justify-center py-10"}>
          <Loader2 size={22} className={"animate-spin text-nb-gray-400"} />
        </div>
      </ModalContent>
    );
  }

  return (
    <ResourceForm
      {...props}
      options={options.data || EMPTY_OPTIONS}
      profiles={profiles.data || []}
    />
  );
}

function ResourceForm({
  networkId,
  resource,
  duplicate = false,
  initialTab = "resource",
  otherResources,
  allowDuplicates = false,
  initialAddress,
  policiesLoaded,
  onReload,
  onCreated,
  onUncertain,
  save,
  onClose,
  options,
  profiles,
}: ContentProps & { options: PolicyOptions; profiles: AccessProfile[] }) {
  const isEdit = !!resource && !duplicate;
  const { tenantAdmin, canManage } = useNetworkRights();
  const { canCheckAccess } = useViewer();
  const navigate = useNavigate();
  const appConfig = useAppConfig().data;
  const showGroups = appConfig?.showResourceGroups ?? true;
  const template = appConfig?.policyNameTemplate || "{resource} Policy";

  const sharedProfiles = useMemo(
    () => profiles.filter((p) => p.shared && p.groupId),
    [profiles],
  );
  const directProfiles = useMemo(
    () => profiles.filter((p) => !p.shared),
    [profiles],
  );
  const profileGroupIds = useMemo(
    () => new Set(sharedProfiles.map((p) => p.groupId)),
    [sharedProfiles],
  );

  const [tab, setTab] = useState(
    initialTab === "access" ? "access-control" : "resource",
  );
  const [name, setName] = useState(
    resource
      ? duplicate
        ? `${resource.name || ""} (copy)`
        : resource.name || ""
      : initialAddress || "",
  );
  const [address, setAddress] = useState(
    resource?.address || initialAddress || "",
  );
  const [description, setDescription] = useState(resource?.description || "");
  const [profileGroups, setProfileGroups] = useState<string[]>(() => {
    if (resource) {
      const onResource = new Set((resource.groups || []).map((g) => g.id));
      return sharedProfiles.filter((p) => onResource.has(p.groupId)).map((p) => p.groupId);
    }
    const defaults = new Set(options.defaultProfileIds || []);
    return sharedProfiles.filter((p) => defaults.has(p.id)).map((p) => p.groupId);
  });
  const [groups, setGroups] = useState<string[]>(() =>
    (resource?.groups || []).map((g) => g.id).filter((id) => !profileGroupIds.has(id)),
  );
  const [pinned, setPinned] = useState({ resource, loaded: policiesLoaded });
  const [policies, setPolicies] = useState<PolicyInput[]>(() =>
    policiesFromResource(resource, duplicate),
  );
  const [reloading, setReloading] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<CreateOutcome | null>(null);

  const baseline = useMemo(
    () => JSON.stringify(policiesFromResource(pinned.resource)),
    [pinned.resource],
  );
  const inherited = useMemo(
    () => (pinned.resource?.policies || []).filter((p) => p.inherited),
    [pinned.resource],
  );
  const locked = useMemo(
    () => (pinned.resource?.policies || []).filter((p) => !p.inherited && p.notReproducible),
    [pinned.resource],
  );
  const profileOfPolicy = useMemo(
    () =>
      new Map(
        (pinned.resource?.policies || [])
          .filter((p) => !p.inherited && p.profileName)
          .map((p) => [p.id, p.profileName as string]),
      ),
    [pinned.resource],
  );
  const profileNote = (policy: PolicyInput) => {
    const owner = policy.id ? profileOfPolicy.get(policy.id) : undefined;
    return owner
      ? `This policy is also the policy of Access Profile ${owner}. Changes here apply to the profile.`
      : "";
  };

  const groupNames = useMemo(() => {
    const byId = new Map<string, string>();
    for (const p of pinned.resource?.policies || [])
      for (const s of p.sources || []) byId.set(s.id, s.name);
    for (const g of options.groups) byId.set(g.id, g.name);
    for (const g of options.policySources.groups) byId.set(g.id, g.name);
    return byId;
  }, [pinned.resource, options.groups, options.policySources.groups]);
  const groupName = useMemo(
    () => (id: string) => groupNames.get(id) || id,
    [groupNames],
  );

  const resourceGroupOptions = useMemo<Group[]>(
    () =>
      options.groups
        .filter((g) => !profileGroupIds.has(g.id))
        .map((g) => ({ id: g.id, name: g.name })),
    [options.groups, profileGroupIds],
  );
  const profileOptions = useMemo<Group[]>(
    () => sharedProfiles.map((p) => ({ id: p.groupId, name: p.name })),
    [sharedProfiles],
  );
  const selectedOf = (ids: string[], available: Group[]): Group[] =>
    ids.map((id) => available.find((g) => g.id === id) || { id, name: groupName(id) });
  const idSetter =
    (set: (update: (current: string[]) => string[]) => void, available: Group[]) =>
    (next: SetStateAction<Group[]>) =>
      set((current) => {
        const value = typeof next === "function" ? next(selectedOf(current, available)) : next;
        return value.map((g) => g.id).filter(Boolean) as string[];
      });

  const takenNames = useMemo(
    () => new Set(otherResources.map((r) => r.name.trim().toLowerCase())),
    [otherResources],
  );
  const nameExists = !!name.trim() && takenNames.has(name.trim().toLowerCase());
  const keepsAddress = isEdit && address.trim() === (resource?.address || "").trim();
  const addressConflict = useMemo(() => {
    const candidate = address.trim();
    if (!candidate || keepsAddress) return null;
    return otherResources.find((r) => r.address && addressesOverlap(candidate, r.address)) || null;
  }, [address, keepsAddress, otherResources]);
  const addressExists = !!addressConflict && !allowDuplicates;
  const blocklist = useBlocklist().data;
  const blockedBy = address.trim()
    ? addressBlockedForNetwork(address.trim(), networkId, blocklist || [])
    : null;
  const blockedHard = !!blockedBy && !tenantAdmin;
  const wildcardRefused =
    !canManage &&
    address.trim().startsWith("*.") &&
    !(isEdit && address.trim().toLowerCase() === (resource?.address || "").trim().toLowerCase());
  const checkFormat = !resource || address.trim() !== (resource.address || "").trim();
  const formatError = checkFormat ? addressFormatError(address) : "";

  const canCreate =
    !!name.trim() &&
    !!address.trim() &&
    !formatError &&
    !nameExists &&
    !addressExists &&
    !blockedHard &&
    !wildcardRefused;

  const addressError = addressExists && addressConflict
    ? `${
        addressConflict.address.trim().toLowerCase() === address.trim().toLowerCase()
          ? "A resource with this address already exists in this network"
          : "This address overlaps an existing resource in this network"
      }: “${addressConflict.name || addressConflict.address}” (${addressConflict.address}).`
    : blockedHard
      ? `This address is blocked (matches “${blockedBy}” on the blocklist) and can’t be used.`
      : wildcardRefused
        ? "Only an admin or a user who manages all networks can add a wildcard address."
        : undefined;
  const addressWarnings = [
    addressConflict && allowDuplicates
      ? `Overlaps “${addressConflict.name || addressConflict.address}” (${addressConflict.address}) - allowed, this network permits duplicate addresses.`
      : "",
    blockedBy && !blockedHard
      ? `This address matches “${blockedBy}” on the blocklist. As an admin you can still save it - the override is recorded in the audit log.`
      : "",
  ].filter(Boolean);

  const reload = async () => {
    setReloading(true);
    try {
      const detail = await onReload();
      if (!detail?.policiesListed) return;
      const fresh = resource
        ? detail.resources.find((r) => r.id === resource.id) || null
        : null;
      if (resource && !fresh) return;
      setPinned({ resource: fresh, loaded: true });
      setPolicies(policiesFromResource(fresh, duplicate));
    } finally {
      setReloading(false);
    }
  };

  const submit = async () => {
    if (save.isPending || outcome) return;
    if (!name.trim() || !address.trim()) {
      setError("Name and address are required.");
      return;
    }
    if (!canCreate) {
      setTab("resource");
      return;
    }
    setError("");
    const unchanged = isEdit && JSON.stringify(policies) === baseline;
    const payload = {
      name: name.trim(),
      address: address.trim(),
      description: description.trim(),
      groups: [...new Set([...groups, ...profileGroups])],
      policies:
        !pinned.loaded || unchanged
          ? undefined
          : policies.map((p) => ({
              ...(isEdit && p.id ? { id: p.id } : {}),
              sources: p.sources.slice(),
              protocol: p.protocol,
              ports: p.protocol === "tcp" || p.protocol === "udp" ? p.ports.slice() : [],
              name: p.name,
              description: p.description,
              enabled: p.enabled,
              bidirectional: p.bidirectional,
              postureChecks: p.postureChecks,
            })),
    };
    try {
      const out = (await save.mutateAsync({
        rid: isEdit ? resource?.id : undefined,
        payload,
      })) as { resource?: { id?: string } } | null;
      if (!isEdit && onCreated) {
        const id = out?.resource?.id;
        if (!id) {
          setOutcome("unconfirmed");
          onUncertain?.();
          return;
        }
        onCreated(id);
      }
      onClose();
    } catch (e) {
      const partly = isEdit ? null : createOutcome(e);
      if (partly) {
        setOutcome(partly);
        onUncertain?.();
        return;
      }
      setError("Failed: " + (e as Error).message);
    }
  };

  const busy = save.isPending;
  const optionalOpen =
    !!description || profileGroups.length > 0 || groups.length > 0;

  return (
    <ModalContent
      maxWidthClass={tab === "access-control" ? "max-w-[860px]" : "max-w-[680px]"}
    >
      <ModalHeader
        icon={<WorkflowIcon size={20} />}
        title={titleOf(resource, duplicate)}
        description={
          duplicate
            ? `A copy of "${resource?.name || ""}" - adjust the name and address, then create.`
            : isEdit
            ? resource?.name || resource?.id || ""
            : "Add a resource to this network and control which peers can access it."
        }
        color={"yellow"}
      />

      {outcome && (
        <div className={"px-8 pb-4"}>
          <Callout
            variant={"warning"}
            icon={<AlertTriangle size={14} className={"shrink-0 relative top-[3px]"} />}
          >
            <div role={"alert"}>
              <p>{OUTCOME_TEXT[outcome]}</p>
              <Link
                to={`/networks/${encodeURIComponent(networkId)}`}
                onClick={onClose}
                className={"mt-1 inline-block font-medium underline underline-offset-2"}
              >
                Open Network
              </Link>
            </div>
          </Callout>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList justify={"start"} className={"px-8"}>
          <TabsTrigger value={"resource"}>
            <WorkflowIcon size={16} />
            Resource
          </TabsTrigger>
          <TabsTrigger value={"access-control"} disabled={!isEdit && !canCreate}>
            <ShieldCheck size={16} />
            Access Control
          </TabsTrigger>
        </TabsList>

        <TabsContent value={"resource"} className={"pb-4"}>
          <div className={"px-8 flex-col flex gap-6"}>
            <div>
              <Label>Name</Label>
              <HelpText>Set an easily identifiable name for your resource</HelpText>
              <Input
                autoFocus={true}
                tabIndex={0}
                data-testid="resource-name-input"
                placeholder={"e.g., Production Web Server"}
                value={name}
                error={nameExists ? "A resource with this name already exists. Please use another name." : undefined}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <ResourceSingleAddressInput
                value={address}
                onChange={setAddress}
                checkFormat={checkFormat}
                error={addressError}
                placeholder={"e.g., 10.0.0.5, 10.0.0.0/24 or db.example.com"}
                description={
                  <>
                    Enter a single{" "}
                    <HelpTooltip content={"A single host address, e.g., 10.0.0.1 or 192.168.1.5. Use this to give access to a specific machine or service."}>
                      IP Address
                    </HelpTooltip>
                    ,{" "}
                    <HelpTooltip content={"To give access to an entire subnet, use a CIDR block. For example, 10.0.0.0/24 or 192.168.1.0/24."}>
                      CIDR Block
                    </HelpTooltip>{" "}
                    or{" "}
                    <HelpTooltip content={"A DNS domain name, e.g., service.internal, example.com or *.example.com to match all subdomains."}>
                      Domain Name
                    </HelpTooltip>
                  </>
                }
              />
              {addressWarnings.map((text) => (
                <p key={text} className={"mt-2 text-xs text-netbird-700 dark:text-netbird-150"}>
                  {text}
                </p>
              ))}
            </div>

            <Accordion
              type={"multiple"}
              defaultValue={optionalOpen ? ["optional-settings"] : []}
              className={"flex flex-col gap-2 -mt-2"}
            >
              <AccordionItem value={"optional-settings"}>
                <AccordionTrigger
                  className={"text-[0.8rem] tracking-wider text-nb-gray-200 py-4 my-0 leading-none gap-2 flex items-center"}
                  data-testid="resource-optional-settings"
                >
                  <span className={"relative top-[1px]"}>Optional Settings</span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className={"flex flex-col gap-6 pb-4 pt-2"}>
                    <div>
                      <Label>Description</Label>
                      <HelpText>Write a short description to add more context to this resource.</HelpText>
                      <Input
                        placeholder={"e.g., Internal Graylog dashboard"}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        data-testid="resource-description-input"
                      />
                    </div>
                    <div>
                      <Label>Access Profile</Label>
                      <HelpText className={"mt-1"}>
                        Assign a shared access profile - the resource inherits its policy automatically, no per-resource policy needed. Manage profiles in Operations → Access Profiles.
                      </HelpText>
                      {profileOptions.length > 0 ? (
                        <PeerGroupSelector
                          side={"top"}
                          groups={profileOptions}
                          values={selectedOf(profileGroups, profileOptions)}
                          onChange={idSetter(setProfileGroups, profileOptions)}
                          showPeerCounter={false}
                          showResourceCounter={false}
                          placeholder={"Select access profile(s)..."}
                          placeholderForSearch={"Search access profiles..."}
                          data-testid={"resource-profile-selector"}
                        />
                      ) : (
                        <div className={"min-h-[42px] flex items-center rounded-md border border-dashed border-nb-gray-700 px-3 py-2 text-sm text-nb-gray-400"}>
                          No Shared profiles yet - create one in Operations → Access Profiles to assign it here.
                        </div>
                      )}
                    </div>
                    {showGroups && (
                      <div>
                        <Label>Resource Groups</Label>
                        <HelpText className={"mt-1"}>
                          Add this resource to a group (e.g., Databases, Web Servers) and reference the group in access policies to simplify management.
                        </HelpText>
                        <PeerGroupSelector
                          side={"top"}
                          groups={resourceGroupOptions}
                          values={selectedOf(groups, resourceGroupOptions)}
                          onChange={idSetter(setGroups, resourceGroupOptions)}
                          showPeerCounter={false}
                          placeholder={"Add or select resource group(s)..."}
                          data-testid={"resource-group-selector"}
                        />
                      </div>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </TabsContent>

        <TabsContent value={"access-control"} className={"pb-8"}>
          <NetworkResourceAccessControl
            policies={policies}
            onPoliciesChange={setPolicies}
            loaded={pinned.loaded}
            reloading={reloading}
            onReload={() => void reload()}
            inherited={inherited}
            locked={locked}
            duplicate={duplicate}
            profileNote={profileNote}
            groupName={groupName}
            sources={options.policySources}
            naming={{ template, resourceName: name.trim() }}
            presets={directProfiles}
          />
        </TabsContent>
      </Tabs>

      {error && (
        <div className={"px-8 pb-6"}>
          <Callout variant={"error"} data-testid={"resource-save-error"}>
            {error}
          </Callout>
        </div>
      )}

      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          {isEdit && canCheckAccess && resource?.id ? (
            <Button
              variant={"secondary"}
              size={"xs"}
              title={"See who can reach this resource now (saved settings)"}
              onClick={() =>
                navigate(`${ACCESS_PATHS.check}?mode=who&target=${encodeURIComponent(`resource:${resource.id}`)}`)
              }
            >
              <ScanSearch size={14} />
              Who Has Access
            </Button>
          ) : (
            <Paragraph className={"text-sm mt-auto"}>
              Learn more about
              <InlineLink href={"https://docs.netbird.io/how-to/networks#resources"} target={"_blank"}>
                Resources
                <ExternalLinkIcon size={12} />
              </InlineLink>
            </Paragraph>
          )}
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          {!isEdit && tab === "resource" ? (
            <>
              <ModalClose asChild={true}>
                <Button variant={"secondary"} disabled={busy}>Cancel</Button>
              </ModalClose>
              <Button
                variant={"primary"}
                data-testid="resource-continue"
                onClick={() => setTab("access-control")}
                disabled={!canCreate}
              >
                Continue
              </Button>
            </>
          ) : !isEdit ? (
            <>
              <Button variant={"secondary"} onClick={() => setTab("resource")} disabled={busy}>
                Back
              </Button>
              <Button
                variant={"primary"}
                data-testid={"submit-resource"}
                onClick={() => void submit()}
                disabled={!canCreate || busy || !!outcome}
              >
                <PlusCircle size={16} />
                {busy ? "Adding..." : "Add Resource"}
              </Button>
            </>
          ) : (
            <>
              <ModalClose asChild={true}>
                <Button variant={"secondary"} disabled={busy}>Cancel</Button>
              </ModalClose>
              <Button
                variant={"primary"}
                data-testid={"submit-resource"}
                onClick={() => void submit()}
                disabled={!canCreate || busy}
              >
                {busy ? "Saving..." : "Save Changes"}
              </Button>
            </>
          )}
        </div>
      </ModalFooter>
    </ModalContent>
  );
}
