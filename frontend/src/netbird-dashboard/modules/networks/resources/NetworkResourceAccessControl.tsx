// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import HelpText from "@nb/components/HelpText";
import { Label } from "@nb/components/Label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import MultipleGroups from "@nb/components/ui/MultipleGroups";
import TruncatedText from "@nb/components/ui/TruncatedText";
import type { ColumnDef, FilterFn, SortingState } from "@tanstack/react-table";
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Copy,
  Edit2,
  Lock,
  MoreVertical,
  PlusIcon,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import CircleIcon from "@nb/assets/icons/CircleIcon";
import AccessControlProtoPortsCell from "@nb/modules/access-control/table/AccessControlProtoPortsCell";
import { StagedPolicyModal } from "@/components/networks/StagedPolicyModal";
import {
  applyPastedPolicy,
  blankPolicy,
  type PolicyNaming,
  POLICIES_NOT_LOADED,
  stagedPolicyComplete,
} from "@/components/networks/stagedPolicies";
import { portsApply } from "@/components/policies/policyRules";
import { readPolicyClipboard, writePolicyClipboard } from "@/lib/policyClipboard";
import { usePostureChecks } from "@/lib/queries";
import type {
  AccessProfile,
  PolicyInput,
  PolicySourceView,
  ResourcePolicy,
} from "@/lib/types";

type Props = {
  policies: PolicyInput[];
  onPoliciesChange: (update: (current: PolicyInput[]) => PolicyInput[]) => void;
  loaded: boolean;
  reloading: boolean;
  onReload: () => void;
  inherited: ResourcePolicy[];
  locked: ResourcePolicy[];
  duplicate: boolean;
  profileNote: (policy: PolicyInput) => string;
  groupName: (id: string) => string;
  sources: PolicySourceView;
  naming: PolicyNaming;
  presets: AccessProfile[];
};

type Row = { policy: PolicyInput; index: number; label: string; sourceNames: string };

type Editing = { index: number | null; initial: PolicyInput };

const portsOf = (policy: PolicyInput) =>
  portsApply(policy.protocol) ? policy.ports : [];

