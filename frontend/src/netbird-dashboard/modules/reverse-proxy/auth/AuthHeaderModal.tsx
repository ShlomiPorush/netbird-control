// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Callout } from "@nb/components/Callout";
import HelpText from "@nb/components/HelpText";
import { Input } from "@nb/components/Input";
import { Modal, ModalClose, ModalContent } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import {
  SelectDropdown,
  SelectOption,
} from "@nb/components/select/SelectDropdown";
import {
  BracesIcon,
  CircleUserIcon,
  FileCode2Icon,
  KeyRoundIcon,
  MinusCircleIcon,
  PlusIcon,
  UserIcon,
} from "lucide-react";
import { useMemo, useReducer } from "react";
import { useHasChanges } from "@nb/hooks/useHasChanges";
import type { HeaderDraft } from "@/lib/proxyEditor";

type HeaderType = "basic" | "bearer" | "custom";

interface HeaderAuthItem {
  id: number;
  type: HeaderType;
  header: string;
  value: string;
  username: string;
  password: string;
  existingSecret: boolean;
}

const HEADER_TYPE_OPTIONS: SelectOption[] = [
  {
    value: "basic" satisfies HeaderType,
    label: "Basic Auth",
    icon: () => <CircleUserIcon size={14} />,
  },
  {
    value: "bearer" satisfies HeaderType,
    label: "Bearer Token",
    icon: () => <KeyRoundIcon size={14} />,
  },
  {
    value: "custom" satisfies HeaderType,
    label: "Custom Header",
    icon: () => <BracesIcon size={14} />,
  },
];

const INPUT_PROPS = {
  autoComplete: "off",
  "data-1p-ignore": true,
  "data-lpignore": "true",
  "data-form-type": "other",
} as const;

let headerEntrySeq = 0;

function createHeaderEntry(
  overrides?: Partial<HeaderAuthItem>,
): HeaderAuthItem {
  return {
    id: ++headerEntrySeq,
    type: "basic",
    header: "Authorization",
    value: "",
    username: "",
    password: "",
    existingSecret: false,
    ...overrides,
  };
}

function toBase64(str: string): string {
  return btoa(
    new TextEncoder()
      .encode(str)
      .reduce((acc, byte) => acc + String.fromCharCode(byte), ""),
  );
}

function headerEntryToDraft(entry: HeaderAuthItem): HeaderDraft {
  if (entry.existingSecret) {
    return { enabled: true, header: entry.header, value: entry.value, existing: true };
  }
  switch (entry.type) {
    case "basic": {
      const encoded = toBase64(`${entry.username}:${entry.password}`);
      return {
        enabled: true,
        header: "Authorization",
        value: `Basic ${encoded}`,
        existing: false,
      };
    }
    case "bearer":
      return {
        enabled: true,
        header: "Authorization",
        value: `Bearer ${entry.value.trim()}`,
        existing: false,
      };
    case "custom":
      return { enabled: true, header: entry.header.trim(), value: entry.value, existing: false };
  }
}

function draftToHeaderEntry(draft: HeaderDraft): HeaderAuthItem {
  if (draft.existing) {
    return createHeaderEntry({
      type: "custom",
      header: draft.header,
      value: draft.value,
      existingSecret: true,
    });
  }
  return createHeaderEntry({ type: "custom", header: draft.header, value: draft.value });
}

function isHeaderValid(entry: HeaderAuthItem): boolean {
  if (entry.existingSecret) return entry.header.trim().length > 0;
  switch (entry.type) {
    case "basic":
      return entry.username.trim().length > 0 && entry.password.length > 0;
    case "bearer":
      return entry.value.trim().length > 0;
    case "custom":
      return entry.header.trim().length > 0 && entry.value.trim().length > 0;
  }
}

type HeaderAction =
  | { type: "add" }
  | { type: "remove"; index: number }
  | { type: "update"; index: number; updates: Partial<HeaderAuthItem> };

function headersReducer(
  state: HeaderAuthItem[],
  action: HeaderAction,
): HeaderAuthItem[] {
  switch (action.type) {
    case "add":
      return [...state, createHeaderEntry()];
    case "remove":
      return state.length === 1
        ? [createHeaderEntry()]
        : state.filter((_, i) => i !== action.index);
    case "update":
      return state.map((e, i) =>
        i === action.index ? { ...e, ...action.updates } : e,
      );
  }
}

function initHeaders(headers: HeaderDraft[]): HeaderAuthItem[] {
  return headers.length > 0
    ? headers.map(draftToHeaderEntry)
    : [createHeaderEntry()];
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentHeaders: HeaderDraft[];
  onSave: (headers: HeaderDraft[]) => void;
  onRemove: () => void;
};

