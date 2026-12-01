// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { useRef, useState } from "react";
import { copyText } from "@/components/ui/CopyButton";

export default function useCopyToClipboard<
  T extends HTMLElement = HTMLDivElement,
>(textToCopy?: string) {
  const wrapper = useRef<T>(null);
  const [copied, setCopied] = useState(false);
  const copyToClipboard = async (_description?: string) => {
    const copy = textToCopy ? textToCopy : wrapper.current?.innerText;
    if (!copy) return;
    try {
      if (!(await copyText(copy))) return;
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
