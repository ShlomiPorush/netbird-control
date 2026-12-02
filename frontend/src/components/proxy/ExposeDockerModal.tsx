import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Container,
  CornerDownLeft,
  GlobeIcon,
  LockKeyhole,
  PlusCircle,
  RefreshCw,
  Server,
  Settings,
  ShieldCheckIcon,
} from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import FancyToggleSwitch from '@nb/components/FancyToggleSwitch';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { Label } from '@nb/components/Label';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@nb/components/Tabs';
import ReverseProxyDomainInput from '@nb/modules/reverse-proxy/domain/ReverseProxyDomainInput';
import { useReverseProxyDomain } from '@nb/modules/reverse-proxy/domain/useReverseProxyDomain';
import {
  ProxySaveError,
  ProxySuccessPanel,
  ReverseProxyAccessSettings,
  ReverseProxyAuthSettings,
  useProxyEditorOptions,
} from '@nb/modules/reverse-proxy/ReverseProxyModal';
import { useEditorConfirm } from './EditorConfirm';
import { ProxyNetworkPicker } from './ProxyTargetPicker';
import { useExposeDocker } from '@/lib/mutations';
import { clusterForDomain, DOMAIN_RE, emptyProtection, exposeConfirm, fullProtection, rulesHaveErrors, type ProtectionState } from '@/lib/proxyEditor';
import { networkRoutersState } from '@/lib/proxyPages';
import { useNetworkDetail, useProxyDomains } from '@/lib/queries';
import type { ProxyCluster } from '@/lib/types';

type DockerTab = 'container' | 'auth' | 'access-control' | 'settings';

const NEXT: Record<DockerTab, DockerTab | null> = { container: 'auth', auth: 'access-control', 'access-control': 'settings', settings: null };
const PREV: Record<DockerTab, DockerTab | null> = { container: null, auth: 'container', 'access-control': 'auth', settings: 'access-control' };