export default function NetworkResourceAccessControl({
  policies,
  onPoliciesChange,
  loaded,
  reloading,
  onReload,
  inherited,
  locked,
  duplicate,
  profileNote,
  groupName,
  sources,
  naming,
  presets,
}: Readonly<Props>) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [pasteFlash, setPasteFlash] = useState<"idle" | "ok" | "fail">("idle");
  const [pasteError, setPasteError] = useState("");
  const [sorting, setSorting] = useState<SortingState>([
    { id: "name", desc: false },
  ]);
  const postureQuery = usePostureChecks();

  const fallbackName = naming.resourceName
    ? `${naming.resourceName} Policy`
    : "Policy";

  const rows = useMemo<Row[]>(
    () =>
      policies.map((policy, index) => ({
        policy,
        index,
        label: policy.name?.trim() || fallbackName,
        sourceNames: policy.sources.map(groupName).join(", "),
      })),
    [policies, fallbackName, groupName],
  );

  const flashPaste = (state: "ok" | "fail") => {
    setPasteFlash(state);
    window.setTimeout(() => setPasteFlash("idle"), 1500);
  };

  const openAdd = () =>
    setEditing({ index: null, initial: blankPolicy(sources, naming) });

  const openEdit = (index: number) =>
    setEditing({ index, initial: policies[index] });

  const remove = (index: number) =>
    onPoliciesChange((current) => current.filter((_, i) => i !== index));

  const copy = (policy: PolicyInput) =>
    writePolicyClipboard({
      name: policy.name || "",
      description: policy.description || "",
      enabled: policy.enabled !== false,
      sources: policy.sources,
      destinations: [],
      protocol: policy.protocol,
      ports: policy.ports,
      bidirectional: !!policy.bidirectional,
      postureChecks: policy.postureChecks || [],
    }).catch(() => undefined);

  const paste = async () => {
    const pasted = await readPolicyClipboard();
    if (!pasted) {
      flashPaste("fail");
      return;
    }
    const knownChecks = postureQuery.data;
    const result = applyPastedPolicy(
      pasted,
      blankPolicy(sources, naming),
      sources,
      (id) => !knownChecks || knownChecks.some((c) => c.id === id),
    );
    if ("error" in result) {
      setPasteError(result.error);
      flashPaste("fail");
      return;
    }
    setPasteError("");
    flashPaste("ok");
    if (stagedPolicyComplete(result.policy))
      onPoliciesChange((current) => [...current, result.policy]);
    else setEditing({ index: null, initial: result.policy });
  };

  const save = (policy: PolicyInput) => {
    const index = editing?.index ?? null;
    onPoliciesChange((current) =>
      index === null
        ? [...current, policy]
        : current.map((p, i) =>
            i === index ? { ...policy, ...(p.id ? { id: p.id } : {}) } : p,
          ),
    );
    setEditing(null);
  };

  const columns: ColumnDef<Row>[] = [
      {
        id: "name",
        accessorFn: (row) => row.label.toLowerCase(),
        header: ({ column }) => (
          <DataTableHeader column={column}>Name</DataTableHeader>
        ),
        cell: ({ row }) => (
          <PolicyNameCell
            policy={row.original.policy}
            label={row.original.label}
            note={profileNote(row.original.policy)}
          />
        ),
      },
      {
        id: "sources",
        accessorFn: (row) => row.sourceNames.toLowerCase(),
        header: ({ column }) => (
          <DataTableHeader column={column}>Source Groups</DataTableHeader>
        ),
        cell: ({ row }) => (
          <SourcesCell ids={row.original.policy.sources} name={groupName} />
        ),
      },
      {
        id: "ports",
        accessorFn: (row) =>
          `${row.policy.protocol || "all"} ${row.policy.ports.join(",")}`,
        header: ({ column }) => (
          <DataTableHeader column={column}>Protocol & Ports</DataTableHeader>
        ),
        cell: ({ row }) => (
          <AccessControlProtoPortsCell
            protocol={row.original.policy.protocol}
            ports={portsOf(row.original.policy)}
          />
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <PolicyRowMenu
            onEdit={() => openEdit(row.original.index)}
            onCopy={() => void copy(row.original.policy)}
            onDelete={() => remove(row.original.index)}
          />
        ),
      },
  ];

  const searchFilter: FilterFn<Row> = (row, _columnId, value) => {
    const query = String(value ?? "").toLowerCase().trim();
    if (!query) return true;
    const { policy, label } = row.original;
    return (
      label.toLowerCase().includes(query) ||
      policy.sources.some((id) => groupName(id).toLowerCase().includes(query)) ||
      `${policy.protocol} ${policy.ports.join(" ")}`.toLowerCase().includes(query)
    );
  };

  return (
    <div className={"px-8 flex-col flex gap-6"}>
      <div>
        <Label>Access Control Policies</Label>
        <HelpText>
          Define which source groups are allowed to access this resource. You
          can also restrict access to specific protocols and ports. Without
          policies access to this resource will not be possible.
        </HelpText>

        {!loaded ? (
          <Callout
            variant={"warning"}
            className={"mt-3"}
            icon={<AlertTriangle size={14} className={"shrink-0 relative top-[3px]"} />}
          >
            <div className={"flex flex-wrap items-center gap-3"}>
              <span>{POLICIES_NOT_LOADED}</span>
              <Button
                variant={"secondary"}
                size={"xs"}
                onClick={onReload}
                disabled={reloading}
                data-testid={"reload-policies"}
              >
                <RefreshCw size={14} className={reloading ? "animate-spin" : ""} />
                {reloading ? "Reloading..." : "Reload"}
              </Button>
            </div>
          </Callout>
        ) : (
          <>
            {policies.length > 0 && (
              <div
                className={
                  "mt-3 mb-3 overflow-hidden border border-nb-gray-900 bg-nb-gray-920/30 py-1 px-1 rounded-md"
                }
              >
                <DataTable
                  minimal={true}
                  keepStateInLocalStorage={false}
                  showResetFilterButton={false}
                  initialPageSize={25}
                  text={"Policies"}
                  sorting={sorting}
                  setSorting={setSorting}
                  columns={columns}
                  data={rows}
                  globalFilterFn={searchFilter}
                  searchPlaceholder={"Search by name, group or port..."}
                  searchClassName={"min-w-0 w-full sm:w-auto sm:min-w-[240px] sm:max-w-[400px] grow"}
                  noResultsTitle={"No Policies"}
                  noResultsDescription={"No policies match your search."}
                  onRowClick={(row) => openEdit(row.original.index)}
                  tableClassName={"mt-3"}
                  paginationPaddingClassName={"px-2"}
                  mobileRows={(table) => (
                    <div className={"flex flex-col gap-2 px-1 pb-2"}>
                      {table.getRowModel().rows.map((row) => (
                        <PolicyCard
                          key={row.id}
                          row={row.original}
                          note={profileNote(row.original.policy)}
                          groupName={groupName}
                          onEdit={() => openEdit(row.original.index)}
                          onCopy={() => void copy(row.original.policy)}
                          onDelete={() => remove(row.original.index)}
                        />
                      ))}
                    </div>
                  )}
                >
                  {(table) => <DataTableRowsPerPage table={table} />}
                </DataTable>
              </div>
            )}

            <div className={"mt-1 flex gap-2"}>
              <Button
                variant="dotted"
                className={"flex-1"}
                size="sm"
                onClick={openAdd}
                data-testid="add-policy"
              >
                <PlusIcon size={14} />
                Add Policy
              </Button>
              <Button
                variant="dotted"
                size="sm"
                className={"px-5"}
                onClick={() => void paste()}
                title={"Paste a copied policy as a new row"}
                data-testid="paste-policy"
              >
                {pasteFlash === "ok" ? (
                  <Check size={14} className={"text-green-500"} />
                ) : pasteFlash === "fail" ? (
                  <X size={14} className={"text-red-500"} />
                ) : (
                  <ClipboardPaste size={14} />
                )}
                Paste
              </Button>
            </div>
            {pasteError && (
              <Callout variant={"error"} className={"mt-3"}>
                {pasteError}
              </Callout>
            )}

            {locked.length > 0 && (
              <Callout
                variant={"warning"}
                className={"mt-4"}
                icon={<Lock size={14} className={"shrink-0 relative top-[3px]"} />}
              >
                {duplicate ? "Not copied" : "Can't be changed here"}:{" "}
                {locked.map((p) => `"${p.name || p.id}"`).join(", ")} -{" "}
                {locked.length === 1 ? "its rules" : "their rules"} (several
                rules, an SSH, Drop or disabled rule) can&apos;t be reproduced
                by this editor.{" "}
                {duplicate
                  ? "Add access for the copy on the Policies page."
                  : "Edit them on the Policies page - saving a changed policy list here is refused."}
              </Callout>
            )}
          </>
        )}
      </div>

      {inherited.length > 0 && (
        <div>
          <Label>
            <Lock size={13} />
            Inherited from groups (read-only)
          </Label>
          <HelpText>
            These policies grant access through a group this resource belongs
            to. Manage them in Access Control, or remove the resource from the
            group.
          </HelpText>
          <div
            className={
              "mt-3 overflow-hidden border border-nb-gray-900 bg-nb-gray-920/30 py-1 px-1 rounded-md"
            }
          >
            {inherited.map((p) => (
              <div
                key={p.id}
                className={
                  "flex flex-wrap items-center gap-x-6 gap-y-2 py-2.5 px-4"
                }
              >
                <div className={"min-w-[150px] flex-1"}>
                  <div
                    className={
                      "text-[13px] flex items-center gap-2 font-medium text-nb-gray-300"
                    }
                  >
                    <CircleIcon size={8} active={p.enabled !== false} className={"shrink-0"} />
                    <TruncatedText text={p.name || p.id} maxWidth={"200px"} />
                  </div>
                  {p.viaGroup && (
                    <div className={"text-xs text-nb-gray-400 mt-0.5 ml-4"}>
                      via {p.viaGroup}
                    </div>
                  )}
                </div>
                <SourcesCell
                  ids={(p.sources || []).map((s) => s.id)}
                  name={(id) =>
                    (p.sources || []).find((s) => s.id === id)?.name ||
                    groupName(id)
                  }
                />
                <AccessControlProtoPortsCell
                  protocol={p.protocol || "all"}
                  ports={portsApply(p.protocol || "all") ? p.ports || [] : []}
                />
                <Lock size={14} className={"text-nb-gray-400 ml-auto"} />
              </div>
            ))}
          </div>
        </div>
      )}

      <StagedPolicyModal
        open={!!editing}
        onClose={() => setEditing(null)}
        isNew={editing?.index == null}
        initial={editing?.initial || blankPolicy(sources, naming)}
        sources={sources}
        naming={naming}
        presets={presets}
        note={editing ? profileNote(editing.initial) : ""}
        onSave={save}
      />
    </div>
  );
}

