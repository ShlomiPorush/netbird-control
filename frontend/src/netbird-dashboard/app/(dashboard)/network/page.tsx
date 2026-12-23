// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Breadcrumbs from "@nb/components/Breadcrumbs";
import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import Card from "@nb/components/Card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import FullTooltip from "@nb/components/FullTooltip";
import InlineLink from "@nb/components/InlineLink";
import { PageNotFound } from "@nb/components/ui/PageNotFound";
import { cn, singularize } from "@nb/utils/helpers";
import {
  AlertTriangle,
  ArrowUpRightIcon,
  EyeIcon,
  HelpCircle,
  Layers3Icon,
  MoreVertical,
  PencilLineIcon,
  RefreshCcw,
  ServerIcon,
  ShieldCheckIcon,
  ShieldXIcon,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import NetworkRoutesIcon from "@nb/assets/icons/NetworkRoutesIcon";
import { NetworkInformationSquare } from "@nb/modules/networks/misc/NetworkInformationSquare";
import NetworkModal from "@nb/modules/networks/NetworkModal";
import { ResourcesTabContent } from "@nb/modules/networks/resources/ResourcesTabContent";
import { NetworkRoutingPeersTabContent } from "@nb/modules/networks/routing-peers/NetworkRoutingPeersTabContent";
import { HighAvailabilityText } from "@nb/modules/networks/table/NetworkRoutingPeerCell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import PeerIcon from "@nb/assets/icons/PeerIcon";
import { SkeletonNetwork } from "@nb/components/skeletons/SkeletonNetwork";
import { ManagedByApiBadge } from "@/components/networks/ManagedByApiBadge";
import { NetworkPoliciesTab } from "@/components/networks/NetworkPoliciesTab";
import {
  networkHref,
  useNetworkRights,
} from "@/components/networks/networkRules";
import { ApiError } from "@/lib/api";
import { useNetworkDetail, useNetworks } from "@/lib/queries";
import type { Network, NetworkDetail } from "@/lib/types";
import { useUrlTab } from "@/lib/useUrlTab";

const TABS = ["resources", "routers", "policies"] as const;

export default function NetworkDetailPage() {
  const { id = "" } = useParams();
  const detailQuery = useNetworkDetail(id);
  const networksQuery = useNetworks();

  if (detailQuery.isPending || networksQuery.isPending) {
    return <SkeletonNetwork />;
  }

  const detail = detailQuery.data;
  const status =
    detailQuery.error instanceof ApiError ? detailQuery.error.status : 0;
  if (status === 403 || status === 404) {
    return (
      <PageNotFound
        title={"Network Not Found"}
        description={detailQuery.error?.message}
      />
    );
  }
  if (!detail) {
    return (
      <div className={"p-default py-6"}>
        <Callout
          variant={"error"}
          className={"max-w-3xl [&>div]:min-w-0 [&>div]:flex-1"}
          icon={
            <AlertTriangle size={14} className={"shrink-0 relative top-[3px]"} />
          }
        >
          <div className={"flex flex-wrap items-center gap-3"}>
            <span className={"min-w-0 flex-1"}>
              {`The network couldn't be loaded (${detailQuery.error?.message || "no answer"}). Refresh to try again.`}
            </span>
            <Button
              variant={"secondary"}
              size={"xs"}
              onClick={() => detailQuery.refetch()}
            >
              <RefreshCcw size={12} />
              Refresh
            </Button>
          </div>
        </Callout>
      </div>
    );
  }

  return (
    <NetworkOverview
      detail={detail}
      network={(networksQuery.data || []).find((n) => n.id === id)}
      onRetry={() => detailQuery.refetch().then((result) => result.data)}
    />
  );
}

function NetworkOverview({
  detail,
  network,
  onRetry,
}: Readonly<{
  detail: NetworkDetail;
  network?: Network;
  onRetry: () => Promise<NetworkDetail | undefined>;
}>) {
  const { tenantAdmin, canManage } = useNetworkRights();
  const [urlTab] = useUrlTab(TABS, "resources");
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.has("resource") ? "resources" : urlTab;
  const selectTab = (next: (typeof TABS)[number]) =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("tab", next);
        params.delete("resource");
        return params;
      },
      { replace: true },
    );
  const [editing, setEditing] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const notice = (location.state as { notice?: string } | null)?.notice;

  const canEdit = !!network?.canEdit;
  const linkManaged = !!(detail.managedByApi ?? network?.managedByApi);
  const canChangeNetwork = !linkManaged || tenantAdmin;
  const name = detail.name || network?.name || detail.id;
  const description = detail.description || network?.description;
  const routingPeers = detail.routersListed
    ? (network?.routingPeers ?? detail.routers.length)
    : undefined;
  const activePolicies = detail.policiesListed
    ? detail.policies.filter((p) => p.enabled !== false && !p.missing).length
    : undefined;

  return (
    <>
      <div className={"p-default py-6"}>
        <Breadcrumbs>
          <Breadcrumbs.Item
            href={"/networks"}
            label={"Networks"}
            icon={<NetworkRoutesIcon size={13} />}
          />
          <Breadcrumbs.Item label={name} active={true} />
        </Breadcrumbs>

        <div className={"flex justify-between max-w-6xl"}>
          <div
            className={
              "w-full lg:w-1/2 flex justify-between items-center gap-3 min-w-0"
            }
          >
            <div className={"flex items-center w-full min-w-0"}>
              <NetworkInformationSquare
                name={name}
                active={(routingPeers ?? 0) > 0}
                size={"lg"}
                description={description}
              />
            </div>
            {canManage && canChangeNetwork && (
              <NetworkActions onEdit={() => setEditing(true)} />
            )}
          </div>
        </div>

        {(linkManaged || (!canEdit && !canManage)) && (
          <div className={"flex flex-wrap items-center gap-2 mt-3"}>
            {linkManaged && <ManagedByApiBadge />}
            {!canEdit && !canManage && (
              <Badge
                variant={"gray"}
                className={"gap-1.5"}
                title={"You have view-only access to this network"}
              >
                <EyeIcon size={12} />
                Read-only
              </Badge>
            )}
          </div>
        )}

        {notice && (
          <Callout
            variant={"warning"}
            className={"mt-6 max-w-6xl [&>div]:min-w-0 [&>div]:flex-1"}
            icon={
              <AlertTriangle
                size={14}
                className={"shrink-0 relative top-[3px]"}
              />
            }
          >
            <div className={"flex items-start gap-2"}>
              <span className={"min-w-0 flex-1"}>{notice}</span>
              <button
                aria-label={"Dismiss"}
                className={"shrink-0 opacity-70 hover:opacity-100"}
                onClick={() =>
                  navigate(
                    { pathname: location.pathname, search: location.search },
                    { replace: true, state: null },
                  )
                }
              >
                <X size={15} />
              </button>
            </div>
          </Callout>
        )}

        <div className={"flex gap-10 w-full mt-8 max-w-6xl items-start"}>
          <NetworkInformationCard
            networkId={detail.id}
            routingPeers={routingPeers}
            activePolicies={activePolicies}
          />
        </div>
      </div>

      <Tabs
        defaultValue={tab}
        onValueChange={(v) => selectTab(v as (typeof TABS)[number])}
        value={tab}
        className={"pb-0 mb-0"}
      >
        <TabsList justify={"start"} className={"px-4 sm:px-8"}>
          <TabsTrigger value={"resources"} data-testid="network-tab-resources">
            <Layers3Icon size={14} />
            {detail.resourcesListed
              ? singularize("Resources", detail.resources.length, true)
              : "Resources"}
          </TabsTrigger>
          <TabsTrigger value={"routers"} data-testid="network-tab-routing-peers">
            <PeerIcon
              size={12}
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            {detail.routersListed
              ? singularize("Routing Peers", detail.routers.length, true)
              : "Routing Peers"}
          </TabsTrigger>
          <TabsTrigger value={"policies"} data-testid="network-tab-policies">
            <ShieldCheckIcon size={14} />
            Policies
          </TabsTrigger>
        </TabsList>

        <TabsContent value={"resources"} className={"pb-8"}>
          <ResourcesTabContent
            detail={detail}
            canEdit={canEdit}
            linkManaged={linkManaged}
            onRetry={onRetry}
          />
        </TabsContent>

        <TabsContent value={"routers"} className={"pb-8"}>
          <NetworkRoutingPeersTabContent
            networkId={detail.id}
            networkName={name}
            routers={detail.routers}
            listed={detail.routersListed}
            canEdit={canEdit && canChangeNetwork}
            onRetry={onRetry}
          />
        </TabsContent>

        <TabsContent value={"policies"} className={"pb-8"}>
          <NetworkPoliciesTab
            policies={detail.policies}
            listed={detail.policiesListed}
            onRetry={onRetry}
          />
        </TabsContent>
      </Tabs>

      <NetworkModal
        open={editing}
        setOpen={setEditing}
        network={{
          id: detail.id,
          name,
          description,
          allowDuplicates: detail.allowDuplicates,
          allowCrossNetwork: detail.allowCrossNetwork,
        }}
      />
    </>
  );
}