export default function ExposeDockerModal({ clusters, onClose }: { clusters: ProxyCluster[]; onClose: () => void }) {
  const expose = useExposeDocker();
  const { ask, dialog } = useEditorConfirm();
  const domainsQ = useProxyDomains();
  const { options, optionsState, groups, groupsStatus, networks, networksState } = useProxyEditorOptions();
  const domains = domainsQ.data || [];
  const { subdomain, setSubdomain, baseDomain, setBaseDomain, fullDomain, selectedDomain, settingsPending } = useReverseProxyDomain({
    domains,
    domainsLoaded: domainsQ.isSuccess,
  });

  const [tab, setTab] = useState<DockerTab>('container');
  const [netId, setNetId] = useState('');
  const [containerDomain, setContainerDomain] = useState('');
  const [port, setPort] = useState('80');
  const [protocol, setProtocol] = useState('http');
  const [path, setPath] = useState('');
  const [preservePath, setPreservePath] = useState(false);
  const [routerPeerId, setRouterPeerId] = useState('');
  const [protection, setProtection] = useState<ProtectionState>(emptyProtection);
  const [serviceName, setServiceName] = useState('');
  const [passHostHeader, setPassHostHeader] = useState(false);
  const [rewriteRedirects, setRewriteRedirects] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const editableNetworks = networks.filter((n) => n.canEdit);
  const networkListed = !!netId && editableNetworks.some((n) => n.id === netId);
  const detail = useNetworkDetail(networkListed ? netId : undefined, { fresh: true });
  const routers = detail.data?.routers || [];
  const routersState = networkRoutersState(networkListed, detail);
  const routersListed = routersState === 'listed';
  const routersFailed = routersState === 'failed';
  const routersLoading = routersState === 'loading';
  const needsRouter = routersListed && routers.length === 0;
  const peers = options?.peersLoaded ? options.peers : [];
  const peersFailed = !optionsState.loading && !options?.peersLoaded;

  const cleanContainer = containerDomain.trim().toLowerCase();
  const cleanPath = path.trim();
  const p = parseInt(port, 10);
  const busy = submitting || expose.isPending;
  const rulesInvalid = rulesHaveErrors(protection.rules);
  const canContinue = routersListed && DOMAIN_RE.test(cleanContainer) && p >= 1 && p <= 65535 && DOMAIN_RE.test(fullDomain) && !(needsRouter && !routerPeerId);

  const submit = async () => {
    if (submittingRef.current || busy) return;
    setError('');
    if (!canContinue) {
      setError('Complete the container details first (network, container domain/port and service domain).');
      setTab('container');
      return;
    }
    if (rulesInvalid) {
      setTab('access-control');
      return;
    }
    if (protection.isPrivate && !protection.accessGroups.length) {
      setError('NetBird-Only is on but no access groups are set. Pick at least one group.');
      setTab('auth');
      return;
    }
    const cluster = clusterForDomain(domains, clusters, baseDomain);
    if (!cluster) {
      setError('The selected domain has no serving cluster.');
      setTab('container');
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const question = exposeConfirm(protection);
      if (question && !(await ask(question, 'Expose Container'))) return;
      const out = await expose.mutateAsync({
        networkId: netId,
        containerDomain: cleanContainer,
        port: p,
        protocol,
        ...(cleanPath && cleanPath !== '/' ? { path: cleanPath, ...(preservePath ? { preservePath: true } : {}) } : {}),
        ...(needsRouter ? { routerPeerId } : {}),
        serviceDomain: fullDomain,
        ...(serviceName.trim() ? { serviceName: serviceName.trim() } : {}),
        cluster,
        passHostHeader,
        rewriteRedirects,
        ...fullProtection(protection),
      });
      setDone(out.service?.domain || fullDomain);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const tabLocked = !canContinue;

  return (
    <Modal
      open={true}
      onOpenChange={(next) => {
        if (!next && !submittingRef.current && !busy) onClose();
      }}
    >
      <ModalContent maxWidthClass="max-w-2xl" data-testid="expose-modal">
        <ModalHeader
          icon={<Container size={18} />}
          title="Expose Docker Container"
          description="Creates the domain resource + service (and a routing peer if needed) in one step - removed again if NetBird refuses a step."
          color="netbird"
        />

        {done ? (
          <ProxySuccessPanel title="Container Exposed" domain={done} hint="Resource + service created. Certificate issuing may take a minute." />
        ) : (
          <fieldset disabled={busy} inert={busy} className="contents">
            <Tabs value={tab} onValueChange={(v) => setTab(v as DockerTab)}>
              <TabsList justify="start" className="px-4 sm:px-8">
                <TabsTrigger value="container" data-testid="expose-tab-container">
                  <Container size={14} />
                  Container
                </TabsTrigger>
                <TabsTrigger value="auth" disabled={tabLocked} data-testid="expose-tab-auth">
                  <LockKeyhole size={14} />
                  Authentication
                </TabsTrigger>
                <TabsTrigger value="access-control" disabled={tabLocked} data-testid="expose-tab-access-control">
                  <ShieldCheckIcon size={14} />
                  Access Control
                </TabsTrigger>
                <TabsTrigger value="settings" disabled={tabLocked} data-testid="expose-tab-settings">
                  <Settings size={14} />
                  Advanced Settings
                </TabsTrigger>
              </TabsList>

              <TabsContent value="container" className="pb-8">
                <div className="px-4 sm:px-8 flex flex-col gap-6">
                  <div>
                    <Label>Network</Label>
                    <HelpText>The NetBird network of the Docker host (its routing peer resolves the container&apos;s DNS name).</HelpText>
                    <ProxyNetworkPicker
                      value={netId}
                      onChange={(id) => {
                        setNetId(id);
                        setRouterPeerId('');
                      }}
                      networks={editableNetworks}
                      state={networksState}
                      placeholder="Select a network..."
                    />
                  </div>

                  {routersLoading && <HelpText className="!mt-0">Loading the routing peers...</HelpText>}
                  {routersFailed && (
                    <Callout variant="error" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}>
                      <span data-testid="expose-routers-failed">
                        The routing peers of this network couldn&apos;t be loaded, so we can&apos;t tell if it needs one.
                      </span>
                      <div className="mt-3">
                        <Button variant="secondary" size="xs" onClick={() => void detail.refetch()} data-testid="expose-routers-retry">
                          <RefreshCw size={12} />
                          Retry
                        </Button>
                      </div>
                    </Callout>
                  )}
                  {routersListed && routers.length > 0 && (
                    <Callout variant="success" icon={<Server size={14} className="shrink-0 relative top-[3px]" />}>
                      <span data-testid="expose-routers-ok">
                        {routers.length} routing peer{routers.length === 1 ? '' : 's'} on this network - the container&apos;s domain will resolve there.
                      </span>
                    </Callout>
                  )}
                  {needsRouter && (
                    <Callout variant="warning" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}>
                      <div data-testid="expose-router-needed">
                        <b>No routing peer on this network.</b> Attach the peer that runs on the Docker host - without it the container&apos;s domain cannot be
                        reached.
                      </div>
                      <div className="mt-3">
                        {peersFailed ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <span>Peers couldn&apos;t be loaded.</span>
                            <Button variant="secondary" size="xs" onClick={optionsState.retry}>
                              <RefreshCw size={12} />
                              Retry
                            </Button>
                          </div>
                        ) : (
                          <SelectDropdown
                            value={routerPeerId}
                            onChange={setRouterPeerId}
                            placeholder="Attach a routing peer..."
                            showSearch={true}
                            searchPlaceholder="Search peers..."
                            isLoading={optionsState.loading}
                            options={peers.map((pr) => ({ value: pr.id, label: `${pr.name || pr.dns || pr.id}${pr.ip ? ` (${pr.ip})` : ''}` }))}
                            data-testid="expose-router-select"
                          />
                        )}
                      </div>
                    </Callout>
                  )}

                  <div>
                    <div className="flex flex-col gap-3 sm:flex-row sm:gap-0">
                      <div className="flex-1 min-w-0">
                        <Label>Container Domain</Label>
                        <div className="flex items-center mt-2 min-w-0">
                          <div className="w-[110px] sm:w-[120px] shrink-0">
                            <SelectDropdown
                              value={protocol}
                              onChange={setProtocol}
                              options={[
                                { value: 'http', label: 'http://' },
                                { value: 'https', label: 'https://' },
                              ]}
                              className="!rounded-r-none !border-r-0"
                              data-testid="expose-protocol-select"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <Input
                              value={containerDomain}
                              onChange={(e) => setContainerDomain(e.target.value)}
                              placeholder="e.g. grafana.internal"
                              className="!rounded-l-none sm:!rounded-r-none"
                              maxWidthClass="w-full"
                              data-testid="expose-container-domain"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="w-full sm:w-[150px] shrink-0">
                        <Label>Container Port</Label>
                        <div className="mt-2">
                          <Input
                            inputMode="numeric"
                            className="sm:rounded-l-none sm:border-l-0"
                            value={port}
                            onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))}
                            placeholder="80"
                            data-testid="expose-port"
                          />
                        </div>
                      </div>
                    </div>
                    <HelpText className="!mt-2 !mb-0">The container&apos;s DNS name on the Docker network (domain format).</HelpText>
                  </div>

                  <div>
                    <Label>Location (Optional)</Label>
                    <HelpText>Specify an optional path from where requests are routed to the container.</HelpText>
                    <div className="flex w-full min-w-0">
                      <div className="bg-nb-gray-900 rounded-l-md border text-nb-gray-300 border-r-0 text-sm border-nb-gray-700 flex items-center whitespace-nowrap px-4 max-w-[55%] min-w-0 opacity-80">
                        <span className="truncate">{DOMAIN_RE.test(cleanContainer) ? cleanContainer : 'container.domain'}</span>
                      </div>
                      <Input
                        placeholder="/"
                        value={path}
                        className="rounded-l-none"
                        maxWidthClass="w-full min-w-0"
                        onChange={(e) => {
                          const v = e.target.value;
                          setPath(v && !v.startsWith('/') ? `/${v}` : v);
                        }}
                        data-testid="expose-location"
                      />
                    </div>
                    {cleanPath && cleanPath !== '/' && (
                      <FancyToggleSwitch
                        value={preservePath}
                        onChange={setPreservePath}
                        className="mt-3.5"
                        data-testid="expose-preserve-path"
                        label={
                          <>
                            <CornerDownLeft size={15} />
                            Preserve Full Path
                          </>
                        }
                        helpText={`Keep the original full request path when forwarding (${cleanPath}/users stays ${cleanPath}/users). When disabled the matched prefix path is stripped.`}
                      />
                    )}
                  </div>

                  <div className="border-t border-nb-gray-900 pt-6">
                    <ReverseProxyDomainInput
                      subdomain={subdomain}
                      onSubdomainChange={setSubdomain}
                      baseDomain={baseDomain}
                      onBaseDomainChange={setBaseDomain}
                      subdomainRequired={selectedDomain?.requireSubdomain === true}
                      domains={domains}
                      clusters={clusters}
                      domainsLoading={domainsQ.isLoading || settingsPending}
                      domainsError={domainsQ.isError ? (domainsQ.error as Error).message : undefined}
                      onRetryDomains={() => void domainsQ.refetch()}
                      autoFocus={false}
                    />
                  </div>

                  <HelpText className="!mb-0">
                    What happens: {needsRouter && routerPeerId ? 'the routing peer is attached, ' : ''}a domain resource for the container is created in the
                    network, then a service pointing at it. If NetBird refuses a step, everything created here is removed again.
                  </HelpText>
                </div>
              </TabsContent>

              <TabsContent value="auth" className="pb-8">
                <div className="px-4 sm:px-8 flex flex-col gap-4">
                  <ReverseProxyAuthSettings protection={protection} onChange={setProtection} groups={groups} groupsStatus={groupsStatus} />
                </div>
              </TabsContent>

              <TabsContent value="access-control" className="pb-8">
                <div className="px-4 sm:px-8">
                  <ReverseProxyAccessSettings protection={protection} onChange={setProtection} />
                </div>
              </TabsContent>

              <TabsContent value="settings" className="pb-8">
                <div className="px-4 sm:px-8 flex flex-col gap-4">
                  <div>
                    <Label>Service Name (Optional)</Label>
                    <div className="mt-2">
                      <Input value={serviceName} onChange={(e) => setServiceName(e.target.value)} placeholder="Defaults to the domain" maxLength={80} />
                    </div>
                  </div>
                  <FancyToggleSwitch
                    value={passHostHeader}
                    onChange={setPassHostHeader}
                    label={
                      <>
                        <GlobeIcon size={15} />
                        Pass Host Header
                      </>
                    }
                    helpText="Forward the original Host header to the backend instead of rewriting it to the target address."
                  />
                  <FancyToggleSwitch
                    value={rewriteRedirects}
                    onChange={setRewriteRedirects}
                    label={
                      <>
                        <ArrowRight size={15} />
                        Rewrite Redirects
                      </>
                    }
                    helpText="Rewrite Location headers in backend responses to use the public domain instead of the internal backend address."
                  />
                </div>
              </TabsContent>
            </Tabs>
          </fieldset>
        )}

        <ProxySaveError message={done ? '' : error} />

        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            {done ? (
              <ModalClose asChild>
                <Button variant="secondary" data-testid="expose-close">
                  Close
                </Button>
              </ModalClose>
            ) : (
              <>
                {PREV[tab] ? (
                  <Button variant="secondary" disabled={busy} onClick={() => setTab(PREV[tab]!)}>
                    Back
                  </Button>
                ) : (
                  <ModalClose asChild>
                    <Button variant="secondary">Cancel</Button>
                  </ModalClose>
                )}
                {NEXT[tab] ? (
                  <Button
                    variant="primary"
                    data-testid="expose-continue"
                    disabled={!canContinue || (tab === 'access-control' && rulesInvalid)}
                    onClick={() => setTab(NEXT[tab]!)}
                  >
                    Continue
                  </Button>
                ) : (
                  <Button variant="primary" data-testid="expose-submit" disabled={busy || rulesInvalid} onClick={() => void submit()}>
                    <PlusCircle size={16} />
                    {busy ? 'Creating...' : 'Expose Container'}
                  </Button>
                )}
              </>
            )}
          </div>
        </ModalFooter>
      </ModalContent>
      {dialog}
    </Modal>
  );
}
