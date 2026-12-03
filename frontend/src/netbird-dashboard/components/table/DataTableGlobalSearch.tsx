// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import { Input } from "@nb/components/Input";
import { useDebounce } from "@nb/hooks/useDebounce";
import { Search } from "lucide-react";
import React, { useEffect, useState } from "react";

interface Props extends React.InputHTMLAttributes<HTMLInputElement> {
  setGlobalSearch: (value: string) => void;
  globalSearch?: string;
  className?: string;
  isLoading?: boolean;
  onClick?: () => void;
  debounce?: boolean;
}

export default function DataTableGlobalSearch({
  setGlobalSearch,
  globalSearch,
  className = "min-w-[300px] max-w-[400px] grow",
  isLoading,
  onClick,
  debounce = true,
  ...props
}: Readonly<Props>) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [inputValue, setInputValue] = useState(globalSearch || "");
  const debouncedValue = useDebounce(inputValue, 800);

  useEffect(() => {
    if (debounce) setGlobalSearch(debouncedValue);
  }, [debouncedValue]);

  useEffect(() => {
    // Coalesce undefined → "" so a reset also clears the visible input text.
    const next = globalSearch ?? "";
    if (next !== inputValue) {
      setInputValue(next);
    }
  }, [globalSearch]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (debounce) setInputValue(e.target.value);
    else setGlobalSearch(e.target.value);
  };

  return (
    <Input
      {...props}
      data-testid="table-search-input"
      ref={ref}
      onFocus={(e) => {
        if (onClick) {
          e.preventDefault();
          e.stopPropagation();
          onClick?.();
        }
      }}
      icon={<Search size={15} />}
      value={debounce ? inputValue : (globalSearch ?? "")}
      onChange={handleChange}
      maxWidthClass={className}
      disabled={false}
    />
  );
}
