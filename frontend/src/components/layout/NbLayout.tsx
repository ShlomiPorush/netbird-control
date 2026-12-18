import { Suspense, useState, type ComponentType } from 'react';
import { Outlet } from 'react-router-dom';
import { Building2, Loader2, SearchIcon, XIcon } from 'lucide-react';
import { SkeletonTheme } from 'react-loading-skeleton';
import 'react-loading-skeleton/dist/skeleton.css';
import AccessControlIcon from '@nb/assets/icons/AccessControlIcon';
import ActivityIcon from '@nb/assets/icons/ActivityIcon';
import DNSIcon from '@nb/assets/icons/DNSIcon';
import GroupsIcon from '@nb/assets/icons/GroupsIcon';
import type { IconProps } from '@nb/assets/icons/IconProperties';
import MSPIcon from '@nb/assets/icons/MSPIcon';
import NetworkRoutesIcon from '@nb/assets/icons/NetworkRoutesIcon';
import PeerIcon from '@nb/assets/icons/PeerIcon';
import ReverseProxyIcon from '@nb/assets/icons/ReverseProxyIcon';
import SettingsIcon from '@nb/assets/icons/SettingsIcon';
import TeamIcon from '@nb/assets/icons/TeamIcon';
import TrafficEventsIcon from '@nb/assets/icons/TrafficEventsIcon';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import SidebarItem from '@nb/components/SidebarItem';
import SidebarItemGroup from '@nb/components/SidebarItemGroup';
import { TooltipProvider } from '@nb/components/Tooltip';
import { UserAvatar } from '@nb/components/ui/UserAvatar';
import UserDropdown from '@nb/components/ui/UserDropdown';
import { MSPTenantsSwitcher, type TenantListItem } from '@nb/cloud/msp/MSPTenantsSwitcher';
import ApplicationProvider from '@nb/contexts/ApplicationProvider';
import Header from '@nb/layouts/Header';
import Navigation from '@nb/layouts/Navigation';
import PageContainer from '@nb/layouts/PageContainer';
import { TopProgress } from '@/components/common/TopProgress';
import { switchAccount } from '@/lib/api';
import { GlobalSearch } from './GlobalSearch';
import { NbPortalContainerContext } from './nbPortal';
import { TROUBLESHOOT_ITEM, useNavSections, type VisibleNavItem } from './navigation';
import { openGlobalSearch, useAccount, useMobileNav, useSidebarCollapse, useSourceLink } from './shellState';
import { useTenantFallback, useTenantSwitcher } from './tenant';
import { useAppShell } from './useAppShell';

const MSP_ACCOUNT_ID = 'msp-account';

const NETBIRD_NAV_ICONS: Record<string, ComponentType<IconProps>> = {
  '/events/traffic': TrafficEventsIcon,
  '/events/app-changes': ActivityIcon,
  '/peers': PeerIcon,
  '/users': TeamIcon,
  '/groups': GroupsIcon,
  '/policies': AccessControlIcon,
  '/networks': NetworkRoutesIcon,
  '/dns/nameservers': DNSIcon,
  '/reverse-proxy/services': ReverseProxyIcon,
  '/tenants': MSPIcon,
  '/settings': SettingsIcon,
};

