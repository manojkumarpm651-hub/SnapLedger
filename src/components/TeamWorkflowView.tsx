import { useEffect, useState, type FormEvent } from 'react';
import {
  Brain,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Compass,
  Download,
  History,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  auditLogsToCsv,
  formatInr,
  INDIAN_STATE_CODES,
  isGstComplianceEnabled,
  isRegularGstScheme,
  validateGstin,
} from '../lib/guardrails';
import type { UiCopy } from '../lib/i18n';
import { getAuditActionLabel, type WorkspacePinRecord } from '../lib/securityLock';
import { TRADE_PRESETS } from '../lib/store';
import type {
  AuditLogEntry,
  AuthSession,
  BusinessTradeType,
  CompanyGstScheme,
  CompanyMember,
  CompanyProfile,
  CompanyRole,
  ExtractionResult,
  VendorRule,
} from '../lib/types';
import type { AppView } from './TopBar';

interface TeamWorkflowViewProps {
  session: AuthSession;
  t: UiCopy;
  members: CompanyMember[];
  invoices: ExtractionResult[];
  vendorRules: VendorRule[];
  auditLogs?: AuditLogEntry[];
  pinRecord?: WorkspacePinRecord | null;
  onSavePin?: (params: {
    currentPin?: string;
    newPin: string;
    idleMinutes: 0 | 5 | 15 | 30;
  }) => Promise<void>;
  onRemovePin?: (currentPin: string) => Promise<void>;
  onLockNow?: () => void;
  busyActionId: string | null;
  onNavigate?: (view: AppView) => void;
  onApproveInvoice: (invoice: ExtractionResult) => Promise<void>;
  onRejectInvoice: (invoiceId: string, reason: string) => Promise<void>;
  onUpdateCompanySettings: (
    patch: Pick<CompanyProfile, 'name' | 'gstin' | 'homeStateCode' | 'requireEmployeeApproval'> & {
      requireStaffCodeToJoin?: boolean;
      gstScheme?: CompanyGstScheme;
      tradeType?: BusinessTradeType;
    },
  ) => Promise<void>;
  onRotateInviteCode?: () => Promise<void>;
  onUpdateIndividualProfile?: (patch: {
    displayName: string;
    workspaceLabel: string;
    tradeType?: BusinessTradeType;
  }) => Promise<void>;
  onOpenIndividualTour?: () => void;
  onCreateEmployee: (params: {
    displayName: string;
    department: string;
    employeeCode?: string;
    email?: string;
    role?: CompanyRole;
  }) => Promise<void>;
  onUpdateEmployee: (
    memberId: string,
    patch: {
      displayName: string;
      department: string;
      role: CompanyRole;
      status: 'active' | 'disabled';
      employeeCode?: string | null;
      isPendingInvite?: boolean;
    },
  ) => Promise<void>;
  onDeleteEmployee: (memberId: string, options?: { isPendingInvite?: boolean }) => Promise<void>;
  onToggleMemberStatus: (
    memberUid: string,
    nextStatus: 'active' | 'disabled',
    options?: { isPendingInvite?: boolean },
  ) => Promise<void>;
  onDeleteVendorRule: (ruleId: string) => Promise<void>;
  onSignOutSession: () => Promise<void>;
}

const teamInputCls =
  'w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400';

const teamSelectCls =
  'w-full min-h-[42px] px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400';

