// Modified by netbird-control on 2026-12-01. See NOTICE.md.
"use client";

import Badge from "@nb/components/Badge";
import Breadcrumbs from "@nb/components/Breadcrumbs";
import Button, { buttonVariants } from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import Card from "@nb/components/Card";
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import HelpText from "@nb/components/HelpText";
import { Label } from "@nb/components/Label";
import Paragraph from "@nb/components/Paragraph";
import SkeletonPeerDetail from "@nb/components/skeletons/SkeletonPeerDetail";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import GroupBadge from "@nb/components/ui/GroupBadge";
import LoginExpiredBadge from "@nb/components/ui/LoginExpiredBadge";
import { PageNotFound } from "@nb/components/ui/PageNotFound";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import { cn } from "@nb/utils/helpers";
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  Barcode,
  CalendarDays,
  Code2Icon,
  Cpu,
  FlagIcon,
  Globe,
  History,
  ListIcon,
  LogInIcon,
  MapPin,
  MonitorSmartphoneIcon,
  NetworkIcon,
  PowerOffIcon,
  StethoscopeIcon,
  TerminalIcon,
  TimerResetIcon,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import RoundedFlag from "@nb/assets/countries/RoundedFlag";
import CircleIcon from "@nb/assets/icons/CircleIcon";
import NetBirdIcon from "@nb/assets/icons/NetBirdIcon";
import PeerIcon from "@nb/assets/icons/PeerIcon";
import { PeerExpirationSettings } from "@nb/modules/peer/PeerExpirationSettings";
import { countryName } from "@nb/modules/peers/PeerAddressTooltipContent";
import { RawModal } from "@/components/logs/RawModal";
import { complianceInfo } from "@/components/peers/Compliance";
import { PeerNotesTags } from "@/components/peers/PeerNotesTags";
import { PeerTrafficEvents } from "@/components/peers/PeerTrafficEvents";
import { assignedGroups } from "@/components/peers/peerFilters";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useViewer } from "@/contexts/ViewerContext";
import { formatMaybeDate } from "@/lib/logfmt";
import { useRevokeBypass } from "@/lib/mutations";
import { usePeerDetail } from "@/lib/queries";
import type { PeerDetail } from "@/lib/types";
import { useUrlTab } from "@/lib/useUrlTab";

const PEER_TABS = ["overview", "traffic"] as const;
type PeerTab = (typeof PEER_TABS)[number];

const peerTitle = (peer: PeerDetail) =>
  peer.name || peer.hostname || peer.ip || peer.id;

export default function PeerPage() {
  const { id = "" } = useParams();
  const { data: peer, isLoading, isError } = usePeerDetail(id);

  if (isLoading) return <SkeletonPeerDetail />;
  if (isError || !peer)
    return (
      <PageNotFound
        title={"Peer Not Found"}
        description={
          "This peer may no longer exist, or you don't have access to it."
        }
      />
    );

  return <PeerOverview key={peer.id} peer={peer} />;
}

function PeerOverview({ peer }: Readonly<{ peer: PeerDetail }>) {
  const [tab, setTab] = useUrlTab<PeerTab>(PEER_TABS, "overview");
  const [showRaw, setShowRaw] = useState(false);
  const trafficQuery = peer.ip || peer.dns_label || peer.name || "";

  return (
    <>
      <div className={"p-default py-6 pb-0"}>
        <Breadcrumbs>
          <Breadcrumbs.Item
            href={peer.kind === "server" ? "/peers?kind=server" : "/peers"}
            label={"Peers"}
            icon={<PeerIcon size={13} />}
          />
          <Breadcrumbs.Item label={peer.ip || peerTitle(peer)} active />
        </Breadcrumbs>
        <PeerHeader peer={peer} onShowRaw={() => setShowRaw(true)} />
        <PeerComplianceCallout peer={peer} />
      </div>
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as PeerTab)}
        className={"pt-4 pb-0 mb-0"}
      >
        <TabsList justify={"start"} className={"p-default"}>
          <TabsTrigger value={"overview"}>
            <ListIcon size={16} />
            Overview
          </TabsTrigger>
          <TabsTrigger value={"traffic"}>
            <ArrowLeftRightIcon size={16} />
            Traffic Events
          </TabsTrigger>
        </TabsList>
        <TabsContent value={"overview"} className={"pb-8"}>
          <PeerOverviewTabContent peer={peer} />
        </TabsContent>
        <TabsContent value={"traffic"} className={"pb-8"}>
          <div className={"p-default"}>
            <div className={"nb-legacy"}>
              <PeerTrafficEvents query={trafficQuery} />
            </div>
          </div>
        </TabsContent>
      </Tabs>
      {showRaw && (
        <RawModal
          data={peer.raw ?? peer}
          onClose={() => setShowRaw(false)}
          title={"Raw Peer Data"}
        />
      )}
    </>
  );
}