export default function NbLayout() {
  const appName = useAppShell()?.appName || 'NetBird Control';
  const { collapsed, toggle } = useSidebarCollapse();
  const mobileNav = useMobileNav();
  const account = useAccount();
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);

  const application = {
    mobileNavOpen: mobileNav.open,
    toggleMobileNav: mobileNav.toggle,
    isNavigationCollapsed: collapsed,
    toggleNavigation: toggle,
    user: account.signedIn ? { id: account.id ?? undefined, name: account.name, email: account.email } : undefined,
  };

  return (
    <div className="nb-shell min-h-screen">
      <NbPortalContainerContext.Provider value={portalContainer}>
        <ApplicationProvider value={application}>
          <TooltipProvider delayDuration={0}>
            <SkeletonTheme baseColor="rgb(var(--skeleton-base))" highlightColor="rgb(var(--skeleton-highlight))">
            <TopProgress />
            <Header homeTitle={appName} brand={<AppBrand name={appName} />} start={<ManagingTenant />} end={<HeaderActions />} />
            <div className="relative flex">
              <Navigation hideOnMobile footer={<NavigationFooter />}>
                <NavigationItems />
              </Navigation>
              <PageContainer>
                <main>
                  <Suspense fallback={<PageLoading />}>
                    <Outlet />
                  </Suspense>
                </main>
              </PageContainer>
            </div>
            {mobileNav.open && <MobileNavigation onClose={mobileNav.close} />}
            <GlobalSearch />
            </SkeletonTheme>
          </TooltipProvider>
        </ApplicationProvider>
      </NbPortalContainerContext.Provider>
      <div ref={setPortalContainer} />
    </div>
  );
}

type NavigationEntry = { group: string; items: VisibleNavItem[] } | { group?: undefined; items: [VisibleNavItem] };

function groupedItems(items: VisibleNavItem[]): NavigationEntry[] {
  const entries: NavigationEntry[] = [];
  for (const item of items) {
    const last = entries[entries.length - 1];
    if (item.nbGroup && last?.group === item.nbGroup) last.items.push(item);
    else if (item.nbGroup) entries.push({ group: item.nbGroup, items: [item] });
    else entries.push({ items: [item] });
  }
  return entries;
}

function NavigationItems() {
  const sections = useNavSections();
  return sections.map((section) => (
    <SidebarItemGroup key={section.title ?? 'main'} label={section.title}>
      {groupedItems(section.items).map((entry) =>
        entry.group && entry.items.length > 1 ? (
          <SidebarItem
            key={entry.group}
            href={entry.items[0].to}
            icon={navigationIcon(entry.items[0])}
            label={entry.group}
            collapsible
            visible
          >
            {entry.items.map((item) => (
              <SidebarItem
                key={item.to}
                href={item.to}
                exactPathMatch
                label={<NavigationLabel item={item} />}
                isChild
                visible
              />
            ))}
          </SidebarItem>
        ) : (
          <SidebarItem
            key={entry.items[0].to}
            href={entry.items[0].to}
            exactPathMatch={entry.items[0].end}
            icon={navigationIcon(entry.items[0])}
            label={<NavigationLabel item={entry.items[0]} />}
            visible
          />
        ),
      )}
    </SidebarItemGroup>
  ));
}

function navigationIcon(item: VisibleNavItem) {
  const NetBirdIcon = NETBIRD_NAV_ICONS[item.to];
  if (NetBirdIcon && !item.count) return <NetBirdIcon />;
  return <NavigationIcon item={item} />;
}

function NavigationIcon({ item }: { item: VisibleNavItem }) {
  const Icon = item.icon;
  if (!item.count) return <Icon size={16} />;
  return (
    <span className="relative flex">
      <Icon size={16} />
      <span className="absolute -top-1 -right-1 h-1.5 w-1.5 rounded-full bg-netbird" />
    </span>
  );
}

function NavigationLabel({ item }: { item: VisibleNavItem }) {
  if (!item.count) return item.label;
  return (
    <span className="flex items-center justify-between gap-2">
      {item.label}
      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-netbird px-1.5 text-[0.7rem] font-medium text-white">
        {item.count}
      </span>
    </span>
  );
}

function NavigationFooter() {
  const TroubleshootIcon = TROUBLESHOOT_ITEM.icon;
  return (
    <SidebarItemGroup>
      <SidebarItem
        icon={<TroubleshootIcon size={16} />}
        label={TROUBLESHOOT_ITEM.label}
        href={TROUBLESHOOT_ITEM.to}
        visible
      />
    </SidebarItemGroup>
  );
}