export function TeamWorkflowView({
  session,
  members,
  invoices,
  vendorRules,
  auditLogs = [],
  pinRecord = null,
  onSavePin,
  onRemovePin,
  onLockNow,
  busyActionId,
  onNavigate,
  onApproveInvoice,
  onRejectInvoice,
  onUpdateCompanySettings,
  onRotateInviteCode,
  onUpdateIndividualProfile,
  onOpenIndividualTour,
  onCreateEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onToggleMemberStatus,
  onDeleteVendorRule,
  onSignOutSession,
}: TeamWorkflowViewProps) {
  const [indivName, setIndivName] = useState(session.displayName);
  const [indivLabel, setIndivLabel] = useState(session.workspaceLabel || 'Personal & Shop Stock Ledger');
  const [indivTradeType, setIndivTradeType] = useState<BusinessTradeType>(session.tradeType || 'kirana');
  const [savingIndiv, setSavingIndiv] = useState(false);
  const [savedIndivNotice, setSavedIndivNotice] = useState(false);

  const company = session.company;
  const isAdmin = session.accountType === 'company' && session.role === 'admin';
  const [copiedCode, setCopiedCode] = useState(false);
  const [rotatingCode, setRotatingCode] = useState(false);

  const [companyName, setCompanyName] = useState(company?.name || '');
  const [gstScheme, setGstScheme] = useState<CompanyGstScheme>(company?.gstScheme || 'regular');
  const [companyTradeType, setCompanyTradeType] = useState<BusinessTradeType>(
    company?.tradeType || 'distributor',
  );
  const [companyGstin, setCompanyGstin] = useState(company?.gstin || '');
  const [homeStateCode, setHomeStateCode] = useState(company?.homeStateCode || '29');
  const [requireApproval, setRequireApproval] = useState(Boolean(company?.requireEmployeeApproval));
  const [requireStaffCode, setRequireStaffCode] = useState(Boolean(company?.requireStaffCodeToJoin));
  const [savingCompany, setSavingCompany] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Device PIN Lock & Auto-Lock state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [idleMinutes, setIdleMinutes] = useState<0 | 5 | 15 | 30>(pinRecord?.idleMinutes ?? 15);
  const [savingPin, setSavingPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinNotice, setPinNotice] = useState<string | null>(null);

  useEffect(() => {
    setIdleMinutes(pinRecord?.idleMinutes ?? 15);
  }, [pinRecord?.idleMinutes]);

  useEffect(() => {
    if (!company) return;
    setCompanyName(company.name);
    setGstScheme(company.gstScheme || 'regular');
    setCompanyTradeType(company.tradeType || 'distributor');
    setCompanyGstin(company.gstin || '');
    setHomeStateCode(company.homeStateCode || '29');
    setRequireApproval(Boolean(company.requireEmployeeApproval));
    setRequireStaffCode(Boolean(company.requireStaffCodeToJoin));
  }, [company]);

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const [showAddStaff, setShowAddStaff] = useState(false);
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpDept, setNewEmpDept] = useState('Receiving & Warehouse');
  const [newEmpCode, setNewEmpCode] = useState('');
  const [newEmpEmail, setNewEmpEmail] = useState('');
  const [staffError, setStaffError] = useState<string | null>(null);
  const [savingStaff, setSavingStaff] = useState(false);

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editEmpName, setEditEmpName] = useState('');
  const [editEmpDept, setEditEmpDept] = useState('');
  const [editEmpRole, setEditEmpRole] = useState<CompanyRole>('employee');
  const [editEmpStatus, setEditEmpStatus] = useState<'active' | 'disabled'>('active');
  const [editEmpCode, setEditEmpCode] = useState('');
  const [sectionFilter, setSectionFilter] = useState<
    'all' | 'approvals' | 'staff' | 'settings' | 'security' | 'memory'
  >('all');

  async function handlePinFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (!onSavePin) return;
    setPinError(null);
    setPinNotice(null);
    const cleanedNew = newPin.trim();
    if (!/^\d{4,8}$/.test(cleanedNew)) {
      setPinError('Security PIN must be 4 to 8 numeric digits.');
      return;
    }
    if (cleanedNew !== confirmPin.trim()) {
      setPinError('New PIN and confirmation PIN do not match.');
      return;
    }
    if (pinRecord && !currentPin.trim()) {
      setPinError('Enter your current Security PIN before changing it.');
      return;
    }
    setSavingPin(true);
    try {
      await onSavePin({
        currentPin: pinRecord ? currentPin.trim() : undefined,
        newPin: cleanedNew,
        idleMinutes,
      });
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinNotice(pinRecord ? 'Workspace Security PIN updated.' : 'Workspace Security PIN enabled.');
      setTimeout(() => setPinNotice(null), 2600);
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Could not update Security PIN.');
    } finally {
      setSavingPin(false);
    }
  }

  async function handleRemovePinClick() {
    if (!onRemovePin || !pinRecord) return;
    setPinError(null);
    setPinNotice(null);
    if (!currentPin.trim()) {
      setPinError('Enter your current Security PIN to disable the PIN lock.');
      return;
    }
    setSavingPin(true);
    try {
      await onRemovePin(currentPin.trim());
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinNotice('Workspace Security PIN removed.');
      setTimeout(() => setPinNotice(null), 2600);
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Could not remove Security PIN.');
    } finally {
      setSavingPin(false);
    }
  }

  function handleExportAuditCsv() {
    const csv = auditLogsToCsv(auditLogs);
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `snap-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function formatAuditTimestamp(iso: string): string {
    try {
      return new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  }

  function renderSecurityAndAuditSection(canConfigurePin: boolean, canViewAudit: boolean) {
    return (
      <div className="space-y-6">
        {/* Shared-Device Security PIN & Idle Auto-Lock */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
                <Lock className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400" />
                Device PIN Lock &amp; Idle Auto-Lock
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {canConfigurePin
                  ? 'Protect this workspace on shared shop counters or browsers with a salted 4–8 digit PIN.'
                  : 'Workspace PIN protection is managed by your Company Admin.'}
              </p>
            </div>
            {pinRecord && onLockNow && (
              <button
                type="button"
                onClick={onLockNow}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-lg transition-colors"
              >
                <Lock className="h-3.5 w-3.5" />
                Lock Workspace Now
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold ${
                pinRecord
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {pinRecord ? 'PIN Lock Active' : 'No PIN Lock Configured'}
            </span>
            {pinRecord && (
              <span className="text-slate-500 dark:text-slate-400">
                {pinRecord.idleMinutes > 0
                  ? `Auto-locks after ${pinRecord.idleMinutes} min of inactivity`
                  : 'Locks on reload or Lock Now'}
              </span>
            )}
          </div>

          {canConfigurePin && onSavePin && (
            <form onSubmit={handlePinFormSubmit} className="space-y-3 text-xs pt-1">
              {pinError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200"
                >
                  {pinError}
                </div>
              )}
              {pinNotice && (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                  {pinNotice}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {pinRecord && (
                  <div>
                    <label htmlFor="sec-current-pin" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Current PIN
                    </label>
                    <input
                      id="sec-current-pin"
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={8}
                      placeholder="••••"
                      value={currentPin}
                      onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                      className={teamInputCls}
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="sec-new-pin" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {pinRecord ? 'New PIN (4–8 digits)' : 'Set PIN (4–8 digits)'}
                  </label>
                  <input
                    id="sec-new-pin"
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={8}
                    placeholder="e.g. 4829"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                    className={teamInputCls}
                  />
                </div>
                <div>
                  <label htmlFor="sec-confirm-pin" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Confirm PIN
                  </label>
                  <input
                    id="sec-confirm-pin"
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={8}
                    placeholder="Re-enter PIN"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    className={teamInputCls}
                  />
                </div>
                <div>
                  <label htmlFor="sec-idle-timeout" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Idle Auto-Lock
                  </label>
                  <select
                    id="sec-idle-timeout"
                    value={idleMinutes}
                    onChange={(e) => setIdleMinutes(Number(e.target.value) as 0 | 5 | 15 | 30)}
                    className={teamSelectCls}
                  >
                    <option value={0}>Reload / Manual Only</option>
                    <option value={5}>After 5 minutes</option>
                    <option value={15}>After 15 minutes</option>
                    <option value={30}>After 30 minutes</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {pinRecord && onRemovePin && (
                  <button
                    type="button"
                    disabled={savingPin}
                    onClick={handleRemovePinClick}
                    className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-lg transition-colors disabled:opacity-50"
                  >
                    Disable PIN Lock
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingPin}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {savingPin ? 'Saving…' : pinRecord ? 'Update PIN Lock' : 'Enable PIN Lock'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Tamper-Evident Append-Only Audit Trail */}
        {canViewAudit && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
                  <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Tamper-Evident Audit Trail ({auditLogs.length})
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Append-only security &amp; ledger event log. Entries cannot be edited or deleted once written.
                </p>
              </div>
              {auditLogs.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportAuditCsv}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Audit CSV
                </button>
              )}
            </div>

            {auditLogs.length === 0 ? (
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No audit events recorded yet. Bill confirmations, approvals, payments, staff changes, and PIN updates appear here automatically.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                {auditLogs.slice(0, 50).map((entry) => (
                  <div key={entry.id} className="p-3.5 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-white dark:bg-slate-900">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {getAuditActionLabel(entry.action)}
                        </span>
                        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                          {entry.actorName} ({entry.actorRole})
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-400 break-words">
                        {entry.summary}
                      </div>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {formatAuditTimestamp(entry.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (session.accountType === 'individual' || !company) {
    return (
      <section className="max-w-3xl mx-auto py-6 md:py-8 px-4 md:px-6 space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0E7C7B] dark:text-teal-400">
              <UserIcon className="h-3.5 w-3.5" />
              <span>Individual Workspace</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {session.mode === 'cloud' ? 'Cloud Sync (Firestore)' : 'Private Device Ledger'}
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {session.workspaceLabel || 'Personal Bill & Stock Ledger'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Signed in as <strong className="text-slate-900 dark:text-slate-100">{session.displayName}</strong> · Simplified math &amp; Party Khata active
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenIndividualTour && (
              <button
                type="button"
                onClick={onOpenIndividualTour}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg transition-colors"
              >
                <Compass className="h-3.5 w-3.5" />
                Open App Tour
              </button>
            )}
            <button
              type="button"
              onClick={onSignOutSession}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch Account / Exit
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Personal Ledger Settings</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Your Individual workspace stays completely separate from Company B2B rules (no GSTIN checksums, TDS, e-Way Bill, or approval queues).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label htmlFor="indiv-profile-name" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Your Name
              </label>
              <input
                id="indiv-profile-name"
                type="text"
                value={indivName}
                onChange={(e) => setIndivName(e.target.value)}
                className={teamInputCls}
              />
            </div>
            <div>
              <label htmlFor="indiv-profile-label" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ledger / Shop Title
              </label>
              <input
                id="indiv-profile-label"
                type="text"
                value={indivLabel}
                onChange={(e) => setIndivLabel(e.target.value)}
                className={teamInputCls}
              />
            </div>
            <div>
              <label htmlFor="indiv-profile-trade" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Shop / Trade Type
              </label>
              <select
                id="indiv-profile-trade"
                value={indivTradeType}
                onChange={(e) => setIndivTradeType(e.target.value as BusinessTradeType)}
                className={teamSelectCls}
              >
                {TRADE_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              {savedIndivNotice ? 'Personal ledger details saved.' : ''}
            </span>
            {onUpdateIndividualProfile && (
              <button
                type="button"
                disabled={savingIndiv}
                onClick={async () => {
                  setSavingIndiv(true);
                  try {
                    await onUpdateIndividualProfile({
                      displayName: indivName.trim() || session.displayName,
                      workspaceLabel: indivLabel.trim() || 'Personal & Shop Stock Ledger',
                      tradeType: indivTradeType,
                    });
                    setSavedIndivNotice(true);
                    setTimeout(() => setSavedIndivNotice(false), 2200);
                  } finally {
                    setSavingIndiv(false);
                  }
                }}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingIndiv ? 'Saving…' : 'Save Details'}
              </button>
            )}
          </div>
        </div>

        {renderSecurityAndAuditSection(true, true)}
      </section>
    );
  }

  const taxCompliance = isGstComplianceEnabled('company', company.gstScheme);
  const regularGst = isRegularGstScheme('company', company.gstScheme);
  const gstSchemeLabel =
    company.gstScheme === 'unregistered'
      ? 'Non-GST Local Shop'
      : company.gstScheme === 'composition'
        ? 'Composition (Sec 10)'
        : 'Regular GST';

  const pendingInvoices = invoices.filter((inv) => inv.approvalStatus === 'Pending Approval');
  const mySubmissions = invoices.filter((inv) => inv.submittedByUid === session.uid);
  const gstCheck =
    gstScheme !== 'unregistered' && companyGstin.trim() ? validateGstin(companyGstin) : null;

  function handleCopyInvite() {
    if (!company) return;
    navigator.clipboard.writeText(company.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  async function handleSaveSettings() {
    if (!company) return;
    setSavingCompany(true);
    try {
      await onUpdateCompanySettings({
        name: companyName.trim() || company.name,
        gstin: gstScheme === 'unregistered' ? '' : companyGstin.trim().toUpperCase(),
        homeStateCode: gstCheck?.stateCode || homeStateCode,
        requireEmployeeApproval: requireApproval,
        requireStaffCodeToJoin: requireStaffCode,
        gstScheme,
        tradeType: companyTradeType,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } finally {
      setSavingCompany(false);
    }
  }

  async function handleAddEmployee(e: FormEvent) {
    e.preventDefault();
    setStaffError(null);
    if (!newEmpName.trim()) {
      setStaffError('Enter the employee full name.');
      return;
    }
    setSavingStaff(true);
    try {
      await onCreateEmployee({
        displayName: newEmpName.trim(),
        department: newEmpDept.trim() || 'Receiving & Warehouse',
        employeeCode: newEmpCode.trim().toUpperCase() || undefined,
        email: newEmpEmail.trim() || undefined,
        role: 'employee',
      });
      setNewEmpName('');
      setNewEmpDept('Receiving & Warehouse');
      setNewEmpCode('');
      setNewEmpEmail('');
      setShowAddStaff(false);
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Could not create employee.');
    } finally {
      setSavingStaff(false);
    }
  }

  function startEditingMember(m: CompanyMember) {
    setStaffError(null);
    setEditingMemberId(m.userId);
    setEditEmpName(m.displayName);
    setEditEmpDept(m.department);
    setEditEmpRole(m.role);
    setEditEmpStatus(m.status);
    setEditEmpCode(m.employeeCode || '');
  }

  async function handleSaveMemberEdit(m: CompanyMember) {
    setStaffError(null);
    if (!editEmpName.trim()) {
      setStaffError('Employee name cannot be empty.');
      return;
    }
    setSavingStaff(true);
    try {
      await onUpdateEmployee(m.userId, {
        displayName: editEmpName.trim(),
        department: editEmpDept.trim() || 'Operations',
        role: editEmpRole,
        status: editEmpStatus,
        employeeCode: editEmpCode.trim().toUpperCase() || m.employeeCode || null,
        isPendingInvite: m.isPendingInvite,
      });
      setEditingMemberId(null);
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Could not update employee.');
    } finally {
      setSavingStaff(false);
    }
  }

  return (
    <section className="max-w-6xl mx-auto py-6 md:py-8 px-4 md:px-6 space-y-6">
      {/* Top Role & Company Identity Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-indigo-700 dark:text-indigo-400">
              {isAdmin ? 'Company Admin Console' : 'Employee Workspace'}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
              ·
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {gstSchemeLabel} · {session.mode === 'cloud' ? 'Cloud Sync (Firestore)' : 'Local Shop Workspace'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">{company.name}</h1>
          <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
            <span>
              Signed in as <strong className="text-slate-900 dark:text-slate-100">{session.displayName}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>{session.department}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              {taxCompliance && company.gstin ? company.gstin : `State ${company.homeStateCode}`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Invite Code:</span>
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{company.inviteCode}</span>
            <button
              type="button"
              onClick={handleCopyInvite}
              aria-label="Copy company invite code"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center -my-1 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded"
            >
              {copiedCode ? <Check className="h-4 w-4" /> : <ClipboardCopy className="h-4 w-4" />}
            </button>
            {isAdmin && onRotateInviteCode && (
              <button
                type="button"
                disabled={rotatingCode}
                onClick={async () => {
                  setRotatingCode(true);
                  try {
                    await onRotateInviteCode();
                  } finally {
                    setRotatingCode(false);
                  }
                }}
                aria-label="Rotate company invite code"
                title="Generate a new invite code and deactivate the previous code"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center -my-1 -mr-1 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${rotatingCode ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onSignOutSession}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Switch Role / Exit
          </button>
        </div>
      </div>

      {/* Responsive Quick Section Filter */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'all', label: 'All' },
            {
              id: 'approvals',
              label: `${isAdmin ? 'Approvals' : 'My Bills'} (${isAdmin ? pendingInvoices.length : mySubmissions.length})`,
            },
            { id: 'staff', label: `Team (${members.length})` },
            ...(isAdmin ? [{ id: 'settings' as const, label: 'Policy' }] : []),
            { id: 'security', label: isAdmin ? `Security (${auditLogs.length})` : 'Security' },
            { id: 'memory', label: `Memory (${vendorRules.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectionFilter(tab.id)}
            className={`min-h-[44px] sm:min-h-[38px] flex-1 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              sectionFilter === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Admin: Pending Employee Approvals Queue */}
      {isAdmin ? (
        (sectionFilter === 'all' || sectionFilter === 'approvals') && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Pending Employee Approvals ({pendingInvoices.length})
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Bills verified and submitted by employees wait here before updating company stock.
                </p>
              </div>
            </div>

            {pendingInvoices.length === 0 ? (
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No employee bills waiting for approval right now.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {pendingInvoices.map((inv) => {
                  const isBusy = busyActionId === inv.invoiceId;
                  const isRejectOpen = rejectingId === inv.invoiceId;
                  return (
                    <div key={inv.invoiceId} className="p-4 space-y-3 bg-white dark:bg-slate-900">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {inv.vendorName || 'Vendor Bill'}
                            {inv.billNumber ? ` · #${inv.billNumber}` : ''}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
                            <span>
                              Submitted by <strong className="text-slate-900 dark:text-slate-100">{inv.submittedByName || 'Employee'}</strong>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{inv.billDate || 'No date'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{inv.expenseCategory || 'General Stock'}</span>
                            {inv.detectedLanguage && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#0E7C7B] dark:text-teal-400 font-medium">
                                  {inv.detectedLanguage} → {inv.targetLanguage || 'English'}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <div className="text-right mr-2">
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">Net Payable</div>
                            <div className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                              {formatInr(inv.netPayable ?? inv.computedTotal)}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onApproveInvoice(inv)}
                            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            {isBusy ? 'Committing…' : 'Approve & Commit Stock'}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingId(isRejectOpen ? null : inv.invoiceId);
                              setRejectNote('');
                            }}
                            className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-lg transition-colors disabled:opacity-50"
                          >
                            <XCircle className="h-4 w-4" />
                            Reject
                          </button>
                        </div>
                      </div>

                      {isRejectOpen && (
                        <div className="p-3 rounded-lg bg-red-50/70 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={rejectNote}
                            onChange={(e) => setRejectNote(e.target.value)}
                            placeholder="Reason for rejection (e.g. wrong HSN or missing freight copy)"
                            className="flex-1 min-h-[40px] px-3 py-1.5 text-xs border border-red-200 dark:border-red-800 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-400"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              await onRejectInvoice(inv.invoiceId, rejectNote);
                              setRejectingId(null);
                            }}
                            className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md shrink-0"
                          >
                            Confirm Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )
      ) : (
        (sectionFilter === 'all' || sectionFilter === 'approvals') && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Your Submitted Bills Status</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {company.requireEmployeeApproval
                    ? 'Admin approval is enabled: bills you scan enter the approval queue before stock increments.'
                    : 'Direct stock mode is enabled for your company.'}
                </p>
              </div>
            </div>

            {mySubmissions.length === 0 ? (
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-6 text-center space-y-3 text-xs text-slate-500 dark:text-slate-400">
                <p>You haven&apos;t submitted any bills yet. Open Scan Bill to capture and submit one.</p>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('scan')}
                    className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors"
                  >
                    Open Scan Bill →
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {mySubmissions.map((inv) => (
                  <div
                    key={inv.invoiceId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-white dark:bg-slate-900"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {inv.vendorName || 'Vendor Bill'} {inv.billNumber ? `· #${inv.billNumber}` : ''}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {inv.billDate || 'No date'} · {formatInr(inv.netPayable ?? inv.computedTotal)}
                      </div>
                      {inv.rejectionNote && (
                        <div className="text-xs text-red-700 dark:text-red-400 mt-1">
                          Admin Note: {inv.rejectionNote}
                        </div>
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-md self-start sm:self-center ${
                        inv.approvalStatus === 'Approved'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : inv.approvalStatus === 'Rejected'
                            ? 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {inv.approvalStatus || 'Approved'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      )}

      {/* Admin Settings + Team Roster */}
      {(sectionFilter === 'all' || sectionFilter === 'settings' || sectionFilter === 'staff') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {isAdmin && (sectionFilter === 'all' || sectionFilter === 'settings') && (
            <div className={`${sectionFilter === 'settings' ? 'lg:col-span-12' : 'lg:col-span-5'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4`}>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <Building2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Shop Tax Scheme &amp; Staff Policy
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label htmlFor="team-company-name" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Shop / Business Legal Name
                  </label>
                  <input
                    id="team-company-name"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className={teamInputCls}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="team-gst-scheme" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      GST Registration Scale
                    </label>
                    <select
                      id="team-gst-scheme"
                      value={gstScheme}
                      onChange={(e) => setGstScheme(e.target.value as CompanyGstScheme)}
                      className={teamSelectCls}
                    >
                      <option value="unregistered">Non-GST Local Shop (Hide GSTIN &amp; TDS)</option>
                      <option value="composition">Composition Dealer (Sec 10 · Bill of Supply)</option>
                      <option value="regular">Regular GST (GST 2.0, HSN, TDS &amp; 2B)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="team-trade-type" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Trade / Shop Type
                    </label>
                    <select
                      id="team-trade-type"
                      value={companyTradeType}
                      onChange={(e) => setCompanyTradeType(e.target.value as BusinessTradeType)}
                      className={teamSelectCls}
                    >
                      {TRADE_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className={`grid grid-cols-1 ${gstScheme !== 'unregistered' ? 'sm:grid-cols-2' : ''} gap-3`}>
                  {gstScheme !== 'unregistered' && (
                    <div>
                      <label htmlFor="team-company-gstin" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Company GSTIN
                      </label>
                      <input
                        id="team-company-gstin"
                        type="text"
                        maxLength={15}
                        value={companyGstin}
                        onChange={(e) => setCompanyGstin(e.target.value.toUpperCase())}
                        className={`${teamSelectCls} font-mono uppercase`}
                      />
                      {gstCheck && (
                        <div className={`mt-1 text-[11px] ${gstCheck.valid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                          {gstCheck.valid ? `Valid · ${gstCheck.stateName}` : gstCheck.reason}
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label htmlFor="team-home-state" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Home State
                    </label>
                    <select
                      id="team-home-state"
                      value={gstCheck?.stateCode || homeStateCode}
                      onChange={(e) => setHomeStateCode(e.target.value)}
                      className={teamSelectCls}
                    >
                      {Object.entries(INDIAN_STATE_CODES).map(([code, name]) => (
                        <option key={code} value={code}>
                          {code} · {name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireApproval}
                    onChange={(e) => setRequireApproval(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-[#0E7C7B]"
                  />
                  <span>Require Owner Admin approval before staff bills commit stock</span>
                </label>

                <label className="min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireStaffCode}
                    onChange={(e) => setRequireStaffCode(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-indigo-600"
                  />
                  <span className="flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Require Admin-assigned Staff Code to join with Invite Code</span>
                  </span>
                </label>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                    {savedNotice ? 'Company settings saved.' : ''}
                  </span>
                  <button
                    type="button"
                    disabled={savingCompany}
                    onClick={handleSaveSettings}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingCompany ? 'Saving…' : 'Save Policy'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Team Roster */}
          {(sectionFilter === 'all' || sectionFilter === 'staff') && (
            <div className={`${isAdmin && sectionFilter === 'all' ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                    <Users className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400" />
                    Team Roster ({members.length})
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {isAdmin
                      ? 'Create employees with a Staff Code, edit roles/departments, or disable access.'
                      : 'Company staff roster'}
                  </p>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddStaff((v) => !v);
                      setStaffError(null);
                    }}
                    className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors"
                  >
                    {showAddStaff ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {showAddStaff ? 'Cancel' : 'Add Employee'}
                  </button>
                )}
              </div>

              {staffError && (
                <div role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                  {staffError}
                </div>
              )}

              {isAdmin && showAddStaff && (
                <form
                  onSubmit={handleAddEmployee}
                  className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/30 p-4 space-y-3 text-xs"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">Create New Employee</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="add-emp-name" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Full Name
                      </label>
                      <input
                        id="add-emp-name"
                        type="text"
                        required
                        placeholder="e.g. Vikram Singh"
                        value={newEmpName}
                        onChange={(e) => setNewEmpName(e.target.value)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-[#0E7C7B]"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-emp-dept" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Department / Desk
                      </label>
                      <input
                        id="add-emp-dept"
                        type="text"
                        placeholder="Receiving & Warehouse"
                        value={newEmpDept}
                        onChange={(e) => setNewEmpDept(e.target.value)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-[#0E7C7B]"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-emp-code" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Staff Code (optional, auto-generated)
                      </label>
                      <input
                        id="add-emp-code"
                        type="text"
                        placeholder="e.g. EMP-204"
                        value={newEmpCode}
                        onChange={(e) => setNewEmpCode(e.target.value.toUpperCase())}
                        className="w-full min-h-[38px] px-2.5 py-1.5 font-mono uppercase bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-[#0E7C7B]"
                      />
                    </div>
                    {session.mode === 'local' && (
                      <div>
                        <label htmlFor="add-emp-email" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Work Email (optional)
                        </label>
                        <input
                          id="add-emp-email"
                          type="email"
                          placeholder="vikram@company.in"
                          value={newEmpEmail}
                          onChange={(e) => setNewEmpEmail(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-[#0E7C7B]"
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingStaff}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-md disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {savingStaff ? 'Creating…' : 'Create Employee'}
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m) => {
                  const isEditing = editingMemberId === m.userId;
                  const isSelf = m.userId === session.uid;
                  return (
                    <div key={m.userId} className="py-3 text-xs space-y-2.5">
                      {isEditing ? (
                        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                                Name
                              </label>
                              <input
                                type="text"
                                aria-label={`Edit name for ${m.displayName}`}
                                value={editEmpName}
                                onChange={(e) => setEditEmpName(e.target.value)}
                                className="w-full min-h-[36px] px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                                Department
                              </label>
                              <input
                                type="text"
                                aria-label={`Edit department for ${m.displayName}`}
                                value={editEmpDept}
                                onChange={(e) => setEditEmpDept(e.target.value)}
                                className="w-full min-h-[36px] px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                              />
                            </div>
                            {!isSelf && !m.isPendingInvite && (
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                                  Role
                                </label>
                                <select
                                  aria-label={`Edit role for ${m.displayName}`}
                                  value={editEmpRole}
                                  onChange={(e) => setEditEmpRole(e.target.value as CompanyRole)}
                                  className="w-full min-h-[36px] px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                                >
                                  <option value="employee">Employee</option>
                                  <option value="admin">Admin</option>
                                </select>
                              </div>
                            )}
                            {!isSelf && (
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                                  Status
                                </label>
                                <select
                                  aria-label={`Edit status for ${m.displayName}`}
                                  value={editEmpStatus}
                                  onChange={(e) =>
                                    setEditEmpStatus(e.target.value as 'active' | 'disabled')
                                  }
                                  className="w-full min-h-[36px] px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                                >
                                  <option value="active">Active</option>
                                  <option value="disabled">Disabled</option>
                                </select>
                              </div>
                            )}
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMemberId(null)}
                              className="min-h-[34px] px-3 py-1 font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={savingStaff}
                              onClick={() => handleSaveMemberEdit(m)}
                              className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-md disabled:opacity-50"
                            >
                              <Save className="h-3.5 w-3.5" />
                              Save Changes
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate flex flex-wrap items-center gap-1.5">
                              {m.role === 'admin' && (
                                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              )}
                              <span>{m.displayName}</span>
                              {isSelf && (
                                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(You)</span>
                              )}
                              {m.employeeCode && (
                                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                  · {m.employeeCode}
                                </span>
                              )}
                              {m.isPendingInvite && (
                                <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                                  · Awaiting sign-in
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              <span className="capitalize">{m.role}</span> · {m.department}
                              {m.email ? ` · ${m.email}` : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[11px] font-medium ${
                                m.status === 'active'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {m.status === 'active' ? 'Active' : 'Disabled'}
                            </span>

                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => startEditingMember(m)}
                                aria-label={`Modify ${m.displayName}`}
                                className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                              >
                                <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                              </button>
                            )}

                            {isAdmin && !isSelf && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onToggleMemberStatus(
                                      m.userId,
                                      m.status === 'active' ? 'disabled' : 'active',
                                      { isPendingInvite: m.isPendingInvite },
                                    )
                                  }
                                  className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md"
                                >
                                  {m.status === 'active' ? 'Disable' : 'Enable'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onDeleteEmployee(m.userId, { isPendingInvite: m.isPendingInvite })
                                  }
                                  aria-label={`Remove ${m.displayName}`}
                                  className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md"
                                >
                                  <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Vendor Memory Rules Table */}
      {(sectionFilter === 'all' || sectionFilter === 'memory') && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
                <Brain className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Learned Vendor Memory ({vendorRules.length})
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {regularGst
                  ? 'Confirmed bills automatically teach your workspace SKU mappings, HSN codes, pack multipliers & default TDS %.'
                  : 'Confirmed bills automatically teach your shop SKU mappings, pack multipliers & supplier categories.'}
              </p>
            </div>
          </div>

          {vendorRules.length === 0 ? (
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No learned vendor rules yet. Confirm or approve any vendor bill to populate Vendor Memory automatically.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {vendorRules.map((rule) => (
                <div
                  key={rule.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {rule.vendorName} · <span className="text-[#0E7C7B] dark:text-teal-400">{rule.mappedItemName}</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                      <span>Source: &ldquo;{rule.sourceItemKey}&rdquo;</span>
                      {rule.hsnCode && <span className="font-mono">HSN {rule.hsnCode}</span>}
                      {rule.packMultiplier > 1 && <span className="font-mono">Pack ×{rule.packMultiplier}</span>}
                      {rule.defaultCategory && <span>{rule.defaultCategory}</span>}
                      {rule.defaultTdsPercent > 0 && <span className="font-mono">TDS {rule.defaultTdsPercent}%</span>}
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteVendorRule(rule.id)}
                      aria-label={`Delete vendor rule for ${rule.mappedItemName}`}
                      className="self-end sm:self-center min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Security PIN Lock & Audit Trail */}
      {(sectionFilter === 'all' || sectionFilter === 'security') &&
        renderSecurityAndAuditSection(isAdmin, isAdmin)}
    </section>
  );
}
