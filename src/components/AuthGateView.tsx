import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  KeyRound,
  Languages,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
  UserCheck,
  Users,
} from 'lucide-react';
import { INDIAN_STATE_CODES, validateGstin } from '../lib/guardrails';
import { LANGUAGE_OPTIONS, type UiCopy } from '../lib/i18n';
import { DEMO_INVITE_CODE, TRADE_PRESETS } from '../lib/store';
import type { ThemeMode } from '../lib/theme';
import type {
  AccountType,
  AuthSession,
  BusinessTradeType,
  CompanyGstScheme,
  CompanyRole,
  TargetLanguage,
} from '../lib/types';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateViewProps {
  t: UiCopy;
  language: TargetLanguage;
  onLanguageChange: (lang: TargetLanguage) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: User | null;
  cloudSessions: AuthSession[];
  authBusy: boolean;
  authError: string | null;
  onGoogleSignIn: () => Promise<User | null>;
  onGoogleSignOut: () => Promise<void>;
  onEnterCloudSession: (session: AuthSession) => void;
  onRegisterIndividual: (
    mode: 'local' | 'cloud',
    params: {
      displayName: string;
      workspaceLabel: string;
      tradeType?: BusinessTradeType;
    },
  ) => Promise<void>;
  onEnterIndividualDemo: () => void;
  onRegisterCompany: (
    mode: 'local' | 'cloud',
    params: {
      companyName: string;
      gstin: string;
      homeStateCode: string;
      adminName: string;
      requireEmployeeApproval: boolean;
      requireStaffCodeToJoin?: boolean;
      gstScheme?: CompanyGstScheme;
      tradeType?: BusinessTradeType;
    },
  ) => Promise<void>;
  onJoinEmployee: (
    mode: 'local' | 'cloud',
    params: {
      inviteCode: string;
      employeeName: string;
      department: string;
      employeeCode?: string;
    },
  ) => Promise<void>;
  onEnterDemo: (role: CompanyRole) => void;
}

const inputCls =
  'w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400';

