// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import type { RowSelectionState } from "@tanstack/react-table";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Combine,
  ExternalLinkIcon,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import NetworkResourceModal from "@nb/modules/networks/resources/NetworkResourceModal";
import ResourcesTable from "@nb/modules/networks/resources/ResourcesTable";
import { ConflictBanner } from "@/components/networks/ConflictBanner";
import { ListLoadError } from "@/components/networks/ListLoadError";
import { plural, useNetworkRights } from "@/components/networks/networkRules";
import {
  MergeResourcesModal,
  MoveResourcesModal,
  type MergeRow,
} from "@/components/networks/ResourceBulkModals";
import type {
  ResourceEditorTab,
  ResourceRowActions,
} from "@/components/networks/resourceActions";
import { POLICIES_NOT_LOADED } from "@/components/networks/stagedPolicies";
import { AddFromNetworkModal } from "@/components/settings/Blocklist";
import { useConfirm } from "@/contexts/ConfirmContext";
import { bulkDeleteMessage } from "@/lib/bulkDelete";
import {
  useBulkDeleteResources,
  useDeleteResource,
  useToggleResource,
} from "@/lib/mutations";
import { useBlocklist, useResourceConflicts } from "@/lib/queries";
import type { NetworkDetail, Resource } from "@/lib/types";

type Props = {
  detail: NetworkDetail;
  canEdit: boolean;
  linkManaged: boolean;
  onRetry: () => Promise<NetworkDetail | undefined>;
};

type EditorState = {
  resource: Resource | null;
  tab: ResourceEditorTab;
  duplicate?: boolean;
  policiesLoaded: boolean;
};

const SESSION_NOTE =
  "Someone is connected to this server through Remote Access. Deleting it disconnects them.";

