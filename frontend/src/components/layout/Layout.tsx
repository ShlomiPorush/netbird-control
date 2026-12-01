import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar, MobileSidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { GlobalSearch } from './GlobalSearch';
import { useAppShell } from './useAppShell';
import { useMobileNav, useSidebarCollapse } from './shellState';
import { LoadingState, TopProgress } from '@/components/ui';

export function Layout() {
  useAppShell();
  const { collapsed, toggle } = useSidebarCollapse();
  const mobileNav = useMobileNav();

  return (
    <div className="flex flex-col min-h-screen">
      <TopProgress />
      <TopBar collapsed={collapsed} onToggleCollapse={toggle} onOpenMobile={mobileNav.show} />
      <div className="flex flex-1 min-h-0">
        <Sidebar collapsed={collapsed} />
        <main className="flex-1 min-w-0">
          <div className="px-4 py-5 md:px-8 md:py-8">
            <Suspense fallback={<LoadingState />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
      <MobileSidebar open={mobileNav.open} onClose={mobileNav.close} />
      <GlobalSearch />
    </div>
  );
}
