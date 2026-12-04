import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, LogOut, User2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAccount, useSourceLink } from './shellState';

export function AccountMenu() {
  const { signedIn, name, initial, email, profilePath, logoutHref } = useAccount();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const source = useSourceLink();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const itemCls = 'flex items-center gap-2.5 w-full px-3 py-2 rounded-md text-sm text-nb-gray-700 dark:text-nb-gray-200 hover:bg-nb-gray-100 dark:hover:bg-nb-gray-900 transition-colors';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        title={name}
        className={cn('flex items-center justify-center h-9 w-9 rounded-full text-sm font-semibold transition-colors',
          'bg-nb-gray-200 dark:bg-nb-gray-800 text-nb-gray-700 dark:text-nb-gray-100',
          open && 'ring-2 ring-netbird/50')}
      >
        {initial}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-60 rounded-lg border border-nb-gray-200 dark:border-nb-gray-800 bg-white dark:bg-nb-gray-950 shadow-xl p-1.5">
          {signedIn && (
            <>
              <div className="px-3 py-2">
                <div className="text-sm font-medium text-nb-gray-900 dark:text-nb-gray-100 truncate">{name}</div>
                {email && <div className="text-[0.72rem] text-nb-gray-500 truncate">{email}</div>}
              </div>
              <div className="h-px bg-nb-gray-100 dark:bg-nb-gray-800 my-1" />
              {profilePath && (
                <Link to={profilePath} onClick={() => setOpen(false)} className={itemCls}>
                  <User2 size={15} className="text-nb-gray-400" /> Your profile
                </Link>
              )}
              <a href={logoutHref} className={itemCls}>
                <LogOut size={15} className="text-nb-gray-400" /> Log out
              </a>
            </>
          )}
          <Link to="/credits" onClick={() => setOpen(false)} className={itemCls}>
            <Info size={15} className="text-nb-gray-400" /> Credits
          </Link>
          {source && (
            <a href={source.href} target="_blank" rel="noreferrer" title={source.title}
              className="block px-3 pt-2 pb-1 text-[0.68rem] text-nb-gray-400 hover:text-nb-gray-600 dark:hover:text-nb-gray-300 transition-colors">
              v{source.version}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
