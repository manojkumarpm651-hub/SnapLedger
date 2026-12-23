import { computePaymentSummary, getInvoicePayableTotal } from './guardrails';
import type { ExtractionResult, PaymentMode } from './types';

export interface BankStatementTransaction {
  id: string;
  date: string;
  narration: string;
  utrRef: string;
  debitAmount: number;
  creditAmount: number;
  modeHint: 'UPI' | 'Bank' | 'Cheque';
}

export interface BankMatchCandidate {
  transaction: BankStatementTransaction;
  matchedInvoiceId: string | null;
  matchedInvoiceLabel: string | null;
  matchedVendor: string | null;
  matchedBalanceDue: number;
  confidence: 'Exact' | 'Suggested' | 'Unmatched';
  score: number;
  reason: string;
}

export type AgingBucketId = 'overdue' | 'due_soon' | 'upcoming' | 'settled';

export interface AgingBucketStats {
  count: number;
  amount: number;
}

export interface CashflowAgingSummary {
  totalPayable: number;
  totalPaid: number;
  totalDue: number;
  buckets: Record<AgingBucketId, AgingBucketStats>;
  dueSoonOrOverdueIds: string[];
}

export interface PaymentModeBreakdown {
  mode: PaymentMode;
  amount: number;
  count: number;
  sharePct: number;
}

export interface CategorySpendShare {
  category: string;
  amount: number;
  count: number;
  sharePct: number;
}

export interface SpendInsightsSummary {
  totalSpend: number;
  totalGstPaid: number;
  totalTdsDeducted: number;
  modeTotals: PaymentModeBreakdown[];
  topCategories: CategorySpendShare[];
}

function splitCsvRow(line: string, delimiter: ',' | ';'): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseAmountValue(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₹$,\s]/g, '').replace(/\((.*)\)/, '-$1');
  if (!cleaned || cleaned === '-' || cleaned === '--') return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.abs(Number(num.toFixed(2))) : 0;
}

function normalizeIsoDate(raw: string | undefined): string {
  const fallback = new Date().toISOString().slice(0, 10);
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const yyyy = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return fallback;
}

function inferBankMode(narration: string, ref: string): 'UPI' | 'Bank' | 'Cheque' {
  const text = `${narration} ${ref}`.toUpperCase();
  if (/\b(CHQ|CHEQUE|CLG)\b/.test(text)) return 'Cheque';
  if (/\b(UPI|VPA|GPAY|PHONEPE|PAYTM|BHIM)\b/.test(text) || text.includes('@')) return 'UPI';
  return 'Bank';
}

function extractInlineUtr(narration: string): string {
  const m = narration.match(/\b(?:UTR|IMPS|NEFT|RTGS|UPI)[/: -]*([A-Z0-9]{6,22})\b/i);
  if (m) return m[1].toUpperCase();
  const numSeq = narration.match(/\b(\d{9,16})\b/);
  return numSeq ? numSeq[1] : '';
}