function PolicyNameCell({
  policy,
  label,
  note,
}: {
  policy: PolicyInput;
  label: string;
  note: string;
}) {
  const checks = policy.postureChecks?.length || 0;
  return (
    <div className={"flex flex-col gap-1"}>
      <div
        className={
          "text-[13px] flex items-center gap-2 leading-none font-medium text-nb-gray-300 whitespace-nowrap"
        }
      >
        <CircleIcon size={8} active={policy.enabled !== false} className={"shrink-0"} />
        <TruncatedText text={label} maxWidth={"160px"} className={"leading-normal"} />
        {checks > 0 && (
          <Badge
            variant={"gray"}
            className={"px-1.5 py-0.5 text-[0.68rem] gap-1"}
            title={`${checks} Posture Check${checks === 1 ? "" : "s"} attached`}
          >
            <ShieldCheck size={11} />
            {checks}
          </Badge>
        )}
      </div>
      {note && (
        <div
          className={
            "ml-4 max-w-[280px] text-[0.7rem] leading-snug text-netbird-700 dark:text-netbird-150"
          }
        >
          {note}
        </div>
      )}
    </div>
  );
}

function SourcesCell({
  ids,
  name,
}: {
  ids: string[];
  name: (id: string) => string;
}) {
  if (!ids.length)
    return <span className={"text-xs text-nb-gray-400"}>-</span>;
  return (
    <MultipleGroups
      groups={ids.map((id) => ({ id, name: name(id) }))}
      disableRedirect={true}
      countOnly={true}
      countThreshold={2}
    />
  );
}

