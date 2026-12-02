// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import FancyToggleSwitch from "@nb/components/FancyToggleSwitch";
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
import { PeerGroupSelector } from "@nb/components/PeerGroupSelector";
import { PeerSelector } from "@nb/components/PeerSelector";
import { SegmentedTabs } from "@nb/components/SegmentedTabs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import { cn } from "@nb/utils/helpers";
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ExternalLinkIcon,
  FolderGit2,
  MonitorSmartphoneIcon,
  PlusCircle,
  Power,
  Settings2,
  Share2Icon,
  VenetianMask,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { Group, GroupIssued } from "@nb/interfaces/Group";
import {
  isDefiniteRefusal,
  useNetworkRights,
} from "@/components/networks/networkRules";
import { useCreateRouter } from "@/lib/mutations";
import { useGroups, usePeers } from "@/lib/queries";

type Props = {
  networkId: string;
  networkName: string;
  open: boolean;
  setOpen: (open: boolean) => void;
};

export default function NetworkRoutingPeerModal({
  networkId,
  networkName,
  open,
  setOpen,
}: Props) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (next || !busy) setOpen(next);
      }}
    >
      {open && (
        <RoutingPeerModalContent
          busy={busy}
          setBusy={setBusy}
          networkId={networkId}
          networkName={networkName}
          onDone={() => setOpen(false)}
        />
      )}
    </Modal>
  );
}

const UNCERTAIN_ADD =
  "Some routing peers may not have been added. Check the routing peers list before you try again.";

type ContentProps = {
  busy: boolean;
  setBusy: (busy: boolean) => void;
  networkId: string;
  networkName: string;
  onDone: () => void;
};

