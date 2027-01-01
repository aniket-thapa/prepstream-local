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
import { Link, NavLink, useLocation } from 'react-router-dom';
import { usePlaylists } from '../../api/hooks';
import { useUiStore } from '../../store/uiStore';
import { cn } from '../ui/cn';
import { IconButton } from '../ui/IconButton';

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', to: '/', icon: Home, end: true },
  { label: 'Courses', to: '/courses', icon: Library },
  { label: 'History', to: '/history', icon: Clock },
  { label: 'Notes', to: '/notes', icon: FileText },
  { label: 'Analytics', to: '/analytics', icon: BarChart3 },
  { label: 'Settings', to: '/settings', icon: Settings },
];

interface SidebarContentProps {
  collapsed: boolean;
  onNavigate?: () => void;
}

function SidebarContent({ collapsed, onNavigate }: SidebarContentProps) {
  const playlistsQuery = usePlaylists({ sort: 'recent' });
  const pinned = (playlistsQuery.data ?? [])
    .filter((playlist) => playlist.isPinned)
    .slice(0, 4);

  return (
    <div className="flex h-full flex-col">
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3" aria-label="Primary">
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
                cn(
                  'flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary',
                  collapsed && 'justify-center px-0',
                  isActive
                    ? 'bg-bg-elevated text-text-primary'
                    : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary',
                )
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
          <div
            className="flex flex-col items-center gap-1 py-1.5 text-text-muted"
            title={pinned.length > 0 ? journeyTitle(pinned) : 'Pinned'}
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            {pinned.length > 0 && (
              <span className="font-mono text-[10px] tabular-nums text-text-secondary">
                {pinned.length}
              </span>
            )}
          </div>
        ) : (
          <div>
            <p className="px-3 text-xs font-medium text-text-muted">Pinned</p>
            {pinned.length === 0 ? (
              <p className="px-3 pt-1.5 text-xs leading-relaxed text-text-muted">
                Pin a course for quick access.
              </p>
            ) : (
              <div className="mt-1.5 space-y-0.5">
                {pinned.map((playlist) => (
                  <Link
                    key={playlist.id}
                    to={
                      playlist.thumbnailVideoId
                        ? `/watch/${playlist.thumbnailVideoId}`
                        : '/courses'
                    }
                    onClick={onNavigate}
                    title={playlist.title}
                    className="flex h-8 items-center gap-2 rounded-lg px-3 text-xs text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary"
                  >
                    <Bookmark className="h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{playlist.title}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function journeyTitle(pinned: Array<{ title: string }>): string {
  return `Pinned: ${pinned.map((item) => item.title).join(', ')}`;
}

export function Sidebar() {
  const location = useLocation();
  const isWatchPage = location.pathname.startsWith('/watch/');
  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);
  const watchSidebarCollapsed = useUiStore((state) => state.watchSidebarCollapsed);
  const mobileSidebarOpen = useUiStore((state) => state.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((state) => state.setMobileSidebarOpen);
  const collapsed = isWatchPage ? watchSidebarCollapsed : sidebarCollapsed;

  return (
    <>
      <aside
        className={cn(
          'fixed bottom-0 left-0 top-[52px] z-20 hidden flex-col border-r border-border-subtle bg-bg-surface transition-[width] duration-200',
          isWatchPage ? 'xl:flex' : 'md:flex',
          collapsed ? 'w-[60px]' : 'w-[216px]',
        )}
      >
        <SidebarContent collapsed={collapsed} />
      </aside>

      {mobileSidebarOpen && (
        <div
          className={cn(
            'fixed inset-0 z-40',
            isWatchPage ? 'xl:hidden' : 'md:hidden',
          )}
        >
          <button
            type="button"
            aria-label="Close navigation sidebar"
            onClick={() => setMobileSidebarOpen(false)}
            className="absolute inset-0 bg-black/65"
          />
          <aside className="absolute bottom-0 left-0 top-0 flex w-[260px] flex-col border-r border-border-subtle bg-bg-surface">
            <div className="flex h-[52px] items-center justify-between border-b border-border-subtle px-4">
              <span className="text-sm font-semibold text-text-primary">Navigation</span>
              <IconButton
                size="sm"
                aria-label="Close navigation sidebar"
                onClick={() => setMobileSidebarOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </IconButton>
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