export function parseBankStatementCsv(csvText: string): BankStatementTransaction[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  const delimiter: ',' | ';' =
    (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const headers = splitCsvRow(lines[0], delimiter).map((h) => h.toLowerCase());

  const dateIdx = headers.findIndex((h) =>
    /^(date|txn date|value date|transaction date|posted)/.test(h),
  );
  const narrationIdx = headers.findIndex((h) =>
    /(narration|description|particulars|remarks|details|payee|merchant|memo)/.test(h),
  );
  const refIdx = headers.findIndex((h) =>
    /(utr|ref|chq|cheque|reference|rrn|txn id|transaction id)/.test(h),
  );
  const debitIdx = headers.findIndex((h) => /(debit|withdrawal|dr\b|paid|outflow)/.test(h));
  const creditIdx = headers.findIndex((h) => /(credit|deposit|cr\b|inflow)/.test(h));
  const amountIdx = headers.findIndex((h) => /^amount/.test(h));
  const typeIdx = headers.findIndex((h) => /(dr\/cr|type|d\/c|direction)/.test(h));

  if (narrationIdx === -1 && debitIdx === -1 && amountIdx === -1) {
    return [];
  }

  const out: BankStatementTransaction[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvRow(lines[i], delimiter);
    if (cols.length < 2) continue;

    const narration = (cols[narrationIdx >= 0 ? narrationIdx : 1] || '').trim();
    if (!narration) continue;

    let debitAmount = debitIdx >= 0 ? parseAmountValue(cols[debitIdx]) : 0;
    let creditAmount = creditIdx >= 0 ? parseAmountValue(cols[creditIdx]) : 0;

    if (debitIdx === -1 && amountIdx >= 0) {
      const rawAmtStr = cols[amountIdx] || '';
      const val = parseAmountValue(rawAmtStr);
      const dir = typeIdx >= 0 ? (cols[typeIdx] || '').toUpperCase() : '';
      const isCredit = /\b(CR|CREDIT|DEP)\b/.test(dir) || (!rawAmtStr.includes('-') && dir === 'CR');
      if (isCredit) {
        creditAmount = val;
      } else {
        debitAmount = val;
      }
    }

    if (debitAmount <= 0) continue;

    const explicitRef = refIdx >= 0 ? (cols[refIdx] || '').trim() : '';
    const utrRef = explicitRef || extractInlineUtr(narration) || `TXN-${i}`;
    out.push({
      id: `bank-row-${i}`,
      date: normalizeIsoDate(dateIdx >= 0 ? cols[dateIdx] : undefined),
      narration,
      utrRef,
      debitAmount,
      creditAmount,
      modeHint: inferBankMode(narration, utrRef),
    });
  }

  return out;
}

const TOKEN_STOPWORDS = new Set([
  'pvt',
  'ltd',
  'llp',
  'inc',
  'and',
  'the',
  'traders',
  'store',
  'shop',
  'enterprise',
  'enterprises',
  'suppliers',
  'supplier',
  'distributors',
]);

function normalizeAlphaNum(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function significantVendorTokens(vendorName: string | null): string[] {
  if (!vendorName) return [];
  return vendorName
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !TOKEN_STOPWORDS.has(tok));
}

export function matchBankTransactionsToBills(
  transactions: BankStatementTransaction[],
  invoices: ExtractionResult[],
): BankMatchCandidate[] {
  const candidates = invoices
    .filter((inv) => inv.approvalStatus !== 'Rejected')
    .map((inv) => {
      const payable = getInvoicePayableTotal(inv);
      const summary = computePaymentSummary(payable, inv.paymentEntries, inv.paymentStatus, inv.paidAmount);
      return { inv, summary };
    })
    .filter(({ summary }) => summary.balanceDue > 0);

  const usedInvoiceIds = new Set<string>();

  return transactions.map((txn) => {
    let best: {
      inv: ExtractionResult;
      balanceDue: number;
      score: number;
      reasons: string[];
      exactAmount: boolean;
      hasEntityMatch: boolean;
    } | null = null;

    const narrationLower = txn.narration.toLowerCase();
    const narrationCompact = normalizeAlphaNum(txn.narration);
    const utrCompact = normalizeAlphaNum(txn.utrRef);

    for (const { inv, summary } of candidates) {
      if (usedInvoiceIds.has(inv.invoiceId)) continue;

      let score = 0;
      const reasons: string[] = [];
      let hasEntityMatch = false;

      const diff = Math.abs(txn.debitAmount - summary.balanceDue);
      const exactAmount = diff <= 1;
      if (exactAmount) {
        score += 45;
        reasons.push(`Exact balance match ₹${summary.balanceDue.toFixed(2)}`);
      } else if (txn.debitAmount < summary.balanceDue && txn.debitAmount > 0) {
        score += 10;
      }

      if (inv.billNumber) {
        const billCompact = normalizeAlphaNum(inv.billNumber);
        if (billCompact.length >= 3 && (narrationCompact.includes(billCompact) || utrCompact.includes(billCompact))) {
          score += 45;
          hasEntityMatch = true;
          reasons.push(`Bill #${inv.billNumber}`);
        }
      }

      const vendorTokens = significantVendorTokens(inv.vendorName);
      const matchedTokens = vendorTokens.filter((tok) => narrationLower.includes(tok));
      if (matchedTokens.length > 0) {
        score += 30 + Math.min(15, matchedTokens.length * 5);
        hasEntityMatch = true;
        reasons.push(`Vendor "${inv.vendorName}"`);
      } else if (inv.vendorUpiId) {
        const handle = inv.vendorUpiId.split('@')[0]?.toLowerCase();
        if (handle && handle.length >= 3 && narrationLower.includes(handle)) {
          score += 35;
          hasEntityMatch = true;
          reasons.push(`UPI handle ${handle}`);
        }
      }

      if (score > (best?.score ?? 0)) {
        best = {
          inv,
          balanceDue: summary.balanceDue,
          score,
          reasons,
          exactAmount,
          hasEntityMatch,
        };
      }
    }

    if (best && (best.score >= 70 || (best.exactAmount && best.score >= 45))) {
      usedInvoiceIds.add(best.inv.invoiceId);
      const confidence: 'Exact' | 'Suggested' =
        best.exactAmount && (best.hasEntityMatch || best.score >= 75) ? 'Exact' : 'Suggested';
      return {
        transaction: txn,
        matchedInvoiceId: best.inv.invoiceId,
        matchedInvoiceLabel: `${best.inv.vendorName || 'Supplier'}${best.inv.billNumber ? ` · #${best.inv.billNumber}` : ''}`,
        matchedVendor: best.inv.vendorName,
        matchedBalanceDue: best.balanceDue,
        confidence,
        score: best.score,
        reason: best.reasons.join(' + ') || 'Exact ₹ amount match',
      };
    }

    if (best && best.score >= 35 && best.hasEntityMatch) {
      usedInvoiceIds.add(best.inv.invoiceId);
      return {
        transaction: txn,
        matchedInvoiceId: best.inv.invoiceId,
        matchedInvoiceLabel: `${best.inv.vendorName || 'Supplier'}${best.inv.billNumber ? ` · #${best.inv.billNumber}` : ''}`,
        matchedVendor: best.inv.vendorName,
        matchedBalanceDue: best.balanceDue,
        confidence: 'Suggested',
        score: best.score,
        reason: `${best.reasons.join(' + ')} (partial tranche)`,
      };
    }

    return {
      transaction: txn,
      matchedInvoiceId: null,
      matchedInvoiceLabel: null,
      matchedVendor: null,
      matchedBalanceDue: 0,
      confidence: 'Unmatched',
      score: 0,
      reason: 'No matching unpaid bill found',
    };
  });
}

export function buildSampleBankStatementCsv(invoices: ExtractionResult[]): string {
  const unpaid = invoices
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
    .filter(({ summary }) => summary.balanceDue > 0)
    .slice(0, 3);

  const today = new Date().toISOString().slice(0, 10);
  const rows: string[] = ['Date,Narration,UTR / Ref,Debit,Credit'];

  if (unpaid.length > 0) {
    unpaid.forEach(({ inv, summary }, index) => {
      const vendor = (inv.vendorName || 'Supplier').replace(/,/g, '');
      const billRef = inv.billNumber ? ` ${inv.billNumber.replace(/,/g, '')}` : '';
      const isPartial = index === 1 && summary.balanceDue > 400;
      const amt = isPartial ? Number((summary.balanceDue / 2).toFixed(2)) : summary.balanceDue;
      const prefix = index % 2 === 0 ? 'UPI/DR' : 'NEFT-OUT';
      const utr = index % 2 === 0 ? `41289900${10 + index}` : `HDFCN2608${10 + index}`;
      rows.push(`${today},"${prefix}/${utr}/${vendor}${billRef}",${utr},${amt.toFixed(2)},0.00`);
    });
  } else {
    rows.push(
      `${today},"UPI/DR/4128990010/Mahavir Traders",4128990010,2450.00,0.00`,
      `${today},"NEFT-OUT/HDFCN260811/Sri Sai Provisions",HDFCN260811,5800.00,0.00`,
    );
  }

  rows.push(`${today},"IMPS/INWARD COUNTER SETTLEMENT",IMPS991002,0.00,4500.00`);
  rows.push(`${today},"BANK SMS & ATM ANNUAL FEE",CHRG2601,118.00,0.00`);
  return rows.join('\n');
}

export function computeCashflowAging(
  invoices: ExtractionResult[],
  referenceDateStr?: string,
): CashflowAgingSummary {
  const refDate = referenceDateStr ? new Date(referenceDateStr) : new Date();
  const refUtc = Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate());

  const buckets: Record<AgingBucketId, AgingBucketStats> = {
    overdue: { count: 0, amount: 0 },
    due_soon: { count: 0, amount: 0 },
    upcoming: { count: 0, amount: 0 },
    settled: { count: 0, amount: 0 },
  };
  const dueSoonOrOverdueIds: string[] = [];

  let totalPayable = 0;
  let totalPaid = 0;
  let totalDue = 0;

  for (const inv of invoices) {
    if (inv.approvalStatus === 'Rejected') continue;
    const payable = getInvoicePayableTotal(inv);
    const summary = computePaymentSummary(payable, inv.paymentEntries, inv.paymentStatus, inv.paidAmount);
    totalPayable += summary.totalPayable;
    totalPaid += summary.paidAmount;
    totalDue += summary.balanceDue;

    if (summary.balanceDue <= 0) {
      buckets.settled.count += 1;
      buckets.settled.amount = Number((buckets.settled.amount + summary.totalPayable).toFixed(2));
      continue;
    }

    const creditDays = Math.max(0, Number(inv.creditDays ?? 30));
    const parsedBillTime = inv.billDate ? Date.parse(inv.billDate) : NaN;
    let bucket: AgingBucketId = 'upcoming';
    if (!Number.isNaN(parsedBillTime)) {
      const dueMs = parsedBillTime + creditDays * 86400000;
      const daysLeft = Math.ceil((dueMs - refUtc) / 86400000);
      if (daysLeft < 0) bucket = 'overdue';
      else if (daysLeft <= 7) bucket = 'due_soon';
      else bucket = 'upcoming';
    }

    buckets[bucket].count += 1;
    buckets[bucket].amount = Number((buckets[bucket].amount + summary.balanceDue).toFixed(2));
    if (bucket === 'overdue' || bucket === 'due_soon') {
      dueSoonOrOverdueIds.push(inv.invoiceId);
    }
  }

  return {
    totalPayable: Number(totalPayable.toFixed(2)),
    totalPaid: Number(totalPaid.toFixed(2)),
    totalDue: Number(totalDue.toFixed(2)),
    buckets,
    dueSoonOrOverdueIds,
  };
}

