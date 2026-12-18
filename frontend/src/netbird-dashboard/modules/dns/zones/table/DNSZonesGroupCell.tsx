// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import { useState } from "react";
import { DNSZone } from "@nb/interfaces/DNS";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import GroupsRow from "@nb/modules/common-table-rows/GroupsRow";
import { useDNSZones } from "@nb/modules/dns/zones/DNSZonesProvider";

type Props = {
  zone: DNSZone;
};

export const DNSZonesGroupCell = ({ zone }: Props) => {
  const { busy, updateZone } = useDNSZones();
  const [modal, setModal] = useState(false);

  const handleSave = async (groupIds: string[]) => {
    await updateZone(zone, { distribution_groups: groupIds });
    setModal(false);
  };

  if (!zone?.distribution_groups) return <EmptyRow />;

  return (
    <GroupsRow
      label={"Distribution Groups"}
      description={
        "Advertise this zone to peers that belong to the following groups"
      }
      groups={zone.distribution_groups}
      hideAllGroup={false}
      disabled={busy}
      onSave={handleSave}
      modal={modal}
      setModal={setModal}
    />
  );
};
