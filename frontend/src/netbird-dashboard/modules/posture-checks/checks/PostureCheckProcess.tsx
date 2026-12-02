// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import { ModalClose, ModalFooter } from "@nb/components/modal/Modal";
import Paragraph from "@nb/components/Paragraph";
import { cn, validator } from "@nb/utils/helpers";
import { uniqueId } from "lodash";
import {
  ExternalLinkIcon,
  MinusCircleIcon,
  PlusCircle,
  ServerCogIcon,
  TerminalIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import AppleIcon from "@nb/assets/icons/AppleIcon";
import WindowsIcon from "@nb/assets/icons/WindowsIcon";
import type { ProcessCheck } from "@/lib/types";
import { PostureCheckCard } from "@nb/modules/posture-checks/ui/PostureCheckCard";

type Props = {
  value?: ProcessCheck;
  onChange: (value: ProcessCheck | undefined) => void;
  disabled?: boolean;
};

export const PostureCheckProcess = ({ value, onChange, disabled }: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <PostureCheckCard
      open={open}
      setOpen={setOpen}
      key={open ? 1 : 0}
      active={!!value}
      title={"Process"}
      description={
        "Restrict access in your network based on running processes of a peer."
      }
      icon={<ServerCogIcon size={18} />}
      iconClass={"bg-gradient-to-tr from-[#616E79] to-[#7C8994] dark:to-[#A3ADB5]"}
      modalWidthClass={"max-w-xl"}
      onReset={() => onChange(undefined)}
    >
      <CheckContent
        value={value}
        onChange={(v) => {
          onChange(v);
          setOpen(false);
        }}
        disabled={disabled}
      />
    </PostureCheckCard>
  );
};

type ProcessPath = "linux_path" | "mac_path" | "windows_path";

type ProcessRow = {
  id: string;
  linux_path: string;
  mac_path: string;
  windows_path: string;
  edited?: ProcessPath[];
};

const isEditedPath = (p: ProcessRow, path: ProcessPath) =>
  !!p.edited?.includes(path) && p[path].trim() !== "";

