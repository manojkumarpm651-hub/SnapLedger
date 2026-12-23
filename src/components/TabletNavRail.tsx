import {
  Building2,
  ClipboardEdit,
  FileText,
  HelpCircle,
  Moon,
  Package,
  ScanLine,
  SlidersHorizontal,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { getTabletRailItems, resolveActiveNavTab } from '../lib/navigation';
import type { ThemeMode } from '../lib/theme';
import type { AuthSession } from '../lib/types';
import type { AppView } from './TopBar';
import type { UiCopy } from '../lib/i18n';

interface TabletNavRailProps {
  activeView: AppView;
  session: AuthSession;
  t: UiCopy;
  theme: ThemeMode;
  pendingApprovalCount: number;
  onNavigate: (view: AppView) => void;
  onToggleTheme: () => void;
  onOpenMenuSheet: () => void;
}

export function TabletNavRail({
  activeView,
  session,
  t,
  theme,
  pendingApprovalCount,
  onNavigate,
  onToggleTheme,
  onOpenMenuSheet,
}: TabletNavRailProps) {
  const isIndividual = session.accountType === 'individual';
  const activeTab = resolveActiveNavTab(activeView);

  const iconMap: Record<AppView, typeof ScanLine> = {
    scan: ScanLine,
    review: ScanLine,
    confirmation: ScanLine,
    inventory: Package,
    manual: ClipboardEdit,
    history: FileText,
    team: isIndividual ? UserIcon : Building2,
    help: HelpCircle,
  };

  const items = getTabletRailItems({
    isIndividual,
    isAdmin: !isIndividual && session.role === 'admin',
    pendingApprovalCount,
    labels: {
      scan: 'Scan',
      inventory: 'Stock',
      manual: 'Manual',
      history: 'Bills',
      individual: 'Ledger',
      team: 'Company',
      help: t.navHelp,
    },
  });

  return (
    <aside
      aria-label="Tablet navigation rail"
      className="w-20 shrink-0 sticky top-0 h-screen bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-r border-slate-200 dark:border-slate-800 flex flex-col items-center justify-between py-3 px-1.5 z-30 transition-colors"
    >
      {/* Top Brand Emblem */}
      <button
        type="button"
        onClick={() => onNavigate('scan')}
        aria-label="SnapLedger home"
        className="w-11 h-11 rounded-xl bg-[#0E7C7B] dark:bg-teal-600 text-white font-bold text-base flex items-center justify-center shadow-xs hover:bg-[#0b6665] dark:hover:bg-teal-500 transition-colors shrink-0"
      >
        S
      </button>

      {/* Primary Vertical Touch Destinations */}
      <nav aria-label="Tablet primary navigation" className="w-full flex flex-col items-center gap-1.5 my-auto">
        {items.map((item) => {
          const Icon = iconMap[item.id];
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
              className={`relative w-full min-h-[56px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors ${
                isActive
                  ? 'bg-teal-50 dark:bg-teal-950/70 text-[#0E7C7B] dark:text-teal-300 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 px-1 min-w-[16px] h-4 flex items-center justify-center text-[10px] font-mono font-bold bg-amber-500 text-white rounded-full">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-tight truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Rail Quick Controls */}
      <div className="w-full flex flex-col items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to night mode'}
          className="w-full min-h-[44px] rounded-xl flex items-center justify-center text-slate-600 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5 text-indigo-600" />}
        </button>
        <button
          type="button"
          onClick={onOpenMenuSheet}
          aria-label="Open display, language and workspace options"
          className="w-full min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="text-[10px] leading-tight">Setup</span>
        </button>
      </div>
    </aside>
  );
}