export default function AuthHeaderModal({
  open,
  onOpenChange,
  currentHeaders,
  onSave,
  onRemove,
}: Readonly<Props>) {
  const [items, dispatch] = useReducer(
    headersReducer,
    currentHeaders,
    initHeaders,
  );
  const isEditing = currentHeaders.length > 0;
  const canSave = useMemo(() => items.every(isHeaderValid), [items]);
  const { hasChanges } = useHasChanges(items);

  const handleSave = () => {
    if (!canSave) return;
    onOpenChange(false);
    onSave(items.map(headerEntryToDraft));
  };

  const handleRemoveAll = () => {
    onOpenChange(false);
    onRemove();
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent
        maxWidthClass="max-w-xl"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const container = e.currentTarget as HTMLElement | null;
          container
            ?.querySelector<HTMLInputElement>("input:not([type=hidden])")
            ?.focus();
        }}
      >
        <ModalHeader
          title="HTTP Headers"
          description="Require specific HTTP headers to access this service."
        />

        <div className="px-8">
          <div className="flex flex-col gap-3">
            {items.map((item, index) => (
              <HeaderItemRow
                key={item.id}
                item={item}
                index={index}
                onChange={(updates) =>
                  dispatch({ type: "update", index, updates })
                }
                onRemove={() => dispatch({ type: "remove", index })}
                showRemove={items.length > 1}
              />
            ))}
          </div>

          <Button
            variant="dotted"
            className="w-full mt-4"
            size="sm"
            onClick={() => dispatch({ type: "add" })}
          >
            <PlusIcon size={14} />
            Add Header
          </Button>

          {items.length > 1 && (
            <Callout className="mt-4" variant="info">
              Any request matching one of these headers will grant access.
              <br />
              Matched headers are stripped before reaching your backend.
            </Callout>
          )}

          <div className="flex gap-3 w-full justify-between mt-6">
            {isEditing ? (
              <>
                <Button variant="danger-text" data-testid="remove-headers" onClick={handleRemoveAll}>
                  Remove All
                </Button>
                <div className="flex gap-3">
                  <ModalClose asChild>
                    <Button variant="secondary">Cancel</Button>
                  </ModalClose>
                  <Button
                    variant="primary"
                    onClick={handleSave}
                    disabled={!canSave || !hasChanges}
                    data-testid="submit-headers"
                  >
                    Save
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div />
                <div className="flex gap-3">
                  <ModalClose asChild>
                    <Button variant="secondary">Cancel</Button>
                  </ModalClose>
                  <Button
                    variant="primary"
                    onClick={handleSave}
                    disabled={!canSave}
                    data-testid="submit-headers"
                  >
                    Add Headers
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </ModalContent>
    </Modal>
  );
}

type HeaderItemRowProps = {
  item: HeaderAuthItem;
  index: number;
  onChange: (updates: Partial<HeaderAuthItem>) => void;
  onRemove: () => void;
  showRemove: boolean;
};

function HeaderItemRow({
  item,
  index,
  onChange,
  onRemove,
  showRemove,
}: Readonly<HeaderItemRowProps>) {
  const handleHeaderTypeChange = (value: string) => {
    const type = value as HeaderType;
    onChange({
      type,
      header: type === "custom" ? "" : "Authorization",
      value: "",
      username: "",
      password: "",
    });
  };

  return (
    <div className="rounded-md border border-nb-gray-900 bg-nb-gray-920/30 overflow-hidden">
      <div className="flex flex-col gap-2 px-4 pt-2 pb-4 bg-nb-gray-920/30">
        <div className="flex items-center justify-between h-6 mt-0.5">
          <span className="text-xs font-normal text-nb-gray-200 flex items-center gap-2 min-w-0">
            <FileCode2Icon size={14} className={"shrink-0"} />
            <span className={"truncate"}>
              {item.existingSecret
                ? `Header ${index + 1} - ${item.header}`
                : `Header ${index + 1}`}
            </span>
          </span>
          {showRemove && (
            <Button variant="danger-text" size="xs" onClick={onRemove}>
              <MinusCircleIcon size={12} />
              Remove
            </Button>
          )}
        </div>
        {item.existingSecret ? (
          <div>
            <Input
              customPrefix={<span className="min-w-[38px]">Value</span>}
              type="password"
              showPasswordToggle={true}
              value={item.value}
              placeholder="••••••••"
              maxWidthClass="w-full"
              data-testid="header-existing-value"
              {...INPUT_PROPS}
              onChange={(e) => onChange({ value: e.target.value })}
            />
            <HelpText className={"mt-2 mb-0"}>
              Leave blank to keep the current value.
            </HelpText>
          </div>
        ) : (
          <>
            <div data-testid={"header-type-select"}>
              <SelectDropdown
                value={item.type}
                onChange={handleHeaderTypeChange}
                options={HEADER_TYPE_OPTIONS}
              />
            </div>

            {item.type === "basic" && (
              <div className="flex flex-col gap-2">
                <Input
                  customPrefix={<UserIcon size={16} />}
                  placeholder="Username"
                  maxWidthClass="w-full"
                  value={item.username}
                  onChange={(e) => onChange({ username: e.target.value })}
                  data-testid="header-basic-username"
                  {...INPUT_PROPS}
                />
                <Input
                  customPrefix={<KeyRoundIcon size={16} />}
                  placeholder="Password"
                  maxWidthClass="w-full"
                  value={item.password}
                  onChange={(e) => onChange({ password: e.target.value })}
                  type="password"
                  showPasswordToggle
                  data-testid="header-basic-password"
                  {...INPUT_PROPS}
                />
              </div>
            )}

            {item.type === "bearer" && (
              <Input
                customPrefix={"Bearer"}
                placeholder="e.g. eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9..."
                maxWidthClass="w-full"
                value={item.value}
                onChange={(e) => onChange({ value: e.target.value })}
                type="password"
                showPasswordToggle
                data-testid="header-bearer-value"
                {...INPUT_PROPS}
              />
            )}

            {item.type === "custom" && (
              <div className="flex flex-col gap-2">
                <Input
                  customPrefix={<span className="min-w-[38px]">Name</span>}
                  placeholder="e.g., X-API-Key"
                  maxWidthClass="w-full"
                  value={item.header}
                  onChange={(e) => onChange({ header: e.target.value })}
                  data-testid="header-custom-name"
                  {...INPUT_PROPS}
                />
                <Input
                  customPrefix={<span className="min-w-[38px]">Value</span>}
                  placeholder="e.g., AIiaSyDaGmWKa4JsXZ-HjGw7ISLn_3namBGewQe"
                  maxWidthClass="w-full"
                  value={item.value}
                  onChange={(e) => onChange({ value: e.target.value })}
                  type="password"
                  showPasswordToggle
                  data-testid="header-custom-value"
                  {...INPUT_PROPS}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