const CheckContent = ({ value, onChange, disabled }: Props) => {
  const [processes, setProcesses] = useState<ProcessRow[]>(
    value?.processes
      ? value.processes.map((p) => {
          return {
            id: uniqueId("process"),
            linux_path: p?.linux_path || "",
            mac_path: p?.mac_path || "",
            windows_path: p?.windows_path || "",
          };
        })
      : [
          {
            id: uniqueId("process"),
            linux_path: "",
            mac_path: "",
            windows_path: "",
          },
        ],
  );

  const handleProcessChange = (
    id: string,
    linux_path: string,
    mac_path: string,
    windows_path: string,
  ) => {
    const newProcesses = processes.map((p) => {
      if (p.id !== id) return p;
      const edited = new Set(p.edited);
      if (linux_path !== p.linux_path) edited.add("linux_path");
      if (mac_path !== p.mac_path) edited.add("mac_path");
      if (windows_path !== p.windows_path) edited.add("windows_path");
      return { ...p, linux_path, mac_path, windows_path, edited: [...edited] };
    });
    setProcesses(newProcesses);
  };

  const removeProcess = (id: string) => {
    const newProcesses = processes.filter((p) => p.id !== id);
    setProcesses(newProcesses);
  };

  const addProcess = () => {
    setProcesses([
      ...processes,
      {
        id: uniqueId("process"),
        linux_path: "",
        mac_path: "",
        windows_path: "",
      },
    ]);
  };

  const pathErrors = useMemo(() => {
    if (processes && processes.length > 0) {
      return processes.map((p) => {
        return {
          id: p.id,
          errorMacPath: isEditedPath(p, "mac_path")
            ? validator.isValidUnixFilePath(p.mac_path.trim())
              ? ""
              : "Please enter a valid macOS file path"
            : "",
          errorLinuxPath: isEditedPath(p, "linux_path")
            ? validator.isValidUnixFilePath(p.linux_path.trim())
              ? ""
              : "Please enter a valid Unix file path"
            : "",
          errorWindowsPath: isEditedPath(p, "windows_path")
            ? validator.isValidWindowsFilePath(p.windows_path.trim())
              ? ""
              : "Please enter a valid Windows file path"
            : "",
        };
      });
    } else {
      return [];
    }
  }, [processes]);

  const hasErrorsOrIsEmpty = useMemo(() => {
    const hasOnlyEmptyPaths = !processes.some(
      (p) =>
        p.linux_path.trim() !== "" ||
        p.mac_path.trim() !== "" ||
        p.windows_path.trim() !== "",
    );
    const hasPathErrors = pathErrors.some(
      (e) =>
        e.errorLinuxPath !== "" ||
        e.errorMacPath !== "" ||
        e.errorWindowsPath !== "",
    );
    return hasOnlyEmptyPaths || hasPathErrors;
  }, [processes, pathErrors]);

  return (
    <>
      <div className={"flex flex-col px-8 gap-2 pb-6"}>
        <div className={"flex justify-between items-start gap-10 mt-2"}>
          <div>
            <Label>Processes</Label>
            <HelpText className={""}>
              Add the path of an executable file of the process. You can define
              a path for Linux, macOS and Windows. Peers will only be allowed to
              connect if the process is running on their system.
            </HelpText>
          </div>
        </div>
        {processes.length > 0 && (
          <div className={"mb-2 flex flex-col gap-4 w-full "}>
            {processes.map((p) => {
              return (
                <div key={p.id} className={"flex gap-2 items-center"}>
                  <div className={"w-full flex flex-col gap-1.5"}>
                    <Input
                      customPrefix={<TerminalIcon size={16} />}
                      placeholder={"/usr/local/bin/netbird"}
                      value={p.linux_path}
                      error={
                        pathErrors.find((e) => e.id === p.id)?.errorLinuxPath
                      }
                      errorTooltip={true}
                      errorTooltipPosition={"top-right"}
                      className={"w-full"}
                      onChange={(e) =>
                        handleProcessChange(
                          p.id,
                          e.target.value,
                          p?.mac_path || "",
                          p?.windows_path || "",
                        )
                      }
                      disabled={disabled}
                    />
                    <Input
                      customPrefix={
                        <AppleIcon
                          size={16}
                          className={cn(
                            pathErrors.find((e) => e.id === p.id)
                              ?.errorMacPath && "fill-red-500",
                          )}
                        />
                      }
                      placeholder={
                        "/Applications/NetBird.app/Contents/MacOS/netbird"
                      }
                      value={p.mac_path}
                      error={
                        pathErrors.find((e) => e.id === p.id)?.errorMacPath
                      }
                      errorTooltip={true}
                      errorTooltipPosition={"top-right"}
                      className={"w-full"}
                      onChange={(e) =>
                        handleProcessChange(
                          p.id,
                          p?.linux_path || "",
                          e.target.value,
                          p?.windows_path || "",
                        )
                      }
                      disabled={disabled}
                    />
                    <Input
                      customPrefix={
                        <WindowsIcon
                          size={16}
                          className={cn(
                            pathErrors.find((e) => e.id === p.id)
                              ?.errorWindowsPath && "fill-red-500",
                          )}
                        />
                      }
                      placeholder={`C:\\ProgramData\\NetBird\\netbird.exe`}
                      value={p.windows_path}
                      errorTooltip={true}
                      errorTooltipPosition={"top-right"}
                      error={
                        pathErrors.find((e) => e.id === p.id)?.errorWindowsPath
                      }
                      className={"w-full"}
                      onChange={(e) =>
                        handleProcessChange(
                          p.id,
                          p?.linux_path || "",
                          p?.mac_path || "",
                          e.target.value,
                        )
                      }
                      disabled={disabled}
                    />
                  </div>

                  <Button
                    className={"h-[42px]"}
                    variant={"default-outline"}
                    onClick={() => removeProcess(p.id)}
                    disabled={disabled}
                  >
                    <MinusCircleIcon size={15} />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        <Button
          variant={"dotted"}
          size={"sm"}
          onClick={addProcess}
          className={"mt-1"}
          disabled={disabled}
        >
          <PlusCircle size={16} />
          Add Process
        </Button>
      </div>
      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink
              href={
                "https://docs.netbird.io/how-to/manage-posture-checks#process-check"
              }
              target={"_blank"}
            >
              Process Check
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"}>Cancel</Button>
          </ModalClose>
          <Button
            variant={"primary"}
            disabled={hasErrorsOrIsEmpty || disabled}
            onClick={() => {
              onChange({
                processes: processes
                  .map((p) => ({
                    linux_path: p.linux_path.trim() || undefined,
                    mac_path: p.mac_path.trim() || undefined,
                    windows_path: p.windows_path.trim() || undefined,
                  }))
                  .filter((p) => p.linux_path || p.mac_path || p.windows_path),
              });
            }}
          >
            Save
          </Button>
        </div>
      </ModalFooter>
    </>
  );
};
