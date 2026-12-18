// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import MultipleDomains from "@nb/components/ui/MultipleDomains";
import React from "react";
import { NameserverGroup } from "@nb/interfaces/Nameserver";

type Props = {
  ns: NameserverGroup;
};
export default function NameserverMatchDomainsCell({ ns }: Props) {
  return (
    <div className={"flex gap-2"}>
      <MultipleDomains domains={ns.domains} />
    </div>
  );
}
