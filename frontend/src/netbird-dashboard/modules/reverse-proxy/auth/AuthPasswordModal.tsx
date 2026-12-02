// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import { Input } from "@nb/components/Input";
import { Modal, ModalClose, ModalContent } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import { useState } from "react";
import { GradientFadedBackground } from "@nb/components/ui/GradientFadedBackground";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isEnabled: boolean;
  onSave: (password: string | undefined) => void;
  onRemove: () => void;
};

export default function AuthPasswordModal({
  open,
  onOpenChange,
  isEnabled,
  onSave,
  onRemove,
}: Readonly<Props>) {
  const [password, setPassword] = useState("");
  const isEditing = isEnabled;
  const canSave = isEditing || !!password.trim();

  const handleSave = () => {
    if (!canSave) return;
    onOpenChange(false);
    onSave(password.trim() || undefined);
  };

  const handleRemove = () => {
    onOpenChange(false);
    onRemove();
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent maxWidthClass="max-w-md">
        <ModalHeader
          title="Password"
          description="Require a password to access this service."
        />

        <GradientFadedBackground />

        <div className="px-8">
          <Input
            type="password"
            value={password}
            name={"service-password"}
            data-testid={"password-input"}
            showPasswordToggle={true}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isEditing ? "**********" : "Enter password..."}
            autoComplete="new-password"
            data-1p-ignore
            data-lpignore="true"
            data-form-type="other"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSave();
            }}
          />
          {isEditing && (
            <HelpText className={"mt-2 mb-0"}>
              Leave blank to keep the current password.
            </HelpText>
          )}
          <div className="flex gap-3 w-full justify-between mt-6">
            {isEditing ? (
              <>
                <Button variant="danger-text" data-testid="remove-password" onClick={handleRemove}>
                  Remove
                </Button>
                <div className="flex gap-3">
                  <ModalClose asChild>
                    <Button variant="secondary">Cancel</Button>
                  </ModalClose>
                  <Button
                    variant="primary"
                    onClick={handleSave}
                    data-testid="submit-password"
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
                    data-testid="submit-password"
                  >
                    Add Password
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