function PeerHeader({
  peer,
  onShowRaw,
}: Readonly<{ peer: PeerDetail; onShowRaw: () => void }>) {
  const owner = peer.owner_email || peer.owner_name;

  return (
    <div className={"flex justify-between gap-4 max-w-6xl items-start"}>
      <div className={"min-w-0"}>
        <div className={"flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0"}>
          <h1 className={"flex items-center gap-3 min-w-0"}>
            <CircleIcon
              active={peer.connected}
              size={12}
              className={"mb-[3px] shrink-0"}
            />
            <TextWithTooltip text={peerTitle(peer)} maxChars={30} />
          </h1>
          <LoginExpiredBadge loginExpired={!!peer.login_expired} />
          {peer.ephemeral && (
            <Badge variant={"gray"} className={"px-2"}>
              <PowerOffIcon size={12} />
              Ephemeral
            </Badge>
          )}
        </div>
        {peer.kind === "user-device" && owner && (
          <Paragraph className={"flex items-center min-w-0"}>
            {peer.user_id ? (
              <Link
                to={`/users/${encodeURIComponent(peer.user_id)}`}
                className={
                  "hover:text-nb-gray-200 transition-all flex items-center gap-1 min-w-0"
                }
              >
                <span className={"truncate"}>{owner}</span>
                <ArrowRightIcon size={14} className={"shrink-0"} />
              </Link>
            ) : (
              <span className={"truncate"}>{owner}</span>
            )}
          </Paragraph>
        )}
      </div>
      <div className={"flex gap-3 shrink-0"}>
        <Link
          to={`/troubleshoot?peer=${encodeURIComponent(peer.id)}`}
          title={"Run connectivity diagnostics for this device"}
          aria-label={"Diagnose"}
          className={cn(
            buttonVariants({
              variant: "secondary",
              size: "sm",
              border: 1,
              rounded: true,
            }),
            "max-sm:!px-3",
          )}
        >
          <StethoscopeIcon size={16} className={"shrink-0"} />
          <span className={"hidden sm:inline"}>Diagnose</span>
        </Link>
        <Button
          variant={"secondary"}
          size={"sm"}
          className={"max-sm:!px-3"}
          onClick={onShowRaw}
          title={"View the full NetBird peer object"}
          aria-label={"View Raw"}
        >
          <Code2Icon size={16} className={"shrink-0"} />
          <span className={"hidden sm:inline"}>View Raw</span>
        </Button>
      </div>
    </div>
  );
}

function PeerComplianceCallout({ peer }: Readonly<{ peer: PeerDetail }>) {
  const { tenantAdmin } = useViewer();
  const confirm = useConfirm();
  const revokeBypass = useRevokeBypass();
  const compliance = complianceInfo(peer);
  if (!compliance) return null;

  const canRevoke = !!peer.force_approved && (tenantAdmin || !!peer.viewer_owns);
  const onRevoke = async () => {
    const ok = await confirm({
      title: "Revoke Bypass",
      message: `Remove the compliance bypass from "${peerTitle(peer)}"? The device will be blocked again until it passes the compliance checks.`,
      confirmText: "Revoke Bypass",
    });
    if (!ok) return;
    try {
      await revokeBypass.mutateAsync(peer.id);
    } catch (e) {
      await confirm({
        title: "Failed to remove the bypass",
        message: (e as Error).message,
        confirmText: "OK",
      });
    }
  };

  return (
    <Callout
      variant={compliance.tone === "amber" ? "warning" : "error"}
      icon={
        <AlertTriangleIcon
          size={14}
          className={"shrink-0 relative top-[3px]"}
        />
      }
      className={"mt-6 max-w-3xl"}
    >
      <div className={"leading-relaxed"}>{compliance.message}</div>
      {compliance.expiresAt && (
        <div className={"mt-1"}>
          {compliance.tempDevice
            ? "Temporary device - deleted automatically on "
            : "Bypass expires: "}
          {formatMaybeDate(compliance.expiresAt)}
        </div>
      )}
      {compliance.reason && (
        <div className={"mt-2"}>
          Reason:{" "}
          <span className={"font-mono font-medium break-all"}>
            {compliance.reason}
          </span>
        </div>
      )}
      {canRevoke && (
        <Button
          variant={"secondary"}
          size={"xs"}
          className={"mt-3"}
          onClick={onRevoke}
          disabled={revokeBypass.isPending}
        >
          {revokeBypass.isPending ? "Removing..." : "Revoke Bypass"}
        </Button>
      )}
    </Callout>
  );
}

