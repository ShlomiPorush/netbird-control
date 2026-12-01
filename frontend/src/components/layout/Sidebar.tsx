import { NavLink } from 'react-router-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { TROUBLESHOOT_ITEM, useNavSections } from './navigation';
import { useSourceLink } from './shellState';

function NavList({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const sections = useNavSections('legacy');
  const source = useSourceLink();
  const TroubleshootIcon = TROUBLESHOOT_ITEM.icon;
  return (
    <>
      <nav className="flex-1 overflow-y-auto px-3 py-3">
        {sections.map((section, i) => (
          <div
            key={section.title ?? 'main'}
            className={cn(i > 0 && (collapsed ? 'mt-3 pt-3 border-t border-nb-gray-200 dark:border-nb-gray-900' : 'mt-5'))}
          >
            {section.title && !collapsed && (
              <div className="px-3 pb-2 text-[0.7rem] font-medium uppercase tracking-wider text-nb-gray-500">{section.title}</div>
            )}
            <div className="space-y-[3px]">
              {section.items.map(({ to, label, icon: Icon, end, count }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={onNavigate}
                  title={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-lg text-[.87rem] font-normal py-[.5rem] px-3 transition-colors',
                      collapsed && 'justify-center px-0',
                      isActive
                        ? 'bg-nb-gray-200 text-nb-gray-900 dark:bg-nb-gray-900 dark:text-white'
                        : 'text-nb-gray-600 hover:bg-nb-gray-200 dark:text-nb-gray-400 dark:hover:bg-nb-gray-900/50 dark:hover:text-nb-gray-200',
                    )
                  }
                >
                  <span className="relative shrink-0">
                    <Icon size={18} />
                    {collapsed && count > 0 && <span className="absolute -top-1.5 -right-1.5 h-2 w-2 rounded-full bg-netbird" />}
                  </span>
                  {!collapsed && <span className="truncate">{label}</span>}
                  {!collapsed && count > 0 && (
                    <span className="ml-auto inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-netbird text-white text-[0.7rem] font-medium">{count}</span>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="shrink-0 px-3 py-2 border-t border-nb-gray-200 dark:border-nb-gray-900">
        <NavLink
          to={TROUBLESHOOT_ITEM.to}
          onClick={onNavigate}
          title={collapsed ? TROUBLESHOOT_ITEM.label : undefined}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2.5 rounded-lg text-[0.8rem] font-normal py-[0.4rem] px-3 transition-colors',
              collapsed && 'justify-center px-0',
              isActive
                ? 'bg-nb-gray-200 text-nb-gray-900 dark:bg-nb-gray-900 dark:text-white'
                : 'text-nb-gray-500 hover:bg-nb-gray-200 dark:text-nb-gray-500 dark:hover:bg-nb-gray-900/50 dark:hover:text-nb-gray-300',
            )
          }
        >
          <TroubleshootIcon size={16} className="shrink-0" />
          {!collapsed && <span className="truncate">{TROUBLESHOOT_ITEM.label}</span>}
        </NavLink>
        {source && (
          <a
            href={source.href}
            target="_blank"
            rel="noreferrer"
            title={source.title}
            className={cn(
              'block truncate rounded-md px-3 pt-1.5 pb-0.5 text-[0.68rem] text-nb-gray-400 hover:text-nb-gray-700 dark:text-nb-gray-500 dark:hover:text-nb-gray-300 transition-colors',
              collapsed && 'px-0 text-center',
            )}
          >
            v{source.version}
          </a>
        )}
      </div>
    </>
  );
}

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  return (
    <aside
      className={cn(
        'hidden md:flex flex-col shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] border-r',
        'border-nb-gray-200 dark:border-nb-gray-900 bg-nb-gray-50 dark:bg-nb-gray-950',
        'transition-[width] duration-200',
        collapsed ? 'w-[68px]' : 'w-[240px]',
      )}
    >
      <NavList collapsed={collapsed} />
    </aside>
  );
}

export function MobileSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div className={cn('md:hidden fixed inset-0 z-50', !open && 'pointer-events-none')} aria-hidden={!open}>
      <div
        className={cn('absolute inset-0 bg-black/50 transition-opacity duration-200', open ? 'opacity-100' : 'opacity-0')}
        onClick={onClose}
      />
      <aside
        className={cn(
          'absolute left-0 top-0 h-full w-[260px] max-w-[82%] flex flex-col shadow-2xl',
          'border-r border-nb-gray-200 dark:border-nb-gray-900 bg-nb-gray-50 dark:bg-nb-gray-950',
          'transition-transform duration-200',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between h-14 px-4 border-b border-nb-gray-200 dark:border-nb-gray-900">
          <span className="font-semibold text-nb-gray-900 dark:text-nb-gray-50">Menu</span>
          <button onClick={onClose} title="Close" className="flex items-center justify-center h-8 w-8 rounded-md text-nb-gray-500 hover:bg-nb-gray-200 dark:hover:bg-nb-gray-900 dark:text-nb-gray-400">
            <X size={18} />
          </button>
        </div>
        <NavList onNavigate={onClose} />
      </aside>
    </div>
  );
}
