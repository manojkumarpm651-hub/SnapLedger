import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Landmark,
  MessageSquareShare,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  buildDigitalInvoiceContract,
  buildPaymentReminderText,
  buildUpiPaymentUri,
  computePartyKhataSummaries,
  computePaymentSummary,
  formatInr,
  getComplianceDeadlines,
  getInvoicePayableTotal,
  individualRegisterToCsv,
  isGstComplianceEnabled,
  isRegularGstScheme,
  purchaseRegisterToCsv,
} from '../lib/guardrails';
import type { UiCopy } from '../lib/i18n';
import {
  buildCreditNoteAdjustmentNote,
  buildSampleBankStatementCsv,
  computeCashflowAging,
  computeSpendInsights,
  matchBankTransactionsToBills,
  parseBankStatementCsv,
  type AgingBucketId,
} from '../lib/phase2';
import { AskLedgerPanel } from './AskLedgerPanel';
import type {
  AccountType,
  CompanyGstScheme,
  ExtractionResult,
  InventoryItem,
  ParsedLineItem,
  PaymentMode,
  TargetLanguage,
} from '../lib/types';

interface HistoryViewProps {
  invoices: ExtractionResult[];
  inventory?: InventoryItem[];
  accountType: AccountType;
  gstScheme?: CompanyGstScheme;
  businessName?: string;
  language?: TargetLanguage;
  t: UiCopy;
  loading: boolean;
  canTogglePayment: boolean;
  onLoadLineItems: (invoiceId: string) => Promise<ParsedLineItem[]>;
  onRecordPayment: (
    invoice: ExtractionResult,
    payment: {
      amount: number;
      date: string;
      mode: PaymentMode;
      utrRef?: string | null;
      note?: string | null;
      vendorUpiId?: string | null;
    },
  ) => Promise<void>;
  onResetPayments: (invoice: ExtractionResult) => Promise<void>;
  onAdjustInventoryQty?: (item: InventoryItem, delta: number) => Promise<void> | void;
  onGoScan: () => void;
  onGoManual?: () => void;
}

const PAYMENT_MODES: PaymentMode[] = ['Cash', 'UPI', 'Bank', 'Cheque'];

const MODE_BAR_COLORS: Record<PaymentMode, string> = {
  UPI: 'bg-indigo-600 dark:bg-indigo-500',
  Bank: 'bg-[#0E7C7B] dark:bg-teal-400',
  Cash: 'bg-amber-500 dark:bg-amber-400',
  Cheque: 'bg-violet-600 dark:bg-violet-400',
};

const MODE_TEXT_COLORS: Record<PaymentMode, string> = {
  UPI: 'text-indigo-700 dark:text-indigo-300',
  Bank: 'text-[#0E7C7B] dark:text-teal-300',
  Cash: 'text-amber-700 dark:text-amber-300',
  Cheque: 'text-violet-700 dark:text-violet-300',
};

function classifyInvoiceAgingBucket(
  inv: ExtractionResult,
  balanceDue: number,
  refUtc: number,
): AgingBucketId {
  if (balanceDue <= 0) return 'settled';
  const creditDays = Math.max(0, Number(inv.creditDays ?? 30));
  const parsedBillTime = inv.billDate ? Date.parse(inv.billDate) : NaN;
  if (Number.isNaN(parsedBillTime)) return 'upcoming';
  const dueMs = parsedBillTime + creditDays * 86400000;
  const daysLeft = Math.ceil((dueMs - refUtc) / 86400000);
  if (daysLeft < 0) return 'overdue';
  if (daysLeft <= 7) return 'due_soon';
  return 'upcoming';
}

