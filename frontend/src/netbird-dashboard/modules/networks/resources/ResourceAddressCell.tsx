// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import type { Resource } from "@/lib/types";

type Props = {
  resource: Resource;
};
export default function ResourceAddressCell({ resource }: Readonly<Props>) {
  return (
    <CopyToClipboardText
      message={`${resource.address} has been copied to your clipboard`}
    >
      <div
        className={
          "font-mono dark:text-nb-gray-300 pt-1 flex gap-2 items-center text-[.82rem] break-all"
        }
      >
        {resource.address}
      </div>
    </CopyToClipboardText>
  );
}
