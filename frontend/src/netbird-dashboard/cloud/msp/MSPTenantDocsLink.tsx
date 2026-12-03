// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import InlineLink from "@nb/components/InlineLink";
import { ExternalLinkIcon } from "lucide-react";
import * as React from "react";

export const MSPTenantDocsLink = () => {
  return (
    <>
      Learn more about
      <InlineLink
        href={"https://docs.netbird.io/how-to/msp-portal"}
        target={"_blank"}
      >
        MSP Portal
        <ExternalLinkIcon size={12} />
      </InlineLink>
    </>
  );
};