function RoutingPeerModalContent({
  busy,
  setBusy,
  networkId,
  networkName,
  onDone,
}: ContentProps) {
  const { canManage } = useNetworkRights();
  const create = useCreateRouter(networkId);
  const peers = usePeers().data;
  const nbGroups = useGroups(canManage).data;
  const groups = useMemo<Group[]>(
    () =>
      (nbGroups || []).map((g) => ({
        id: g.id,
        name: g.name,
        peers_count: g.peers_count,
        resources_count: g.resources_count,
        issued: g.issued as GroupIssued,
      })),
    [nbGroups],
  );

  const [tab, setTab] = useState("router");
  const [type, setType] = useState<"peer" | "group">("peer");
  const [selectedPeers, setSelectedPeers] = useState<string[]>([]);
  const [routingPeerGroups, setRoutingPeerGroups] = useState<Group[]>([]);
  const [masquerade, setMasquerade] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [metric, setMetric] = useState("9999");
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const submitting = useRef(false);

  const hasSelection =
    type === "peer" ? selectedPeers.length > 0 : routingPeerGroups.length > 0;
  const metricValue = parseInt(metric, 10);
  const metricValid = metricValue >= 1 && metricValue <= 9999;

  const fail = (e: unknown) => {
    if (isDefiniteRefusal(e)) {
      setError("Failed: " + (e as Error).message);
      submitting.current = false;
    } else {
      setError(UNCERTAIN_ADD);
      setLocked(true);
    }
  };

  const addRouters = async () => {
    const settings = { metric: metricValue, masquerade, enabled };
    if (type === "group") {
      await create.mutateAsync({
        peerGroups: routingPeerGroups.map((g) => g.id as string),
        ...settings,
      });
      return;
    }
    const remaining = [...selectedPeers];
    while (remaining.length > 0) {
      await create.mutateAsync({ peer: remaining[0], ...settings });
      remaining.shift();
      setSelectedPeers([...remaining]);
    }
  };

  const submit = async () => {
    if (submitting.current) return;
    if (!hasSelection) {
      setError(
        type === "peer"
          ? "Select at least one peer."
          : "Select at least one peer group.",
      );
      setTab("router");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await addRouters();
      onDone();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  return (
    <ModalContent maxWidthClass={"max-w-xl"}>
      <ModalHeader
        icon={<Share2Icon size={16} />}
        title={"Add Routing Peer"}
        description={`Route traffic to '${networkName}'`}
        color={"netbird"}
      />

      <Tabs defaultValue={tab} onValueChange={(v) => setTab(v)} value={tab}>
        <TabsList justify={"between"} className={"px-8 justify-between w-full"}>
          <TabsTrigger value={"router"}>
            <Share2Icon
              size={16}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            Routing Peers
          </TabsTrigger>

          <TabsTrigger
            value={"settings"}
            className={"ml-auto"}
            disabled={!hasSelection}
          >
            <Settings2
              size={16}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            Advanced Settings
          </TabsTrigger>
        </TabsList>
        <TabsContent value={"router"} className={"pb-6"}>
          <div className={"flex flex-col gap-4 px-8"}>
            {canManage ? (
              <SegmentedTabs
                value={type}
                onChange={(state) => {
                  setType(state as "peer" | "group");
                  setError("");
                }}
              >
                <SegmentedTabs.List>
                  <SegmentedTabs.Trigger
                    value={"peer"}
                    data-testid="routing-peer-tab-peer"
                  >
                    <MonitorSmartphoneIcon size={16} />
                    Routing Peers
                  </SegmentedTabs.Trigger>

                  <SegmentedTabs.Trigger
                    value={"group"}
                    data-testid="routing-peer-tab-group"
                  >
                    <FolderGit2 size={16} />
                    Peer Group
                  </SegmentedTabs.Trigger>
                </SegmentedTabs.List>
                <SegmentedTabs.Content value={"peer"}>
                  <PeerChoice
                    peers={peers}
                    values={selectedPeers}
                    onChange={setSelectedPeers}
                    disabled={locked}
                  />
                </SegmentedTabs.Content>
                <SegmentedTabs.Content value={"group"}>
                  <div>
                    <HelpText>
                      All peers in the selected group(s) act as routing peers
                      for the network.
                    </HelpText>
                    <PeerGroupSelector
                      groups={groups}
                      onChange={setRoutingPeerGroups}
                      values={routingPeerGroups}
                      disabled={locked}
                    />
                  </div>
                </SegmentedTabs.Content>
              </SegmentedTabs>
            ) : (
              <PeerChoice
                peers={peers}
                values={selectedPeers}
                onChange={setSelectedPeers}
                disabled={locked}
              />
            )}
            {error && tab === "router" && <ErrorCallout message={error} />}
          </div>
        </TabsContent>

        <TabsContent value={"settings"} className={"pb-4"}>
          <div className={"px-8 flex flex-col gap-6"}>
            <FancyToggleSwitch
              value={enabled}
              onChange={setEnabled}
              label={
                <>
                  <Power size={15} />
                  Enable Routing Peer
                </>
              }
              helpText={
                "Use this switch to enable or disable the routing peer."
              }
            />

            <FancyToggleSwitch
              value={masquerade}
              onChange={setMasquerade}
              data-testid="toggle-masquerade"
              label={
                <>
                  <VenetianMask size={15} />
                  Masquerade
                </>
              }
              helpText={
                "Allow access to your private networks without configuring routes on your local routers or other devices."
              }
            />

            <div className={cn("flex justify-between gap-4")}>
              <div>
                <Label>Metric</Label>
                <HelpText className={"max-w-[200px]"}>
                  A lower metric indicates higher priority routing peers.
                </HelpText>
              </div>

              <Input
                min={1}
                max={9999}
                maxWidthClass={"max-w-[200px]"}
                value={metric}
                data-testid={"metric"}
                errorTooltip={true}
                error={
                  metricValid ? undefined : "Enter a number from 1 to 9999."
                }
                type={"number"}
                onChange={(e) => setMetric(e.target.value)}
                customPrefix={
                  <ArrowDownWideNarrow
                    size={16}
                    className={"text-nb-gray-300"}
                  />
                }
              />
            </div>
            {error && <ErrorCallout message={error} />}
          </div>
        </TabsContent>
      </Tabs>

      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink
              href={"https://docs.netbird.io/how-to/networks#routing-peers"}
              target={"_blank"}
            >
              Routing Peers
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          {tab == "router" && (
            <>
              <ModalClose asChild={true}>
                <Button variant={"secondary"}>Cancel</Button>
              </ModalClose>
              <Button
                variant={"primary"}
                onClick={() => setTab("settings")}
                disabled={!hasSelection}
                data-testid="routing-peer-continue"
              >
                Continue
              </Button>
            </>
          )}
          {tab == "settings" && (
            <>
              <Button variant={"secondary"} onClick={() => setTab("router")}>
                Back
              </Button>

              <Button
                variant={"primary"}
                disabled={!hasSelection || !metricValid || busy || locked}
                onClick={submit}
                data-testid="submit-routing-peer"
              >
                {busy ? (
                  "Adding..."
                ) : (
                  <>
                    <PlusCircle size={16} />
                    Add Routing Peer
                  </>
                )}
              </Button>
            </>
          )}
        </div>
      </ModalFooter>
    </ModalContent>
  );
}

function PeerChoice({
  peers,
  values,
  onChange,
  disabled,
}: {
  peers: Parameters<typeof PeerSelector>[0]["peers"] | undefined;
  values: string[];
  onChange: (ids: string[]) => void;
  disabled: boolean;
}) {
  return (
    <div>
      <HelpText>
        Assign a single or multiple peers as routing peers for the network.
      </HelpText>
      <PeerSelector
        peers={peers || []}
        values={values}
        onChange={onChange}
        disabled={disabled || !peers}
      />
    </div>
  );
}

function ErrorCallout({ message }: { message: string }) {
  return (
    <Callout
      variant={"error"}
      icon={
        <AlertTriangle size={14} className={"shrink-0 relative top-[3px]"} />
      }
    >
      {message}
    </Callout>
  );
}
