// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { PeerExpirationToggle } from "@nb/modules/peer/PeerExpirationToggle";
import { TimerResetIcon } from "lucide-react";
import { cn } from "@nb/utils/helpers";
import type { PeerDetail } from "@/lib/types";

type Props = {
  peer: PeerDetail;
};

export const PeerExpirationSettings = ({ peer }: Props) => {
  const loginExpiration = !!peer.login_expiration_enabled;

  return (
    <div>
      <PeerExpirationToggle
        value={loginExpiration}
        icon={<TimerResetIcon size={16} />}
      />
      <div
        className={cn(
          "border border-nb-gray-900 border-t-0 rounded-b-md bg-nb-gray-940 px-[1.28rem] pt-3 pb-5 flex flex-col gap-4 mx-[0.25rem]",
          !loginExpiration ? "opacity-50" : "bg-nb-gray-930/80",
        )}
      >
        <PeerExpirationToggle
          variant={"blank"}
          value={!!peer.inactivity_expiration_enabled}
          title={"Require login after disconnect"}
          description={
            "When enabled, peers must re-authenticate after disconnecting from management for a period of time."
          }
        />
      </div>
    </div>
  );
};