export const ResourcesTabContent = ({
  detail,
  canEdit,
  linkManaged,
  onRetry,
}: Props) => {
  const networkId = detail.id;
  const resources = detail.resources;
  const { tenantAdmin, canManage } = useNetworkRights();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();

  const canEditResources = canEdit && !linkManaged;
  const canChangeNetwork = !linkManaged || tenantAdmin;
  const canBulk = canManage && canChangeNetwork && detail.resourcesListed;
  const canDelete = canEditResources || (linkManaged && tenantAdmin);

  const { mutateAsync: removeResource } = useDeleteResource(networkId);
  const bulkDel = useBulkDeleteResources(networkId);
  const { mutateAsync: toggleResource } = useToggleResource(networkId);
  const conflicts = (useResourceConflicts(canManage).data?.conflicts || []).filter(
    (c) => (c.networks?.length ? c.networks : [{ id: c.networkId }]).some((n) => n.id === networkId),
  );
  const blocklistEntries = useBlocklist(tenantAdmin).data || [];

  const [selection, setSelection] = useState<RowSelectionState>({});
  const [bulkFailure, setBulkFailure] = useState("");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [mergeRows, setMergeRows] = useState<MergeRow[] | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);

  const selected = useMemo(
    () => resources.filter((r) => selection[r.id]),
    [resources, selection],
  );

  const resourceParam = searchParams.get("resource") ?? undefined;
  const clearResourceParam = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("resource");
        next.set("tab", "resources");
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  useEffect(() => {
    if (!canEditResources || !resourceParam) return;
    const resource = resources.find((r) => r.id === resourceParam);
    if (!resource) return;
    setEditor({ resource, tab: "resource", policiesLoaded: detail.policiesListed });
    clearResourceParam();
  }, [canEditResources, resourceParam, resources, detail.policiesListed, clearResourceParam]);

  const actions = useMemo<ResourceRowActions>(
    () => ({
      canOpenGroup: tenantAdmin,
      onEdit: canEditResources
        ? (resource, tab) => setEditor({ resource, tab, policiesLoaded: detail.policiesListed })
        : undefined,
      onDuplicate: canEditResources
        ? (resource) => setEditor({ resource, tab: "resource", duplicate: true, policiesLoaded: true })
        : undefined,
      duplicateDisabled: detail.policiesListed ? undefined : POLICIES_NOT_LOADED,
      policiesUnknown: !detail.policiesListed,
      onToggle: canEditResources
        ? async (resource) => {
            try {
              await toggleResource({ rid: resource.id, enabled: resource.enabled === false });
            } catch (e) {
              await confirm({ title: "Update Failed", message: (e as Error).message, confirmText: "OK", danger: false });
            }
          }
        : undefined,
      onDelete: canDelete
        ? async (resource) => {
            const message = linkManaged
              ? `Delete resource "${resource.name}"? Only the resource is deleted.${resource.inSession ? ` ${SESSION_NOTE}` : ""}`
              : `Delete resource "${resource.name}"? This also removes its access policy and group.`;
            const ok = await confirm({ title: "Delete Resource", message, confirmText: "Delete" });
            if (!ok) return;
            try {
              await removeResource(resource.id);
            } catch (e) {
              await confirm({ title: "Delete Failed", message: (e as Error).message, confirmText: "OK", danger: false });
            }
          }
        : undefined,
    }),
    [tenantAdmin, canEditResources, detail.policiesListed, canDelete, linkManaged, confirm, toggleResource, removeResource],
  );

  const clearSelection = () => setSelection({});

  const onBulkDelete = async () => {
    const ids = selected.map((r) => r.id);
    if (!ids.length) return;
    const count = plural(ids.length, "resource", "resources");
    const ok = await confirm({
      title: `Delete ${count}?`,
      message: linkManaged
        ? `This permanently deletes ${count}. Only the resources are deleted.${selected.some((r) => r.inSession) ? " Someone is connected to one of them through Remote Access. Deleting it disconnects them." : ""} This cannot be undone.`
        : `This permanently deletes ${count} and their access policies. This cannot be undone.`,
      confirmText: "Delete",
    });
    if (!ok) return;
    setBulkFailure("");
    const sent = selected.map((r) => ({ id: r.id, name: r.name || r.address || r.id }));
    let out;
    try {
      out = await bulkDel.mutateAsync(ids);
    } catch (e) {
      await confirm({ title: "Delete Failed", message: (e as Error).message, confirmText: "OK", danger: false });
      return;
    }
    const failed = out.failed || [];
    setSelection(Object.fromEntries(failed.map((f) => [f.id, true])));
    setBulkFailure(bulkDeleteMessage(sent, failed));
  };

  const others = (keepSelf: boolean) =>
    resources.filter((r) => keepSelf || r.id !== editor?.resource?.id);

  return (
    <div className={"px-4 sm:px-8"}>
      <div className={"flex justify-between items-center mb-5"}>
        <Paragraph>
          {linkManaged
            ? "Remote Access adds and removes servers in this network for launch links. Only admins can delete them."
            : "Add resources to this network to control what peers can access."}{" "}
          <InlineLink
            href={"https://docs.netbird.io/how-to/networks#resources"}
            target={"_blank"}
          >
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      {canManage &&
        conflicts.map((c) => (
          <ConflictBanner
            key={`${c.address}-${c.resources.map((r) => r.id).join(",")}`}
            conflict={c}
            canMerge={!linkManaged}
            onMerge={setMergeRows}
          />
        ))}

      {bulkFailure && (
        <Callout
          variant={"error"}
          className={"mb-3 [&>div]:min-w-0 [&>div]:flex-1"}
          icon={<AlertTriangle size={14} className={"shrink-0 relative top-[3px]"} />}
        >
          <div role="alert" className={"flex items-start gap-2"}>
            <span className={"min-w-0 flex-1 break-words"}>{bulkFailure}</span>
            <button
              onClick={() => setBulkFailure("")}
              aria-label="Dismiss"
              className={"shrink-0 opacity-70 hover:opacity-100"}
            >
              <X size={15} />
            </button>
          </div>
        </Callout>
      )}

      {canBulk && selected.length > 0 && (
        <div
          className={
            "flex flex-wrap items-center gap-3 mb-4 px-4 py-3 rounded-md border border-netbird/30 bg-netbird/5"
          }
        >
          <span className={"text-sm font-medium text-nb-gray-100"}>
            {selected.length} selected
          </span>
          <Button
            variant={"danger"}
            size={"xs"}
            onClick={onBulkDelete}
            disabled={bulkDel.isPending}
          >
            <Trash2 size={14} />
            {bulkDel.isPending ? "Deleting..." : `Delete ${selected.length}`}
          </Button>
          {tenantAdmin && (
            <Button
              variant={"secondary"}
              size={"xs"}
              onClick={() => setBlockOpen(true)}
              title="Add the selected addresses to the blocklist"
            >
              <Ban size={14} />
              Add To Blocklist
            </Button>
          )}
          {selected.length >= 2 && !linkManaged && (
            <Button
              variant={"secondary"}
              size={"xs"}
              onClick={() =>
                setMergeRows(
                  selected.map((r) => ({ id: r.id, name: r.name || r.id, address: r.address || "" })),
                )
              }
              title="Merge duplicates sharing one address into a single resource (policies move with them)"
            >
              <Combine size={14} />
              Merge Into One
            </Button>
          )}
          {!linkManaged && (
            <Button
              variant={"secondary"}
              size={"xs"}
              onClick={() => setMoveOpen(true)}
              title="Move the selected resources to another network - access policies follow them"
            >
              <ArrowRight size={14} />
              Move To Network
            </Button>
          )}
          <button
            onClick={clearSelection}
            className={"ml-auto text-sm text-nb-gray-400 hover:text-nb-gray-100"}
          >
            Clear
          </button>
        </div>
      )}

      {detail.resourcesListed ? (
        <ResourcesTable
          key={`${canEditResources ? "" : resourceParam ?? ""}|${detail.policiesListed}`}
          resources={resources}
          actions={actions}
          canSelect={canBulk}
          rowSelection={selection}
          setRowSelection={setSelection}
          resourceId={canEditResources ? undefined : resourceParam}
          onFilterReset={clearResourceParam}
          onAdd={canEditResources ? () => setEditor({ resource: null, tab: "resource", policiesLoaded: detail.policiesListed }) : undefined}
        />
      ) : (
        <ListLoadError what={"resources"} onRetry={onRetry} />
      )}

      {editor && (
        <NetworkResourceModal
          open={true}
          networkId={networkId}
          resource={editor.resource}
          duplicate={editor.duplicate}
          initialTab={editor.tab}
          otherResources={others(!!editor.duplicate).map((r) => ({
            name: r.name || "",
            address: r.address || "",
          }))}
          allowDuplicates={detail.allowDuplicates}
          policiesLoaded={editor.policiesLoaded}
          onReload={onRetry}
          onClose={() => setEditor(null)}
        />
      )}
      {blockOpen && (
        <AddFromNetworkModal
          entries={blocklistEntries}
          initialNetworkId={networkId}
          initialAddresses={selected.map((r) => (r.address || "").trim()).filter(Boolean)}
          onClose={() => setBlockOpen(false)}
        />
      )}
      {mergeRows && (
        <MergeResourcesModal
          networkId={networkId}
          resources={mergeRows}
          onDone={clearSelection}
          onClose={() => setMergeRows(null)}
        />
      )}
      {moveOpen && (
        <MoveResourcesModal
          networkId={networkId}
          resources={selected}
          onDone={clearSelection}
          onClose={() => setMoveOpen(false)}
        />
      )}
    </div>
  );
};
