// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import { Modal } from "@nb/components/modal/Modal";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, PlusCircle } from "lucide-react";
import { memo, useState } from "react";
import { api } from "@/lib/api";
import SetupModal from "@nb/modules/setup-netbird-modal/SetupModal";

type AddMode = "user" | "server";

function AddPeerDropdown() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<AddMode | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const openMode = (next: AddMode) => {
    setMenuOpen(false);
    setMode(next);
  };

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant={"primary"}
            size={"sm"}
            className={"ml-auto"}
            data-testid={"add-peer-button"}
          >
            <PlusCircle size={16} />
            Add Peer
            <ChevronDown size={16} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={"end"}>
          <DropdownMenuItem onClick={() => openMode("user")}>
            User Device
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openMode("server")}>
            Server
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Modal
        open={mode !== null}
        onOpenChange={(open) => {
          if (open) return;
          setMode(null);
          api
            .post("/api/refresh")
            .catch(() => undefined)
            .then(() => queryClient.invalidateQueries({ queryKey: ["peers"] }));
        }}
      >
        {mode !== null && <SetupModal isUserDevice={mode === "user"} />}
      </Modal>
    </>
  );
}

export default memo(AddPeerDropdown);
