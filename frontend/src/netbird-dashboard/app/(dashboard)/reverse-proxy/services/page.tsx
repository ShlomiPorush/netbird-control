// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { usePortalElement } from "@nb/hooks/usePortalElement";
import { AlertTriangle, ExternalLinkIcon, Power } from "lucide-react";
import { useMemo, useState } from "react";
import PageContainer from "@nb/layouts/PageContainer";
import ReverseProxyTable from "@nb/modules/reverse-proxy/table/ReverseProxyTable";
import type { ReverseProxyRowActions } from "@nb/modules/reverse-proxy/table/ReverseProxyActionCell";
import ReverseProxyModal, {
  type ServiceTab,
} from "@nb/modules/reverse-proxy/ReverseProxyModal";
import ExposeDockerModal from "@/components/proxy/ExposeDockerModal";
import {
  proxyPageState,
  ProxyNotAvailable,
  ProxyUnreachableCallout,
  useProxyStatusRefresh,
} from "@/components/proxy/ProxyPageStates";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useDeleteProxyService, useUpdateProxyService } from "@/lib/mutations";
import {
  deleteServiceConfirm,
  leftoverResourcesNotice,
  toggleResultNotice,
  toggleServiceConfirm,
} from "@/lib/proxyPages";
import { useProxyServiceStats, useReverseProxyStatus } from "@/lib/queries";

const REVERSE_PROXY_DOCS_LINK = "https://docs.netbird.io/manage/reverse-proxy";

export default function ReverseProxyServicesPage() {
  const status = useReverseProxyStatus();
  const state = proxyPageState(status);
  const services = status.data?.services ?? [];
  const clusters = status.data?.clusters ?? [];
  const { refresh, refreshing } = useProxyStatusRefresh();
  const statsQ = useProxyServiceStats();
  const statsById = useMemo(
    () => new Map((statsQ.data || []).map((s) => [s.serviceId, s])),
    [statsQ.data],
  );
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  const [adding, setAdding] = useState(false);
  const [exposing, setExposing] = useState(false);
  const [editing, setEditing] = useState<{
    id: string;
    tab?: ServiceTab;
  } | null>(null);
  const confirm = useConfirm();
  const { mutateAsync: updateService } = useUpdateProxyService();
  const { mutateAsync: deleteService } = useDeleteProxyService();

  const actions = useMemo<ReverseProxyRowActions>(
    () => ({
      onEdit: (s, tab) => setEditing({ id: s.id, tab }),
      onToggle: async (s) => {
        if (
          !(await confirm({
            ...toggleServiceConfirm(s),
            icon: <Power size={18} />,
          }))
        )
          return;
        const patch = { domain: s.domain, enabled: s.enabled === false };
        let leftover: ReturnType<typeof toggleResultNotice> = null;
        try {
          leftover = toggleResultNotice(
            patch,
            await updateService({ id: s.id, patch }),
          );
        } catch (e) {
          await confirm({
            title: "Update Failed",
            message: (e as Error).message,
            confirmText: "OK",
            danger: false,
            icon: <AlertTriangle size={18} />,
          });
          return;
        }
        if (leftover)
          await confirm({ ...leftover, icon: <AlertTriangle size={18} /> });
      },
      onDelete: async (s) => {
        if (!(await confirm(deleteServiceConfirm(s)))) return;
        let leftover: ReturnType<typeof leftoverResourcesNotice> = null;
        try {
          leftover = leftoverResourcesNotice(
            (await deleteService(s.id)).failedResources,
          );
        } catch (e) {
          await confirm({
            title: "Delete Failed",
            message: (e as Error).message,
            confirmText: "OK",
            danger: false,
            icon: <AlertTriangle size={18} />,
          });
          return;
        }
        if (leftover)
          await confirm({ ...leftover, icon: <AlertTriangle size={18} /> });
      },
    }),
    [confirm, updateService, deleteService],
  );

  const showTable =
    state === "loading" ||
    state === "ready" ||
    (state === "unreachable" && services.length > 0);

  return (
    <PageContainer>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>Services</h1>
        <Paragraph>
          Expose services securely through NetBird&apos;s reverse proxy.{" "}
          <InlineLink href={REVERSE_PROXY_DOCS_LINK} target={"_blank"}>
            Learn more
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      {state === "unreachable" && (
        <ProxyUnreachableCallout onRefresh={refresh} refreshing={refreshing} />
      )}
      {state === "unavailable" && <ProxyNotAvailable />}

      {showTable && (
        <ReverseProxyTable
          services={services}
          clusters={clusters}
          statsById={statsById}
          isLoading={state === "loading"}
          actions={actions}
          onAdd={() => setAdding(true)}
          onExpose={() => setExposing(true)}
          onRefresh={() => {
            refresh().then(() => statsQ.refetch());
          }}
          headingTarget={portalTarget}
        />
      )}

      {adding && (
        <ReverseProxyModal
          clusters={clusters}
          onClose={() => setAdding(false)}
        />
      )}
      {exposing && (
        <ExposeDockerModal
          clusters={clusters}
          onClose={() => setExposing(false)}
        />
      )}
      {editing && (
        <ReverseProxyModal
          key={editing.id}
          serviceId={editing.id}
          initialTab={editing.tab}
          clusters={clusters}
          onClose={() => setEditing(null)}
        />
      )}
    </PageContainer>
  );
}
