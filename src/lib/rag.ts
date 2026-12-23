import {
  computePartyKhataSummaries,
  computePaymentSummary,
  getInvoicePayableTotal,
} from './guardrails';
import { computeCashflowAging, computeSpendInsights } from './phase2';
import type {
  AccountType,
  CompanyGstScheme,
  ExtractionResult,
  InventoryItem,
  VendorRule,
} from './types';

export interface ExtractionInventoryHint {
  itemName: string;
  hsnCode: string | null;
  unit: string | null;
  gstPercent: number | null;
  lastRate: number;
}

export interface ExtractionVendorRuleHint {
  vendorName: string;
  sourceItemKey: string;
  mappedItemName: string;
  hsnCode: string | null;
  packMultiplier: number;
  gstPercent: number | null;
}

export interface BillExtractionRagHints {
  inventoryHints: ExtractionInventoryHint[];
  vendorRuleHints: ExtractionVendorRuleHint[];
}

export interface LedgerQueryBillContext {
  invoiceId: string;
  billNumber: string | null;
  vendorName: string | null;
  billDate: string | null;
  billType: string;
  expenseCategory: string | null;
  netPayable: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: string;
  approvalStatus: string;
  totalGst: number;
  tdsAmount: number;
  vendorIsMsme: boolean;
  creditDays: number;
  itemPreview: string[];
}

export interface LedgerQuerySkuContext {
  itemName: string;
  currentQty: number;
  lowStockThreshold: number;
  unit: string | null;
  lastRate: number;
  avgCost: number;
  hsnCode: string | null;
  gstPercent: number | null;
  isLowStock: boolean;
}

export interface LedgerQuerySummaryContext {
  accountType: AccountType;
  gstScheme: CompanyGstScheme;
  totalBills: number;
  totalPayable: number;
  totalPaid: number;
  totalDue: number;
  overdueCount: number;
  overdueAmount: number;
  dueSoonCount: number;
  dueSoonAmount: number;
  totalGstPaid: number;
  totalTdsDeducted: number;
  msmeUnpaidCount: number;
  pendingApprovalCount: number;
  totalSkus: number;
  totalStockUnits: number;
  totalWacValuation: number;
  lowStockCount: number;
  lowStockNames: string[];
  topVendorsDue: Array<{ vendorName: string; unpaidAmount: number; unpaidCount: number }>;
  topCategories: Array<{ category: string; amount: number; count: number }>;
}

export interface LedgerRetrievalContext {
  summary: LedgerQuerySummaryContext;
  matchedBills: LedgerQueryBillContext[];
  matchedInventory: LedgerQuerySkuContext[];
}

function cleanSingleLine(val: string | null | undefined, maxLen = 90): string {
  if (!val) return '';
  return val
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

const STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'can',
  'do',
  'for',
  'from',
  'give',
  'have',
  'how',
  'i',
  'in',
  'is',
  'it',
  'list',
  'me',
  'much',
  'my',
  'of',
  'on',
  'or',
  'show',
  'tell',
  'the',
  'to',
  'total',
  'what',
  'which',
  'who',
  'with',
]);

export function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u0d7f]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export function retrieveBillExtractionHints(params: {
  inventory: InventoryItem[];
  vendorRules: VendorRule[];
  vendorHint?: string | null;
  limitInventory?: number;
  limitRules?: number;
}): BillExtractionRagHints {
  const {
    inventory,
    vendorRules,
    vendorHint,
    limitInventory = 30,
    limitRules = 15,
  } = params;

  const vendorLower = (vendorHint || '').trim().toLowerCase();

  const sortedRules = [...vendorRules].sort((a, b) => {
    const aMatch = vendorLower && a.vendorName.toLowerCase().includes(vendorLower) ? 1 : 0;
    const bMatch = vendorLower && b.vendorName.toLowerCase().includes(vendorLower) ? 1 : 0;
    if (aMatch !== bMatch) return bMatch - aMatch;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });

  const vendorRuleHints: ExtractionVendorRuleHint[] = sortedRules
    .slice(0, limitRules)
    .map((rule) => ({
      vendorName: cleanSingleLine(rule.vendorName, 60),
      sourceItemKey: cleanSingleLine(rule.sourceItemKey, 60),
      mappedItemName: cleanSingleLine(rule.mappedItemName, 70),
      hsnCode: rule.hsnCode ? cleanSingleLine(rule.hsnCode, 12) : null,
      packMultiplier: Number.isFinite(rule.packMultiplier) && rule.packMultiplier > 0
        ? rule.packMultiplier
        : 1,
      gstPercent: rule.gstPercent ?? null,
    }))
    .filter((r) => Boolean(r.mappedItemName));

  const sortedInventory = [...inventory].sort((a, b) => {
    const aScore = (a.hsnCode ? 2 : 0) + (a.currentQty > 0 ? 1 : 0);
    const bScore = (b.hsnCode ? 2 : 0) + (b.currentQty > 0 ? 1 : 0);
    if (aScore !== bScore) return bScore - aScore;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });

  const inventoryHints: ExtractionInventoryHint[] = sortedInventory
    .slice(0, limitInventory)
    .map((item) => ({
      itemName: cleanSingleLine(item.itemName, 70),
      hsnCode: item.hsnCode ? cleanSingleLine(item.hsnCode, 12) : null,
      unit: item.unit ? cleanSingleLine(item.unit, 16) : null,
      gstPercent: item.gstPercent ?? null,
      lastRate: Number((item.lastRate ?? 0).toFixed(2)),
    }))
    .filter((item) => Boolean(item.itemName));

  return {
    inventoryHints,
    vendorRuleHints,
  };
}

