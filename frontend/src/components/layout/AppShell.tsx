import { ArrowLeftRight, ChartSpline, Database, Home, Import, Menu, Settings2, UsersRound, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { APP_NAV_ITEMS, APP_SHELL_UPDATE_SECTION_CLASS } from './appShellConfig';
import { DesktopUpdateNotice } from './DesktopUpdateNotice';
import { shellCopy } from '../../content/shell';
import { Button } from '../ui/button';

const icons = { overview: Home, analytics: ChartSpline, entry: Database, cashflow: ArrowLeftRight, members: UsersRound, import: Import, settings: Settings2 };

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return <nav aria-label={shellCopy.navigation} className="ledger-nav">
    {APP_NAV_ITEMS.map(({ key, path, label }) => {
      const Icon = icons[key];
      return <NavLink key={key} end to={path} onClick={event => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) onNavigate?.();
      }}><Icon size={18} aria-hidden="true" /><span>{label}</span></NavLink>;
    })}
  </nav>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);
  const current = APP_NAV_ITEMS.find(item => item.path === pathname)?.label ?? APP_NAV_ITEMS[0].label;

  useEffect(() => {
    if (previous.current !== pathname) {
      previous.current = pathname;
      main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    document.title = current + ' · ' + shellCopy.brand;
  }, [current, pathname]);

  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia('(min-width: 768px)');
    const onResize = () => { if (wide.matches) drawer.current?.close(); };
    wide.addEventListener('change', onResize);
    return () => wide.removeEventListener('change', onResize);
  }, [open]);

  const brand = <div className="ledger-brand">
    <img src={import.meta.env.BASE_URL + 'favicon.svg'} width="38" height="38" alt="" />
    <span>{shellCopy.brand}<small lang="en">HomeFolio</small></span>
  </div>;

  return <div className="ledger-shell">
    <a className="skip-link" href="#ledger-main" onClick={event => {
      event.preventDefault(); main.current?.focus();
    }}>{shellCopy.skip}</a>
    <aside className="ledger-rail">
      {brand}<Navigation />
      <div className={APP_SHELL_UPDATE_SECTION_CLASS}><DesktopUpdateNotice /></div>
    </aside>
    <header className="ledger-bar">
      <Button variant="ghost" size="icon" aria-label={shellCopy.openMenu} aria-expanded={open} aria-controls="ledger-menu"
        onClick={() => { drawer.current?.showModal(); setOpen(true); }}><Menu size={20} aria-hidden="true" /></Button>
      <span>{current}</span>
    </header>
    <dialog id="ledger-menu" ref={drawer} aria-label={shellCopy.navigation} className="ledger-nav-drawer"
      onClose={() => setOpen(false)} onClick={event => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX >= rect.right || event.clientX < rect.left) drawer.current?.close();
        }
      }}>
      <div className="flex items-center justify-between">{brand}
        <Button variant="ghost" size="icon" aria-label={shellCopy.closeMenu} onClick={() => drawer.current?.close()}><X size={20} aria-hidden="true" /></Button>
      </div>
      <Navigation onNavigate={() => drawer.current?.close()} />
      {open && <DesktopUpdateNotice />}
    </dialog>
    <main ref={main} id="ledger-main" tabIndex={-1} className="ledger-main">
      <div className="mx-auto w-full max-w-[1500px]">{children}</div>
    </main>
  </div>;
}
