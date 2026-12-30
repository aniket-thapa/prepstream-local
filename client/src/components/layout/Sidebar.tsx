import {
  BarChart3,
  Bookmark,
  Clock,
  FileText,
  Home,
  Library,
  Settings,
  X,
  type LucideIcon,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useUiStore } from '../../store/uiStore';

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', to: '/', icon: Home, end: true },
  { label: 'Courses & Playlists', to: '/courses', icon: Library },
  { label: 'History', to: '/history', icon: Clock },
  { label: 'Revision Notes', to: '/notes', icon: FileText },
  { label: 'Analytics', to: '/analytics', icon: BarChart3 },
  { label: 'Settings', to: '/settings', icon: Settings },
];

interface SidebarContentProps {
  collapsed: boolean;
  onNavigate?: () => void;
}

function SidebarContent({ collapsed, onNavigate }: SidebarContentProps) {
  return (
    <div className="flex h-full flex-col">
      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary',
                  collapsed ? 'justify-center px-0' : '',
                  isActive
                    ? 'bg-accent-primary/15 text-accent-primary'
                    : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary',
                ].join(' ')
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-border-subtle px-2 py-3">
        {collapsed ? (
          <div className="flex justify-center py-2 text-text-muted" title="Pinned playlists">
            <Bookmark className="h-4 w-4" aria-hidden="true" />
          </div>
        ) : (
          <div>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Pinned Playlists
            </p>
            <p className="px-3 pt-2 text-xs leading-relaxed text-text-muted">
              Pin a playlist to keep it here for quick access.
            </p>
          </div>
        )}
        {!collapsed && (
          <p className="mt-3 px-3 font-mono text-[10px] text-text-muted">PrepStream Local</p>
        )}
      </div>
    </div>
  );
}

export function Sidebar() {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const mobileSidebarOpen = useUiStore((state) => state.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((state) => state.setMobileSidebarOpen);

  return (
    <>
      <aside
        className={`fixed bottom-0 left-0 top-14 z-20 hidden flex-col border-r border-border-subtle bg-bg-surface transition-[width] duration-200 md:flex ${
          collapsed ? 'w-[68px]' : 'w-[220px]'
        }`}
      >
        <SidebarContent collapsed={collapsed} />
      </aside>

      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close navigation sidebar"
            onClick={() => setMobileSidebarOpen(false)}
            className="absolute inset-0 bg-black/70"
          />
          <aside className="absolute bottom-0 left-0 top-0 flex w-[260px] flex-col border-r border-border-subtle bg-bg-surface shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-border-subtle px-4">
              <span className="text-sm font-semibold text-text-primary">Navigation</span>
              <button
                type="button"
                aria-label="Close navigation sidebar"
                onClick={() => setMobileSidebarOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary hover:bg-bg-hover hover:text-text-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <SidebarContent
                collapsed={false}
                onNavigate={() => setMobileSidebarOpen(false)}
              />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
