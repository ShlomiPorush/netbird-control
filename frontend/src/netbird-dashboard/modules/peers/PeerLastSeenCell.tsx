// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { History } from "lucide-react";
import type { Peer } from "@/lib/types";
import { SessionTag } from "@/components/peers/SessionTag";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import LastTimeRow from "@nb/modules/common-table-rows/LastTimeRow";

type Props = {
  peer: Peer;
};
export default function PeerLastSeenCell({ peer }: Props) {
  return (
    <div className={"flex flex-col items-start"}>
      {peer.connected ? (
        <div
          className={
            "flex items-center whitespace-nowrap gap-2 text-nb-gray-300 dark:text-neutral-300 hover:text-nb-gray-100 dark:hover:text-neutral-100 transition-all py-2 px-3 rounded-md"
          }
        >
          <>
            <History size={14} />
            just now
          </>
        </div>
      ) : peer.last_seen ? (
        <LastTimeRow date={peer.last_seen} />
      ) : (
        <EmptyRow />
      )}
      <SessionTag peer={peer} className={"ml-3 -mt-1 mb-1"} />
    </div>
  );
}
