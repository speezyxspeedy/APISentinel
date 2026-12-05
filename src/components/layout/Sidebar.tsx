import React from 'react';
import {
  Activity,
  Clock,
  FolderKanban,
  GitCompareArrows,
  LayoutDashboard,
  Send,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { NavSection } from '../../types/sentinel';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  isMonitoringActive: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tester', label: 'API Tester', icon: Send },
  { id: 'collections', label: 'Collections', icon: FolderKanban },
  { id: 'monitor', label: 'Health Monitor', icon: Activity },
  { id: 'schema', label: 'Schema Validator', icon: ShieldCheck },
  { id: 'regression', label: 'Regression Testing', icon: GitCompareArrows },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  isMonitoringActive,
  mobileOpen,
  onCloseMobile,
}) => {
  const handleSelect = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#111318] border-r border-zinc-200 dark:border-[#222630] w-[248px]">
      {/* Brand header */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-zinc-200 dark:border-[#222630] shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="text-[15px] font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap"
        >
          API Sentinel
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation List */}
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto p-3 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.03]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>

              {item.id === 'monitor' && isMonitoringActive && (
                <span
                  className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 shrink-0"
                  title="Browser health monitoring active"
                >
                  Live
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex lg:shrink-0">{navContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full">{navContent}</div>
        </div>
      )}
    </>
  );
};
