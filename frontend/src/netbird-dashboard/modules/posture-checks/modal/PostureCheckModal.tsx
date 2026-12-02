// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Input } from "@nb/components/Input";
import { Label } from "@nb/components/Label";
import { Modal, ModalContent, ModalFooter } from "@nb/components/modal/Modal";
import ModalHeader from "@nb/components/modal/ModalHeader";
import Paragraph from "@nb/components/Paragraph";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nb/components/Tabs";
import { Textarea } from "@nb/components/Textarea";
import { cn } from "@nb/utils/helpers";
import { ExternalLinkIcon, LayoutList, ShieldCheck, Text } from "lucide-react";
import { useState } from "react";
import { PostureCheckCertificate } from "@nb/modules/posture-checks/checks/PostureCheckCertificate";
import { PostureCheckGeoLocation } from "@nb/modules/posture-checks/checks/PostureCheckGeoLocation";
import { PostureCheckNetBirdVersion } from "@nb/modules/posture-checks/checks/PostureCheckNetBirdVersion";
import { PostureCheckOperatingSystem } from "@nb/modules/posture-checks/checks/PostureCheckOperatingSystem";
import { PostureCheckPeerNetworkRange } from "@nb/modules/posture-checks/checks/PostureCheckPeerNetworkRange";
import { PostureCheckProcess } from "@nb/modules/posture-checks/checks/PostureCheckProcess";
import {
  hasActiveCheck,
  type KnownCheckKey,
  withCheck,
} from "@/components/policies/postureCheckKinds";
import { useSavePostureCheck } from "@/lib/mutations";
import type { PostureCheck, PostureChecks } from "@/lib/types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  postureCheck?: PostureCheck;
};

export default function PostureCheckModal({
  open,
  onOpenChange,
  postureCheck,
}: Props) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} key={open ? 1 : 0}>
      {open && (
        <PostureCheckModalContent
          postureCheck={postureCheck}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Modal>
  );
}

function PostureCheckModalContent({
  postureCheck,
  onClose,
}: {
  postureCheck?: PostureCheck;
  onClose: () => void;
}) {
  const save = useSavePostureCheck();
  const [name, setName] = useState(postureCheck?.name || "");
  const [description, setDescription] = useState(
    postureCheck?.description || "",
  );
  const [checks, setChecks] = useState<PostureChecks>(
    () => postureCheck?.checks || {},
  );
  const [error, setError] = useState("");

  const setCheck =
    <K extends KnownCheckKey>(key: K) =>
    (value: PostureChecks[K] | undefined) =>
      setChecks((current) => withCheck(current, key, value));

  const isAtLeastOneCheckEnabled = hasActiveCheck(checks);
  const canCreate =
    name.trim() !== "" && isAtLeastOneCheckEnabled && !save.isPending;

  const [tab, setTab] = useState("checks");

  const submit = async () => {
    setError("");
    try {
      await save.mutateAsync({
        id: postureCheck?.id,
        payload: {
          name: name.trim(),
          description: description.trim(),
          checks,
        },
      });
      onClose();
    } catch (e) {
      setError("Failed: " + (e as Error).message);
    }
  };

  return (
    <ModalContent
      maxWidthClass={cn("relative", "max-w-2xl")}
      showClose={true}
      data-testid={"posture-check-modal"}
    >
      <ModalHeader
        icon={<ShieldCheck size={19} />}
        title={postureCheck ? "Update Posture Check" : "Create Posture Check"}
        description={
          "Use posture checks to further restrict access in your network."
        }
        color={"netbird"}
      />

      <Tabs onValueChange={(v) => setTab(v)} defaultValue={tab} value={tab}>
        <TabsList justify={"start"} className={"px-8"}>
          <TabsTrigger value={"checks"}>
            <LayoutList size={16} />
            Checks
          </TabsTrigger>

          <TabsTrigger
            value={"general"}
            disabled={!isAtLeastOneCheckEnabled}
          >
            <Text
              size={16}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            Name & Description
          </TabsTrigger>
        </TabsList>

        <TabsContent value={"checks"} className={"pb-6 px-4 sm:px-8"}>
          <>
            <PostureCheckNetBirdVersion
              value={checks.nb_version_check}
              onChange={setCheck("nb_version_check")}
            />
            <PostureCheckGeoLocation
              value={checks.geo_location_check}
              onChange={setCheck("geo_location_check")}
            />
            <PostureCheckPeerNetworkRange
              value={checks.peer_network_range_check}
              onChange={setCheck("peer_network_range_check")}
            />
            <PostureCheckOperatingSystem
              value={checks.os_version_check}
              onChange={setCheck("os_version_check")}
            />
            <PostureCheckProcess
              value={checks.process_check}
              onChange={setCheck("process_check")}
            />
            <PostureCheckCertificate
              value={checks.certificate_check}
              onChange={setCheck("certificate_check")}
            />
            {error && (
              <p className={"mt-2 px-4 text-sm text-red-500"}>{error}</p>
            )}
          </>
        </TabsContent>
        <TabsContent value={"general"} className={"pb-8 px-8"}>
          <div className={"flex flex-col gap-6"}>
            <div>
              <Label>Name of the Posture Check</Label>
              <HelpText>
                Set an easily identifiable name for your posture check.
              </HelpText>
              <Input
                autoFocus={true}
                tabIndex={0}
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                placeholder={"e.g., NetBird Version > 0.25.0"}
                data-testid={"posture-check-name"}
              />
            </div>
            <div>
              <Label>Description (optional)</Label>
              <HelpText>
                Write a short description to add more context to this
                policy.
              </HelpText>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  "e.g., Check if the NetBird version is bigger than 0.25.0"
                }
                rows={3}
              />
            </div>
            {error && <p className={"text-sm text-red-500"}>{error}</p>}
          </div>
        </TabsContent>
      </Tabs>

      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink
              href={"https://docs.netbird.io/how-to/manage-posture-checks"}
              target={"_blank"}
            >
              Posture Checks
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          <>
            {tab == "checks" && (
              <Button variant={"secondary"} onClick={onClose}>
                Cancel
              </Button>
            )}

            {tab == "general" && (
              <Button variant={"secondary"} onClick={() => setTab("checks")}>
                Back
              </Button>
            )}

            {!postureCheck && tab == "checks" && (
              <Button
                variant={"primary"}
                onClick={() => setTab("general")}
                disabled={!isAtLeastOneCheckEnabled}
                data-testid={"posture-check-continue"}
              >
                Continue
              </Button>
            )}

            {((!postureCheck && tab == "general") || postureCheck) && (
              <Button
                variant={"primary"}
                disabled={!canCreate}
                onClick={() => void submit()}
                data-testid={"posture-check-save"}
              >
                {postureCheck ? "Save Changes" : "Create Posture Check"}
              </Button>
            )}
          </>
        </div>
      </ModalFooter>
    </ModalContent>
  );
}