export function computeSpendInsights(invoices: ExtractionResult[]): SpendInsightsSummary {
  const modeMap: Record<PaymentMode, { amount: number; count: number }> = {
    UPI: { amount: 0, count: 0 },
    Bank: { amount: 0, count: 0 },
    Cash: { amount: 0, count: 0 },
    Cheque: { amount: 0, count: 0 },
  };
  const catMap = new Map<string, { amount: number; count: number }>();

  let totalSpend = 0;
  let totalPaidAcrossModes = 0;
  let totalGstPaid = 0;
  let totalTdsDeducted = 0;

  for (const inv of invoices) {
    if (inv.approvalStatus === 'Rejected') continue;
    const payable = getInvoicePayableTotal(inv);
    totalSpend += payable;
    totalGstPaid += inv.totalGst ?? 0;
    totalTdsDeducted += inv.tdsAmount ?? 0;

    const cat = inv.expenseCategory || 'General Stock';
    const prevCat = catMap.get(cat) ?? { amount: 0, count: 0 };
    catMap.set(cat, {
      amount: Number((prevCat.amount + payable).toFixed(2)),
      count: prevCat.count + 1,
    });

    const entries = Array.isArray(inv.paymentEntries) ? inv.paymentEntries : [];
    if (entries.length > 0) {
      for (const e of entries) {
        const mode: PaymentMode = e.mode in modeMap ? e.mode : 'Cash';
        modeMap[mode].amount = Number((modeMap[mode].amount + e.amount).toFixed(2));
        modeMap[mode].count += 1;
        totalPaidAcrossModes += e.amount;
      }
    } else if (inv.paymentStatus === 'Paid' || (inv.paidAmount ?? 0) > 0) {
      const amt = inv.paymentStatus === 'Paid' ? payable : Math.min(payable, inv.paidAmount ?? 0);
      if (amt > 0) {
        const mode: PaymentMode =
          inv.lastPaymentMode && inv.lastPaymentMode in modeMap ? inv.lastPaymentMode : 'Cash';
        modeMap[mode].amount = Number((modeMap[mode].amount + amt).toFixed(2));
        modeMap[mode].count += 1;
        totalPaidAcrossModes += amt;
      }
    }
  }

  const modeTotals: PaymentModeBreakdown[] = (['UPI', 'Bank', 'Cash', 'Cheque'] as PaymentMode[]).map(
    (mode) => ({
      mode,
      amount: modeMap[mode].amount,
      count: modeMap[mode].count,
      sharePct:
        totalPaidAcrossModes > 0
          ? Math.round((modeMap[mode].amount / totalPaidAcrossModes) * 100)
          : 0,
    }),
  );

  const topCategories: CategorySpendShare[] = Array.from(catMap.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .slice(0, 5)
    .map(([category, stats]) => ({
      category,
      amount: stats.amount,
      count: stats.count,
      sharePct: totalSpend > 0 ? Math.round((stats.amount / totalSpend) * 100) : 0,
    }));

  return {
    totalSpend: Number(totalSpend.toFixed(2)),
    totalGstPaid: Number(totalGstPaid.toFixed(2)),
    totalTdsDeducted: Number(totalTdsDeducted.toFixed(2)),
    modeTotals,
    topCategories,
  };
}

export function buildCreditNoteAdjustmentNote(
  reason: string,
  returnedItemName?: string,
  returnedQty?: number,
): string {
  const parts: string[] = ['Credit Note / Return'];
  if (returnedItemName && returnedQty && returnedQty > 0) {
    parts.push(`${returnedQty}x ${returnedItemName}`);
  }
  if (reason.trim()) {
    parts.push(reason.trim());
  }
  return parts.join(' · ').slice(0, 140);
}