function PolicyRowMenu({
  onEdit,
  onCopy,
  onDelete,
}: {
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const run = (action: () => void) => {
    setOpen(false);
    action();
  };
  return (
    <div
      className="flex items-center justify-end"
      onClick={(e) => e.stopPropagation()}
    >
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="default-outline"
            className="!px-3"
            aria-label={"Policy actions"}
          >
            <MoreVertical size={16} className="shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto min-w-[200px]" align="end">
          <DropdownMenuItem onClick={() => run(onEdit)}>
            <div className="flex gap-3 items-center">
              <Edit2 size={14} className="shrink-0" />
              Edit Policy
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => run(onCopy)}>
            <div className="flex gap-3 items-center">
              <Copy size={14} className="shrink-0" />
              Copy Policy
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem variant={"danger"} onClick={() => run(onDelete)}>
            <div className="flex gap-3 items-center">
              <Trash2 size={14} className="shrink-0" />
              Delete Policy
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function PolicyCard({
  row,
  note,
  groupName,
  onEdit,
  onCopy,
  onDelete,
}: {
  row: Row;
  note: string;
  groupName: (id: string) => string;
  onEdit: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      role={"button"}
      tabIndex={0}
      onClick={onEdit}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
          e.preventDefault();
          onEdit();
        }
      }}
      className={
        "flex flex-col gap-2 rounded-md border border-nb-gray-900 bg-white dark:bg-nb-gray-940 p-3 cursor-pointer min-w-0"
      }
    >
      <div className={"flex items-start justify-between gap-2"}>
        <PolicyNameCell policy={row.policy} label={row.label} note={note} />
        <PolicyRowMenu onEdit={onEdit} onCopy={onCopy} onDelete={onDelete} />
      </div>
      <SourcesCell ids={row.policy.sources} name={groupName} />
      <AccessControlProtoPortsCell
        protocol={row.policy.protocol}
        ports={portsOf(row.policy)}
      />
    </div>
  );
}