export function AuthGateView({
  t,
  language,
  onLanguageChange,
  theme,
  onToggleTheme,
  user,
  cloudSessions,
  authBusy,
  authError,
  onGoogleSignIn,
  onGoogleSignOut,
  onEnterCloudSession,
  onRegisterIndividual,
  onEnterIndividualDemo,
  onRegisterCompany,
  onJoinEmployee,
  onEnterDemo,
}: AuthGateViewProps) {
  const [accountMode, setAccountMode] = useState<AccountType>('individual');
  const [companyPortal, setCompanyPortal] = useState<'company' | 'employee'>('company');

  // Individual fields
  const [indivName, setIndivName] = useState(user?.displayName || '');
  const [indivLabel, setIndivLabel] = useState('Personal & Shop Stock Ledger');
  const [indivTradeType, setIndivTradeType] = useState<BusinessTradeType>('kirana');

  // Company Admin fields
  const [companyName, setCompanyName] = useState('');
  const [gstScheme, setGstScheme] = useState<CompanyGstScheme>('unregistered');
  const [companyTradeType, setCompanyTradeType] = useState<BusinessTradeType>('kirana');
  const [gstin, setGstin] = useState('');
  const [homeStateCode, setHomeStateCode] = useState('29');
  const [adminName, setAdminName] = useState(user?.displayName || '');
  const [requireEmployeeApproval, setRequireEmployeeApproval] = useState(true);
  const [requireStaffCodeToJoin, setRequireStaffCodeToJoin] = useState(false);

  // Employee fields
  const [inviteCode, setInviteCode] = useState(DEMO_INVITE_CODE);
  const [employeeCode, setEmployeeCode] = useState('');
  const [employeeName, setEmployeeName] = useState(user?.displayName || '');
  const [department, setDepartment] = useState('Store Counter & Receiving');

  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const gstCheck = gstScheme !== 'unregistered' && gstin.trim() ? validateGstin(gstin) : null;

  async function handleIndividualSubmit(mode: 'local' | 'cloud', e?: FormEvent) {
    e?.preventDefault();
    setLocalError(null);
    if (!indivName.trim() && mode === 'local') {
      setLocalError('Enter your name to create or open your Individual / Solo Shop ledger.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'cloud' && !user) {
        const signedIn = await onGoogleSignIn();
        if (!signedIn) {
          setSubmitting(false);
          return;
        }
      }
      await onRegisterIndividual(mode, {
        displayName: indivName.trim() || user?.displayName || 'Personal User',
        workspaceLabel: indivLabel.trim() || 'Personal & Shop Stock Ledger',
        tradeType: indivTradeType,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not open Individual workspace.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompanySubmit(mode: 'local' | 'cloud', e?: FormEvent) {
    e?.preventDefault();
    setLocalError(null);
    if (!companyName.trim()) {
      setLocalError('Enter your Shop / Small Company name.');
      return;
    }
    if (gstScheme !== 'unregistered' && gstin.trim() && gstCheck && !gstCheck.valid) {
      setLocalError(`GSTIN error: ${gstCheck.reason}. Fix or leave blank.`);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'cloud' && !user) {
        const signedIn = await onGoogleSignIn();
        if (!signedIn) {
          setSubmitting(false);
          return;
        }
      }
      await onRegisterCompany(mode, {
        companyName: companyName.trim(),
        gstin: gstScheme === 'unregistered' ? '' : gstin.trim().toUpperCase(),
        homeStateCode: gstCheck?.stateCode || homeStateCode,
        adminName: adminName.trim() || user?.displayName || 'Shop Owner',
        requireEmployeeApproval,
        requireStaffCodeToJoin,
        gstScheme,
        tradeType: companyTradeType,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to register company.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEmployeeSubmit(mode: 'local' | 'cloud', e?: FormEvent) {
    e?.preventDefault();
    setLocalError(null);
    if (!inviteCode.trim()) {
      setLocalError('Enter your Company Invite Code (e.g. APEX-2026).');
      return;
    }
    if (!employeeName.trim() && !employeeCode.trim() && mode === 'local') {
      setLocalError('Enter your Name or Admin-assigned Staff Code to log in.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'cloud' && !user) {
        const signedIn = await onGoogleSignIn();
        if (!signedIn) {
          setSubmitting(false);
          return;
        }
      }
      await onJoinEmployee(mode, {
        inviteCode: inviteCode.trim().toUpperCase(),
        employeeName: employeeName.trim() || user?.displayName || 'Store Employee',
        department: department.trim() || 'Receiving & Warehouse',
        employeeCode: employeeCode.trim().toUpperCase() || undefined,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not join company workspace.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#090E1A] flex flex-col transition-colors">
      {/* Compact Brand + Theme + Language Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 transition-colors">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 md:px-6 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#0E7C7B] to-indigo-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
              S
            </div>
            <div className="truncate">
              <div className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                SnapLedger
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                Multilingual Bill Scanner, Bank Recon &amp; Party Khata for Local Shops &amp; Small Businesses
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:flex">
              <PWAInstallButton />
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to night mode'}
              title={theme === 'dark' ? 'Daylight mode' : 'Night mode'}
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-h-[38px] md:min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4 text-indigo-600" />}
            </button>
            <div className="relative flex items-center">
              <Languages
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[#0E7C7B] dark:text-teal-400 pointer-events-none absolute left-2.5"
              />
              <select
                id="auth-language-select"
                aria-label={t.languageSelectLabel}
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as TargetLanguage)}
                className="pl-7 pr-2 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400 min-h-[44px] cursor-pointer max-w-[132px] sm:max-w-none"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-6 py-5 md:py-8 grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left: First-Page Account Type Choice + Login/Registration (7 cols) */}
        <section className="md:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 space-y-6 shadow-xs transition-colors">
          {/* Primary Account Selector: Individual vs Company */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Choose how you want to use SnapLedger
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setAccountMode('individual');
                  setLocalError(null);
                }}
                className={`min-h-[60px] p-3 text-left rounded-xl border-2 transition-colors flex items-start gap-2.5 ${
                  accountMode === 'individual'
                    ? 'border-[#0E7C7B] dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/50 text-slate-900 dark:text-slate-100'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <UserIcon
                  className={`h-5 w-5 mt-0.5 shrink-0 ${
                    accountMode === 'individual'
                      ? 'text-[#0E7C7B] dark:text-teal-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold leading-tight">{t.authIndividualChoice}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    1-person kirana, retail &amp; daily bills
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAccountMode('company');
                  setLocalError(null);
                }}
                className={`min-h-[60px] p-3 text-left rounded-xl border-2 transition-colors flex items-start gap-2.5 ${
                  accountMode === 'company'
                    ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 text-slate-900 dark:text-slate-100'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <Building2
                  className={`h-5 w-5 mt-0.5 shrink-0 ${
                    accountMode === 'company'
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold leading-tight">{t.authCompanyChoice}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Owner Admin + staff counter, Non-GST or GST
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Connected Google Account / Existing Cloud Workspaces */}
          {user && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs text-slate-700 dark:text-slate-300 min-w-0">
                  Signed in with Google as{' '}
                  <strong className="text-slate-900 dark:text-white">{user.email || user.displayName}</strong>
                </div>
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  disabled={authBusy}
                  className="min-h-[44px] inline-flex items-center px-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline shrink-0"
                >
                  Change account
                </button>
              </div>

              {cloudSessions.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-semibold text-teal-900 dark:text-teal-300">
                    Your Saved Cloud Workspaces:
                  </div>
                  {cloudSessions.map((cs) => (
                    <div
                      key={`${cs.accountType}-${cs.company?.companyId || cs.uid}`}
                      className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 rounded-lg px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {cs.accountType === 'individual'
                            ? cs.workspaceLabel || 'Personal Ledger'
                            : cs.company?.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {cs.accountType === 'individual' ? (
                            <span>Individual · {cs.displayName}</span>
                          ) : (
                            <>
                              Role: <span className="font-semibold capitalize">{cs.role}</span> · Code:{' '}
                              <span className="font-mono">{cs.company?.inviteCode}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterCloudSession(cs)}
                        className="min-h-[44px] px-4 py-1.5 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg shrink-0"
                      >
                        Enter
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(authError || localError) && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs text-red-800 dark:text-red-200"
            >
              {localError || authError}
            </div>
          )}

          {accountMode === 'individual' ? (
            /* INDIVIDUAL LOGIN / REGISTRATION */
            <div className="space-y-5">
              {/* Compact Above-the-Fold Quick Demo on Mobile & Desktop */}
              <button
                type="button"
                onClick={onEnterIndividualDemo}
                className="w-full min-h-[52px] px-3.5 py-2.5 text-left rounded-xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/40 hover:bg-teal-100/70 dark:hover:bg-teal-900/50 transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#0E7C7B] dark:text-teal-400 shrink-0" />
                    <span>Try Solo Shop Demo · Aarav Patel</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    Guided App Tour, starter stock &amp; Party Khata
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#0E7C7B] dark:text-teal-400 shrink-0">
                  Launch →
                </span>
              </button>

              <form onSubmit={(e) => handleIndividualSubmit('local', e)} className="space-y-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    {t.individualPortalTitle}
                  </h1>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    {t.individualPortalSubtitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="indiv-name"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Your Name
                    </label>
                    <input
                      id="indiv-name"
                      type="text"
                      placeholder="e.g. Aarav Patel"
                      value={indivName}
                      onChange={(e) => setIndivName(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="indiv-label"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Shop / Personal Ledger Name (optional)
                    </label>
                    <input
                      id="indiv-label"
                      type="text"
                      placeholder="Personal & Shop Stock Ledger"
                      value={indivLabel}
                      onChange={(e) => setIndivLabel(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Shop / Trade Starter Stock Selector */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Trade / Shop Type (seeds starter stock items)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {TRADE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setIndivTradeType(preset.id)}
                        className={`min-h-[46px] last:col-span-2 sm:last:col-span-1 px-2.5 py-2 text-left rounded-lg border transition-colors ${
                          indivTradeType === preset.id
                            ? 'border-[#0E7C7B] dark:border-teal-400 bg-teal-50 dark:bg-teal-950/50 text-slate-900 dark:text-slate-100'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-tight">{preset.shortLabel}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {preset.hint}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting || authBusy}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <UserIcon className="h-4 w-4" />
                    Continue on This Device
                  </button>
                  <button
                    type="button"
                    disabled={submitting || authBusy}
                    onClick={() => handleIndividualSubmit('cloud')}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400" />
                    {user ? 'Open Cloud Personal Ledger' : 'Sign in with Google & Sync'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* COMPANY MODE: COMPANY ADMIN + EMPLOYEE LOGIN */
            <div className="space-y-5">
              {/* Sub-switch: Company Admin vs Employee Login */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setCompanyPortal('company');
                    setLocalError(null);
                  }}
                  className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                    companyPortal === 'company'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Building2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  {t.authCompanyTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCompanyPortal('employee');
                    setLocalError(null);
                  }}
                  className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                    companyPortal === 'employee'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  {t.authEmployeeTab}
                </button>
              </div>

              {/* Compact Above-the-Fold Company Sandbox Launcher */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onEnterDemo('admin')}
                  className="min-h-[48px] px-3 py-2 text-left rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/50 transition-colors"
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Demo Admin</span>
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                    Rajesh · Apex Traders
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onEnterDemo('employee')}
                  className="min-h-[48px] px-3 py-2 text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Demo Staff</span>
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                    Priya · {DEMO_INVITE_CODE}
                  </div>
                </button>
              </div>

              {companyPortal === 'company' ? (
                <form onSubmit={(e) => handleCompanySubmit('local', e)} className="space-y-4">
                  <div>
                    <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      {t.companyPortalTitle}
                    </h1>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Curated for 2–25 person shops and local firms: pick Non-GST, Composition (Sec 10), or Regular GST to match your scale automatically.
                    </p>
                  </div>

                  {/* GST Registration Scale Scheme */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      GST Registration &amp; Compliance Scale
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        {
                          id: 'unregistered' as const,
                          title: 'Non-GST Local Shop',
                          desc: 'Hide GSTIN, HSN & TDS',
                        },
                        {
                          id: 'composition' as const,
                          title: 'Composition (Sec 10)',
                          desc: 'Bill of Supply · No ITC',
                        },
                        {
                          id: 'regular' as const,
                          title: 'Regular GST',
                          desc: 'GST 2.0, HSN, TDS & 2B',
                        },
                      ].map((scheme) => (
                        <button
                          key={scheme.id}
                          type="button"
                          onClick={() => setGstScheme(scheme.id)}
                          className={`min-h-[54px] px-3 py-2 text-left rounded-lg border transition-colors ${
                            gstScheme === scheme.id
                              ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/50 text-slate-900 dark:text-slate-100'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight">{scheme.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {scheme.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="reg-company-name"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Shop / Small Company Name
                      </label>
                      <input
                        id="reg-company-name"
                        type="text"
                        required
                        placeholder="e.g. Balaji Hardware & Traders"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="reg-admin-name"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Owner / Admin Name
                      </label>
                      <input
                        id="reg-admin-name"
                        type="text"
                        placeholder="e.g. Rajesh Kumar"
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        className={inputCls}
                      />
                    </div>

                    {gstScheme !== 'unregistered' && (
                      <div>
                        <label
                          htmlFor="reg-company-gstin"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Company GSTIN {gstScheme === 'regular' ? '(optional)' : '(Composition)'}
                        </label>
                        <input
                          id="reg-company-gstin"
                          type="text"
                          maxLength={15}
                          placeholder="15-char GSTIN (e.g. 29AABCA1234K1ZU)"
                          value={gstin}
                          onChange={(e) => setGstin(e.target.value.toUpperCase())}
                          className="w-full min-h-[44px] px-3 py-2 text-xs font-mono uppercase border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
                        />
                        {gstCheck && (
                          <div
                            className={`mt-1 text-[11px] ${
                              gstCheck.valid
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {gstCheck.valid ? `Valid · ${gstCheck.stateName}` : gstCheck.reason}
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="reg-home-state"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        {gstScheme === 'unregistered' ? 'Shop State' : 'Home State (CGST/SGST vs IGST)'}
                      </label>
                      <select
                        id="reg-home-state"
                        value={gstCheck?.stateCode || homeStateCode}
                        onChange={(e) => setHomeStateCode(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
                      >
                        {Object.entries(INDIAN_STATE_CODES).map(([code, name]) => (
                          <option key={code} value={code}>
                            {code} · {name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="min-h-[44px] w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={requireEmployeeApproval}
                          onChange={(e) => setRequireEmployeeApproval(e.target.checked)}
                          className="rounded border-slate-300 dark:border-slate-600 text-[#0E7C7B]"
                        />
                        <span>Require Owner approval for staff bills</span>
                      </label>
                      <label className="min-h-[44px] w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={requireStaffCodeToJoin}
                          onChange={(e) => setRequireStaffCodeToJoin(e.target.checked)}
                          className="rounded border-slate-300 dark:border-slate-600 text-indigo-600"
                        />
                        <span>Require Staff Code from Admin to join</span>
                      </label>
                    </div>
                  </div>

                  {/* Trade / Shop Preset */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Business / Trade Preset (seeds local starter items)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {TRADE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setCompanyTradeType(preset.id)}
                          className={`min-h-[46px] last:col-span-2 sm:last:col-span-1 px-2.5 py-2 text-left rounded-lg border transition-colors ${
                            companyTradeType === preset.id
                              ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/50 text-slate-900 dark:text-slate-100'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="text-xs font-semibold leading-tight">{preset.shortLabel}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {preset.hint}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={submitting || authBusy}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <Building2 className="h-4 w-4" />
                      Create Local Shop / Company
                    </button>
                    <button
                      type="button"
                      disabled={submitting || authBusy}
                      onClick={() => handleCompanySubmit('cloud')}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      {user ? 'Create in Cloud (Firestore)' : 'Sign in with Google & Create'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={(e) => handleEmployeeSubmit('local', e)} className="space-y-4">
                  <div>
                    <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      {t.employeePortalTitle}
                    </h1>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Sign in with your Company Invite Code (plus your Admin-assigned Staff Code if given one).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="emp-invite-code"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Company Invite Code
                      </label>
                      <div className="relative">
                        <KeyRound className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="emp-invite-code"
                          type="text"
                          required
                          placeholder="APEX-2026"
                          value={inviteCode}
                          onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                          className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono uppercase border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="emp-staff-code"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Staff Code (required if Join Lock is on)
                      </label>
                      <div className="relative">
                        <BadgeCheck className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="emp-staff-code"
                          type="text"
                          placeholder="e.g. EMP-101"
                          value={employeeCode}
                          onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                          className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono uppercase border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="emp-name"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Your Name
                      </label>
                      <input
                        id="emp-name"
                        type="text"
                        placeholder="e.g. Priya Sharma"
                        value={employeeName}
                        onChange={(e) => setEmployeeName(e.target.value)}
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="emp-dept"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Department / Store Desk
                      </label>
                      <input
                        id="emp-dept"
                        type="text"
                        placeholder="Receiving & Warehouse"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={submitting || authBusy}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <UserCheck className="h-4 w-4" />
                      Join Local Workspace
                    </button>
                    <button
                      type="button"
                      disabled={submitting || authBusy}
                      onClick={() => handleEmployeeSubmit('cloud')}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      {user ? 'Join Cloud Company' : 'Sign in with Google & Join'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </section>

        {/* Right: Mode-Specific Workflow Overview (5 cols) */}
        <aside className="md:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 transition-colors">
          {accountMode === 'individual' ? (
            <>
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Individual &amp; Solo-Shopkeeper Mode
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Clean personal bill tracking with zero corporate GSTIN, TDS, or Admin approval overhead.
                </p>
              </div>

              <div className="space-y-4 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="pt-1 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <CheckCircle2 className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400 shrink-0" />
                    1. Multilingual Receipt Scan + App Tour
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Includes a step-by-step tour of how to snap bills in Hindi, Tamil, Marathi, or English and translate every line item.
                  </p>
                </div>

                <div className="pt-4 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <CheckCircle2 className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    2. Simple Math &amp; Stock Alerts
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Checks Qty × Rate − Discount against printed totals, detects duplicate bills, and alerts on rate spikes.
                  </p>
                </div>

                <div className="pt-4 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    3. Party Khata, UPI &amp; Bank CSV Match
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Reconciles bank or UPI statements against unpaid shop bills, tracks cashflow aging, and sends payment reminders.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Built for Small Companies &amp; Local Businesses
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Adapts math, tax forms, and counter workflows cleanly to Non-GST shops, Composition dealers, or Regular GST businesses.
                </p>
              </div>

              <div className="space-y-4 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="pt-1 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <CheckCircle2 className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400 shrink-0" />
                    1. Scale-Aware Tax &amp; Compliance Rules
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Non-GST shops get pure Qty × Rate math without GSTIN/HSN clutter; Composition enforces Sec 10 Bill of Supply; Regular GST enables GST 2.0, TDS &amp; MSME 45d alerts.
                  </p>
                </div>

                <div className="pt-4 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    2. Bank CSV Recon, Credit Aging &amp; Returns
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Auto-match NEFT/UPI statement debits against supplier bills, track overdue buckets, and record credit notes with stock return adjustments.
                  </p>
                </div>

                <div className="pt-4 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <CheckCircle2 className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    3. Counter Staff Logins &amp; Owner Approvals
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Create staff accounts with Staff Codes, edit roles/counters, learn Vendor Memory pack rules, and export WhatsApp reorder lists.
                  </p>
                </div>
              </div>
            </>
          )}
        </aside>
      </main>
    </div>
  );
}