export function retrieveLedgerContext(params: {
  question: string;
  invoices: ExtractionResult[];
  inventory: InventoryItem[];
  accountType: AccountType;
  gstScheme?: CompanyGstScheme;
  maxBills?: number;
  maxInventory?: number;
}): LedgerRetrievalContext {
  const {
    question,
    invoices,
    inventory,
    accountType,
    gstScheme = 'regular',
    maxBills = 12,
    maxInventory = 18,
  } = params;

  const tokens = tokenizeQuery(question);
  const qLower = question.toLowerCase();

  const wantsOverdueOrDue = /(overdue|unpaid|due|pending|khata|pay|payable|credit|43b|msme|180|itc)/i.test(qLower);
  const wantsTax = /(gst|cgst|sgst|igst|tax|tds|tcs|itc|hsn|2b)/i.test(qLower);
  const wantsStock = /(stock|inventory|low|reorder|qty|quantity|sku|wac|rate|cost|price|item)/i.test(qLower);
  const wantsApproval = /(approv|reject|employee|pending)/i.test(qLower);

  const aging = computeCashflowAging(invoices);
  const insights = computeSpendInsights(invoices);
  const khata = computePartyKhataSummaries(invoices);

  let msmeUnpaidCount = 0;
  let pendingApprovalCount = 0;
  const activeInvoices = invoices.filter((inv) => inv.approvalStatus !== 'Rejected');

  for (const inv of activeInvoices) {
    if (inv.approvalStatus === 'Pending Approval') pendingApprovalCount++;
    const payable = getInvoicePayableTotal(inv);
    const pay = computePaymentSummary(payable, inv.paymentEntries, inv.paymentStatus, inv.paidAmount);
    if (inv.vendorIsMsme && pay.balanceDue > 0) {
      msmeUnpaidCount++;
    }
  }

  let totalStockUnits = 0;
  let totalWacValuation = 0;
  const lowStockItems: InventoryItem[] = [];
  for (const item of inventory) {
    totalStockUnits += item.currentQty;
    totalWacValuation += item.currentQty * (item.avgCost || item.lastRate || 0);
    if (item.currentQty <= (item.lowStockThreshold ?? 5)) {
      lowStockItems.push(item);
    }
  }

  const summary: LedgerQuerySummaryContext = {
    accountType,
    gstScheme,
    totalBills: activeInvoices.length,
    totalPayable: aging.totalPayable,
    totalPaid: aging.totalPaid,
    totalDue: aging.totalDue,
    overdueCount: aging.buckets.overdue.count,
    overdueAmount: aging.buckets.overdue.amount,
    dueSoonCount: aging.buckets.due_soon.count,
    dueSoonAmount: aging.buckets.due_soon.amount,
    totalGstPaid: insights.totalGstPaid,
    totalTdsDeducted: insights.totalTdsDeducted,
    msmeUnpaidCount,
    pendingApprovalCount,
    totalSkus: inventory.length,
    totalStockUnits: Number(totalStockUnits.toFixed(2)),
    totalWacValuation: Number(totalWacValuation.toFixed(2)),
    lowStockCount: lowStockItems.length,
    lowStockNames: lowStockItems.slice(0, 10).map((i) => cleanSingleLine(i.itemName, 50)),
    topVendorsDue: khata
      .filter((k) => k.unpaidAmount > 0)
      .slice(0, 8)
      .map((k) => ({
        vendorName: cleanSingleLine(k.vendorName, 50),
        unpaidAmount: k.unpaidAmount,
        unpaidCount: k.unpaidCount,
      })),
    topCategories: insights.topCategories.map((c) => ({
      category: cleanSingleLine(c.category, 40),
      amount: c.amount,
      count: c.count,
    })),
  };

  const scoredBills = activeInvoices.map((inv, idx) => {
    const payable = getInvoicePayableTotal(inv);
    const pay = computePaymentSummary(payable, inv.paymentEntries, inv.paymentStatus, inv.paidAmount);
    const itemPreview = (inv.lineItems || [])
      .slice(0, 4)
      .map((l) => `${cleanSingleLine(l.itemName, 40)} (${l.quantity}${l.unit ? ` ${cleanSingleLine(l.unit, 10)}` : ''} @ ${l.rate})`);

    const haystack = [
      inv.vendorName || '',
      inv.billNumber || '',
      inv.expenseCategory || '',
      inv.supplierGstin || '',
      inv.billType || '',
      inv.approvalStatus || '',
      ...itemPreview,
    ]
      .join(' ')
      .toLowerCase();

    let score = Math.max(0, 10 - idx * 0.2);
    for (const tok of tokens) {
      if (haystack.includes(tok)) score += 25;
    }
    if (wantsOverdueOrDue && pay.balanceDue > 0) score += 18;
    if (wantsOverdueOrDue && aging.dueSoonOrOverdueIds.includes(inv.invoiceId)) score += 15;
    if (wantsTax && ((inv.totalGst ?? 0) > 0 || (inv.tdsAmount ?? 0) > 0)) score += 12;
    if (wantsApproval && inv.approvalStatus === 'Pending Approval') score += 20;

    const record: LedgerQueryBillContext = {
      invoiceId: cleanSingleLine(inv.invoiceId, 48),
      billNumber: inv.billNumber ? cleanSingleLine(inv.billNumber, 36) : null,
      vendorName: inv.vendorName ? cleanSingleLine(inv.vendorName, 60) : 'Unknown Vendor',
      billDate: inv.billDate ? cleanSingleLine(inv.billDate, 20) : null,
      billType: cleanSingleLine(inv.billType, 30),
      expenseCategory: inv.expenseCategory ? cleanSingleLine(inv.expenseCategory, 36) : null,
      netPayable: payable,
      paidAmount: pay.paidAmount,
      balanceDue: pay.balanceDue,
      paymentStatus: pay.paymentStatus,
      approvalStatus: inv.approvalStatus || 'Approved',
      totalGst: Number((inv.totalGst ?? 0).toFixed(2)),
      tdsAmount: Number((inv.tdsAmount ?? 0).toFixed(2)),
      vendorIsMsme: Boolean(inv.vendorIsMsme),
      creditDays: Number(inv.creditDays ?? 30),
      itemPreview,
    };

    return { score, record };
  });

  scoredBills.sort((a, b) => b.score - a.score);

  const scoredInventory = inventory.map((item) => {
    const isLowStock = item.currentQty <= (item.lowStockThreshold ?? 5);
    const haystack = `${item.itemName} ${item.hsnCode || ''} ${item.unit || ''}`.toLowerCase();
    let score = isLowStock ? 10 : 1;
    for (const tok of tokens) {
      if (haystack.includes(tok)) score += 25;
    }
    if (wantsStock && isLowStock) score += 18;
    if (wantsTax && item.hsnCode) score += 6;

    const record: LedgerQuerySkuContext = {
      itemName: cleanSingleLine(item.itemName, 60),
      currentQty: Number(item.currentQty.toFixed(2)),
      lowStockThreshold: Number((item.lowStockThreshold ?? 5).toFixed(2)),
      unit: item.unit ? cleanSingleLine(item.unit, 16) : null,
      lastRate: Number((item.lastRate ?? 0).toFixed(2)),
      avgCost: Number((item.avgCost ?? 0).toFixed(2)),
      hsnCode: item.hsnCode ? cleanSingleLine(item.hsnCode, 12) : null,
      gstPercent: item.gstPercent ?? null,
      isLowStock,
    };
    return { score, record };
  });

  scoredInventory.sort((a, b) => b.score - a.score);

  return {
    summary,
    matchedBills: scoredBills.slice(0, maxBills).map((s) => s.record),
    matchedInventory: scoredInventory.slice(0, maxInventory).map((s) => s.record),
  };
}
