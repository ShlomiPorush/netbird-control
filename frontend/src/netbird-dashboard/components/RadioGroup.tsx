// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import { cn } from "@nb/utils/helpers";
import * as React from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
};

type RadioGroupState = {
  name: string;
  value: string;
  onChange: (value: string) => void;
};

const RadioGroupContext = React.createContext<RadioGroupState | null>(null);

export const RadioGroup = ({ value, onChange, children }: Props) => {
  const name = React.useId();
  const state = React.useMemo(
    () => ({ name, value, onChange }),
    [name, value, onChange],
  );
  return (
    <div
      role={"radiogroup"}
      className={
        "flex shrink-0 bg-neutral-100 dark:bg-nb-gray-900 rounded-md border border-nb-gray-700 text-sm items-center justify-center p-1"
      }
    >
      <RadioGroupContext.Provider value={state}>
        {children}
      </RadioGroupContext.Provider>
    </div>
  );
};
export const RadioGroupItems = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  return <div className={"flex w-full bg-neutral-100 dark:bg-nb-gray-900"}>{children}</div>;
};

export const RadioGroupItem = ({
  value,
  children,
  variant = "default",
}: {
  value: string;
  children?: React.ReactNode;
  variant?: "default" | "red" | "green";
}) => {
  const group = React.useContext(RadioGroupContext);
  const checked = group?.value === value;
  return (
    <label
      data-state={checked ? "checked" : "unchecked"}
      className={cn(
        variant === "default" &&
          "data-[state=checked]:bg-white data-[state=checked]:text-neutral-900 data-[state=checked]:shadow-sm dark:data-[state=checked]:bg-nb-gray-600 dark:data-[state=checked]:text-nb-gray-100 dark:data-[state=checked]:shadow-none",
        variant === "red" &&
          "data-[state=checked]:bg-red-100 data-[state=checked]:text-red-700 dark:data-[state=checked]:bg-red-800 dark:data-[state=checked]:text-red-200",
        variant === "green" &&
          "data-[state=checked]:bg-green-100 data-[state=checked]:text-green-700 dark:data-[state=checked]:bg-green-800 dark:data-[state=checked]:text-green-200",
        "text-neutral-600 hover:text-neutral-900 dark:text-nb-gray-500 dark:hover:text-nb-gray-400",
        "cursor-pointer relative transition-all w-full py-1.5 px-5 rounded-md h-full flex items-center text-sm gap-1 text-center justify-center whitespace-nowrap",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-netbird-400/50",
      )}
    >
      <input
        type={"radio"}
        className={"sr-only"}
        name={group?.name}
        value={value}
        checked={checked}
        onChange={() => group?.onChange(value)}
      />
      {children ? children : <div className={"h-3"}></div>}
    </label>
  );
};