function PeerOverviewTabContent({ peer }: Readonly<{ peer: PeerDetail }>) {
  const { tenantAdmin } = useViewer();

  return (
    <div className={"p-default"}>
      <div
        className={"grid lg:grid-cols-2 gap-10 w-full items-start pt-2 max-w-6xl"}
      >
        <PeerInformationCard peer={peer} />

        <div className={"flex flex-col gap-8 min-w-0"}>
          <PeerExpirationSettings peer={peer} />
          <div>
            <Label as={"div"}>Assigned Groups</Label>
            <HelpText>Groups control what this peer can access.</HelpText>
            <div
              className={
                "flex flex-wrap gap-2 rounded-md border border-nb-gray-700 dark:border-nb-gray-900 bg-nb-gray-940 px-3 py-2.5 min-h-[42px] items-center"
              }
            >
              {assignedGroups(peer.groups).length ? (
                assignedGroups(peer.groups).map((group) => (
                  <GroupBadge
                    key={group.id || group.name}
                    group={{ ...group, id: group.id || undefined }}
                    redirectToGroupPage={tenantAdmin}
                  />
                ))
              ) : (
                <span className={"text-sm text-nb-gray-400"}>
                  Not assigned to any group.
                </span>
              )}
            </div>
          </div>
          <PeerNotesTags
            peerId={peer.id}
            tags={peer.tags || []}
            note={peer.note || ""}
            editable={tenantAdmin}
          />
        </div>
      </div>
    </div>
  );
}

function LongValue({ text }: Readonly<{ text: string }>) {
  return (
    <>
      <span className={"sm:hidden break-all"}>{text}</span>
      <span className={"max-sm:hidden min-w-0"}>
        <TextWithTooltip text={text} maxChars={40} />
      </span>
    </>
  );
}

function sessionExpiry(peer: PeerDetail) {
  if (peer.login_expired)
    return <span className={"text-red-500"}>Expired - login required</span>;
  if (!peer.login_expiration_enabled)
    return "Never (expiration disabled for this peer)";
  if (!peer.session_expires_at) return "-";
  const ms = new Date(peer.session_expires_at).getTime() - Date.now();
  const hours = Math.round(ms / 3600_000);
  const days = Math.round(ms / 86400_000);
  const left =
    ms <= 0
      ? "due now"
      : ms < 3600_000
        ? `in ${Math.max(1, Math.round(ms / 60000))} min`
        : ms < 86400_000
          ? `in ${hours} hour${hours === 1 ? "" : "s"}`
          : `in ${days} day${days === 1 ? "" : "s"}`;
  return (
    <span className={ms < 86400_000 ? "text-amber-500" : undefined}>
      {formatMaybeDate(peer.session_expires_at)} ({left})
    </span>
  );
}

function regionLabel(peer: PeerDetail) {
  return [countryName(peer.country_code), peer.city_name]
    .filter(Boolean)
    .join(", ");
}

