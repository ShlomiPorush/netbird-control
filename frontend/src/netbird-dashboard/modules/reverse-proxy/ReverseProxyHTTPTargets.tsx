// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nb/components/DropdownMenu";
import HelpText from "@nb/components/HelpText";
import { Label } from "@nb/components/Label";
import { ToggleSwitch } from "@nb/components/ToggleSwitch";
import { cn } from "@nb/utils/helpers";
import {
  ArrowRight,
  Edit,
  MinusCircleIcon,
  MoreVertical,
  PlusIcon,
} from "lucide-react";
import type { TargetDraft } from "@/lib/proxyEditor";
import ReverseProxyTargetAccessActionBadge from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetAccessActionBadge";

type Props = {
  targets: TargetDraft[];
  destination: (target: TargetDraft) => string;
  onEditTarget: (index: number) => void;
  onRemoveTarget: (index: number) => void;
  onToggleTargetEnabled: (index: number) => void;
  onAddTarget: () => void;
};

export default function ReverseProxyHTTPTargets({
  targets,
  destination,
  onEditTarget,
  onRemoveTarget,
  onToggleTargetEnabled,
  onAddTarget,
}: Readonly<Props>) {
  return (
    <div>
      <Label>HTTPS Targets</Label>
      <HelpText>
        Add one or more devices running your service or resources to make it
        publicly accessible.
      </HelpText>

      {targets.length > 0 && (
        <div
          className={
            "mt-3 mb-3 overflow-hidden border border-nb-gray-900 bg-nb-gray-920/30 py-1 px-1 rounded-md "
          }
        >
          <table className="w-full" data-testid="target-list">
            <tbody>
              {targets.map((target, index) => (
                <tr
                  key={index}
                  onClick={() => onEditTarget(index)}
                  className={cn(
                    "rounded-md hover:bg-nb-gray-900/30 cursor-pointer transition-all",
                    !target.enabled && "opacity-60",
                  )}
                  data-testid="target-row"
                >
                  <td className="py-2.5 pl-3 sm:pl-5 pr-2 align-middle">
                    <div className={"flex items-center gap-2"}>
                      <span className="text-[11px] leading-none font-mono px-2.5 py-2 rounded bg-nb-gray-900 text-nb-gray-300 inline-flex items-center">
                        {target.path
                          ? target.path.startsWith("/")
                            ? target.path
                            : `/${target.path}`
                          : "/"}
                      </span>
                      <ReverseProxyTargetAccessActionBadge
                        action={
                          target.accessAction === "inherit"
                            ? undefined
                            : target.accessAction
                        }
                      />
                    </div>
                  </td>
                  <td className="py-2.5 px-1 sm:px-4 align-middle">
                    <ArrowRight size={12} className="text-nb-gray-400" />
                  </td>
                  <td className="py-2.5 pr-2 align-middle max-w-0 w-full">
                    <span className="block truncate text-[0.76rem] text-nb-gray-200 font-mono">
                      {destination(target)}
                    </span>
                  </td>
                  <td className="py-2.5 pl-2 pr-2 sm:pr-4">
                    <div
                      className="flex items-center gap-2 justify-end"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ToggleSwitch
                        size="small"
                        checked={target.enabled}
                        onCheckedChange={() => onToggleTargetEnabled(index)}
                      />
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button variant="default-outline" className="!px-3" data-testid="target-row-actions">
                            <MoreVertical size={16} className="shrink-0" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          className="w-auto min-w-[200px]"
                          align="end"
                        >
                          <DropdownMenuItem
                            data-testid="edit-target"
                            onClick={() => onEditTarget(index)}
                          >
                            <div className="flex gap-3 items-center">
                              <Edit size={14} className="shrink-0" />
                              Edit Target
                            </div>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            data-testid="remove-target"
                            variant={"danger"}
                            onClick={() => onRemoveTarget(index)}
                          >
                            <div className="flex gap-3 items-center">
                              <MinusCircleIcon size={14} className="shrink-0" />
                              Remove Target
                            </div>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Button
        variant="dotted"
        className={cn("w-full mt-1", targets?.length > 0 && "mt-1")}
        size="sm"
        data-testid="add-target"
        onClick={onAddTarget}
      >
        <PlusIcon size={14} />
        Add Target
      </Button>
    </div>
  );
}
