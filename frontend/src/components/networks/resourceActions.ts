import type { Resource } from "@/lib/types";

export type ResourceEditorTab = "resource" | "access";

export type ResourceRowActions = {
  canOpenGroup: boolean;
  onEdit?: (resource: Resource, tab: ResourceEditorTab) => void;
  onDuplicate?: (resource: Resource) => void;
  duplicateDisabled?: string;
  policiesUnknown?: boolean;
  onToggle?: (resource: Resource) => void;
  onDelete?: (resource: Resource) => void;
};
