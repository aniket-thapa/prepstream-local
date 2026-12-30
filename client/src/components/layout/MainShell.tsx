import type { ReactNode } from 'react';
import { useUiStore } from '../../store/uiStore';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

interface MainShellProps {
  children: ReactNode;
}

export function MainShell({ children }: MainShellProps) {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);

  return (
    <div className="min-h-screen bg-bg-base text-text-primary">
      <TopBar />
      <Sidebar />
      <main
        className={`min-h-screen pt-14 transition-[padding] duration-200 ${
          collapsed ? 'md:pl-[68px]' : 'md:pl-[220px]'
        }`}
      >
        <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
