// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { MinusCircle } from "lucide-react";
import Button from "@nb/components/Button";

type Props = {
  onRemove: () => void;
  disabled?: boolean;
};

export function GroupDetailsRemoveCell({ onRemove, disabled }: Props) {
  return (
    <div
      className={"flex justify-end pr-4"}
      onClick={(e) => e.stopPropagation()}
    >
      <Button
        variant={"default-outline"}
        size={"sm"}
        disabled={disabled}
        onClick={() => onRemove()}
      >
        <MinusCircle size={14} />
        Remove
      </Button>
    </div>
  );
}
