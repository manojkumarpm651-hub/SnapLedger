import { useEffect, useState, type FormEvent } from 'react';
import { Lock, LogOut, ShieldCheck } from 'lucide-react';
import type { WorkspacePinRecord } from '../lib/securityLock';

interface SecurityPinModalProps {
  open: boolean;
  workspaceName: string;
  pinRecord: WorkspacePinRecord;
  onUnlock: (pin: string) => Promise<{ ok: boolean; reason?: string; retryAfterSeconds?: number }>;
  onExitWorkspace: () => void;
}

export function SecurityPinModal({
  open,
  workspaceName,
  pinRecord,
  onUnlock,
  onExitWorkspace,
}: SecurityPinModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const remainingLockSeconds =
    pinRecord.lockedUntilMs > nowMs
      ? Math.max(1, Math.ceil((pinRecord.lockedUntilMs - nowMs) / 1000))
      : 0;

  useEffect(() => {
    if (!open) {
      setPin('');
      setError(null);
      return;
    }
    setNowMs(Date.now());
  }, [open, pinRecord.lockedUntilMs]);

  useEffect(() => {
    if (!open || remainingLockSeconds <= 0) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [open, remainingLockSeconds]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (remainingLockSeconds > 0 || busy) return;
    setError(null);
    const cleaned = pin.trim();
    if (!/^\d{4,8}$/.test(cleaned)) {
      setError('Enter your 4 to 8 digit security PIN.');
      return;
    }
    setBusy(true);
    try {
      const res = await onUnlock(cleaned);
      if (!res.ok) {
        setError(res.reason || 'Incorrect security PIN.');
        setPin('');
        setNowMs(Date.now());
      } else {
        setPin('');
        setError(null);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-pin-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[#0E7C7B] dark:text-teal-400 flex items-center justify-center shrink-0">
            <Lock className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1
              id="security-pin-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight"
            >
              Workspace Locked
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 truncate">
              {workspaceName}
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Enter your workspace security PIN to access bills, stock values, and payment records on this device.
        </p>

        {(error || remainingLockSeconds > 0) && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200 font-medium"
          >
            {remainingLockSeconds > 0
              ? `Too many incorrect PIN attempts. Try again in ${remainingLockSeconds}s.`
              : error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="unlock-workspace-pin"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Security PIN (4–8 digits)
            </label>
            <input
              id="unlock-workspace-pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="current-password"
              autoFocus
              maxLength={8}
              disabled={remainingLockSeconds > 0 || busy}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full min-h-[48px] px-4 py-2 text-center font-mono text-lg tracking-[0.4em] border border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400 disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={remainingLockSeconds > 0 || busy}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-xl transition-colors disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            {busy
              ? 'Verifying…'
              : remainingLockSeconds > 0
                ? `Locked (${remainingLockSeconds}s)`
                : 'Unlock Workspace'}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {pinRecord.idleMinutes > 0
              ? `Auto-locks after ${pinRecord.idleMinutes} min idle`
              : 'Manual / reload lock active'}
          </span>
          <button
            type="button"
            onClick={onExitWorkspace}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Switch Account / Exit
          </button>
        </div>
      </div>
    </div>
  );
}
