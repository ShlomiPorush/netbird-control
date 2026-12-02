// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { TabsTrigger } from "@nb/components/Tabs";
import { ShieldCheck } from "lucide-react";
import * as React from "react";

type Props = {
  disabled?: boolean;
};

export const PostureCheckTabTrigger = ({ disabled = false }: Props) => {
  return (
    <TabsTrigger value={"posture_checks"} disabled={disabled}>
      <ShieldCheck size={16} />
      Posture Checks
    </TabsTrigger>
  );
};
