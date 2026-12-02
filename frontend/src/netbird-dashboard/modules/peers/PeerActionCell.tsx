// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import {
  MonitorIcon,
  MoreVertical,
  ShieldOff,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { Peer } from "@/lib/types";

type Props = {
  peer: Peer;
  onRevokeBypass?: () => void;
  onDelete?: () => void;
};

export default function PeerActionCell({
  peer,
  onRevokeBypass,
  onDelete,
}: Readonly<Props>) {
  const navigate = useNavigate();

  return (
    <div className={"flex justify-end pr-4 gap-3"}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          asChild={true}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          <Button
            variant={"secondary"}
            className={"!px-3 dark:border"}
            border={0}
            aria-label={"Peer actions"}
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          <DropdownMenuItem
            onClick={() => navigate(`/peers/${encodeURIComponent(peer.id)}`)}
          >
            <div className={"flex gap-3 items-center"}>
              <MonitorIcon size={14} className={"shrink-0"} />
              View Details
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              navigate(`/troubleshoot?peer=${encodeURIComponent(peer.id)}`)
            }
          >
            <div className={"flex gap-3 items-center"}>
              <Stethoscope size={14} className={"shrink-0"} />
              Diagnose
            </div>
          </DropdownMenuItem>

          {onRevokeBypass && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onRevokeBypass}>
                <div className={"flex gap-3 items-center"}>
                  <ShieldOff size={14} className={"shrink-0"} />
                  Revoke Bypass
                </div>
              </DropdownMenuItem>
            </>
          )}

          {onDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} variant={"danger"}>
                <div className={"flex gap-3 items-center"}>
                  <Trash2 size={14} className={"shrink-0"} />
                  Delete
                </div>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