function AppBrand({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-2.5 min-w-0">
      <img src="/favicon.svg" alt="" className="h-8 w-8 shrink-0" />
      <span className="min-w-0 text-left text-sm leading-tight font-semibold line-clamp-2 break-words md:text-base md:line-clamp-1 text-nb-gray-100">{name}</span>
    </span>
  );
}

function ManagingTenant() {
  const { tenant, targets } = useTenantFallback();
  if (!tenant) return null;
  return (
    <Badge variant="netbird" className="min-w-0 py-1 pl-2.5 pr-1">
      <Building2 size={13} className="shrink-0" />
      <span className="truncate max-w-[130px] sm:max-w-[260px]">
        <span className="hidden sm:inline">Managing Tenant: </span>
        {targets.nameOf(tenant.id)}
      </span>
      <button
        type="button"
        onClick={() => switchAccount(null)}
        title="Exit Tenant"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm hover:bg-netbird-200 dark:hover:bg-netbird-900 transition-colors"
      >
        <XIcon size={13} />
      </button>
    </Badge>
  );
}

function HeaderActions() {
  const account = useAccount();
  const source = useSourceLink();
  return (
    <>
      <Button variant="default-outline" className="!px-3" onClick={openGlobalSearch} title="Search (Ctrl/⌘ K)">
        <SearchIcon size={16} />
        <span className="hidden lg:inline">Search</span>
      </Button>
      <TenantSwitcher />
      <UserDropdown
        profilePath={account.signedIn ? account.profilePath : undefined}
        logoutHref={account.signedIn ? account.logoutHref : undefined}
        creditsPath="/credits"
        version={source ? { label: `v${source.version}`, href: source.href, title: source.title } : undefined}
      />
    </>
  );
}

function TenantSwitcher() {
  const { show, msp, inTenant, targets, switchTo } = useTenantSwitcher();
  if (!show) return null;
  const mspAccount: TenantListItem = {
    id: MSP_ACCOUNT_ID,
    name: msp?.name || msp?.domain || 'MSP Account',
    domain: msp?.domain || '',
    isMSP: true,
  };
  const currentAccount: TenantListItem | undefined = inTenant
    ? { id: inTenant.id, name: targets.nameOf(inTenant.id), domain: targets.rows.find((r) => r.id === inTenant.id)?.domain || '' }
    : undefined;
  return (
    <MSPTenantsSwitcher
      tenants={targets.rows}
      mspAccount={mspAccount}
      currentAccount={currentAccount}
      onSelect={(t) => switchTo(t.isMSP ? null : { id: t.id })}
    />
  );
}

function MobileNavigation({ onClose }: { onClose: () => void }) {
  const account = useAccount();
  return (
    <div className="fixed inset-0 z-60 flex md:hidden">
      <div className="flex h-full w-11/12 max-w-[22rem] flex-col bg-nb-gray dark:bg-nb-gray-950 animate-fade-in">
        <div className="flex items-center justify-between gap-3 pl-4 pr-8 pt-8 pb-3 w-11/12">
          <div className="flex min-w-0 items-center gap-3 max-w-[22rem]">
            {account.signedIn && (
              <>
                <UserAvatar size="small" />
                <div className="flex min-w-0 flex-col space-y-1">
                  <p className="truncate font-medium leading-none dark:text-gray-300">{account.name}</p>
                  {account.email && <p className="truncate text-xs leading-none dark:text-gray-400">{account.email}</p>}
                </div>
              </>
            )}
          </div>
          <Button className="!px-3" variant="default-outline" size="xs" onClick={onClose} title="Close">
            <div>
              <XIcon size={16} className="relative" />
            </div>
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <Navigation fullWidth footer={<NavigationFooter />}>
            <NavigationItems />
          </Navigation>
        </div>
      </div>
      <div className="flex-1 bg-black/20" onClick={onClose} />
    </div>
  );
}

function PageLoading() {
  return (
    <div className="flex justify-center py-16 text-nb-gray-400">
      <Loader2 size={20} className="animate-spin" />
    </div>
  );
}
