// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import FancyToggleSwitch from "@nb/components/FancyToggleSwitch";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import { ModalClose, ModalFooter } from "@nb/components/modal/Modal";
import Paragraph from "@nb/components/Paragraph";
import { RadioGroup, RadioGroupItem } from "@nb/components/RadioGroup";
import {
  SelectDropdown,
  SelectOption,
} from "@nb/components/select/SelectDropdown";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import { IconMathEqualGreater } from "@tabler/icons-react";
import { validator } from "@nb/utils/helpers";
import { isEmpty } from "lodash";
import {
  Disc3Icon,
  ExternalLinkIcon,
  FileCog,
  GalleryHorizontalEnd,
  ShieldCheck,
  ShieldXIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import AndroidIcon from "@nb/assets/icons/AndroidIcon";
import AppleIcon from "@nb/assets/icons/AppleIcon";
import IOSIcon from "@nb/assets/icons/IOSIcon";
import { LinuxIcon } from "@nb/assets/icons/LinuxIcon";
import WindowsIcon from "@nb/assets/icons/WindowsIcon";
import { OperatingSystem } from "@nb/interfaces/OperatingSystem";
import { PostureCheckCard } from "@nb/modules/posture-checks/ui/PostureCheckCard";
import type { OsVersionCheck } from "@/lib/types";

type Props = {
  value?: OsVersionCheck;
  onChange: (value: OsVersionCheck | undefined) => void;
  disabled?: boolean;
};

const windowsKernelVersions: SelectOption[] = [
  { value: "10.0", label: "Windows 10" },
  { value: "10.0.2", label: "Windows 11" },
];

const iOSVersions: SelectOption[] = [
  { value: "14.0", label: "iOS 14.x" },
  { value: "15.0", label: "iOS 15.x" },
  { value: "16.0", label: "iOS 16.x" },
  { value: "17.0", label: "iOS 17.x" },
  { value: "18.0", label: "iOS 18.x" },
  { value: "26.0", label: "iOS 26.x" },
  { value: "27.0", label: "iOS 27.x" },
];

const macOSVersions: SelectOption[] = [
  { value: "10.10", label: "OS X Yosemite" },
  { value: "10.11", label: "OS X El Capitan" },
  { value: "10.12", label: "macOS Sierra" },
  { value: "10.13", label: "macOS High Sierra" },
  { value: "10.14", label: "macOS Mojave" },
  { value: "10.15", label: "macOS Catalina" },
  { value: "11.0", label: "macOS Big Sur" },
  { value: "12.0", label: "macOS Monterey" },
  { value: "13.0", label: "macOS Ventura" },
  { value: "14.0", label: "macOS Sonoma" },
  { value: "15.0", label: "macOS Sequoia" },
  { value: "26.0", label: "macOS Tahoe" },
  { value: "27.0", label: "macOS Golden Gate" },
];

const androidVersions: SelectOption[] = [
  { value: "8.0", label: "Android Oreo" },
  { value: "9.0", label: "Android Pie" },
  { value: "10", label: "Android 10" },
  { value: "11", label: "Android 11" },
  { value: "12", label: "Android 12" },
  { value: "13", label: "Android 13" },
  { value: "14", label: "Android 14" },
  { value: "15", label: "Android 15" },
  { value: "16", label: "Android 16" },
  { value: "17", label: "Android 17" },
];

type Platform = keyof OsVersionCheck;

type PlatformDraft = {
  allow: "allow" | "block";
  allOrMin: "all" | "min";
  version: string;
  useCustomVersion: boolean;
  edited: boolean;
};

const PLATFORMS: Platform[] = ["linux", "windows", "darwin", "ios", "android"];

const VERSION_LISTS: Record<Platform, SelectOption[] | undefined> = {
  linux: undefined,
  windows: windowsKernelVersions,
  darwin: macOSVersions,
  ios: iOSVersions,
  android: androidVersions,
};

const storedVersion = (check: OsVersionCheck, platform: Platform) => {
  if (platform === "linux") return check.linux?.min_kernel_version;
  if (platform === "windows") return check.windows?.min_kernel_version;
  return check[platform]?.min_version;
};

const draftFor = (
  check: OsVersionCheck | undefined,
  platform: Platform,
): PlatformDraft => {
  const allowAll: PlatformDraft = {
    allow: "allow",
    allOrMin: "all",
    version: "",
    useCustomVersion: false,
    edited: false,
  };
  if (!check) return allowAll;
  if (!check[platform]) return { ...allowAll, allow: "block" };
  const version = storedVersion(check, platform) ?? "";
  if (version === "" || version === "0") return allowAll;
  const versionList = VERSION_LISTS[platform];
  return {
    ...allowAll,
    allOrMin: "min",
    version,
    useCustomVersion:
      !!versionList && !versionList.map((v) => v.value).includes(version),
  };
};

const draftError = (draft: PlatformDraft) => {
  if (!draft.edited || draft.allow === "block" || draft.allOrMin === "all")
    return "";
  if (draft.version.trim() === "") return "Please enter a version";
  if (!validator.isValidVersion(draft.version.trim()))
    return "Please enter a valid version, e.g., 0.2, 0.2.0, 0.2.0-alpha.1";
  return "";
};

const buildOsCheck = (
  drafts: Record<Platform, PlatformDraft>,
  value: OsVersionCheck | undefined,
): OsVersionCheck => {
  const osCheck: OsVersionCheck = {};
  for (const platform of PLATFORMS) {
    const draft = drafts[platform];
    if (!draft.edited && value) {
      if (value[platform])
        Object.assign(osCheck, { [platform]: value[platform] });
      continue;
    }
    if (draft.allow === "block") continue;
    const version = draft.allOrMin === "all" ? "0" : draft.version.trim();
    if (platform === "linux" || platform === "windows") {
      osCheck[platform] = { min_kernel_version: version };
    } else {
      osCheck[platform] = { min_version: version };
    }
  }
  return osCheck;
};

export const PostureCheckOperatingSystem = ({
  value,
  onChange,
  disabled,
}: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <PostureCheckCard
      open={open}
      setOpen={setOpen}
      key={open ? 1 : 0}
      icon={<Disc3Icon size={16} />}
      title={"Operating System"}
      modalWidthClass={"max-w-xl"}
      description={
        "Restrict access in your network based on the operating system."
      }
      iconClass={"bg-gradient-to-tr from-[#616E79] to-[#7C8994] dark:to-[#A3ADB5]"}
      active={!!value}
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

const CheckContent = ({ value, onChange, disabled }: Props) => {
  const [tab] = useState(String(OperatingSystem.LINUX));

  const [drafts, setDrafts] = useState<Record<Platform, PlatformDraft>>(() => ({
    linux: draftFor(value, "linux"),
    windows: draftFor(value, "windows"),
    darwin: draftFor(value, "darwin"),
    ios: draftFor(value, "ios"),
    android: draftFor(value, "android"),
  }));

  const updateDraft = (
    platform: Platform,
    next: Partial<PlatformDraft>,
    changesCheck: boolean,
  ) =>
    setDrafts((current) => ({
      ...current,
      [platform]: {
        ...current[platform],
        ...next,
        edited: current[platform].edited || changesCheck,
      },
    }));

  const hasError = useMemo(
    () => PLATFORMS.some((platform) => draftError(drafts[platform]) !== ""),
    [drafts],
  );

  const osCheck = useMemo(() => buildOsCheck(drafts, value), [drafts, value]);
  const allBlocked = isEmpty(osCheck);

  const save = () => {
    if (allBlocked) return;
    onChange(osCheck);
  };

  const tabProps = (platform: Platform) => ({
    draft: drafts[platform],
    versionList: VERSION_LISTS[platform],
    onChange: (next: Partial<PlatformDraft>) =>
      updateDraft(platform, next, true),
    onUseCustomVersionChange: (useCustomVersion: boolean) =>
      updateDraft(platform, { useCustomVersion }, false),
    disabled,
  });

  return (
    <>
      <Tabs defaultValue={tab}>
        <TabsList justify={"start"} className={"px-8 overflow-x-auto"}>
          <TabsTrigger value={String(OperatingSystem.LINUX)}>
            <LinuxIcon
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            Linux
          </TabsTrigger>
          <TabsTrigger value={String(OperatingSystem.WINDOWS)}>
            <WindowsIcon
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            Windows
          </TabsTrigger>
          <TabsTrigger value={String(OperatingSystem.APPLE)}>
            <AppleIcon
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            macOS
          </TabsTrigger>
          <TabsTrigger value={String(OperatingSystem.IOS)}>
            <IOSIcon
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            iOS
          </TabsTrigger>
          <TabsTrigger value={String(OperatingSystem.ANDROID)}>
            <AndroidIcon
              className={
                "fill-nb-gray-500 group-data-[state=active]/trigger:fill-netbird transition-all"
              }
            />
            Android
          </TabsTrigger>
        </TabsList>
        <TabsContent value={String(OperatingSystem.LINUX)} className={"px-8"}>
          <OperatingSystemTab {...tabProps("linux")} os={OperatingSystem.LINUX} />
        </TabsContent>
        <TabsContent value={String(OperatingSystem.WINDOWS)} className={"px-8"}>
          <OperatingSystemTab
            {...tabProps("windows")}
            os={OperatingSystem.WINDOWS}
          />
        </TabsContent>
        <TabsContent value={String(OperatingSystem.APPLE)} className={"px-8"}>
          <OperatingSystemTab {...tabProps("darwin")} os={OperatingSystem.APPLE} />
        </TabsContent>
        <TabsContent value={String(OperatingSystem.IOS)} className={"px-8"}>
          <OperatingSystemTab {...tabProps("ios")} os={OperatingSystem.IOS} />
        </TabsContent>
        <TabsContent value={String(OperatingSystem.ANDROID)} className={"px-8"}>
          <OperatingSystemTab
            {...tabProps("android")}
            os={OperatingSystem.ANDROID}
          />
        </TabsContent>
      </Tabs>
      {allBlocked ? (
        <div
          className={"px-8 pt-4 pb-2 text-xs text-red-500"}
          role={"alert"}
          data-testid={"os-all-blocked"}
        >
          Allow at least one operating system, or turn this check off.
        </div>
      ) : (
        <div className={"h-6"}></div>
      )}
      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink
              href={
                "https://docs.netbird.io/how-to/manage-posture-checks#operating-system-version-check"
              }
              target={"_blank"}
            >
              Operating System Check
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"}>Cancel</Button>
          </ModalClose>
          <Button
            disabled={hasError || allBlocked || disabled}
            variant={"primary"}
            onClick={save}
            data-testid={"os-save"}
          >
            Save
          </Button>
        </div>
      </ModalFooter>
    </>
  );
};

type OperatingSystemTabProps = {
  draft: PlatformDraft;
  onChange: (next: Partial<PlatformDraft>) => void;
  onUseCustomVersionChange: (useCustomVersion: boolean) => void;
  versionList?: SelectOption[];
  os: OperatingSystem;
  disabled?: boolean;
};

const allOrMinOptions = [
  {
    label: "All versions",
    value: "all",
    icon: GalleryHorizontalEnd,
  },
  {
    label: "Equal or greater than",
    value: "min",
    icon: IconMathEqualGreater,
  },
] as SelectOption[];

export const OperatingSystemTab = ({
  draft,
  onChange,
  onUseCustomVersionChange,
  versionList,
  os,
  disabled,
}: OperatingSystemTabProps) => {
  const changeAllow = (allow: string) => {
    onChange({
      allow: allow === "block" ? "block" : "allow",
      allOrMin: "all",
      version: "",
      useCustomVersion: false,
    });
  };

  const changeAllOrMin = (option: string) => {
    if (option === "all") {
      onChange({ allOrMin: "all", version: "" });
    } else if (draft.version === "" && versionList && !draft.useCustomVersion) {
      onChange({
        allOrMin: "min",
        version: versionList[versionList.length - 1].value,
      });
    } else {
      onChange({ allOrMin: "min" });
    }
  };

  const prefix =
    os === OperatingSystem.LINUX || os === OperatingSystem.WINDOWS
      ? "Kernel Version"
      : "Version";

  const versionError = draftError(draft);
  const blocked = draft.allow === "block";
  const allVersions = draft.allOrMin === "all";

  return (
    <div className={""}>
      <div
        className={
          "flex flex-col sm:flex-row justify-between items-start gap-4 sm:gap-10"
        }
      >
        <div>
          <Label>Allow or Block</Label>
          <HelpText>
            Choose whether you want to allow or block the operating system.
          </HelpText>
        </div>
        <RadioGroup value={draft.allow} onChange={changeAllow}>
          <RadioGroupItem value={"allow"} variant={"green"}>
            <ShieldCheck size={14} />
            Allow
          </RadioGroupItem>
          <RadioGroupItem value={"block"} variant={"red"}>
            <ShieldXIcon size={14} />
            Block
          </RadioGroupItem>
        </RadioGroup>
      </div>
      <div className={"gap-4 items-start grid grid-cols-1 sm:grid-cols-2 mt-3"}>
        <SelectDropdown
          value={draft.allOrMin}
          onChange={changeAllOrMin}
          options={allOrMinOptions}
          disabled={blocked || disabled}
          data-testid={"os-mode"}
        />
        {versionList && !draft.useCustomVersion ? (
          <SelectDropdown
            value={draft.version || "0"}
            showSearch={true}
            placeholder={"Select version..."}
            onChange={(version) => onChange({ version })}
            options={versionList}
            disabled={allVersions || blocked || disabled}
          />
        ) : (
          <Input
            value={draft.version}
            customPrefix={prefix}
            placeholder={"e.g., 6.0.0"}
            error={versionError}
            errorTooltip={true}
            disabled={allVersions || blocked || disabled}
            data-testid={"os-version-input"}
            onChange={(v) => {
              onChange({ version: v.target.value });
            }}
          />
        )}
      </div>
      {os !== OperatingSystem.LINUX && (
        <div className={"mt-4"}>
          <FancyToggleSwitch
            disabled={blocked || allVersions || disabled}
            value={draft.useCustomVersion}
            onChange={onUseCustomVersionChange}
            label={
              <>
                <FileCog size={14} />
                Use custom version number
              </>
            }
            helpText={"Use a custom version number if you need more control."}
          />
        </div>
      )}
    </div>
  );
};
