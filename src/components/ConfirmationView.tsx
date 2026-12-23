import { CheckCircle2, Clock3, FileText, Package, ScanLine, Users } from 'lucide-react';
import type { UiCopy } from '../lib/i18n';

interface CommittedItem {
  itemName: string;
  quantity: number;
  action: 'merged' | 'created';
}

interface ConfirmationViewProps {
  outcome: 'committed' | 'submitted_for_approval';
  items: CommittedItem[];
  vendorName: string | null;
  t: UiCopy;
  onScanAnother: () => void;
  onViewInventory: () => void;
  onViewHistory: () => void;
  onViewCompanyStatus: () => void;
}

export function ConfirmationView({
  outcome,
  items,
  vendorName,
  t,
  onScanAnother,
  onViewInventory,
  onViewHistory,
  onViewCompanyStatus,
}: ConfirmationViewProps) {
  const isPendingApproval = outcome === 'submitted_for_approval';
  const mergedCount = items.filter((i) => i.action === 'merged').length;
  const createdCount = items.filter((i) => i.action === 'created').length;

  return (
    <section className="max-w-xl mx-auto py-6 sm:py-10 px-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-8 space-y-6 transition-colors">
        <div className="text-center space-y-3">
          <div
            className={`mx-auto h-12 w-12 rounded-full flex items-center justify-center ${
              isPendingApproval
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {isPendingApproval ? (
              <Clock3 className="h-6 w-6" />
            ) : (
              <CheckCircle2 className="h-6 w-6" />
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            {isPendingApproval ? t.submittedTitle : t.confirmTitle}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {isPendingApproval
              ? `Bill${vendorName ? ` from ${vendorName}` : ''} is now in the Company Admin approvals queue. Stock quantities will update once an Admin approves it.`
              : `${items.length} ${items.length === 1 ? 'item' : 'items'} recorded${
                  vendorName ? ` from ${vendorName}` : ''
                } · ${mergedCount} merged · ${createdCount} new`}
          </p>
        </div>

        {!isPendingApproval && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800 max-h-80 overflow-y-auto">
            {items.map((item, idx) => (
              <div key={idx} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.itemName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {item.action === 'merged' ? 'Added to existing SKU' : 'Created new SKU'}
                  </div>
                </div>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                  +{item.quantity}
                </span>
              </div>
            ))}
            {items.length === 0 && (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                No items recorded.
              </p>
            )}
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
            {isPendingApproval ? (
              <button
                type="button"
                onClick={onViewCompanyStatus}
                className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors"
              >
                <Users className="h-4 w-4" />
                View Submission Status
              </button>
            ) : (
              <button
                type="button"
                onClick={onViewInventory}
                className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors"
              >
                <Package className="h-4 w-4" />
                {t.viewInventory}
              </button>
            )}
            <button
              type="button"
              onClick={onScanAnother}
              className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
            >
              <ScanLine className="h-4 w-4" />
              {t.scanAnother}
            </button>
          </div>

          <button
            type="button"
            onClick={onViewHistory}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg transition-colors"
          >
            <FileText className="h-4 w-4" />
            {t.navHistory} &amp; Record Payment →
          </button>
        </div>
      </div>
    </section>
  );
}