function PeerInformationCard({ peer }: Readonly<{ peer: PeerDetail }>) {
  const region = regionLabel(peer);

  return (
    <Card className={"w-full min-w-0"}>
      <Card.List>
        <Card.ListItem
          copy={!!peer.ip}
          tooltip={false}
          copyText={"NetBird IP Address"}
          label={
            <>
              <MapPin size={16} className={"shrink-0"} />
              NetBird IP Address
            </>
          }
          valueToCopy={peer.ip}
          value={peer.ip || "-"}
        />

        <Card.ListItem
          copy={!!peer.connection_ip}
          tooltip={false}
          copyText={"Public IP Address"}
          label={
            <>
              <NetworkIcon size={16} className={"shrink-0"} />
              Public IP Address
            </>
          }
          valueToCopy={peer.connection_ip}
          value={peer.connection_ip || "-"}
        />

        {peer.ipv6 && (
          <Card.ListItem
            copy
            tooltip={false}
            copyText={"IPv6 Address"}
            label={
              <>
                <MapPin size={16} className={"shrink-0"} />
                IPv6 Address
              </>
            }
            valueToCopy={peer.ipv6}
            value={<span className={"break-all"}>{peer.ipv6}</span>}
          />
        )}

        {!!peer.network_addresses?.length && (
          <Card.ListItem
            tooltip={false}
            className={"items-start"}
            label={
              <>
                <NetworkIcon size={16} className={"shrink-0"} />
                Network Interfaces
              </>
            }
            value={
              <div className={"flex flex-col gap-1 items-end max-sm:items-start"}>
                {peer.network_addresses.map((address) => (
                  <span
                    key={`${address.ip}|${address.mac}`}
                    className={"flex flex-wrap items-center justify-end gap-x-2 max-w-full min-w-0 max-sm:justify-start"}
                  >
                    {address.ip && (
                      <span className={"break-all"}>{address.ip}</span>
                    )}
                    {address.mac && (
                      <CopyToClipboardText
                        textToCopy={address.mac}
                        alwaysShowIcon
                      >
                        {address.mac}
                      </CopyToClipboardText>
                    )}
                  </span>
                ))}
              </div>
            }
          />
        )}

        <Card.ListItem
          copy={!!peer.dns_label}
          tooltip={false}
          copyText={"Domain Name"}
          label={
            <>
              <Globe size={16} className={"shrink-0"} />
              Domain Name
            </>
          }
          valueToCopy={peer.dns_label}
          value={
            <span className={"break-all"}>{peer.dns_label || "-"}</span>
          }
        />

        <Card.ListItem
          label={
            <>
              <MonitorSmartphoneIcon size={16} className={"shrink-0"} />
              Hostname
            </>
          }
          tooltip={false}
          value={<LongValue text={peer.hostname || "-"} />}
        />

        <Card.ListItem
          label={
            <>
              <FlagIcon size={16} className={"shrink-0"} />
              Region
            </>
          }
          tooltip={false}
          value={
            region ? (
              <div className={"flex gap-2 items-center"}>
                {peer.country_code && (
                  <div className={"border-0 border-nb-gray-800 rounded-full"}>
                    <RoundedFlag country={peer.country_code} size={12} />
                  </div>
                )}
                {region}
              </div>
            ) : (
              "-"
            )
          }
        />

        <Card.ListItem
          label={
            <>
              <Cpu size={16} className={"shrink-0"} />
              Operating System
            </>
          }
          tooltip={false}
          value={<LongValue text={peer.os || "-"} />}
        />

        {peer.kernel_version && (
          <Card.ListItem
            label={
              <>
                <Cpu size={16} className={"shrink-0"} />
                Kernel
              </>
            }
            tooltip={false}
            value={<LongValue text={peer.kernel_version} />}
          />
        )}

        <Card.ListItem
          label={
            <>
              <TerminalIcon size={16} className={"shrink-0"} />
              SSH Server
            </>
          }
          value={peer.ssh_enabled ? "Enabled" : "Disabled"}
        />

        <Card.ListItem
          label={
            <>
              <Barcode size={16} className={"shrink-0"} />
              Serial Number
            </>
          }
          tooltip={false}
          value={<LongValue text={peer.serial_number || "-"} />}
        />

        <Card.ListItem
          label={
            <>
              <CalendarDays size={16} className={"shrink-0"} />
              Registered On
            </>
          }
          value={formatMaybeDate(peer.created_at)}
        />

        <Card.ListItem
          label={
            <>
              <LogInIcon size={16} className={"shrink-0"} />
              Last Login
            </>
          }
          value={formatMaybeDate(peer.last_login)}
        />

        {peer.kind === "user-device" && (
          <Card.ListItem
            tooltip={false}
            label={
              <>
                <TimerResetIcon size={16} className={"shrink-0"} />
                Session Expires
              </>
            }
            value={sessionExpiry(peer)}
          />
        )}

        <Card.ListItem
          label={
            <>
              <History size={16} className={"shrink-0"} />
              Last Seen
            </>
          }
          value={
            peer.connected ? "Connected now" : formatMaybeDate(peer.last_seen)
          }
        />

        <Card.ListItem
          label={
            <>
              <NetBirdIcon size={16} className={"shrink-0"} />
              Agent Version
            </>
          }
          tooltip={false}
          value={<LongValue text={peer.version || "-"} />}
        />

        <Card.ListItem
          label={
            <>
              <NetBirdIcon size={16} className={"shrink-0"} />
              UI Version
            </>
          }
          tooltip={false}
          value={<LongValue text={peer.ui_version || "-"} />}
        />
      </Card.List>
    </Card>
  );
}
