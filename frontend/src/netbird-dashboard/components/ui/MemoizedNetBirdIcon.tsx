// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import * as React from "react";
import { memo } from "react";
import NetBirdIcon from "@nb/assets/icons/NetBirdIcon";

const MemoizedNetBirdIcon = () => {
  return <NetBirdIcon size={14} />;
};

export default memo(MemoizedNetBirdIcon);