function NetworkActions({ onEdit }: Readonly<{ onEdit: () => void }>) {
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        asChild={true}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
        }}
      >
        <Button
          variant={"secondary"}
          className={"!px-3 shrink-0"}
          data-testid="network-detail-actions"
          aria-label={"Network actions"}
        >
          <MoreVertical size={16} className={"shrink-0"} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto" align="end">
        <DropdownMenuItem
          onClick={() => {
            setOpen(false);
            onEdit();
          }}
          data-testid="edit-network"
        >
          <div className={"flex gap-3 items-center"}>
            <PencilLineIcon size={14} className={"shrink-0"} />
            Edit Network
          </div>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NetworkInformationCard({
  networkId,
  routingPeers,
  activePolicies,
}: Readonly<{
  networkId: string;
  routingPeers?: number;
  activePolicies?: number;
}>) {
  const known = routingPeers !== undefined;
  const isHighlyAvailable = (routingPeers ?? 0) >= 2;

  return (
    <Card className={"w-full lg:w-1/2"}>
      <Card.List>
        <Card.ListItem
          tooltip={false}
          label={
            <>
              <ServerIcon size={16} />
              High Availability
            </>
          }
          value={
            known ? (
              <FullTooltip
                interactive={false}
                content={<HighAvailabilityText active={isHighlyAvailable} />}
              >
                <div
                  className={cn(
                    "flex gap-2.5 items-center text-nb-gray-300 text-sm cursor-help",
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      !isHighlyAvailable ? "bg-yellow-400" : "bg-green-500",
                    )}
                  ></span>
                  {isHighlyAvailable ? "Active" : "Inactive"}
                  <HelpCircle size={12} />
                </div>
              </FullTooltip>
            ) : (
              <span className={"text-sm text-nb-gray-400"}>Unknown</span>
            )
          }
        />
        <Card.ListItem
          tooltip={false}
          label={
            activePolicies === undefined ? (
              <>
                <ShieldXIcon size={16} className={"text-nb-gray-400"} />
                {"Policies couldn't be loaded"}
              </>
            ) : activePolicies > 0 ? (
              <>
                <ShieldCheckIcon size={16} className={"text-green-500"} />
                {activePolicies}{" "}
                {activePolicies === 1 ? "Active Policy" : "Active Policies"}
              </>
            ) : (
              <>
                <ShieldXIcon size={16} className={"text-red-500"} />
                No Active Policies
              </>
            )
          }
          value={
            <InlineLink href={networkHref(networkId, "policies")}>
              Go to Policies
              <ArrowUpRightIcon size={14} />
            </InlineLink>
          }
        />
      </Card.List>
    </Card>
  );
}
