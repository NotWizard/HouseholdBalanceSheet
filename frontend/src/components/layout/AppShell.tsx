import { ArrowLeftRight, ChartSpline, Database, Home, Import, Menu, PanelLeftClose, PanelLeftOpen, Settings2, UsersRound, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { APP_NAV_ITEMS, APP_SHELL_UPDATE_SECTION_CLASS } from './appShellConfig';
import { DesktopUpdateNotice } from './DesktopUpdateNotice';
import { ThemeQuickToggle } from './ThemeQuickToggle';
import { shellCopy } from '../../content/shell';
import { useUIStore } from '../../store/uiStore';
import { Button } from '../ui/button';

const icons = { overview: Home, analytics: ChartSpline, entry: Database, cashflow: ArrowLeftRight, members: UsersRound, import: Import, settings: Settings2 };

const groups = [
  { label: shellCopy.core, items: APP_NAV_ITEMS.slice(0, 2) },
  { label: shellCopy.ledger, items: APP_NAV_ITEMS.slice(2, 6) },
  { label: shellCopy.systemGroup, items: APP_NAV_ITEMS.slice(6) },
];

function Navigation({ collapsed, id, onNavigate }: { collapsed?: boolean; id?: string; onNavigate?: () => void }) {
  return <nav id={id} aria-label={shellCopy.navigation} className="ledger-nav">
    {groups.map(group => <div className="ledger-nav-group" key={group.label}>
      <p className="ledger-nav-caption">{group.label}</p>
      {group.items.map(({ key, path, label }) => {
        const Icon = icons[key];
        return <NavLink key={key} end to={path} title={label} onClick={event => {
          if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) onNavigate?.();
        }}>{({ isActive }) => <>
          {isActive && (id ? <motion.span aria-hidden="true" className="ledger-nav-pill" layoutId="nav-active-indicator"
            transition={{ type: 'spring', stiffness: 470, damping: 39 }} /> : <span aria-hidden="true" className="ledger-nav-pill" />)}
          <Icon size={18} strokeWidth={1.8} aria-hidden="true" /><span className={collapsed ? 'sr-only' : undefined}>{label}</span>
        </>}</NavLink>;
      })}
    </div>)}
  </nav>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const collapsed = useUIStore(state => state.sidebarCollapsed);
  const toggleSidebar = useUIStore(state => state.toggleSidebarCollapsed);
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

  const collapseLabel = collapsed ? shellCopy.expandSidebar : shellCopy.collapseSidebar;
  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return <div className="ledger-shell" data-collapsed={collapsed}>
    <a className="skip-link" href="#ledger-main" onClick={event => {
      event.preventDefault(); main.current?.focus();
    }}>{shellCopy.skip}</a>
    <aside className="ledger-rail">
      <div className="ledger-rail-head">
        <Brand compact={collapsed} />
        <Button type="button" variant="ghost" size="icon" className="text-muted-foreground" title={collapseLabel}
          aria-label={collapseLabel} aria-expanded={!collapsed} aria-controls="ledger-desktop-nav" onClick={toggleSidebar}>
          <CollapseIcon size={17} strokeWidth={1.8} aria-hidden="true" />
        </Button>
      </div>
      <Navigation id="ledger-desktop-nav" collapsed={collapsed} />
      <div className={APP_SHELL_UPDATE_SECTION_CLASS + ' ledger-rail-footer'}><DesktopUpdateNotice compact={collapsed} /></div>
    </aside>
    <header className="ledger-bar">
      <Button variant="ghost" size="icon" aria-label={shellCopy.openMenu} aria-expanded={open} aria-controls="ledger-menu"
        onClick={() => { drawer.current?.showModal(); setOpen(true); }}><Menu size={20} aria-hidden="true" /></Button>
      <span className="min-w-0 flex-1">{current}</span>
      <ThemeQuickToggle />
    </header>
    <dialog id="ledger-menu" ref={drawer} aria-label={shellCopy.navigation} className="ledger-nav-drawer"
      onClose={() => setOpen(false)} onClick={event => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX >= rect.right || event.clientX < rect.left) drawer.current?.close();
        }
      }}>
      <div className="flex items-center justify-between"><Brand />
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

function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="ledger-brand">
    <img src={import.meta.env.BASE_URL + 'favicon.svg'} width="38" height="38" alt="" />
    <span className={compact ? 'sr-only' : undefined}>{shellCopy.brand}<small lang="en">HomeFolio</small></span>
  </div>;
}
