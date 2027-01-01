import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useUiStore } from '../../store/uiStore';
import { cn } from '../ui/cn';
import { CommandPalette } from './CommandPalette';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

interface MainShellProps {
  children: ReactNode;
}

export function MainShell({ children }: MainShellProps) {
  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);
  const watchSidebarCollapsed = useUiStore((state) => state.watchSidebarCollapsed);
  const setWatchSidebarCollapsed = useUiStore((state) => state.setWatchSidebarCollapsed);
  const location = useLocation();
  const isWatchPage = location.pathname.startsWith('/watch/');
  const collapsed = isWatchPage ? watchSidebarCollapsed : sidebarCollapsed;

  useEffect(() => {
    if (isWatchPage) {
      setWatchSidebarCollapsed(true);
    }
  }, [isWatchPage, location.pathname, setWatchSidebarCollapsed]);

  return (
    <div className="min-h-screen bg-bg-base text-text-primary">
      <TopBar />
      <Sidebar />
      <main
        className={cn(
          'min-h-screen pt-[52px] transition-[padding] duration-200',
          isWatchPage
            ? collapsed
              ? 'xl:pl-[60px]'
              : 'xl:pl-[216px]'
            : collapsed
              ? 'md:pl-[60px]'
              : 'md:pl-[216px]',
        )}
      >
        <div
          className={
            isWatchPage
              ? 'mx-auto w-full max-w-[1800px] px-4 py-4 lg:px-6'
              : 'mx-auto w-full max-w-[1360px] px-6 py-6 lg:px-8'
          }
        >
          {children}
        </div>
      </main>
      <CommandPalette />
    </div>
  );
}