export function HistoryView({
  invoices,
  inventory = [],
  accountType,
  gstScheme = 'regular',
  businessName,
  language = 'English',
  t,
  loading,
  canTogglePayment,
  onLoadLineItems,
  onRecordPayment,
  onResetPayments,
  onAdjustInventoryQty,
  onGoScan,
  onGoManual,
}: HistoryViewProps) {
  const isIndividual = accountType === 'individual';
  const taxCompliance = isGstComplianceEnabled(accountType, gstScheme);
  const regularGst = isRegularGstScheme(accountType, gstScheme);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [linesByInvoice, setLinesByInvoice] = useState<Record<string, ParsedLineItem[]>>({});
  const [loadingLinesId, setLoadingLinesId] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedKhataKey, setCopiedKhataKey] = useState<string | null>(null);
  const [showKhata, setShowKhata] = useState(true);
  const [showInsights, setShowInsights] = useState(true);

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DUE' | 'PAID'>('ALL');
  const [agingFilter, setAgingFilter] = useState<'ALL' | AgingBucketId>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Settlement Drawer / Modal State (supports Record Payment + Credit Note / Return)
  const [settlingInvoice, setSettlingInvoice] = useState<ExtractionResult | null>(null);
  const [settleModalMode, setSettleModalMode] = useState<'payment' | 'credit_note'>('payment');
  const [settleAmount, setSettleAmount] = useState<string>('');
  const [settleMode, setSettleMode] = useState<PaymentMode>('UPI');
  const [settleDate, setSettleDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [settleRef, setSettleRef] = useState<string>('');
  const [settleUpiId, setSettleUpiId] = useState<string>('');
  const [returnReason, setReturnReason] = useState<string>('Damaged / short supply');
  const [returnStockId, setReturnStockId] = useState<string>('');
  const [returnQty, setReturnQty] = useState<string>('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [busyQuickId, setBusyQuickId] = useState<string | null>(null);

  // Bank & UPI CSV Reconciliation Modal State
  const [showBankReconModal, setShowBankReconModal] = useState(false);
  const [bankCsvText, setBankCsvText] = useState('');
  const [overrideTargetByTxnId, setOverrideTargetByTxnId] = useState<Record<string, string>>({});
  const [selectedTxnIds, setSelectedTxnIds] = useState<Record<string, boolean>>({});
  const [applyingBankBatch, setApplyingBankBatch] = useState(false);
  const [reconBanner, setReconBanner] = useState<string | null>(null);

  const partyKhata = useMemo(() => computePartyKhataSummaries(invoices), [invoices]);
  const cashflowAging = useMemo(() => computeCashflowAging(invoices), [invoices]);
  const spendInsights = useMemo(() => computeSpendInsights(invoices), [invoices]);

  const refUtc = useMemo(() => {
    const now = new Date();
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  }, []);

  const unpaidInvoices = useMemo(() => {
    return invoices
      .filter((inv) => inv.approvalStatus !== 'Rejected')
      .map((inv) => ({
        inv,
        summary: computePaymentSummary(
          getInvoicePayableTotal(inv),
          inv.paymentEntries,
          inv.paymentStatus,
          inv.paidAmount,
        ),
      }))
      .filter(({ summary }) => summary.balanceDue > 0);
  }, [invoices]);

  const bankMatches = useMemo(() => {
    if (!bankCsvText.trim()) return [];
    const txns = parseBankStatementCsv(bankCsvText);
    return matchBankTransactionsToBills(txns, invoices);
  }, [bankCsvText, invoices]);

  const selectedReconTargets = useMemo(() => {
    return bankMatches
      .map((match) => {
        const txnId = match.transaction.id;
        const targetId =
          txnId in overrideTargetByTxnId
            ? overrideTargetByTxnId[txnId]
            : match.matchedInvoiceId ?? '';
        const isChecked =
          txnId in selectedTxnIds ? selectedTxnIds[txnId] : Boolean(targetId);
        return { match, targetId, isChecked };
      })
      .filter(({ targetId, isChecked }) => isChecked && Boolean(targetId));
  }, [bankMatches, overrideTargetByTxnId, selectedTxnIds]);

  const categoryTotals = useMemo(() => {
    const counts = new Map<string, number>();
    for (const inv of invoices) {
      const cat = inv.expenseCategory || 'General Stock';
      const val = getInvoicePayableTotal(inv);
      counts.set(cat, Number(((counts.get(cat) ?? 0) + val).toFixed(2)));
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [invoices]);

  const statusCounts = useMemo(() => {
    let due = 0;
    let paid = 0;
    for (const inv of invoices) {
      const summary = computePaymentSummary(
        getInvoicePayableTotal(inv),
        inv.paymentEntries,
        inv.paymentStatus,
        inv.paidAmount,
      );
      if (summary.balanceDue > 0) due++;
      else paid++;
    }
    return { all: invoices.length, due, paid };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (categoryFilter !== 'ALL' && (inv.expenseCategory || 'General Stock') !== categoryFilter) {
        return false;
      }
      const paySummary = computePaymentSummary(
        getInvoicePayableTotal(inv),
        inv.paymentEntries,
        inv.paymentStatus,
        inv.paidAmount,
      );
      if (statusFilter === 'DUE' && paySummary.balanceDue <= 0) return false;
      if (statusFilter === 'PAID' && paySummary.balanceDue > 0) return false;

      if (agingFilter !== 'ALL') {
        if (inv.approvalStatus === 'Rejected') return false;
        const bucket = classifyInvoiceAgingBucket(inv, paySummary.balanceDue, refUtc);
        if (bucket !== agingFilter) return false;
      }

      if (q) {
        const haystack = [
          inv.vendorName || '',
          inv.billNumber || '',
          inv.lastPaymentRef || '',
          inv.supplierGstin || '',
          ...(inv.paymentEntries ?? []).map((e) => e.utrRef || ''),
          ...(inv.paymentEntries ?? []).map((e) => e.note || ''),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, categoryFilter, statusFilter, agingFilter, searchQuery, refUtc]);

  function openSettleModal(inv: ExtractionResult, mode: 'payment' | 'credit_note' = 'payment') {
    const summary = computePaymentSummary(
      getInvoicePayableTotal(inv),
      inv.paymentEntries,
      inv.paymentStatus,
      inv.paidAmount,
    );
    const matchingParty = partyKhata.find(
      (p) => p.vendorName.toLowerCase() === (inv.vendorName || '').trim().toLowerCase(),
    );
    setSettlingInvoice(inv);
    setSettleModalMode(mode);
    setSettleAmount(summary.balanceDue > 0 ? String(summary.balanceDue) : '');
    setSettleMode(inv.lastPaymentMode || 'UPI');
    setSettleDate(new Date().toISOString().slice(0, 10));
    setSettleRef('');
    setSettleUpiId(inv.vendorUpiId || matchingParty?.vendorUpiId || '');
    setReturnReason('Damaged / short supply');
    setReturnStockId('');
    setReturnQty('');
  }

  async function handleSaveSettlement(e: React.FormEvent) {
    e.preventDefault();
    if (!settlingInvoice) return;
    const amt = Math.max(0, Number(settleAmount) || 0);
    if (amt <= 0) return;

    setSavingPayment(true);
    try {
      if (settleModalMode === 'credit_note') {
        const selectedStock = inventory.find((item) => item.id === returnStockId);
        const qtyNum = Math.max(0, Number(returnQty) || 0);
        const note = buildCreditNoteAdjustmentNote(
          returnReason,
          selectedStock?.itemName,
          qtyNum > 0 ? qtyNum : undefined,
        );
        await onRecordPayment(settlingInvoice, {
          amount: amt,
          date: settleDate || new Date().toISOString().slice(0, 10),
          mode: 'Bank',
          utrRef: 'CN-RETURN',
          note,
        });
        if (selectedStock && qtyNum > 0 && onAdjustInventoryQty) {
          await onAdjustInventoryQty(selectedStock, -qtyNum);
        }
        setReconBanner(
          `Credit Note of ${formatInr(amt)} recorded${
            selectedStock && qtyNum > 0
              ? ` and ${qtyNum} units deducted from ${selectedStock.itemName}`
              : ''
          }.`,
        );
      } else {
        await onRecordPayment(settlingInvoice, {
          amount: amt,
          date: settleDate || new Date().toISOString().slice(0, 10),
          mode: settleMode,
          utrRef: settleRef.trim() || null,
          vendorUpiId: settleUpiId.trim() || null,
        });
      }
      setSettlingInvoice(null);
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleQuickMarkPaid(inv: ExtractionResult, balanceDue: number) {
    if (balanceDue <= 0) return;
    setBusyQuickId(inv.invoiceId);
    try {
      await onRecordPayment(inv, {
        amount: balanceDue,
        date: new Date().toISOString().slice(0, 10),
        mode: inv.lastPaymentMode || 'Cash',
        vendorUpiId: inv.vendorUpiId ?? null,
      });
    } finally {
      setBusyQuickId(null);
    }
  }

  async function handleReset(inv: ExtractionResult) {
    setBusyQuickId(inv.invoiceId);
    try {
      await onResetPayments(inv);
    } finally {
      setBusyQuickId(null);
    }
  }

  function handleOpenBankRecon() {
    setOverrideTargetByTxnId({});
    setSelectedTxnIds({});
    setShowBankReconModal(true);
  }

  function handleLoadSampleBankCsv() {
    const sample = buildSampleBankStatementCsv(invoices);
    setBankCsvText(sample);
    setOverrideTargetByTxnId({});
    setSelectedTxnIds({});
  }

  async function handleUploadBankCsv(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    setBankCsvText(text);
    setOverrideTargetByTxnId({});
    setSelectedTxnIds({});
  }

  async function handleApplyBankMatches() {
    if (selectedReconTargets.length === 0) return;
    setApplyingBankBatch(true);
    let appliedCount = 0;
    try {
      // Track cumulative applied amounts per invoice in case multiple txns match the same invoice
      const extraPaidByInv = new Map<string, number>();

      for (const { match, targetId } of selectedReconTargets) {
        const inv = invoices.find((item) => item.invoiceId === targetId);
        if (!inv) continue;
        const baseSummary = computePaymentSummary(
          getInvoicePayableTotal(inv),
          inv.paymentEntries,
          inv.paymentStatus,
          inv.paidAmount,
        );
        const alreadyQueued = extraPaidByInv.get(targetId) ?? 0;
        const remainingDue = Math.max(0, Number((baseSummary.balanceDue - alreadyQueued).toFixed(2)));
        if (remainingDue <= 0) continue;

        const appliedAmt = Math.min(match.transaction.debitAmount, remainingDue);
        if (appliedAmt <= 0) continue;

        await onRecordPayment(inv, {
          amount: appliedAmt,
          date: match.transaction.date,
          mode: match.transaction.modeHint,
          utrRef: match.transaction.utrRef,
          note: 'Bank CSV Recon',
        });
        extraPaidByInv.set(targetId, Number((alreadyQueued + appliedAmt).toFixed(2)));
        appliedCount++;
      }

      if (appliedCount > 0) {
        setReconBanner(
          `Reconciled ${appliedCount} bank/UPI ${appliedCount === 1 ? 'settlement' : 'settlements'} against pending bills.`,
        );
      }
      setShowBankReconModal(false);
    } finally {
      setApplyingBankBatch(false);
    }
  }

  async function toggleExpand(invoice: ExtractionResult) {
    if (expandedId === invoice.invoiceId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(invoice.invoiceId);
    if (linesByInvoice[invoice.invoiceId]) return;
    if (invoice.lineItems.length > 0) {
      setLinesByInvoice((prev) => ({ ...prev, [invoice.invoiceId]: invoice.lineItems }));
      return;
    }
    setLoadingLinesId(invoice.invoiceId);
    try {
      const loaded = await onLoadLineItems(invoice.invoiceId);
      setLinesByInvoice((prev) => ({ ...prev, [invoice.invoiceId]: loaded }));
    } finally {
      setLoadingLinesId(null);
    }
  }

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      const map: Record<string, ParsedLineItem[]> = { ...linesByInvoice };
      await Promise.all(
        invoices.map(async (inv) => {
          if (!map[inv.invoiceId]) {
            if (inv.lineItems.length > 0) {
              map[inv.invoiceId] = inv.lineItems;
            } else {
              map[inv.invoiceId] = await onLoadLineItems(inv.invoiceId);
            }
          }
        }),
      );
      setLinesByInvoice(map);
      const csv = !taxCompliance
        ? individualRegisterToCsv(invoices, map)
        : purchaseRegisterToCsv(invoices, map);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const dateSuffix = new Date().toISOString().slice(0, 10);
      link.download = isIndividual
        ? `personal-receipts-${dateSuffix}.csv`
        : !taxCompliance
          ? `shop-bills-${dateSuffix}.csv`
          : !regularGst
            ? `composition-purchase-register-${dateSuffix}.csv`
            : `gstr2b-purchase-register-${dateSuffix}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportingCsv(false);
    }
  }

  function handleCopyDigitalJson(inv: ExtractionResult, lines: ParsedLineItem[]) {
    const contract = buildDigitalInvoiceContract({ ...inv, lineItems: lines });
    navigator.clipboard.writeText(JSON.stringify(contract, null, 2));
    setCopiedId(inv.invoiceId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleCopyReminder(partyKey: string, text: string) {
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      await navigator.clipboard.writeText(text);
    }
    setCopiedKhataKey(partyKey);
    setTimeout(() => setCopiedKhataKey(null), 2000);
  }

  const settleSummary = settlingInvoice
    ? computePaymentSummary(
        getInvoicePayableTotal(settlingInvoice),
        settlingInvoice.paymentEntries,
        settlingInvoice.paymentStatus,
        settlingInvoice.paidAmount,
      )
    : null;

  const modalUpiLink = settlingInvoice
    ? buildUpiPaymentUri({
        vpa: settleUpiId,
        payeeName: settlingInvoice.vendorName,
        amount: Math.max(0, Number(settleAmount) || settleSummary?.balanceDue || 0),
        billNumber: settlingInvoice.billNumber,
      })
    : '';

  const agingCards: Array<{
    id: AgingBucketId;
    label: string;
    sublabel: string;
    count: number;
    amount: number;
    accentBorder: string;
    accentBg: string;
    accentText: string;
    activeRing: string;
  }> = [
    {
      id: 'overdue',
      label: 'Overdue',
      sublabel: 'Past due terms',
      count: cashflowAging.buckets.overdue.count,
      amount: cashflowAging.buckets.overdue.amount,
      accentBorder: 'border-rose-200 dark:border-rose-800/70',
      accentBg: 'bg-rose-50/70 dark:bg-rose-950/30',
      accentText: 'text-rose-700 dark:text-rose-300',
      activeRing: 'ring-2 ring-rose-500 dark:ring-rose-400',
    },
    {
      id: 'due_soon',
      label: 'Due ≤7d',
      sublabel: 'Priority week',
      count: cashflowAging.buckets.due_soon.count,
      amount: cashflowAging.buckets.due_soon.amount,
      accentBorder: 'border-amber-200 dark:border-amber-800/70',
      accentBg: 'bg-amber-50/70 dark:bg-amber-950/30',
      accentText: 'text-amber-700 dark:text-amber-300',
      activeRing: 'ring-2 ring-amber-500 dark:ring-amber-400',
    },
    {
      id: 'upcoming',
      label: 'Upcoming',
      sublabel: 'Within credit window',
      count: cashflowAging.buckets.upcoming.count,
      amount: cashflowAging.buckets.upcoming.amount,
      accentBorder: 'border-sky-200 dark:border-sky-800/70',
      accentBg: 'bg-sky-50/70 dark:bg-sky-950/30',
      accentText: 'text-sky-700 dark:text-sky-300',
      activeRing: 'ring-2 ring-sky-500 dark:ring-sky-400',
    },
    {
      id: 'settled',
      label: 'Settled',
      sublabel: 'Cleared bills',
      count: cashflowAging.buckets.settled.count,
      amount: cashflowAging.buckets.settled.amount,
      accentBorder: 'border-emerald-200 dark:border-emerald-800/70',
      accentBg: 'bg-emerald-50/70 dark:bg-emerald-950/30',
      accentText: 'text-emerald-700 dark:text-emerald-300',
      activeRing: 'ring-2 ring-emerald-500 dark:ring-emerald-400',
    },
  ];

  return (
    <section className="max-w-5xl mx-auto py-6 md:py-8 px-4 md:px-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            {isIndividual ? t.individualHistoryTitle : t.historyTitle}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {isIndividual
              ? t.individualHistorySubtitle
              : !taxCompliance
                ? 'Shop bill ledger, partial payments, bank CSV recon & supplier Udhar Khata.'
                : !regularGst
                  ? 'Composition Bills of Supply, bank CSV recon, Party Khata & Purchase CSV export.'
                  : t.historySubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canTogglePayment && (
            <button
              type="button"
              onClick={handleOpenBankRecon}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg transition-colors whitespace-nowrap"
            >
              <Landmark className="h-4 w-4" />
              Reconcile Bank / UPI
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={invoices.length === 0 || exportingCsv}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            {exportingCsv
              ? 'Preparing CSV…'
              : !taxCompliance
                ? t.exportSimpleCsv
                : !regularGst
                  ? 'Export Purchase CSV'
                  : t.exportGstr2b}
          </button>
        </div>
      </div>

      {reconBanner && (
        <div className="bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-indigo-900 dark:text-indigo-200">
          <div className="flex items-center gap-2 font-medium">
            <Check className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>{reconBanner}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss reconciliation notice"
            onClick={() => setReconBanner(null)}
            className="min-h-[32px] min-w-[32px] flex items-center justify-center text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <AskLedgerPanel
        invoices={invoices}
        inventory={inventory}
        accountType={accountType}
        gstScheme={gstScheme}
        language={language}
      />

      {/* Phase 2: Cashflow Aging & Spend Insights Strip */}
      {invoices.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowInsights((v) => !v)}
            className="w-full min-h-[48px] px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100 min-w-0">
              <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="truncate">
                Cashflow Aging &amp; Spend Insights · Total{' '}
                <span className="font-mono">{formatInr(cashflowAging.totalPayable)}</span>
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {agingFilter !== 'ALL' && (
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
                  Filtered: {agingFilter.replace('_', ' ')}
                </span>
              )}
              {showInsights ? (
                <ChevronUp className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              )}
            </div>
          </button>

          {showInsights && (
            <div className="p-4 space-y-4">
              {/* 4 Clickable Cashflow Aging Buckets */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {agingCards.map((card) => {
                  const isActive = agingFilter === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() =>
                        setAgingFilter((prev) => (prev === card.id ? 'ALL' : card.id))
                      }
                      className={`text-left rounded-lg border p-3 transition-all ${card.accentBorder} ${card.accentBg} ${
                        isActive ? card.activeRing : 'hover:opacity-90'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-bold ${card.accentText}`}>
                          {card.label}
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                          {card.count} {card.count === 1 ? 'bill' : 'bills'}
                        </span>
                      </div>
                      <div className="mt-1.5 text-base font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatInr(card.amount)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {isActive ? 'Active filter · Tap to clear' : card.sublabel}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Payment Mode Mix + Top Expense Categories */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-lg p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Payment Mode Mix
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Paid {formatInr(cashflowAging.totalPaid)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {spendInsights.modeTotals.map((m) => (
                      <div key={m.mode} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={`font-semibold ${MODE_TEXT_COLORS[m.mode]}`}>
                            {m.mode} · {m.count} {m.count === 1 ? 'entry' : 'entries'}
                          </span>
                          <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatInr(m.amount)} ({m.sharePct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${MODE_BAR_COLORS[m.mode]}`}
                            style={{ width: `${Math.max(m.sharePct, m.amount > 0 ? 4 : 0)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-lg p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Top Expense Categories
                    </span>
                    {regularGst && (
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        GST {formatInr(spendInsights.totalGstPaid)}
                        {spendInsights.totalTdsDeducted > 0
                          ? ` · TDS ${formatInr(spendInsights.totalTdsDeducted)}`
                          : ''}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {spendInsights.topCategories.map((cat) => (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-2">
                            {cat.category} · {cat.count}
                          </span>
                          <span className="font-mono text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
                            {formatInr(cat.amount)} ({cat.sharePct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0E7C7B] dark:bg-teal-400 transition-all"
                            style={{ width: `${Math.max(cat.sharePct, cat.amount > 0 ? 4 : 0)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Party Khata (with Partial Balances + One-Tap UPI Pay) */}
      {invoices.length > 0 && partyKhata.some((p) => p.unpaidAmount > 0) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowKhata((v) => !v)}
            className="w-full min-h-[48px] px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
              <BookOpen className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400" />
              <span>
                Party Khata · Pending Balances ({(() => {
                  const cnt = partyKhata.filter((p) => p.unpaidAmount > 0).length;
                  return `${cnt} ${cnt === 1 ? 'party' : 'parties'}`;
                })()})
              </span>
            </div>
            {showKhata ? (
              <ChevronUp className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            )}
          </button>

          {showKhata && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {partyKhata
                .filter((p) => p.unpaidAmount > 0)
                .map((party) => {
                  const partyKey = party.vendorName.toLowerCase();
                  const totalBilled = Number((party.unpaidAmount + party.paidAmount).toFixed(2));
                  const reminderText = buildPaymentReminderText(
                    party,
                    businessName || (isIndividual ? 'Personal Ledger' : 'Accounts Desk'),
                  );
                  const upiHref = buildUpiPaymentUri({
                    vpa: party.vendorUpiId,
                    payeeName: party.vendorName,
                    amount: party.unpaidAmount,
                    billNumber: party.latestBillNumber,
                  });
                  const isCopied = copiedKhataKey === partyKey;
                  return (
                    <div
                      key={partyKey}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {party.vendorName}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>
                            {party.unpaidCount} pending {party.unpaidCount === 1 ? 'bill' : 'bills'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Paid <span className="font-mono">{formatInr(party.paidAmount)}</span> of{' '}
                            <span className="font-mono">{formatInr(totalBilled)}</span>
                          </span>
                          {party.vendorUpiId && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#0E7C7B] dark:text-teal-400">
                                {party.vendorUpiId}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <div className="text-right mr-1">
                          <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                            Due
                          </div>
                          <div className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatInr(party.unpaidAmount)}
                          </div>
                        </div>
                        {upiHref && (
                          <a
                            href={upiHref}
                            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-md transition-colors whitespace-nowrap"
                          >
                            <IndianRupee className="h-3.5 w-3.5" />
                            Pay via UPI
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyReminder(partyKey, reminderText)}
                          className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0E7C7B] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-md transition-colors whitespace-nowrap"
                        >
                          {isCopied ? (
                            <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                          ) : (
                            <MessageSquareShare className="h-3.5 w-3.5" />
                          )}
                          {isCopied ? 'Copied' : 'Reminder'}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Streamlined Filter Bar: Status Segmented Tabs + Search + Category Select */}
      {invoices.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                statusFilter === 'ALL'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              All ({statusCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('DUE')}
              className={`min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                statusFilter === 'DUE'
                  ? 'bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span className="sm:hidden">Due</span>
              <span className="hidden sm:inline">Due &amp; Partial</span> ({statusCounts.due})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('PAID')}
              className={`min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                statusFilter === 'PAID'
                  ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Paid ({statusCounts.paid})
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 md:max-w-md">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search bills by party, bill number, or UTR"
                placeholder="Search party, bill #, UTR…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[38px] pl-8 pr-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
              />
            </div>

            {categoryTotals.length > 0 && (
              <select
                aria-label="Filter by expense category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
              >
                <option value="ALL">All Categories ({invoices.length})</option>
                {categoryTotals.map(([cat, total]) => (
                  <option key={cat} value={cat}>
                    {cat} ({formatInr(total)})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2].map((r) => (
              <div key={r} className="h-12 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-8 sm:p-12 text-center space-y-3">
            <div className="mx-auto h-10 w-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center">
              <FileText className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {invoices.length === 0 ? t.historyEmpty : 'No bills match your current filters.'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {invoices.length === 0
                ? isIndividual
                  ? 'Saved receipts appear here with translated items and partial / full Khata controls.'
                  : 'Confirmed bills appear here with partial payment logs, bank recon, and Digital Invoice export.'
                : 'Try clearing the aging bucket, status tab, or search filter.'}
            </p>
            {invoices.length === 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onGoScan}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors"
                >
                  {t.navScan}
                </button>
                {onGoManual && (
                  <button
                    type="button"
                    onClick={onGoManual}
                    className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    {t.navManual}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setAgingFilter('ALL');
                  setCategoryFilter('ALL');
                  setSearchQuery('');
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredInvoices.map((inv) => {
              const isOpen = expandedId === inv.invoiceId;
              const lines = linesByInvoice[inv.invoiceId] ?? inv.lineItems ?? [];
              const displayPayable = getInvoicePayableTotal(inv);
              const paySummary = computePaymentSummary(
                displayPayable,
                inv.paymentEntries,
                inv.paymentStatus,
                inv.paidAmount,
              );
              const deadline = regularGst
                ? getComplianceDeadlines(
                    inv.billDate,
                    inv.vendorIsMsme,
                    inv.creditDays,
                    paySummary.paymentStatus,
                  )
                : null;
              const entries = inv.paymentEntries ?? [];
              const isBusy = busyQuickId === inv.invoiceId;
              const rowUpiHref =
                paySummary.balanceDue > 0
                  ? buildUpiPaymentUri({
                      vpa: inv.vendorUpiId,
                      payeeName: inv.vendorName,
                      amount: paySummary.balanceDue,
                      billNumber: inv.billNumber,
                    })
                  : '';

              return (
                <div key={inv.invoiceId} className="p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleExpand(inv)}
                      className="flex-1 flex items-center justify-between gap-4 text-left min-w-0"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>
                            {inv.vendorName || (!taxCompliance ? 'Shop Receipt' : 'Vendor Bill')}
                            {inv.billNumber ? ` · #${inv.billNumber}` : ''}
                          </span>
                          {!isIndividual && inv.approvalStatus && inv.approvalStatus !== 'Approved' && (
                            <span
                              className={`text-xs font-semibold ${
                                inv.approvalStatus === 'Pending Approval'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              · {inv.approvalStatus}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>{inv.billDate || 'No date'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{inv.expenseCategory || 'General Stock'}</span>
                          {!isIndividual && inv.submittedByName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>By {inv.submittedByName}</span>
                            </>
                          )}
                          {taxCompliance && inv.supplierGstin && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{inv.supplierGstin}</span>
                            </>
                          )}
                          {paySummary.paymentStatus === 'Partial' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                Partial · Paid {formatInr(paySummary.paidAmount)}
                                {inv.lastPaymentMode ? ` (${inv.lastPaymentMode})` : ''} · Due{' '}
                                {formatInr(paySummary.balanceDue)}
                              </span>
                            </>
                          )}
                          {paySummary.paymentStatus === 'Paid' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                Paid{inv.lastPaymentMode ? ` via ${inv.lastPaymentMode}` : ''}
                                {inv.lastPaymentRef ? ` (${inv.lastPaymentRef})` : ''}
                              </span>
                            </>
                          )}
                          {deadline && paySummary.paymentStatus !== 'Paid' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  deadline.alertLevel === 'overdue'
                                    ? 'text-rose-700 dark:text-rose-400 font-semibold'
                                    : deadline.alertLevel === 'due-soon'
                                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                      : 'text-slate-600 dark:text-slate-400'
                                }
                              >
                                {deadline.label}
                              </span>
                            </>
                          )}
                        </div>
                        {!isIndividual && inv.rejectionNote && (
                          <div className="text-xs text-rose-700 dark:text-rose-400 mt-1">
                            Rejected: {inv.rejectionNote}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatInr(displayPayable)}
                          </div>
                          {paySummary.paymentStatus === 'Partial' && (
                            <div className="text-[11px] font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                              Due {formatInr(paySummary.balanceDue)}
                            </div>
                          )}
                          {regularGst && inv.tdsAmount > 0 && paySummary.paymentStatus !== 'Partial' && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                              TDS -{formatInr(inv.tdsAmount)}
                            </div>
                          )}
                        </div>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                        )}
                      </div>
                    </button>

                    {canTogglePayment ? (
                      <div
                        className={`${
                          paySummary.balanceDue > 0
                            ? 'grid grid-cols-2 sm:flex w-full sm:w-auto'
                            : 'flex'
                        } items-center gap-2 shrink-0`}
                      >
                        {paySummary.balanceDue > 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openSettleModal(inv, 'payment')}
                              className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0E7C7B] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-md transition-colors whitespace-nowrap"
                            >
                              <Wallet className="h-3.5 w-3.5" />
                              Record Pay
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickMarkPaid(inv, paySummary.balanceDue)}
                              className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors whitespace-nowrap disabled:opacity-50"
                            >
                              {isBusy ? 'Saving…' : t.markPaidLabel}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleExpand(inv)}
                            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors whitespace-nowrap"
                          >
                            {t.paidLabel}
                          </button>
                        )}
                      </div>
                    ) : (
                      <span
                        className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                          paySummary.paymentStatus === 'Paid'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : paySummary.paymentStatus === 'Partial'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {paySummary.paymentStatus}
                      </span>
                    )}
                  </div>

                  {isOpen && (
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      {/* Recorded Payment Tranches, Credit Note & Reset / UPI Controls */}
                      {(entries.length > 0 ||
                        paySummary.paidAmount > 0 ||
                        rowUpiHref ||
                        (canTogglePayment && paySummary.balanceDue > 0)) && (
                        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              Payment History · Paid {formatInr(paySummary.paidAmount)} /{' '}
                              {formatInr(displayPayable)}
                              {paySummary.balanceDue > 0 && (
                                <span className="text-amber-700 dark:text-amber-400 ml-1.5">
                                  (Balance {formatInr(paySummary.balanceDue)})
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {rowUpiHref && (
                                <a
                                  href={rowUpiHref}
                                  className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded transition-colors"
                                >
                                  <IndianRupee className="h-3.5 w-3.5" />
                                  Pay via UPI
                                </a>
                              )}
                              {canTogglePayment && paySummary.balanceDue > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openSettleModal(inv, 'credit_note')}
                                  className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded transition-colors"
                                >
                                  Credit Note / Return
                                </button>
                              )}
                              {canTogglePayment && paySummary.paidAmount > 0 && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleReset(inv)}
                                  className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Reset to Unpaid
                                </button>
                              )}
                            </div>
                          </div>

                          {entries.length > 0 && (
                            <div className="divide-y divide-slate-200/70 dark:divide-slate-700">
                              {entries.map((entry) => (
                                <div
                                  key={entry.id}
                                  className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300"
                                >
                                  <span className="break-words">
                                    <span className="font-mono">{entry.date}</span> ·{' '}
                                    <strong className="text-slate-800 dark:text-slate-100">
                                      {entry.mode}
                                    </strong>
                                    {entry.utrRef ? ` · Ref ${entry.utrRef}` : ''}
                                    {entry.note ? (
                                      <span className="text-indigo-700 dark:text-indigo-300 font-medium">
                                        {' '}
                                        · {entry.note}
                                      </span>
                                    ) : null}
                                  </span>
                                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                                    {formatInr(entry.amount)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {loadingLinesId === inv.invoiceId ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                          Loading line items…
                        </p>
                      ) : lines.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                          No line items saved.
                        </p>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-slate-500 dark:text-slate-400">
                              {!taxCompliance ? (
                                <span>Shop bill · {inv.expenseCategory || 'General Stock'}</span>
                              ) : (
                                <>
                                  {inv.ewayBillRequired
                                    ? 'Rule 138 e-Way Bill Required (> ₹50,000)'
                                    : 'Standard inward supply'}
                                  {inv.irn ? ` · IRN: ${inv.irn.slice(0, 14)}…` : ''}
                                  {regularGst && inv.poNumber ? ` · PO: ${inv.poNumber}` : ''}
                                </>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyDigitalJson(inv, lines)}
                              className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors"
                            >
                              {copiedId === inv.invoiceId ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              {copiedId === inv.invoiceId
                                ? 'Copied JSON'
                                : !taxCompliance
                                  ? 'Copy Receipt JSON'
                                  : 'Copy Digital Invoice JSON'}
                            </button>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                              <thead>
                                <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                                  <th className="py-2 pr-4 font-medium">Item</th>
                                  {taxCompliance && <th className="py-2 px-2 font-medium">HSN</th>}
                                  <th className="py-2 px-2 text-right font-medium">Qty</th>
                                  <th className="py-2 px-2 text-right font-medium">Rate</th>
                                  <th className="py-2 px-2 text-right font-medium">
                                    {!taxCompliance ? 'Tax %' : 'GST %'}
                                  </th>
                                  <th className="py-2 pl-2 text-right font-medium">Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {lines.map((line) => (
                                  <tr key={line.id}>
                                    <td className="py-2 pr-4">
                                      <div className="text-slate-800 dark:text-slate-100 font-medium">
                                        {line.itemName}
                                      </div>
                                      {line.originalItemName && (
                                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                          {line.originalItemName}
                                        </div>
                                      )}
                                    </td>
                                    {taxCompliance && (
                                      <td className="py-2 px-2 font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                                        {line.hsnCode || '—'}
                                      </td>
                                    )}
                                    <td className="py-2 px-2 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                                      {line.quantity}
                                      {line.packMultiplier > 1 ? ` (×${line.packMultiplier})` : ''}
                                    </td>
                                    <td className="py-2 px-2 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                                      {formatInr(line.rate)}
                                    </td>
                                    <td className="py-2 px-2 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                                      {line.gstPercent != null ? `${line.gstPercent}%` : '—'}
                                    </td>
                                    <td className="py-2 pl-2 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                                      {formatInr(line.lineTotal)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Settlement / Credit Note Modal / Bottom-Sheet */}
      {settlingInvoice && settleSummary && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settle-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveSettlement}
            className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-5 pb-6 sm:pb-5 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="settle-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {settleModalMode === 'credit_note'
                    ? 'Record Credit Note / Return'
                    : 'Record Supplier Payment'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {settlingInvoice.vendorName || 'Supplier'}{' '}
                  {settlingInvoice.billNumber ? `· #${settlingInvoice.billNumber}` : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close payment modal"
                onClick={() => setSettlingInvoice(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center -mr-2 -mt-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Mode Toggle: Record Payment vs Credit Note / Return */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setSettleModalMode('payment')}
                className={`min-h-[40px] text-xs font-semibold rounded-md transition-colors ${
                  settleModalMode === 'payment'
                    ? 'bg-white dark:bg-slate-900 text-[#0E7C7B] dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Record Payment
              </button>
              <button
                type="button"
                onClick={() => setSettleModalMode('credit_note')}
                className={`min-h-[40px] text-xs font-semibold rounded-md transition-colors ${
                  settleModalMode === 'credit_note'
                    ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Credit Note / Return
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3 flex items-center justify-between text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Bill Total</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatInr(settleSummary.totalPayable)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Settled</div>
                <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatInr(settleSummary.paidAmount)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-amber-700 dark:text-amber-400 font-medium">Balance Due</div>
                <div className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatInr(settleSummary.balanceDue)}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="settle-amount"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {settleModalMode === 'credit_note' ? 'Credit Note Amount (₹)' : 'Payment Amount (₹)'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSettleAmount(String(Number((settleSummary.balanceDue / 2).toFixed(2))))
                      }
                      className="min-h-[36px] px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettleAmount(String(settleSummary.balanceDue))}
                      className="min-h-[36px] px-2.5 py-1 text-[11px] font-semibold text-[#0E7C7B] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded"
                    >
                      Full Balance
                    </button>
                  </div>
                </div>
                <input
                  id="settle-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
                />
              </div>

              {settleModalMode === 'payment' ? (
                <>
                  <div>
                    <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Payment Mode
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {PAYMENT_MODES.map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setSettleMode(mode)}
                          className={`min-h-[44px] text-xs font-semibold rounded-md border transition-colors ${
                            settleMode === mode
                              ? 'bg-[#0E7C7B] dark:bg-teal-600 text-white border-[#0E7C7B] dark:border-teal-500'
                              : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="settle-date"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Payment Date
                      </label>
                      <input
                        id="settle-date"
                        type="date"
                        value={settleDate}
                        onChange={(e) => setSettleDate(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settle-ref"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        UTR / Cheque Ref #
                      </label>
                      <input
                        id="settle-ref"
                        type="text"
                        placeholder="Optional"
                        value={settleRef}
                        onChange={(e) => setSettleRef(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="settle-upi"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Supplier UPI ID (vpa@bank)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="settle-upi"
                        type="text"
                        placeholder="e.g. mahavir@okicici"
                        value={settleUpiId}
                        onChange={(e) => setSettleUpiId(e.target.value)}
                        className="flex-1 min-w-0 min-h-[44px] px-3 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
                      />
                      {modalUpiLink && (
                        <a
                          href={modalUpiLink}
                          className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0E7C7B] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg whitespace-nowrap shrink-0"
                        >
                          Open UPI
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="cn-date"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Return Date
                      </label>
                      <input
                        id="cn-date"
                        type="date"
                        value={settleDate}
                        onChange={(e) => setSettleDate(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-rose-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="cn-reason"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Return / Adjustment Reason
                      </label>
                      <input
                        id="cn-reason"
                        type="text"
                        placeholder="Damaged / short supply"
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>

                  {inventory.length > 0 && onAdjustInventoryQty && (
                    <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-lg p-3 space-y-2.5">
                      <div className="text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                        Optional Stock Return Deduction
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="sm:col-span-2">
                          <label htmlFor="cn-sku" className="sr-only">
                            Stock Item Returned
                          </label>
                          <select
                            id="cn-sku"
                            value={returnStockId}
                            onChange={(e) => setReturnStockId(e.target.value)}
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-xs border border-rose-200 dark:border-rose-800 rounded-md bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                          >
                            <option value="">No stock qty change</option>
                            {inventory.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.itemName} (Stock: {item.currentQty})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="cn-qty" className="sr-only">
                            Returned Qty
                          </label>
                          <input
                            id="cn-qty"
                            type="number"
                            min="0"
                            step="1"
                            placeholder="Return Qty"
                            disabled={!returnStockId}
                            value={returnQty}
                            onChange={(e) => setReturnQty(e.target.value)}
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-xs font-mono border border-rose-200 dark:border-rose-800 rounded-md bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 disabled:opacity-40"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSettlingInvoice(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPayment || !(Number(settleAmount) > 0)}
                className={`min-h-[44px] px-5 py-2 text-xs font-semibold text-white rounded-lg transition-colors disabled:opacity-40 ${
                  settleModalMode === 'credit_note'
                    ? 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
                    : 'bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500'
                }`}
              >
                {savingPayment
                  ? 'Saving…'
                  : settleModalMode === 'credit_note'
                    ? 'Apply Credit Note'
                    : 'Save Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bank & UPI Statement CSV Reconciliation Modal / Bottom-Sheet */}
      {showBankReconModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bank-recon-title"
          className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-3xl bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col max-h-[92vh]">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div>
                <h2
                  id="bank-recon-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
                >
                  <Landmark className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Bank &amp; UPI Statement Reconciliation
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Upload or paste your bank/UPI CSV export (
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    Date, Narration, UTR, Debit, Credit
                  </span>
                  ) to auto-match against unpaid bills.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close bank reconciliation"
                onClick={() => setShowBankReconModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center -mr-2 -mt-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer transition-colors">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Bank CSV
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={(e) => handleUploadBankCsv(e.target.files?.[0])}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleLoadSampleBankCsv}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg transition-colors"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Load Sample Statement
                  </button>
                </div>
                {bankCsvText && (
                  <button
                    type="button"
                    onClick={() => {
                      setBankCsvText('');
                      setOverrideTargetByTxnId({});
                      setSelectedTxnIds({});
                    }}
                    className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Clear CSV
                  </button>
                )}
              </div>

              <textarea
                aria-label="Bank or UPI statement CSV rows"
                rows={4}
                value={bankCsvText}
                onChange={(e) => setBankCsvText(e.target.value)}
                placeholder={'Date,Narration,UTR / Ref,Debit,Credit\n2026-04-12,"UPI/DR/4128990010/Mahavir Traders",4128990010,2450.00,0.00'}
                className="w-full p-3 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />

              {bankMatches.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <FileSpreadsheet className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      Detected Outgoing Debits ({bankMatches.length})
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {selectedReconTargets.length} ready to apply
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {bankMatches.map((match) => {
                      const { transaction: txn } = match;
                      const currentTargetId =
                        txn.id in overrideTargetByTxnId
                          ? overrideTargetByTxnId[txn.id]
                          : match.matchedInvoiceId ?? '';
                      const isChecked =
                        txn.id in selectedTxnIds
                          ? selectedTxnIds[txn.id]
                          : Boolean(currentTargetId);

                      const confidenceColor =
                        match.confidence === 'Exact'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : match.confidence === 'Suggested'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400';

                      return (
                        <div
                          key={txn.id}
                          className="p-3 bg-white dark:bg-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <input
                              type="checkbox"
                              aria-label={`Include debit ${txn.narration}`}
                              checked={isChecked && Boolean(currentTargetId)}
                              disabled={!currentTargetId}
                              onChange={(e) =>
                                setSelectedTxnIds((prev) => ({
                                  ...prev,
                                  [txn.id]: e.target.checked,
                                }))
                              }
                              className="mt-1 h-4 w-4 accent-indigo-600 rounded"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 break-words">
                                {txn.narration}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span className="font-mono">{txn.date}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                                  {txn.modeHint}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">UTR {txn.utrRef}</span>
                                <span aria-hidden="true">·</span>
                                <span className={`font-semibold ${confidenceColor}`}>
                                  {match.confidence}: {match.reason}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                            <div className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums sm:min-w-[88px]">
                              {formatInr(txn.debitAmount)}
                            </div>
                            <select
                              aria-label={`Target bill for ${txn.utrRef}`}
                              value={currentTargetId}
                              onChange={(e) => {
                                const val = e.target.value;
                                setOverrideTargetByTxnId((prev) => ({
                                  ...prev,
                                  [txn.id]: val,
                                }));
                                setSelectedTxnIds((prev) => ({
                                  ...prev,
                                  [txn.id]: Boolean(val),
                                }));
                              }}
                              className="min-h-[38px] max-w-full sm:w-56 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                            >
                              <option value="">Skip / Do not match</option>
                              {unpaidInvoices.map(({ inv, summary }) => (
                                <option key={inv.invoiceId} value={inv.invoiceId}>
                                  {inv.vendorName || 'Supplier'}
                                  {inv.billNumber ? ` #${inv.billNumber}` : ''} · Due{' '}
                                  {formatInr(summary.balanceDue)}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : bankCsvText.trim() ? (
                <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    No outgoing debit rows detected. Ensure the CSV header includes Date, Narration, and Debit (or Amount).
                  </span>
                </div>
              ) : (
                <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1">
                  <Clock className="h-5 w-5 mx-auto text-slate-400 dark:text-slate-500" />
                  <p>
                    Click <strong>Load Sample Statement</strong> to test matching against your current unpaid bills, or upload your bank CSV.
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-slate-800/40 rounded-b-2xl">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Each matched row records a verified Bank/UPI payment tranche with its UTR reference.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBankReconModal(false)}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={applyingBankBatch || selectedReconTargets.length === 0}
                  onClick={handleApplyBankMatches}
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg transition-colors disabled:opacity-40"
                >
                  {applyingBankBatch
                    ? 'Applying…'
                    : `Apply Matched Settlements (${selectedReconTargets.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
