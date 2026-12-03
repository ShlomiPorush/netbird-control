// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import { Modal, ModalClose, ModalContent } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import PinCodeInput from "@nb/components/PinCodeInput";
import { GradientFadedBackground } from "@nb/components/ui/GradientFadedBackground";
import { useState } from "react";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isEnabled: boolean;
  onSave: (pin: string | undefined) => void;
  onRemove: () => void;
};

export default function AuthPinModal({
  open,
  onOpenChange,
  isEnabled,
  onSave,
  onRemove,
}: Readonly<Props>) {
  const [pin, setPin] = useState("");
  const isEditing = isEnabled;
  const canSave = pin.length === 6 || (isEditing && pin.length === 0);

  const handleSave = () => {
    if (!canSave) return;
    onOpenChange(false);
    onSave(pin || undefined);
  };

  const handleRemove = () => {
    onOpenChange(false);
    onRemove();
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent maxWidthClass="max-w-md">
        <ModalHeader
          title="PIN Code"
          description="Require a numeric PIN code to access this service."
        />

        <GradientFadedBackground />

        <div className="px-8">
          <div className="flex justify-center" data-testid="pin-input">
            <PinCodeInput value={pin} onChange={setPin} type={"password"} />
          </div>
          {isEditing && (
            <HelpText className={"mt-3 mb-0 text-center"}>
              Leave blank to keep the current PIN.
            </HelpText>
          )}
          <div className="flex gap-3 w-full justify-between mt-6">
            {isEditing ? (
              <>
                <Button variant="danger-text" data-testid="remove-pin" onClick={handleRemove}>
                  Remove
                </Button>
                <div className="flex gap-3">
                  <ModalClose asChild>
                    <Button variant="secondary">Cancel</Button>
                  </ModalClose>
                  <Button
                    variant="primary"
                    onClick={handleSave}
                    disabled={!canSave}
                    data-testid="submit-pin"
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
                    data-testid="submit-pin"
                  >
                    Add PIN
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
