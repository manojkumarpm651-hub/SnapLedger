import {
  ArrowLeft,
  Compass,
  Languages,
  Lock,
  LogOut,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { DisplayProfile } from '../lib/displayMode';
import { LANGUAGE_OPTIONS, type UiCopy } from '../lib/i18n';
import { getCompactViewTitle, resolveActiveNavTab } from '../lib/navigation';
import type { ThemeMode } from '../lib/theme';
import type { AuthSession, TargetLanguage } from '../lib/types';
import { PWAInstallButton } from './PWAInstallButton';

export type AppView =
  | 'scan'
  | 'review'
  | 'confirmation'
  | 'inventory'
  | 'history'
  | 'manual'
  | 'team'
  | 'help';

interface TopBarProps {
  activeView: AppView;
  displayProfile: DisplayProfile;
  showCompactBack: boolean;
  onBack: () => void;
  onNavigate: (view: AppView) => void;
  language: TargetLanguage;
  onLanguageChange: (lang: TargetLanguage) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  t: UiCopy;
  session: AuthSession;
  pendingApprovalCount: number;
  hasPinLock?: boolean;
  onLockWorkspace?: () => void;
  onOpenTour?: () => void;
  onOpenMenuSheet: () => void;
  onSignOut: () => void;
}

export function TopBar({
  activeView,
  displayProfile,
  showCompactBack,
  onBack,
  onNavigate,
  language,
  onLanguageChange,
  theme,
  onToggleTheme,
  t,
  session,
  pendingApprovalCount,
  hasPinLock = false,
  onLockWorkspace,
  onOpenTour,
  onOpenMenuSheet,
  onSignOut,
}: TopBarProps) {
  const isIndividual = session.accountType === 'individual';
  const activeTab = resolveActiveNavTab(activeView);
  const { navShell } = displayProfile;
  const hasPendingBadge = !isIndividual && session.role === 'admin' && pendingApprovalCount > 0;

  const navItems: { id: AppView; label: string; badge?: number }[] = [
    { id: 'scan', label: t.navScan },
    { id: 'inventory', label: t.navInventory },
    { id: 'history', label: t.navHistory },
    {
      id: 'team',
      label: isIndividual ? t.navIndividual : t.navTeam,
      badge: hasPendingBadge ? pendingApprovalCount : undefined,
    },
    { id: 'manual', label: t.navManual },
    { id: 'help', label: t.navHelp },
  ];

  const compactTitle = getCompactViewTitle(activeView, isIndividual, {
    scan: t.navScan,
    inventory: t.navInventory,
    manual: t.navManual,
    history: t.navHistory,
    individual: t.navIndividual,
    team: t.navTeam,
    help: t.navHelp,
    review: 'Review Bill',
    confirm: 'Saved',
  });

  const identityLabel = isIndividual
    ? `Personal · ${session.displayName}`
    : `${session.company?.name || 'Company'} (${session.role})`;

  if (navShell === 'mobile-bottom') {
    return (
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 transition-colors">
        <div className="px-2.5 h-12 flex items-center justify-between gap-2">
          {/* Left: Back arrow on sub-pages or Brand emblem */}
          <div className="flex items-center gap-2 min-w-0">
            {showCompactBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label="Go back"
                className="min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('scan')}
                aria-label="SnapLedger Home"
                className="w-9 h-9 rounded-xl bg-[#0E7C7B] dark:bg-teal-600 text-white font-bold text-sm flex items-center justify-center shrink-0"
              >
                S
              </button>
            )}
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                {compactTitle}
              </div>
              <div className="text-[11px] text-[#0E7C7B] dark:text-teal-400 font-medium leading-tight truncate max-w-[175px]">
                {identityLabel}
              </div>
            </div>
          </div>

          {/* Right: Lock + Night toggle + Menu Sheet trigger */}
          <div className="flex items-center gap-1 shrink-0">
            {hasPinLock && onLockWorkspace && (
              <button
                type="button"
                onClick={onLockWorkspace}
                aria-label="Lock workspace"
                title="Lock Workspace"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors shrink-0"
              >
                <Lock className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to night mode'}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4 text-indigo-600" />}
            </button>
            <button
              type="button"
              onClick={onOpenMenuSheet}
              aria-label="Open menu and settings"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <Menu className="h-5 w-5" />
              {hasPendingBadge && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" />
              )}
            </button>
          </div>
        </div>
      </header>
    );
  }

  if (navShell === 'tablet-rail') {
    return (
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 sticky top-0 z-20 transition-colors">
        <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {showCompactBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Go back"
                className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <div className="min-w-0">
              <div className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                {compactTitle}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {identityLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isIndividual && onOpenTour && (
              <button
                type="button"
                onClick={onOpenTour}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0E7C7B] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Compass className="h-4 w-4" />
                <span>{t.tourBtnLabel}</span>
              </button>
            )}

            <div className="relative flex items-center">
              <Languages
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[#0E7C7B] dark:text-teal-400 pointer-events-none absolute left-2.5"
              />
              <select
                id="tablet-language-select"
                aria-label={t.languageSelectLabel}
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as TargetLanguage)}
                className="pl-8 pr-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg min-h-[40px] cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {hasPinLock && onLockWorkspace && (
              <button
                type="button"
                onClick={onLockWorkspace}
                aria-label="Lock workspace"
                title="Lock Workspace"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Lock</span>
              </button>
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="h-4 w-4" />
              <span>{t.signOut}</span>
            </button>
          </div>
        </div>
      </header>
    );
  }

  /* Desktop Top Navigation Bar */
  return (
    <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 transition-colors">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand + Active Workspace Role */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('scan')}
            className="min-h-[44px] flex flex-col justify-center text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E7C7B]"
          >
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              SnapLedger
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('team')}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white truncate max-w-[200px]"
            title={identityLabel}
          >
            <span className="text-slate-300 dark:text-slate-600">/</span>
            <span className="truncate">
              {isIndividual ? session.displayName : session.company?.name}
            </span>
            <span className="font-semibold text-[#0E7C7B] dark:text-teal-400 capitalize shrink-0">
              ({isIndividual ? 'Personal' : session.role})
            </span>
          </button>
        </div>

        {/* Zone 2: Desktop Single-Line Nav */}
        <nav aria-label="Primary navigation" className="flex items-center gap-4 lg:gap-5">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0E7C7B] ${
                  isActive
                    ? 'border-[#0E7C7B] dark:border-teal-400 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 rounded-full">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Tour + Display Setup + Theme + Language Switcher + Install + Exit */}
        <div className="flex items-center gap-2 shrink-0">
          {isIndividual && onOpenTour && (
            <button
              type="button"
              onClick={onOpenTour}
              aria-label={t.tourBtnLabel}
              title={t.tourBtnLabel}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0E7C7B] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Compass className="h-3.5 w-3.5 shrink-0" />
              <span>{t.tourBtnLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMenuSheet}
            aria-label="Display adaptability & quick setup"
            title="Display mode & setup"
            className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to night mode'}
            title={theme === 'dark' ? 'Daylight mode' : 'Night mode'}
            className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4 text-indigo-600" />}
          </button>

          <PWAInstallButton />

          <div className="relative flex items-center">
            <Languages
              aria-hidden="true"
              className="h-3.5 w-3.5 text-[#0E7C7B] dark:text-teal-400 pointer-events-none absolute left-2"
            />
            <select
              id="top-language-select"
              aria-label={t.languageSelectLabel}
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as TargetLanguage)}
              className="pl-7 pr-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400 min-h-[38px] cursor-pointer"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {hasPinLock && onLockWorkspace && (
            <button
              type="button"
              onClick={onLockWorkspace}
              aria-label="Lock workspace"
              title="Lock Workspace"
              className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors shrink-0"
            >
              <Lock className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            aria-label={t.signOut}
            title={`${session.displayName} · ${t.signOut}`}
            className="inline-flex items-center justify-center gap-1 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
