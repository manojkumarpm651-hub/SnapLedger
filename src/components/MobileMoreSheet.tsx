import {
  Building2,
  ChevronRight,
  Compass,
  HelpCircle,
  Languages,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Smartphone,
  Sun,
  Tablet,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  formatDisplayProfileSummary,
  type DisplayLayoutOverride,
  type DisplayProfile,
} from '../lib/displayMode';
import { LANGUAGE_OPTIONS, type UiCopy } from '../lib/i18n';
import type { ThemeMode } from '../lib/theme';
import type { AuthSession, TargetLanguage } from '../lib/types';
import { PWAInstallButton } from './PWAInstallButton';
import type { AppView } from './TopBar';

interface MobileMoreSheetProps {
  open: boolean;
  session: AuthSession;
  t: UiCopy;
  language: TargetLanguage;
  theme: ThemeMode;
  displayProfile: DisplayProfile;
  pendingApprovalCount: number;
  hasPinLock?: boolean;
  onLockWorkspace?: () => void;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onLanguageChange: (lang: TargetLanguage) => void;
  onToggleTheme: () => void;
  onChangeDisplayOverride: (mode: DisplayLayoutOverride) => void;
  onOpenTour?: () => void;
  onSignOut: () => void;
}

const DISPLAY_MODE_OPTIONS: Array<{
  id: DisplayLayoutOverride;
  label: string;
  Icon: typeof Smartphone;
}> = [
  { id: 'auto', label: 'Auto', Icon: Smartphone },
  { id: 'mobile', label: 'Phone', Icon: Smartphone },
  { id: 'tablet', label: 'Tablet', Icon: Tablet },
  { id: 'desktop', label: 'Desktop', Icon: Monitor },
];

export function MobileMoreSheet({
  open,
  session,
  t,
  language,
  theme,
  displayProfile,
  pendingApprovalCount,
  hasPinLock = false,
  onLockWorkspace,
  onClose,
  onNavigate,
  onLanguageChange,
  onToggleTheme,
  onChangeDisplayOverride,
  onOpenTour,
  onSignOut,
}: MobileMoreSheetProps) {
  if (!open) return null;

  const isIndividual = session.accountType === 'individual';
  const showPendingBadge = !isIndividual && session.role === 'admin' && pendingApprovalCount > 0;
  const isMobileSheet = displayProfile.navShell === 'mobile-bottom';

  function handleSelectView(view: AppView) {
    onNavigate(view);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Navigation, display & workspace menu"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          isMobileSheet
            ? 'rounded-t-3xl max-h-[86vh]'
            : 'max-w-md rounded-2xl mx-4 max-h-[85vh]'
        } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle on Mobile */}
        {isMobileSheet && (
          <div className="pt-2.5 pb-1 flex justify-center">
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
          </div>
        )}

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              {isIndividual
                ? `${session.displayName} · Personal`
                : `${session.company?.name || 'Company'} (${session.role})`}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isIndividual ? 'Solo Shop Workspace' : 'Small Company Workspace'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Primary Secondary Destinations */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => handleSelectView('team')}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0E7C7B] dark:text-teal-400 flex items-center justify-center shrink-0">
                  {isIndividual ? <UserIcon className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {isIndividual ? t.navIndividual : `${t.navTeam} & Approvals`}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {isIndividual
                      ? 'Profile, trade preset & settings'
                      : 'Team, GST scheme & approvals'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {showPendingBadge && (
                  <span className="px-2 py-0.5 text-xs font-mono font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 rounded-full">
                    {pendingApprovalCount}
                  </span>
                )}
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectView('help')}
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <HelpCircle className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Help, Govt Rules &amp; Math
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    FAQs, tax laws, math &amp; security
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
            </button>

            {isIndividual && onOpenTour && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTour();
                }}
                className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Compass className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.tourBtnLabel}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Guided solo-shop walkthrough
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
              </button>
            )}
          </div>

          {/* Adaptive Display Mode */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Display Adaptability
              </span>
              <span className="text-[11px] font-medium text-[#0E7C7B] dark:text-teal-400">
                {formatDisplayProfileSummary(displayProfile)}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {DISPLAY_MODE_OPTIONS.map((opt) => {
                const active = displayProfile.override === opt.id;
                const OptIcon = opt.Icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDisplayOverride(opt.id)}
                    className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-[#0E7C7B] dark:text-teal-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <OptIcon className="h-3.5 w-3.5" />
                    <span className="text-[11px]">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language + Night Mode + Install */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-3">
            <label
              htmlFor="sheet-language-select"
              className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              <Languages className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400" />
              <span>{t.languageSelectLabel}</span>
            </label>
            <select
              id="sheet-language-select"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as TargetLanguage)}
              className="w-full min-h-[44px] px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex-1 min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-4 w-4 text-amber-300" />
                    <span>Daylight Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 text-indigo-600" />
                    <span>Night Mode</span>
                  </>
                )}
              </button>
              <PWAInstallButton />
            </div>
          </div>

          {hasPinLock && onLockWorkspace && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLockWorkspace();
              }}
              className="w-full min-h-[48px] px-4 py-2.5 text-sm font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-xl flex items-center justify-center gap-2 transition-colors"
            >
              <Lock className="h-4 w-4" />
              <span>Lock Workspace Now</span>
            </button>
          )}

          {/* Switch / Exit */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="w-full min-h-[48px] px-4 py-2.5 text-sm font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
