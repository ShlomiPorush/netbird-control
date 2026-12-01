// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { useRef, useState } from "react";
import { copyText } from "@/components/ui/CopyButton";

export default function useCopyToClipboard(textToCopy?: string) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const copyToClipboard = async (_description?: string) => {
    const copy = textToCopy ? textToCopy : wrapper.current?.innerText;
    if (!copy) return;
    try {
      await copyText(copy);
      setCopied(true);

      const timeout = setTimeout(() => {
        setCopied(false);
        clearTimeout(timeout);
      }, 400);
    } catch (err) {
      return;
    }
  };

  return [wrapper, copyToClipboard, copied] as const;
}
