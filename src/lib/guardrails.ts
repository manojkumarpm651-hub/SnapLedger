import type {
  AccountType,
  AuditLogEntry,
  BillType,
  CompanyGstScheme,
  DiscountType,
  ExtractionResult,
  FieldDiagnostic,
  GstQrParsedData,
  GstinValidation,
  GuardrailFlag,
  InventoryItem,
  InvoiceStatus,
  ParsedLineItem,
  PartyKhataEntry,
  PaymentEntry,
  PaymentStatus,
  PriceVarianceAlert,
  RawExtractionLine,
  RawExtractionPayload,
  TargetLanguage,
  TaxMode,
  VendorRule,
} from './types';
import { getAuditActionLabel } from './securityLock.ts';

export const CONFIDENCE_THRESHOLD = 0.85;
export const GST_REFORM_CUTOFF = '2025-09-22';
export const MATH_RECONCILE_TOLERANCE = 2.0;

export const EXPENSE_CATEGORIES = [
  'Stock Purchase',
  'General Stock',
  'Grocery & Staples',
  'Hardware & Electrical',
  'Shop Rent & Utilities',
  'Transport & Tempo',
  'Packaging & Bags',
  'Repairs & Daily',
] as const;

export function isGstComplianceEnabled(
  mode: AccountType,
  gstScheme: CompanyGstScheme = 'regular',
): boolean {
  return mode === 'company' && gstScheme !== 'unregistered';
}

export function isRegularGstScheme(
  mode: AccountType,
  gstScheme: CompanyGstScheme = 'regular',
): boolean {
  return mode === 'company' && gstScheme === 'regular';
}

export const SUPPORTED_TARGET_LANGUAGES: TargetLanguage[] = [
  'English',
  'Hindi',
  'Tamil',
  'Telugu',
  'Kannada',
  'Marathi',
  'Gujarati',
  'Bengali',
  'Malayalam',
  'Punjabi',
];

const LEGACY_SLABS = new Set([0, 0.25, 3, 5, 12, 18, 28]);
const MODERN_SLABS = new Set([0, 0.25, 3, 5, 18, 40]);

export const INDIAN_STATE_CODES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman & Diu',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Pre-division)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
  '99': 'Centre Jurisdiction',
};

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function computeGstinCheckDigit(prefix14: string): string {
  const upper = prefix14.toUpperCase();
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const codePoint = GSTIN_CHARS.indexOf(upper[i]);
    if (codePoint === -1) return '';
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    const hash = Math.floor(product / 36) + (product % 36);
    sum += hash;
  }
  const checkIndex = (36 - (sum % 36)) % 36;
  return GSTIN_CHARS[checkIndex];
}

export function validateGstin(rawGstin?: string | null): GstinValidation {
  if (!rawGstin || !rawGstin.trim()) {
    return { valid: false, stateCode: null, stateName: null, reason: 'Missing GSTIN' };
  }
  const cleaned = rawGstin.trim().toUpperCase().replace(/\s+/g, '');
  if (!GSTIN_REGEX.test(cleaned)) {
    return {
      valid: false,
      stateCode: cleaned.slice(0, 2) || null,
      stateName: null,
      reason: 'Invalid 15-character GSTIN format',
    };
  }
  const stateCode = cleaned.slice(0, 2);
  const stateName = INDIAN_STATE_CODES[stateCode] ?? null;
  if (!stateName) {
    return {
      valid: false,
      stateCode,
      stateName: null,
      reason: `Unknown GST state code (${stateCode})`,
    };
  }
  const expectedCheck = computeGstinCheckDigit(cleaned.slice(0, 14));
  if (cleaned[14] !== expectedCheck) {
    return {
      valid: false,
      stateCode,
      stateName,
      reason: `Checksum mismatch (expected ${expectedCheck})`,
    };
  }
  return { valid: true, stateCode, stateName };
}

export function validSlabsFor(billDate?: string | null): Set<number> {
  const cutoff = new Date(GST_REFORM_CUTOFF);
  const parsed = billDate ? new Date(billDate) : new Date();
  const effectiveDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return effectiveDate >= cutoff ? MODERN_SLABS : LEGACY_SLABS;
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const cleaned = value.replace(/[₹,\s]/g, '');
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const cleaned = typeof value === 'string' ? value.replace(/[₹,\s]/g, '') : value;
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function clampConfidence(value: unknown, fallback = 0.7): number {
  const n = toFiniteNumber(value, fallback);
  return Math.max(0, Math.min(1, Number(n.toFixed(2))));
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function normalizeSourceItemKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 160);
}

export function normalizeVendorKey(
  vendorName?: string | null,
  supplierGstin?: string | null,
): string {
  const gstin = supplierGstin?.trim().toUpperCase().replace(/\s+/g, '');
  if (gstin && gstin.length >= 10) return `gstin:${gstin}`;
  const cleanName = normalizeName(vendorName || '');
  return cleanName ? `vendor:${cleanName.slice(0, 140)}` : '';
}

export type MasterMatchCandidateInput = Pick<
  InventoryItem,
  'id' | 'itemName' | 'currentQty' | 'unit'
> &
  Partial<Pick<InventoryItem, 'lastRate' | 'avgCost'>>;

export function findMasterMatches(
  itemName: string,
  masterItems: MasterMatchCandidateInput[],
): MasterMatchCandidateInput[] {
  const target = normalizeName(itemName);
  if (!target || target === 'unknown') return [];

  const targetTokens = new Set(target.split(' ').filter((t) => t.length >= 2));

  return masterItems.filter((master) => {
    const candidate = normalizeName(master.itemName);
    if (!candidate) return false;
    if (candidate === target || candidate.includes(target) || target.includes(candidate)) {
      return true;
    }
    const candidateTokens = candidate.split(' ').filter((t) => t.length >= 2);
    if (candidateTokens.length === 0 || targetTokens.size === 0) return false;
    const overlap = candidateTokens.filter((t) => targetTokens.has(t));
    const minLen = Math.min(candidateTokens.length, targetTokens.size);
    return minLen >= 2 && overlap.length / minLen >= 0.65;
  });
}

export interface LineBreakdown {
  grossAmount: number;
  discountAmount: number;
  taxableValue: number;
  taxAmount: number;
  lineTotal: number;
}

export function computeLineBreakdown(
  quantity: number,
  rate: number,
  discount: number,
  gstPercent: number | null,
  discountType: DiscountType = 'amount',
  taxMode: TaxMode = 'exclusive',
): LineBreakdown {
  const qty = Math.max(0, quantity);
  const unitRate = Math.max(0, rate);
  const gross = qty * unitRate;
  const rawDiscount = Math.max(0, discount);
  const discountAmount =
    discountType === 'percent'
      ? (gross * Math.min(100, rawDiscount)) / 100
      : Math.min(gross, rawDiscount);
  const net = Math.max(0, gross - discountAmount);

  let taxableValue = net;
  let taxAmount = 0;
  let lineTotal = net;

  if (gstPercent !== null && gstPercent > 0) {
    if (taxMode === 'inclusive') {
      taxableValue = net / (1 + gstPercent / 100);
      taxAmount = net - taxableValue;
      lineTotal = net;
    } else {
      taxableValue = net;
      taxAmount = taxableValue * (gstPercent / 100);
      lineTotal = taxableValue + taxAmount;
    }
  }

  return {
    grossAmount: Number(gross.toFixed(2)),
    discountAmount: Number(discountAmount.toFixed(2)),
    taxableValue: Number(taxableValue.toFixed(2)),
    taxAmount: Number(taxAmount.toFixed(2)),
    lineTotal: Number(lineTotal.toFixed(2)),
  };
}

export function computeLineTaxable(quantity: number, rate: number, discount: number): number {
  return Math.max(0, quantity * rate - discount);
}

export function computeLineTotalWithGst(
  quantity: number,
  rate: number,
  discount: number,
  gstPercent: number | null,
  discountType: DiscountType = 'amount',
  taxMode: TaxMode = 'exclusive',
): number {
  return computeLineBreakdown(quantity, rate, discount, gstPercent, discountType, taxMode).lineTotal;
}

export function suggestSection170RoundOff(rawTotal: number): number {
  const roundedRupee = Math.round(rawTotal);
  return Number((roundedRupee - rawTotal).toFixed(2));
}

export function checkMathMismatch(computedTotal: number, grandTotal: number | null): boolean {
  if (grandTotal === null || grandTotal <= 0) return false;
  return Math.abs(computedTotal - grandTotal) > MATH_RECONCILE_TOLERANCE;
}

/**
 * Computes TDS (on taxable subtotal per CBDT norms), TCS, advance paid, and final net payable.
 */
export function computeNetPayableSummary(params: {
  taxableSubtotal: number;
  computedTotal: number;
  tdsPercent?: number | null;
  tcsAmount?: number | null;
  advancePaid?: number | null;
}) {
  const tdsPercent = Math.min(30, Math.max(0, Number(params.tdsPercent) || 0));
  const tcsAmount = Math.max(0, Number(params.tcsAmount) || 0);
  const advancePaid = Math.max(0, Number(params.advancePaid) || 0);
  const tdsAmount = Number(((Math.max(0, params.taxableSubtotal) * tdsPercent) / 100).toFixed(2));
  const netPayable = Math.max(
    0,
    Number((params.computedTotal + tcsAmount - tdsAmount - advancePaid).toFixed(2)),
  );
  return { tdsPercent, tdsAmount, tcsAmount, advancePaid, netPayable };
}

export function computeWeightedAvgCost(
  existingQty: number,
  existingAvgCost: number,
  addedBaseQty: number,
  addedTaxableValue: number,
): number {
  const prevQty = Math.max(0, existingQty);
  const addQty = Math.max(0, addedBaseQty);
  const totalQty = prevQty + addQty;
  if (totalQty <= 0) return Math.max(0, existingAvgCost);
  const prevValue = prevQty * Math.max(0, existingAvgCost);
  const nextValue = prevValue + Math.max(0, addedTaxableValue);
  return Number((nextValue / totalQty).toFixed(2));
}

export function getInvoicePayableTotal(
  inv: Pick<ExtractionResult, 'workspaceMode' | 'computedTotal' | 'grandTotal' | 'netPayable'>,
): number {
  if (inv.workspaceMode === 'individual') {
    return Number((inv.computedTotal ?? inv.grandTotal ?? 0) || 0);
  }
  return Number((inv.netPayable ?? inv.computedTotal ?? inv.grandTotal ?? 0) || 0);
}

export function computePaymentSummary(
  totalPayable: number,
  entries: PaymentEntry[] = [],
  fallbackStatus: PaymentStatus = 'Unpaid',
  explicitPaidAmount?: number | null,
): {
  totalPayable: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
} {
  const total = Math.max(0, Number((Number(totalPayable) || 0).toFixed(2)));
  if (Array.isArray(entries) && entries.length > 0) {
    const rawSum = entries.reduce((sum, entry) => sum + Math.max(0, Number(entry.amount) || 0), 0);
    const paidAmount = Number(Math.min(total, rawSum).toFixed(2));
    const rawBalance = Number(Math.max(0, total - paidAmount).toFixed(2));
    const balanceDue = rawBalance <= 0.01 ? 0 : rawBalance;
    const paymentStatus: PaymentStatus =
      balanceDue === 0 && total >= 0 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid';
    return { totalPayable: total, paidAmount, balanceDue, paymentStatus };
  }

  if (fallbackStatus === 'Paid') {
    return { totalPayable: total, paidAmount: total, balanceDue: 0, paymentStatus: 'Paid' };
  }
  if (
    explicitPaidAmount !== null &&
    explicitPaidAmount !== undefined &&
    Number.isFinite(Number(explicitPaidAmount)) &&
    Number(explicitPaidAmount) > 0
  ) {
    const paidAmount = Number(Math.min(total, Math.max(0, Number(explicitPaidAmount))).toFixed(2));
    const balanceDue = Number(Math.max(0, total - paidAmount).toFixed(2));
    const paymentStatus: PaymentStatus = balanceDue <= 0.01 ? 'Paid' : 'Partial';
    return {
      totalPayable: total,
      paidAmount,
      balanceDue: balanceDue <= 0.01 ? 0 : balanceDue,
      paymentStatus,
    };
  }
  return { totalPayable: total, paidAmount: 0, balanceDue: total, paymentStatus: 'Unpaid' };
}

export function detectPriceVariance(
  currentUnitRate: number,
  matchedItem?: { itemName: string; lastRate?: number | null; avgCost?: number | null } | null,
  options: { hikeThresholdPct?: number; dropThresholdPct?: number } = {},
): PriceVarianceAlert | null {
  if (!matchedItem) return null;
  const baseline = Number(matchedItem.lastRate || matchedItem.avgCost || 0);
  const current = Number(currentUnitRate || 0);
  if (!Number.isFinite(baseline) || baseline <= 0 || !Number.isFinite(current) || current <= 0) {
    return null;
  }
  const deltaPercent = Number((((current - baseline) / baseline) * 100).toFixed(1));
  const hikeMin = options.hikeThresholdPct ?? 10;
  const dropMax = options.dropThresholdPct ?? -15;
  if (deltaPercent >= hikeMin) {
    return {
      itemName: matchedItem.itemName,
      previousRate: Number(baseline.toFixed(2)),
      currentRate: Number(current.toFixed(2)),
      deltaPercent,
      direction: 'hike',
    };
  }
  if (deltaPercent <= dropMax) {
    return {
      itemName: matchedItem.itemName,
      previousRate: Number(baseline.toFixed(2)),
      currentRate: Number(current.toFixed(2)),
      deltaPercent,
      direction: 'drop',
    };
  }
  return null;
}

export function detectLinePriceVariance(
  line: Pick<
    ParsedLineItem,
    'quantity' | 'packMultiplier' | 'rate' | 'taxableValue' | 'mergeWithId' | 'matchCandidates'
  >,
): PriceVarianceAlert | null {
  const candidates = line.matchCandidates ?? [];
  const matched =
    (line.mergeWithId ? candidates.find((c) => c.id === line.mergeWithId) : undefined) ??
    candidates[0];
  if (!matched) return null;
  const pack = Math.max(0.01, Number(line.packMultiplier) || 1);
  const qty = Math.max(0, Number(line.quantity) || 0);
  const addedUnits = qty * pack;
  const unitRate =
    addedUnits > 0 && line.taxableValue !== undefined
      ? Number((line.taxableValue / addedUnits).toFixed(2))
      : Number((Math.max(0, Number(line.rate) || 0) / pack).toFixed(2));
  return detectPriceVariance(unitRate, matched);
}

export function buildUpiPaymentUri(params: {
  vpa?: string | null;
  payeeName?: string | null;
  amount: number;
  billNumber?: string | null;
}): string {
  const vpa = (params.vpa || '').trim();
  if (!vpa || !/^[^\s@]+@[^\s@]+$/.test(vpa)) return '';
  const payeeName = (params.payeeName || 'Supplier').trim().slice(0, 60);
  const amount = Math.max(0, Number(params.amount) || 0);
  const query = new URLSearchParams();
  query.set('pa', vpa);
  query.set('pn', payeeName);
  if (amount > 0) {
    query.set('am', amount.toFixed(2));
  }
  query.set('cu', 'INR');
  query.set('tn', params.billNumber ? `Bill ${params.billNumber}` : 'Supplier Bill Payment');
  return `upi://pay?${query.toString()}`;
}

export function formatPaymentEntriesSummary(entries: PaymentEntry[] = []): string {
  if (!entries || entries.length === 0) return '';
  return entries
    .map((e) => {
      const ref = e.utrRef ? ` (${e.utrRef})` : '';
      return `${e.date}: ₹${Number(e.amount || 0).toFixed(2)} ${e.mode}${ref}`;
    })
    .join('; ');
}

function normalizeBillDate(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const ddmmyyyy = trimmed.match(/^(\d{2})[/\-.](\d{2})[/\-.](\d{4})$/);
  if (ddmmyyyy) {
    return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  }
  return trimmed;
}

function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  if (typeof atob === 'function') {
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf-8');
}

export function parseGstQrPayload(rawQrText: string): GstQrParsedData | null {
  const trimmed = rawQrText.trim();
  if (!trimmed) return null;

  let payloadObj: Record<string, unknown> | null = null;

  if (trimmed.split('.').length === 3) {
    try {
      const decoded = JSON.parse(decodeBase64Url(trimmed.split('.')[1]));
      if (decoded && typeof decoded.data === 'string') {
        payloadObj = JSON.parse(decoded.data);
      } else if (decoded && typeof decoded.data === 'object' && decoded.data !== null) {
        payloadObj = decoded.data as Record<string, unknown>;
      } else if (decoded && typeof decoded === 'object') {
        payloadObj = decoded as Record<string, unknown>;
      }
    } catch {
      payloadObj = null;
    }
  } else if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed.data === 'string') {
        payloadObj = JSON.parse(parsed.data);
      } else if (parsed && typeof parsed.data === 'object' && parsed.data !== null) {
        payloadObj = parsed.data as Record<string, unknown>;
      } else if (parsed && typeof parsed === 'object') {
        payloadObj = parsed as Record<string, unknown>;
      }
    } catch {
      payloadObj = null;
    }
  }

  if (!payloadObj) return null;

  const str = (keys: string[]): string | null => {
    for (const k of keys) {
      const v = payloadObj?.[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return null;
  };

  const num = (keys: string[]): number | null => {
    for (const k of keys) {
      const v = toNullableNumber(payloadObj?.[k]);
      if (v !== null) return v;
    }
    return null;
  };

  const irn = str(['Irn', 'irn', 'IRN']);
  const supplierGstin = str(['SellerGstin', 'SupplierGstin', 'supplier_gstin']);
  const buyerGstin = str(['BuyerGstin', 'buyer_gstin']);
  const docNumber = str(['DocNo', 'doc_no', 'bill_number']);
  const docDate = normalizeBillDate(str(['DocDt', 'doc_dt', 'bill_date']));
  const docType = str(['DocTyp', 'doc_type']);
  const totalValue = num(['TotInvVal', 'tot_inv_val', 'grand_total']);
  const itemCount = num(['ItemCnt', 'item_cnt']);
  const mainHsnCode = str(['MainHsnCode', 'main_hsn_code']);

  if (!irn && !supplierGstin && !docNumber && totalValue === null) {
    return null;
  }

  return {
    irn,
    supplierGstin: supplierGstin ? supplierGstin.toUpperCase() : null,
    buyerGstin: buyerGstin ? buyerGstin.toUpperCase() : null,
    docNumber,
    docDate,
    docType,
    totalValue,
    itemCount,
    mainHsnCode,
    rawText: trimmed,
  };
}

export function parseExtractionJsonText(rawText: string): RawExtractionPayload {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const direct = JSON.parse(cleaned);
    return (Array.isArray(direct) ? direct[0] : direct) ?? {};
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error('Could not parse AI extraction response as JSON');
    }
    const extracted = JSON.parse(match[0]);
    return (Array.isArray(extracted) ? extracted[0] : extracted) ?? {};
  }
}

function normalizeBillType(raw?: string | null): BillType {
  if (raw === 'Bill of Supply') return 'Bill of Supply';
  if (raw === 'Quotation / Cash Memo') return 'Quotation / Cash Memo';
  return 'Tax Invoice';
}

function normalizeDiscountType(raw?: string | null): DiscountType {
  return raw === 'percent' ? 'percent' : 'amount';
}

function normalizeTaxMode(raw?: string | null): TaxMode {
  return raw === 'inclusive' ? 'inclusive' : 'exclusive';
}

function determineSupplyType(
  supplierGstin: string | null,
  buyerGstin: string | null,
  fallbackHomeState?: string | null,
  lines?: Pick<ParsedLineItem, 'igstPercent' | 'cgstPercent' | 'sgstPercent'>[],
): 'intra' | 'inter' | 'none' {
  const supValid = validateGstin(supplierGstin);
  const buyValid = validateGstin(buyerGstin);
  const supState = supValid.stateCode ?? (supplierGstin?.slice(0, 2).match(/^\d{2}$/)?.[0] ?? null);
  const buyState =
    buyValid.stateCode ??
    (buyerGstin?.slice(0, 2).match(/^\d{2}$/)?.[0] ??
      (fallbackHomeState?.match(/^\d{2}$/)?.[0] ?? null));

  if (supState && buyState) {
    return supState === buyState ? 'intra' : 'inter';
  }
  if (lines?.some((l) => (l.igstPercent ?? 0) > 0)) return 'inter';
  if (lines?.some((l) => (l.cgstPercent ?? 0) > 0 || (l.sgstPercent ?? 0) > 0)) return 'intra';
  return 'none';
}

function evaluateLineGuardrail(params: {
  mode: AccountType;
  gstScheme?: CompanyGstScheme;
  billType: BillType;
  gstPercent: number | null;
  cgstPercent: number | null;
  sgstPercent: number | null;
  igstPercent: number | null;
  hsnCode: string | null;
  gstAppearsUnprinted: boolean;
  slabs: Set<number>;
  supplyType: 'intra' | 'inter' | 'none';
  matchCandidatesCount: number;
}): GuardrailFlag {
  const {
    mode,
    gstScheme = 'regular',
    billType,
    gstPercent,
    cgstPercent,
    sgstPercent,
    igstPercent,
    hsnCode,
    gstAppearsUnprinted,
    slabs,
    supplyType,
    matchCandidatesCount,
  } = params;

  if (gstPercent !== null && gstPercent > 0 && gstAppearsUnprinted) {
    return 'GST fabricated';
  }

  if (isGstComplianceEnabled(mode, gstScheme)) {
    if (
      (billType === 'Bill of Supply' || gstScheme === 'composition') &&
      gstPercent !== null &&
      gstPercent > 0
    ) {
      return 'Composition tax invalid';
    }
    if (gstPercent !== null && !slabs.has(gstPercent)) {
      return 'Slab invalid';
    }
    if (
      (cgstPercent !== null && sgstPercent !== null && Math.abs(cgstPercent - sgstPercent) > 0.01) ||
      (supplyType === 'intra' && (igstPercent ?? 0) > 0) ||
      (supplyType === 'inter' && ((cgstPercent ?? 0) > 0 || (sgstPercent ?? 0) > 0))
    ) {
      return 'Tax split mismatch';
    }
    if (
      gstScheme === 'regular' &&
      billType === 'Tax Invoice' &&
      gstPercent !== null &&
      gstPercent > 0 &&
      (!hsnCode || hsnCode.replace(/\D/g, '').length < 4)
    ) {
      return 'HSN incomplete';
    }
  }

  if (matchCandidatesCount > 0) {
    return 'Duplicate-SKU';
  }
  return 'None';
}

/**
 * Generates inline per-field arithmetic & regulatory explanations.
 * Adapted automatically for Individual users & Non-GST small shops vs Composition vs Regular GST companies.
 */
export function buildFieldDiagnostics(
  invoice: ExtractionResult,
  mode: AccountType = invoice.workspaceMode ?? 'company',
  gstScheme: CompanyGstScheme = 'regular',
): FieldDiagnostic[] {
  const diagnostics: FieldDiagnostic[] = [];
  const taxCompliance = isGstComplianceEnabled(mode, gstScheme);
  const regularGst = isRegularGstScheme(mode, gstScheme);

  if (taxCompliance && invoice.supplierGstin) {
    const check = validateGstin(invoice.supplierGstin);
    if (!check.valid) {
      diagnostics.push({
        field: 'supplierGstin',
        severity: 'error',
        message: `GSTIN ${invoice.supplierGstin} failed Mod-36 check: ${check.reason}.`,
      });
    }
  }

  if (taxCompliance && invoice.billDate) {
    const parsed = new Date(invoice.billDate);
    if (!Number.isNaN(parsed.getTime()) && parsed >= new Date(GST_REFORM_CUTOFF)) {
      diagnostics.push({
        field: 'billDate',
        severity: 'info',
        message: 'GST 2.0 active (post 22 Sep 2025): slabs validated against {0%, 0.25%, 3%, 5%, 18%, 40%}.',
      });
    }
  }

  if (invoice.mathMismatch && invoice.grandTotal !== null) {
    const delta = Number((invoice.computedTotal - invoice.grandTotal).toFixed(2));
    const sign = delta >= 0 ? '+' : '';
    diagnostics.push({
      field: 'grandTotal',
      severity: 'error',
      message: !taxCompliance
        ? `Calculated ${formatInr(invoice.computedTotal)} vs receipt total ${formatInr(invoice.grandTotal)} (diff ${sign}₹${delta.toFixed(2)}). Check extra tax, discount, or delivery fee.`
        : `Computed ${formatInr(invoice.computedTotal)} vs printed ${formatInr(invoice.grandTotal)} (diff ${sign}₹${delta.toFixed(2)}). Check unprinted GST, % discount, or round-off.`,
    });
  }

  if (regularGst && invoice.tdsPercent > 0) {
    diagnostics.push({
      field: 'tds',
      severity: 'info',
      message: `${invoice.tdsPercent}% TDS on taxable ${formatInr(invoice.computedSubtotal ?? 0)} = -${formatInr(invoice.tdsAmount)} → Net payable ${formatInr(invoice.netPayable)}.`,
    });
  }

  invoice.lineItems.forEach((line, idx) => {
    const taxable = line.taxableValue ?? 0;
    const taxAmt = line.taxAmount ?? 0;
    if (line.guardrailFlag === 'GST fabricated') {
      diagnostics.push({
        field: 'lineTax',
        lineIndex: idx,
        severity: 'error',
        message: !taxCompliance
          ? `${line.gstPercent}% tax (+${formatInr(taxAmt)}) looks unprinted because item subtotal already matches receipt total.`
          : `${line.gstPercent}% GST (+${formatInr(taxAmt)}) looks unprinted because pre-tax sum matches printed total.`,
      });
    } else if (taxCompliance && line.guardrailFlag === 'Slab invalid') {
      diagnostics.push({
        field: 'lineTax',
        lineIndex: idx,
        severity: 'error',
        message: `${line.gstPercent}% is outside active GST slabs for ${invoice.billDate || 'today'}.`,
      });
    } else if (taxCompliance && line.guardrailFlag === 'Composition tax invalid') {
      diagnostics.push({
        field: 'lineTax',
        lineIndex: idx,
        severity: 'error',
        message:
          gstScheme === 'composition'
            ? 'Composition Dealer (Sec 10) ledger: Bill of Supply cannot claim or charge separate GST lines.'
            : 'Section 10 Bill of Supply cannot charge GST; set GST % to blank or switch bill type.',
      });
    } else if (taxCompliance && line.guardrailFlag === 'Tax split mismatch') {
      diagnostics.push({
        field: 'lineTax',
        lineIndex: idx,
        severity: 'error',
        message:
          invoice.taxSupplyType === 'inter'
            ? 'Inter-state supply requires IGST, not CGST+SGST.'
            : 'Intra-state supply requires equal CGST+SGST, not IGST.',
      });
    } else if (regularGst && line.guardrailFlag === 'HSN incomplete') {
      diagnostics.push({
        field: 'hsn',
        lineIndex: idx,
        severity: 'warning',
        message: 'Rule 46 requires a 4–8 digit HSN code on taxable B2B GST invoices.',
      });
    } else if (line.gstPercent !== null && line.gstPercent > 0) {
      const splitLabel = !taxCompliance
        ? `${line.gstPercent}% tax`
        : line.igstPercent != null
          ? `${line.igstPercent}% IGST`
          : `${line.cgstPercent ?? 0}% CGST + ${line.sgstPercent ?? 0}% SGST`;
      diagnostics.push({
        field: 'lineTax',
        lineIndex: idx,
        severity: 'info',
        message: `${splitLabel} on ${formatInr(taxable)} = ${formatInr(taxAmt)} → ${formatInr(line.lineTotal)}`,
      });
    }

    const variance = detectLinePriceVariance(line);
    if (variance) {
      const sign = variance.deltaPercent > 0 ? '+' : '';
      diagnostics.push({
        field: 'priceVariance',
        lineIndex: idx,
        severity: variance.direction === 'hike' ? 'warning' : 'info',
        message:
          variance.direction === 'hike'
            ? `Rate hike ${sign}${variance.deltaPercent}% vs last stock rate ${formatInr(variance.previousRate)} (${formatInr(variance.currentRate)} now).`
            : `Rate drop ${variance.deltaPercent}% vs last stock rate ${formatInr(variance.previousRate)} (${formatInr(variance.currentRate)} now).`,
      });
    }
  });

  return diagnostics;
}

/**
 * Applies saved Vendor Memory rules ("gets better with every fix") to normalized bills.
 */
export function applyVendorRules(
  invoice: ExtractionResult,
  vendorRules: VendorRule[],
  masterItems: MasterMatchCandidateInput[] = [],
  options: { homeStateCode?: string | null } = {},
): ExtractionResult {
  const vKey = normalizeVendorKey(invoice.vendorName, invoice.supplierGstin);
  if (!vKey || vendorRules.length === 0) return invoice;

  const matchingVendorRules = vendorRules.filter((r) => r.vendorKey === vKey);
  if (matchingVendorRules.length === 0) return invoice;

  const headerRule = matchingVendorRules[0];
  let appliedCount = 0;

  const nextLines = invoice.lineItems.map((line) => {
    const rawKey = normalizeSourceItemKey(line.originalItemName || line.itemName);
    const transKey = normalizeSourceItemKey(line.itemName);
    const rule = matchingVendorRules.find(
      (r) => r.sourceItemKey === rawKey || r.sourceItemKey === transKey,
    );
    if (!rule) return line;

    appliedCount++;
    const matchedSkuExists =
      rule.mappedInventoryId && masterItems.some((m) => m.id === rule.mappedInventoryId);

    return {
      ...line,
      itemName: rule.mappedItemName || line.itemName,
      hsnCode: rule.hsnCode || line.hsnCode,
      packMultiplier: rule.packMultiplier || line.packMultiplier,
      gstPercent: line.gstPercent ?? rule.gstPercent ?? null,
      mergeWithId: matchedSkuExists ? rule.mappedInventoryId : line.mergeWithId ?? null,
      learnedRuleApplied: true,
    };
  });

  const patched: ExtractionResult = {
    ...invoice,
    vendorIsMsme: headerRule.vendorIsMsme || invoice.vendorIsMsme,
    creditDays: headerRule.creditDays || invoice.creditDays,
    expenseCategory:
      (!invoice.expenseCategory || invoice.expenseCategory === 'General Stock') && headerRule.defaultCategory
        ? headerRule.defaultCategory
        : invoice.expenseCategory || headerRule.defaultCategory || 'General Stock',
    tdsPercent: invoice.tdsPercent > 0 ? invoice.tdsPercent : headerRule.defaultTdsPercent || 0,
    vendorRulesAppliedCount: appliedCount,
    lineItems: nextLines,
  };

  return recalculateReviewState(patched, masterItems, {
    homeStateCode: options.homeStateCode,
  });
}

/**
 * Generates updated VendorRule records whenever a verified user confirms/approves a bill.
 */
export function extractLearnedVendorRules(
  invoice: ExtractionResult,
  companyId: string,
  uid: string,
  masterItems: Pick<InventoryItem, 'id' | 'itemName'>[] = [],
): Omit<VendorRule, 'id' | 'updatedAt'>[] {
  const vendorKey = normalizeVendorKey(invoice.vendorName, invoice.supplierGstin);
  if (!vendorKey || !invoice.vendorName) return [];

  const rules: Omit<VendorRule, 'id' | 'updatedAt'>[] = [];
  for (const line of invoice.lineItems) {
    const sourceKey = normalizeSourceItemKey(line.originalItemName || line.itemName);
    if (!sourceKey) continue;
    const mergedSku = line.mergeWithId
      ? masterItems.find((m) => m.id === line.mergeWithId)
      : undefined;

    rules.push({
      companyId,
      vendorKey,
      vendorName: invoice.vendorName.trim().slice(0, 160),
      supplierGstin: invoice.supplierGstin ? invoice.supplierGstin.slice(0, 15) : null,
      vendorIsMsme: invoice.vendorIsMsme,
      creditDays: invoice.creditDays,
      defaultCategory: invoice.expenseCategory || null,
      defaultTdsPercent: invoice.tdsPercent || 0,
      sourceItemKey: sourceKey,
      mappedItemName: (mergedSku?.itemName || line.itemName).trim().slice(0, 160),
      mappedInventoryId: line.mergeWithId ?? null,
      hsnCode: line.hsnCode ? line.hsnCode.slice(0, 32) : null,
      packMultiplier: Math.max(0.01, Number(line.packMultiplier) || 1),
      gstPercent: line.gstPercent,
      createdByUid: uid,
    });
  }
  return rules;
}

export function verifyAndNormalizeExtraction(
  rawInput: RawExtractionPayload,
  masterItems: MasterMatchCandidateInput[] = [],
  options: {
    mode?: AccountType;
    gstScheme?: CompanyGstScheme;
    invoiceId?: string;
    billDateHint?: string | null;
    targetLanguage?: string | null;
    homeStateCode?: string | null;
    buyerGstinHint?: string | null;
    printedTaxConfirmed?: boolean;
    qrData?: GstQrParsedData | null;
    source?: 'ai_scan' | 'qr_scan' | 'manual';
    vendorRules?: VendorRule[];
  } = {},
): ExtractionResult {
  const mode: AccountType = options.mode ?? 'company';
  const gstScheme: CompanyGstScheme = mode === 'company' ? (options.gstScheme ?? 'regular') : 'unregistered';
  const taxCompliance = isGstComplianceEnabled(mode, gstScheme);
  const regularGst = isRegularGstScheme(mode, gstScheme);

  let rawLines: RawExtractionLine[] = [];
  const candidateLines = rawInput.line_items ?? rawInput.items ?? rawInput.lines ?? [];
  if (typeof candidateLines === 'string') {
    try {
      const parsedLines = JSON.parse(candidateLines);
      rawLines = Array.isArray(parsedLines) ? parsedLines : [];
    } catch {
      rawLines = [];
    }
  } else if (Array.isArray(candidateLines)) {
    rawLines = candidateLines;
  }

  const qr = taxCompliance ? (options.qrData ?? null) : null;
  const billDate = normalizeBillDate(qr?.docDate || rawInput.bill_date || options.billDateHint || null);
  const billType = !taxCompliance
    ? 'Quotation / Cash Memo'
    : gstScheme === 'composition' && !rawInput.bill_type
      ? 'Bill of Supply'
      : normalizeBillType(rawInput.bill_type);
  const supplierGstinRaw = taxCompliance
    ? (qr?.supplierGstin || rawInput.supplier_gstin || '').trim().toUpperCase() || null
    : null;
  const buyerGstinRaw = taxCompliance
    ? (qr?.buyerGstin || rawInput.buyer_gstin || options.buyerGstinHint || '').trim().toUpperCase() || null
    : null;
  const slabs = validSlabsFor(billDate);
  const totalGstPrinted = toNullableNumber(rawInput.total_gst);
  const grandTotal = qr?.totalValue ?? toNullableNumber(rawInput.grand_total);
  const freightCharges = Math.max(0, toFiniteNumber(rawInput.freight_charges, 0));
  const additionalDiscount = Math.max(0, toFiniteNumber(rawInput.additional_discount, 0));
  const roundOff = regularGst ? toFiniteNumber(rawInput.round_off, 0) : 0;

  const preTaxSum = rawLines.reduce((sum, li) => {
    const qty = Math.max(0, toFiniteNumber(li.quantity ?? li.qty, 0));
    const rate = Math.max(0, toFiniteNumber(li.rate, 0));
    const disc = Math.max(0, toFiniteNumber(li.discount, 0));
    const discType = normalizeDiscountType(li.discount_type);
    return sum + computeLineBreakdown(qty, rate, disc, null, discType, 'exclusive').lineTotal;
  }, 0);

  const gstAppearsUnprinted =
    options.printedTaxConfirmed === false ||
    ((totalGstPrinted === null || totalGstPrinted === 0) &&
      grandTotal !== null &&
      grandTotal > 0 &&
      !checkMathMismatch(preTaxSum + freightCharges - additionalDiscount + roundOff, grandTotal));

  const prelimLines = rawLines.map((li) => {
    const cgst = toNullableNumber(li.cgst_percent);
    const sgst = toNullableNumber(li.sgst_percent);
    const igst = toNullableNumber(li.igst_percent);
    return { cgstPercent: cgst, sgstPercent: sgst, igstPercent: igst };
  });

  const supplyType = taxCompliance
    ? determineSupplyType(supplierGstinRaw, buyerGstinRaw, options.homeStateCode, prelimLines)
    : 'none';

  let computedSubtotal = 0;
  let computedTax = 0;
  let linesTotal = 0;

  const lineItems: ParsedLineItem[] = rawLines.map((li, index) => {
    const itemName = String(li.item_name ?? li.name ?? 'Unknown Item').trim() || 'Unknown Item';
    const originalItemName = li.original_item_name ? String(li.original_item_name).trim() : null;
    const qty = Math.max(0, toFiniteNumber(li.quantity ?? li.qty, 0));
    const packMultiplier = Math.max(0.01, toFiniteNumber(li.pack_multiplier, 1));
    const rate = Math.max(0, toFiniteNumber(li.rate, 0));
    const discount = Math.max(0, toFiniteNumber(li.discount, 0));
    const discountType = normalizeDiscountType(li.discount_type);
    const taxMode = normalizeTaxMode(li.tax_mode);

    let cgstPercent = toNullableNumber(li.cgst_percent);
    let sgstPercent = toNullableNumber(li.sgst_percent);
    let igstPercent = toNullableNumber(li.igst_percent);
    let gstPercent = toNullableNumber(li.gst_percent);

    if (gstPercent === null && (cgstPercent !== null || sgstPercent !== null || igstPercent !== null)) {
      gstPercent = Number(((cgstPercent ?? 0) + (sgstPercent ?? 0) + (igstPercent ?? 0)).toFixed(2));
    } else if (
      taxCompliance &&
      gstPercent !== null &&
      cgstPercent === null &&
      sgstPercent === null &&
      igstPercent === null
    ) {
      if (supplyType === 'inter') {
        igstPercent = gstPercent;
      } else {
        cgstPercent = Number((gstPercent / 2).toFixed(2));
        sgstPercent = Number((gstPercent / 2).toFixed(2));
      }
    }

    if (!taxCompliance) {
      cgstPercent = null;
      sgstPercent = null;
      igstPercent = null;
    }

    const breakdown = computeLineBreakdown(qty, rate, discount, gstPercent, discountType, taxMode);
    computedSubtotal += breakdown.taxableValue;
    computedTax += breakdown.taxAmount;
    linesTotal += breakdown.lineTotal;

    const hsnCode = taxCompliance
      ? li.hsn_code
        ? String(li.hsn_code).trim()
        : qr?.mainHsnCode ?? null
      : null;
    const matchCandidates = findMasterMatches(itemName, masterItems);

    const guardrailFlag = evaluateLineGuardrail({
      mode,
      gstScheme,
      billType,
      gstPercent,
      cgstPercent,
      sgstPercent,
      igstPercent,
      hsnCode,
      gstAppearsUnprinted,
      slabs,
      supplyType,
      matchCandidatesCount: matchCandidates.length,
    });

    return {
      id: `line-${index + 1}`,
      itemName,
      originalItemName:
        originalItemName && originalItemName !== itemName ? originalItemName : null,
      hsnCode,
      quantity: qty,
      packMultiplier,
      unit: li.unit ? String(li.unit).trim() : 'PCS',
      rate,
      discount,
      discountType,
      taxMode,
      gstPercent,
      cgstPercent,
      sgstPercent,
      igstPercent,
      lineTotal: breakdown.lineTotal,
      taxableValue: breakdown.taxableValue,
      taxAmount: breakdown.taxAmount,
      confidence: clampConfidence(li.confidence, 0.7),
      guardrailFlag,
      mergeWithId: matchCandidates.length > 0 ? matchCandidates[0].id : null,
      matchCandidates,
    };
  });

  const roundedComputed = Number(
    (linesTotal + freightCharges - additionalDiscount + roundOff).toFixed(2),
  );
  const roundedSubtotal = Number(computedSubtotal.toFixed(2));
  const netSummary = regularGst
    ? computeNetPayableSummary({
        taxableSubtotal: roundedSubtotal,
        computedTotal: roundedComputed,
        tdsPercent: toFiniteNumber(rawInput.tds_percent, 0),
        tcsAmount: toFiniteNumber(rawInput.tcs_amount, 0),
        advancePaid: toFiniteNumber(rawInput.advance_paid, 0),
      })
    : {
        tdsPercent: 0,
        tdsAmount: 0,
        tcsAmount: 0,
        advancePaid: 0,
        netPayable: roundedComputed,
      };

  const mathMismatch = checkMathMismatch(roundedComputed, grandTotal);
  const status: InvoiceStatus = mathMismatch ? 'Blocked' : 'Pending Review';

  const supplierCheck = taxCompliance && supplierGstinRaw ? validateGstin(supplierGstinRaw) : null;
  const buyerCheck = taxCompliance && buyerGstinRaw ? validateGstin(buyerGstinRaw) : null;

  const baseNotes = String(rawInput.extraction_notes || '').trim();
  const extraNotes: string[] = [];
  if (qr?.irn) {
    extraNotes.push(`e-Invoice QR verified (IRN: ${qr.irn.slice(0, 12)}…).`);
  }
  if (supplierCheck && !supplierCheck.valid) {
    extraNotes.push(`Supplier GSTIN warning: ${supplierCheck.reason}.`);
  }
  if (mathMismatch) {
    extraNotes.push(
      `Math mismatch: computed ₹${roundedComputed.toFixed(2)} vs bill ₹${(grandTotal ?? 0).toFixed(2)}.`,
    );
  }
  const extractionNotes = [baseNotes, ...extraNotes].filter(Boolean).join(' ');

  const effectiveTotal = grandTotal ?? roundedComputed;
  const ewayBillRequired = taxCompliance ? effectiveTotal > 50000 : false;

  let result: ExtractionResult = {
    invoiceId:
      options.invoiceId ||
      (typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `inv-${Date.now()}`),
    workspaceMode: mode,
    vendorName: rawInput.vendor_name ? String(rawInput.vendor_name).trim() : null,
    supplierGstin: supplierGstinRaw,
    buyerGstin: buyerGstinRaw,
    placeOfSupply: taxCompliance
      ? (rawInput.place_of_supply ? String(rawInput.place_of_supply).trim() : null) ||
        supplierCheck?.stateName ||
        null
      : null,
    billNumber: qr?.docNumber || (rawInput.bill_number ? String(rawInput.bill_number).trim() : null),
    billDate,
    billType,
    expenseCategory: rawInput.expense_category
      ? String(rawInput.expense_category).trim()
      : 'General Stock',
    poNumber: regularGst && rawInput.po_number ? String(rawInput.po_number).trim() : null,
    irn: qr?.irn || (regularGst && rawInput.irn ? String(rawInput.irn).trim() : null),
    reverseCharge: regularGst ? Boolean(rawInput.reverse_charge) : false,
    ewayBillRequired,
    subtotal: toNullableNumber(rawInput.subtotal),
    totalGst: totalGstPrinted,
    freightCharges,
    additionalDiscount,
    roundOff,
    tdsPercent: netSummary.tdsPercent,
    tdsAmount: netSummary.tdsAmount,
    tcsAmount: netSummary.tcsAmount,
    advancePaid: netSummary.advancePaid,
    netPayable: netSummary.netPayable,
    grandTotal,
    computedTotal: roundedComputed,
    computedSubtotal: roundedSubtotal,
    computedTax: Number(computedTax.toFixed(2)),
    taxSupplyType: supplyType,
    supplierGstinValid: supplierCheck ? supplierCheck.valid : null,
    buyerGstinValid: buyerCheck ? buyerCheck.valid : null,
    mathMismatch,
    status,
    source: options.source ?? (qr ? 'qr_scan' : 'ai_scan'),
    detectedLanguage: rawInput.detected_language ? String(rawInput.detected_language).trim() : null,
    targetLanguage: options.targetLanguage || rawInput.target_language || 'English',
    paymentStatus: 'Unpaid',
    paidAmount: 0,
    balanceDue: netSummary.netPayable,
    paymentEntries: [],
    vendorIsMsme: false,
    creditDays: 45,
    extractionNotes,
    lineItems,
  };

  if (mode === 'company' && options.vendorRules && options.vendorRules.length > 0) {
    result = applyVendorRules(result, options.vendorRules, masterItems, {
      homeStateCode: options.homeStateCode,
    });
    if (!taxCompliance || !regularGst) {
      result = recalculateReviewState(result, masterItems, {
        mode,
        gstScheme,
        homeStateCode: options.homeStateCode,
      });
    }
  } else {
    result = { ...result, fieldDiagnostics: buildFieldDiagnostics(result, mode, gstScheme) };
  }

  return result;
}

export function recalculateReviewState(
  current: ExtractionResult,
  masterItems: MasterMatchCandidateInput[] = [],
  options: {
    mode?: AccountType;
    gstScheme?: CompanyGstScheme;
    overrideGrandTotal?: boolean;
    homeStateCode?: string | null;
    applySection170RoundOff?: boolean;
  } = {},
): ExtractionResult {
  const mode: AccountType = options.mode ?? current.workspaceMode ?? 'company';
  const gstScheme: CompanyGstScheme = mode === 'company' ? (options.gstScheme ?? 'regular') : 'unregistered';
  const taxCompliance = isGstComplianceEnabled(mode, gstScheme);
  const regularGst = isRegularGstScheme(mode, gstScheme);
  const slabs = validSlabsFor(current.billDate);
  const supplyType = taxCompliance
    ? determineSupplyType(
        current.supplierGstin,
        current.buyerGstin,
        options.homeStateCode,
        current.lineItems,
      )
    : 'none';

  let computedSubtotal = 0;
  let computedTax = 0;
  let linesTotal = 0;

  const updatedLines: ParsedLineItem[] = current.lineItems.map((line) => {
    const qty = Math.max(0, Number(line.quantity) || 0);
    const packMultiplier = Math.max(0.01, Number(line.packMultiplier) || 1);
    const rate = Math.max(0, Number(line.rate) || 0);
    const discount = Math.max(0, Number(line.discount) || 0);
    const discountType = line.discountType ?? 'amount';
    const taxMode = line.taxMode ?? 'exclusive';

    const gstPercent =
      line.gstPercent === null || line.gstPercent === undefined ? null : Number(line.gstPercent);

    let cgstPercent = line.cgstPercent ?? null;
    let sgstPercent = line.sgstPercent ?? null;
    let igstPercent = line.igstPercent ?? null;

    if (!taxCompliance || gstPercent === null) {
      cgstPercent = null;
      sgstPercent = null;
      igstPercent = null;
    } else if (supplyType === 'inter') {
      cgstPercent = null;
      sgstPercent = null;
      igstPercent = gstPercent;
    } else if (supplyType === 'intra' || (cgstPercent === null && sgstPercent === null && igstPercent === null)) {
      cgstPercent = Number((gstPercent / 2).toFixed(2));
      sgstPercent = Number((gstPercent / 2).toFixed(2));
      igstPercent = null;
    }

    const breakdown = computeLineBreakdown(qty, rate, discount, gstPercent, discountType, taxMode);
    computedSubtotal += breakdown.taxableValue;
    computedTax += breakdown.taxAmount;
    linesTotal += breakdown.lineTotal;

    const matchCandidates = findMasterMatches(line.itemName, masterItems);
    const guardrailFlag = evaluateLineGuardrail({
      mode,
      gstScheme,
      billType: current.billType,
      gstPercent,
      cgstPercent,
      sgstPercent,
      igstPercent,
      hsnCode: taxCompliance ? line.hsnCode : null,
      gstAppearsUnprinted: false,
      slabs,
      supplyType,
      matchCandidatesCount: matchCandidates.length,
    });

    const preservedMerge =
      line.mergeWithId && (matchCandidates.some((m) => m.id === line.mergeWithId) || line.learnedRuleApplied)
        ? line.mergeWithId
        : null;

    return {
      ...line,
      hsnCode: taxCompliance ? line.hsnCode : null,
      quantity: qty,
      packMultiplier,
      rate,
      discount,
      discountType,
      taxMode,
      gstPercent,
      cgstPercent,
      sgstPercent,
      igstPercent,
      lineTotal: breakdown.lineTotal,
      taxableValue: breakdown.taxableValue,
      taxAmount: breakdown.taxAmount,
      guardrailFlag,
      matchCandidates,
      mergeWithId: preservedMerge,
    };
  });

  const freightCharges = Math.max(0, Number(current.freightCharges) || 0);
  const additionalDiscount = Math.max(0, Number(current.additionalDiscount) || 0);
  const preRoundTotal = linesTotal + freightCharges - additionalDiscount;
  const roundOff = !regularGst
    ? 0
    : options.applySection170RoundOff
      ? suggestSection170RoundOff(preRoundTotal)
      : Number((Number(current.roundOff) || 0).toFixed(2));

  const roundedComputed = Number((preRoundTotal + roundOff).toFixed(2));
  const roundedSubtotal = Number(computedSubtotal.toFixed(2));
  const netSummary = regularGst
    ? computeNetPayableSummary({
        taxableSubtotal: roundedSubtotal,
        computedTotal: roundedComputed,
        tdsPercent: current.tdsPercent,
        tcsAmount: current.tcsAmount,
        advancePaid: current.advancePaid,
      })
    : {
        tdsPercent: 0,
        tdsAmount: 0,
        tcsAmount: 0,
        advancePaid: 0,
        netPayable: roundedComputed,
      };

  const effectiveGrandTotal = options.overrideGrandTotal ? roundedComputed : current.grandTotal;
  const mathMismatch = checkMathMismatch(roundedComputed, effectiveGrandTotal);
  const nextStatus: InvoiceStatus =
    current.status === 'Confirmed'
      ? 'Confirmed'
      : mathMismatch
        ? 'Blocked'
        : 'Pending Review';

  const supplierCheck =
    taxCompliance && current.supplierGstin ? validateGstin(current.supplierGstin) : null;
  const buyerCheck =
    taxCompliance && current.buyerGstin ? validateGstin(current.buyerGstin) : null;
  const effectiveValue = effectiveGrandTotal ?? roundedComputed;

  const updated: ExtractionResult = {
    ...current,
    workspaceMode: mode,
    freightCharges,
    additionalDiscount,
    roundOff,
    tdsPercent: netSummary.tdsPercent,
    tdsAmount: netSummary.tdsAmount,
    tcsAmount: netSummary.tcsAmount,
    advancePaid: netSummary.advancePaid,
    netPayable: netSummary.netPayable,
    grandTotal: effectiveGrandTotal,
    computedTotal: roundedComputed,
    computedSubtotal: roundedSubtotal,
    computedTax: Number(computedTax.toFixed(2)),
    taxSupplyType: supplyType,
    supplierGstinValid: supplierCheck ? supplierCheck.valid : null,
    buyerGstinValid: buyerCheck ? buyerCheck.valid : null,
    ewayBillRequired: taxCompliance ? effectiveValue > 50000 : false,
    vendorIsMsme: regularGst ? current.vendorIsMsme : false,
    reverseCharge: regularGst ? current.reverseCharge : false,
    mathMismatch,
    status: nextStatus,
    lineItems: updatedLines,
  };

  return {
    ...updated,
    fieldDiagnostics: buildFieldDiagnostics(updated, mode, gstScheme),
  };
}

export function findDuplicateInvoice(
  candidate: Pick<ExtractionResult, 'invoiceId' | 'vendorName' | 'supplierGstin' | 'billNumber' | 'billDate'>,
  existingInvoices: ExtractionResult[],
): ExtractionResult | null {
  const billNo = candidate.billNumber?.trim().toLowerCase();
  if (!billNo) return null;

  const candGstin = candidate.supplierGstin?.trim().toUpperCase();
  const candVendor = normalizeName(candidate.vendorName || '');

  return (
    existingInvoices.find((inv) => {
      if (inv.invoiceId === candidate.invoiceId) return false;
      if (inv.approvalStatus === 'Rejected') return false;
      const existingBillNo = inv.billNumber?.trim().toLowerCase();
      if (!existingBillNo || existingBillNo !== billNo) return false;

      if (candGstin && inv.supplierGstin) {
        return candGstin === inv.supplierGstin.trim().toUpperCase();
      }
      const existingVendor = normalizeName(inv.vendorName || '');
      if (candVendor && existingVendor && candVendor === existingVendor) {
        return !candidate.billDate || !inv.billDate || candidate.billDate === inv.billDate;
      }
      return false;
    }) ?? null
  );
}

export interface ComplianceDeadlineSummary {
  msmeDueDate: string | null;
  msmeDaysLeft: number | null;
  itcDueDate: string | null;
  itcDaysLeft: number | null;
  alertLevel: 'paid' | 'overdue' | 'due-soon' | 'ok' | 'unknown';
  label: string;
}

export function getComplianceDeadlines(
  billDate: string | null,
  vendorIsMsme: boolean,
  creditDays: number,
  paymentStatus: PaymentStatus,
  referenceNow = new Date(),
): ComplianceDeadlineSummary {
  if (paymentStatus === 'Paid') {
    return {
      msmeDueDate: null,
      msmeDaysLeft: null,
      itcDueDate: null,
      itcDaysLeft: null,
      alertLevel: 'paid',
      label: 'Settled · ITC & 43B(h) safe',
    };
  }
  if (!billDate) {
    return {
      msmeDueDate: null,
      msmeDaysLeft: null,
      itcDueDate: null,
      itcDaysLeft: null,
      alertLevel: 'unknown',
      label: 'Unpaid · Add bill date for statutory countdown',
    };
  }
  const base = new Date(`${billDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) {
    return {
      msmeDueDate: null,
      msmeDaysLeft: null,
      itcDueDate: null,
      itcDaysLeft: null,
      alertLevel: 'unknown',
      label: 'Unpaid · Invalid bill date',
    };
  }

  const msPerDay = 86_400_000;
  const effectiveMsmeDays = Math.min(45, Math.max(1, creditDays || 45));
  const msmeDateObj = new Date(base.getTime() + effectiveMsmeDays * msPerDay);
  const itcDateObj = new Date(base.getTime() + 180 * msPerDay);

  const todayMidnight = Date.UTC(
    referenceNow.getUTCFullYear(),
    referenceNow.getUTCMonth(),
    referenceNow.getUTCDate(),
  );
  const msmeDaysLeft = Math.ceil((msmeDateObj.getTime() - todayMidnight) / msPerDay);
  const itcDaysLeft = Math.ceil((itcDateObj.getTime() - todayMidnight) / msPerDay);

  const msmeDueDate = msmeDateObj.toISOString().slice(0, 10);
  const itcDueDate = itcDateObj.toISOString().slice(0, 10);

  if (vendorIsMsme) {
    if (msmeDaysLeft < 0) {
      return {
        msmeDueDate,
        msmeDaysLeft,
        itcDueDate,
        itcDaysLeft,
        alertLevel: 'overdue',
        label: `Sec 43B(h) MSME overdue by ${Math.abs(msmeDaysLeft)}d`,
      };
    }
    if (msmeDaysLeft <= 10) {
      return {
        msmeDueDate,
        msmeDaysLeft,
        itcDueDate,
        itcDaysLeft,
        alertLevel: 'due-soon',
        label: `MSME due in ${msmeDaysLeft}d (${msmeDueDate})`,
      };
    }
  }

  if (itcDaysLeft < 0) {
    return {
      msmeDueDate: vendorIsMsme ? msmeDueDate : null,
      msmeDaysLeft: vendorIsMsme ? msmeDaysLeft : null,
      itcDueDate,
      itcDaysLeft,
      alertLevel: 'overdue',
      label: `Sec 16(2) 180d ITC reversal overdue`,
    };
  }
  if (itcDaysLeft <= 20) {
    return {
      msmeDueDate: vendorIsMsme ? msmeDueDate : null,
      msmeDaysLeft: vendorIsMsme ? msmeDaysLeft : null,
      itcDueDate,
      itcDaysLeft,
      alertLevel: 'due-soon',
      label: `180d ITC window closes in ${itcDaysLeft}d`,
    };
  }

  return {
    msmeDueDate: vendorIsMsme ? msmeDueDate : null,
    msmeDaysLeft: vendorIsMsme ? msmeDaysLeft : null,
    itcDueDate,
    itcDaysLeft,
    alertLevel: 'ok',
    label: vendorIsMsme
      ? `MSME due ${msmeDueDate} (${msmeDaysLeft}d) · ITC ${itcDaysLeft}d`
      : `180d ITC limit ${itcDueDate} (${itcDaysLeft}d left)`,
  };
}

export function buildDigitalInvoiceContract(invoice: ExtractionResult) {
  const cgstTotal = Number(
    invoice.lineItems
      .reduce((sum, l) => {
        const tax = l.taxAmount ?? 0;
        if ((l.cgstPercent ?? 0) > 0 || (l.sgstPercent ?? 0) > 0) {
          return sum + tax / 2;
        }
        return sum;
      }, 0)
      .toFixed(2),
  );
  const sgstTotal = cgstTotal;
  const igstTotal = Number(
    invoice.lineItems
      .reduce((sum, l) => {
        const tax = l.taxAmount ?? 0;
        if ((l.igstPercent ?? 0) > 0) return sum + tax;
        return sum;
      }, 0)
      .toFixed(2),
  );

  return {
    schemaVersion: 'snap-to-stock/digital-invoice/v2.1',
    invoiceId: invoice.invoiceId,
    documentType: invoice.billType,
    expenseCategory: invoice.expenseCategory || 'General Stock',
    poNumber: invoice.poNumber || null,
    source: invoice.source,
    status: invoice.status,
    workflow: {
      approvalStatus: invoice.approvalStatus || 'Approved',
      submittedBy: invoice.submittedByName || null,
    },
    language: {
      detectedSourceLanguage: invoice.detectedLanguage || 'Unknown',
      translatedTargetLanguage: invoice.targetLanguage || 'English',
    },
    parties: {
      supplierName: invoice.vendorName,
      supplierGstin: invoice.supplierGstin,
      supplierGstinValid: invoice.supplierGstinValid ?? null,
      buyerGstin: invoice.buyerGstin,
      buyerGstinValid: invoice.buyerGstinValid ?? null,
      placeOfSupply: invoice.placeOfSupply,
      vendorIsMsme: invoice.vendorIsMsme,
    },
    metadata: {
      billNumber: invoice.billNumber,
      billDate: invoice.billDate,
      irn: invoice.irn,
      reverseCharge: invoice.reverseCharge,
      ewayBillRequired: invoice.ewayBillRequired,
      paymentStatus: invoice.paymentStatus,
      paidAmount: invoice.paidAmount ?? (invoice.paymentStatus === 'Paid' ? invoice.netPayable ?? invoice.computedTotal : 0),
      balanceDue:
        invoice.balanceDue ??
        (invoice.paymentStatus === 'Paid' ? 0 : invoice.netPayable ?? invoice.computedTotal),
      vendorUpiId: invoice.vendorUpiId ?? null,
      creditDays: invoice.creditDays,
    },
    financialSummary: {
      taxableSubtotal: invoice.computedSubtotal ?? invoice.subtotal ?? 0,
      cgstTotal,
      sgstTotal,
      igstTotal,
      totalGst: Number((cgstTotal + sgstTotal + igstTotal).toFixed(2)),
      freightCharges: invoice.freightCharges,
      additionalDiscount: invoice.additionalDiscount,
      roundOffSection170: invoice.roundOff,
      tdsPercent: invoice.tdsPercent ?? 0,
      tdsDeducted: invoice.tdsAmount ?? 0,
      tcsCollected: invoice.tcsAmount ?? 0,
      advancePaid: invoice.advancePaid ?? 0,
      printedGrandTotal: invoice.grandTotal,
      computedGrandTotal: invoice.computedTotal,
      netPayable: invoice.netPayable ?? invoice.computedTotal,
      mathReconciled: !invoice.mathMismatch,
    },
    ledgerLines: invoice.lineItems.map((line) => ({
      lineId: line.id,
      translatedItemName: line.itemName,
      originalItemName: line.originalItemName ?? line.itemName,
      hsnCode: line.hsnCode,
      billedQty: line.quantity,
      billedUnit: line.unit,
      packMultiplier: line.packMultiplier,
      stockUnitsAdded: Number((line.quantity * line.packMultiplier).toFixed(2)),
      unitRate: line.rate,
      discount: line.discount,
      discountType: line.discountType,
      taxMode: line.taxMode,
      taxableValue: line.taxableValue ?? 0,
      gstPercent: line.gstPercent,
      cgstPercent: line.cgstPercent,
      sgstPercent: line.sgstPercent,
      igstPercent: line.igstPercent,
      lineTotal: line.lineTotal,
      confidence: line.confidence,
      guardrailFlag: line.guardrailFlag,
      targetInventoryAction: line.mergeWithId ? 'MERGE_EXISTING_SKU' : 'CREATE_NEW_SKU',
      matchedInventoryId: line.mergeWithId ?? null,
    })),
    extractionNotes: invoice.extractionNotes,
  };
}

export function formatInr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function csvEscape(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  if (typeof val === 'string' && /^[\t\r ]*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function auditLogsToCsv(logs: AuditLogEntry[]): string {
  const header = ['Timestamp', 'Actor', 'Role', 'Action', 'Target ID', 'Summary'];
  const rows = logs.map((entry) =>
    [
      csvEscape(entry.createdAt),
      csvEscape(entry.actorName),
      csvEscape(entry.actorRole),
      csvEscape(getAuditActionLabel(entry.action)),
      csvEscape(entry.targetId ?? ''),
      csvEscape(entry.summary),
    ].join(','),
  );
  return [header.join(','), ...rows].join('\n');
}

export function inventoryToCsv(items: InventoryItem[]): string {
  const header = [
    'Item Name',
    'HSN Code',
    'Quantity',
    'Unit',
    'Weighted Avg Cost (INR)',
    'Last Rate (INR)',
    'Total Valuation (INR)',
    'GST %',
    'Low Stock Threshold',
  ];
  const rows = items.map((item) => {
    const avg = item.avgCost ?? item.lastRate;
    const totalVal = Number((item.currentQty * avg).toFixed(2));
    return [
      csvEscape(item.itemName),
      csvEscape(item.hsnCode),
      csvEscape(item.currentQty),
      csvEscape(item.unit || 'PCS'),
      csvEscape(avg),
      csvEscape(item.lastRate),
      csvEscape(totalVal),
      csvEscape(item.gstPercent),
      csvEscape(item.lowStockThreshold),
    ].join(',');
  });
  return [header.join(','), ...rows].join('\n');
}

export function purchaseRegisterToCsv(
  invoices: ExtractionResult[],
  linesByInvoiceId: Record<string, ParsedLineItem[]>,
): string {
  const header = [
    'Bill Date',
    'Bill Number',
    'Bill Type',
    'Ledger Category',
    'PO Number',
    'Approval Status',
    'Submitted By',
    'Vendor Name',
    'Supplier GSTIN',
    'Buyer GSTIN',
    'Place of Supply',
    'IRN',
    'Reverse Charge',
    'E-Way Bill Required',
    'Detected Language',
    'Target Language',
    'Item Name (Translated)',
    'Original Item Name',
    'HSN Code',
    'Billed Qty',
    'Unit',
    'Stock Added',
    'Taxable Value (INR)',
    'CGST %',
    'SGST %',
    'IGST %',
    'Line Total (INR)',
    'Bill Freight (INR)',
    'Bill Discount (INR)',
    'Round Off (INR)',
    'TDS Deducted (INR)',
    'TCS Collected (INR)',
    'Advance Paid (INR)',
    'Bill Grand Total (INR)',
    'Net Payable (INR)',
    'Payment Status',
    'Paid Amount (INR)',
    'Balance Due (INR)',
    'Payment Details',
    'MSME 43B(h)',
  ];

  const rows: string[] = [];
  for (const inv of invoices) {
    const lines = linesByInvoiceId[inv.invoiceId] ?? inv.lineItems ?? [];
    const paySummary = computePaymentSummary(
      getInvoicePayableTotal(inv),
      inv.paymentEntries,
      inv.paymentStatus,
      inv.paidAmount,
    );
    const payDetails = formatPaymentEntriesSummary(inv.paymentEntries);
    const baseCols = [
      csvEscape(inv.billDate),
      csvEscape(inv.billNumber),
      csvEscape(inv.billType),
      csvEscape(inv.expenseCategory || 'General Stock'),
      csvEscape(inv.poNumber),
      csvEscape(inv.approvalStatus || 'Approved'),
      csvEscape(inv.submittedByName),
      csvEscape(inv.vendorName),
      csvEscape(inv.supplierGstin),
      csvEscape(inv.buyerGstin),
      csvEscape(inv.placeOfSupply),
      csvEscape(inv.irn),
      csvEscape(inv.reverseCharge ? 'Yes' : 'No'),
      csvEscape(inv.ewayBillRequired ? 'Yes' : 'No'),
      csvEscape(inv.detectedLanguage),
      csvEscape(inv.targetLanguage),
    ];
    const tailCols = [
      csvEscape(inv.freightCharges),
      csvEscape(inv.additionalDiscount),
      csvEscape(inv.roundOff),
      csvEscape(inv.tdsAmount ?? 0),
      csvEscape(inv.tcsAmount ?? 0),
      csvEscape(inv.advancePaid ?? 0),
      csvEscape(inv.grandTotal ?? inv.computedTotal),
      csvEscape(inv.netPayable ?? inv.computedTotal),
      csvEscape(paySummary.paymentStatus),
      csvEscape(paySummary.paidAmount),
      csvEscape(paySummary.balanceDue),
      csvEscape(payDetails),
      csvEscape(inv.vendorIsMsme ? 'Yes' : 'No'),
    ];

    if (lines.length === 0) {
      rows.push(
        [
          ...baseCols,
          csvEscape(''),
          csvEscape(''),
          csvEscape(''),
          csvEscape(''),
          csvEscape(''),
          csvEscape(''),
          csvEscape(inv.computedSubtotal ?? inv.subtotal ?? 0),
          csvEscape(''),
          csvEscape(''),
          csvEscape(''),
          csvEscape(inv.computedTotal),
          ...tailCols,
        ].join(','),
      );
      continue;
    }

    for (const line of lines) {
      const breakdown = computeLineBreakdown(
        line.quantity,
        line.rate,
        line.discount,
        line.gstPercent,
        line.discountType ?? 'amount',
        line.taxMode ?? 'exclusive',
      );
      rows.push(
        [
          ...baseCols,
          csvEscape(line.itemName),
          csvEscape(line.originalItemName ?? line.itemName),
          csvEscape(line.hsnCode),
          csvEscape(line.quantity),
          csvEscape(line.unit || 'PCS'),
          csvEscape(Number((line.quantity * (line.packMultiplier || 1)).toFixed(2))),
          csvEscape(breakdown.taxableValue),
          csvEscape(line.cgstPercent ?? 0),
          csvEscape(line.sgstPercent ?? 0),
          csvEscape(line.igstPercent ?? 0),
          csvEscape(line.lineTotal),
          ...tailCols,
        ].join(','),
      );
    }
  }

  return [header.join(','), ...rows].join('\n');
}

/**
 * Simple Individual receipt/expense CSV export without B2B GSTIN/GSTR-2B/MSME/TDS columns.
 */
export function individualRegisterToCsv(
  invoices: ExtractionResult[],
  linesByInvoiceId: Record<string, ParsedLineItem[]>,
): string {
  const header = [
    'Date',
    'Bill / Receipt No',
    'Shop / Party Name',
    'Category',
    'Detected Language',
    'Translated Language',
    'Item Name',
    'Original Item Text',
    'Qty',
    'Unit',
    'Unit Rate (INR)',
    'Line Total (INR)',
    'Receipt Total (INR)',
    'Payment Status',
    'Paid Amount (INR)',
    'Balance Due (INR)',
    'Payment Details',
  ];

  const rows: string[] = [];
  for (const inv of invoices) {
    const lines = linesByInvoiceId[inv.invoiceId] ?? inv.lineItems ?? [];
    const paySummary = computePaymentSummary(
      getInvoicePayableTotal(inv),
      inv.paymentEntries,
      inv.paymentStatus,
      inv.paidAmount,
    );
    const payDetails = formatPaymentEntriesSummary(inv.paymentEntries);
    const base = [
      csvEscape(inv.billDate),
      csvEscape(inv.billNumber),
      csvEscape(inv.vendorName),
      csvEscape(inv.expenseCategory || 'General Stock'),
      csvEscape(inv.detectedLanguage),
      csvEscape(inv.targetLanguage),
    ];
    const tail = [
      csvEscape(inv.grandTotal ?? inv.computedTotal),
      csvEscape(paySummary.paymentStatus),
      csvEscape(paySummary.paidAmount),
      csvEscape(paySummary.balanceDue),
      csvEscape(payDetails),
    ];

    if (lines.length === 0) {
      rows.push(
        [
          ...base,
          csvEscape(''),
          csvEscape(''),
          csvEscape(''),
          csvEscape(''),
          csvEscape(''),
          csvEscape(inv.computedTotal),
          ...tail,
        ].join(','),
      );
      continue;
    }

    for (const line of lines) {
      rows.push(
        [
          ...base,
          csvEscape(line.itemName),
          csvEscape(line.originalItemName ?? line.itemName),
          csvEscape(line.quantity),
          csvEscape(line.unit || 'PCS'),
          csvEscape(line.rate),
          csvEscape(line.lineTotal),
          ...tail,
        ].join(','),
      );
    }
  }

  return [header.join(','), ...rows].join('\n');
}

/**
 * Vyapar-inspired Party Khata / Udhar Balance Summary grouped by supplier/shop name.
 */
export function computePartyKhataSummaries(invoices: ExtractionResult[]): PartyKhataEntry[] {
  const map = new Map<string, PartyKhataEntry>();

  for (const inv of invoices) {
    if (inv.approvalStatus === 'Rejected') continue;
    const vendorName = (inv.vendorName || 'Cash / Walk-in Shop').trim();
    const key = vendorName.toLowerCase();
    const payable = getInvoicePayableTotal(inv);
    const paySummary = computePaymentSummary(
      payable,
      inv.paymentEntries,
      inv.paymentStatus,
      inv.paidAmount,
    );

    const existing = map.get(key) ?? {
      vendorName,
      unpaidAmount: 0,
      paidAmount: 0,
      unpaidCount: 0,
      totalCount: 0,
      oldestUnpaidDate: null,
      latestBillNumber: null,
      vendorUpiId: null,
    };

    existing.totalCount += 1;
    if (!existing.latestBillNumber && inv.billNumber) {
      existing.latestBillNumber = inv.billNumber;
    }
    if (inv.vendorUpiId && !existing.vendorUpiId) {
      existing.vendorUpiId = inv.vendorUpiId;
    }

    existing.paidAmount = Number((existing.paidAmount + paySummary.paidAmount).toFixed(2));
    if (paySummary.balanceDue > 0) {
      existing.unpaidAmount = Number((existing.unpaidAmount + paySummary.balanceDue).toFixed(2));
      existing.unpaidCount += 1;
      if (inv.billDate && (!existing.oldestUnpaidDate || inv.billDate < existing.oldestUnpaidDate)) {
        existing.oldestUnpaidDate = inv.billDate;
      }
    }
    map.set(key, existing);
  }

  return Array.from(map.values()).sort(
    (a, b) => b.unpaidAmount - a.unpaidAmount || b.paidAmount - a.paidAmount,
  );
}

/**
 * Vyapar-inspired WhatsApp/SMS payment reminder & bill confirmation message generator.
 */
export function buildPaymentReminderText(entry: PartyKhataEntry, senderName: string): string {
  const billRef = entry.latestBillNumber ? ` (Ref #${entry.latestBillNumber})` : '';
  const dateRef = entry.oldestUnpaidDate ? ` from ${entry.oldestUnpaidDate}` : '';
  const upiSuffix = entry.vendorUpiId ? ` (UPI: ${entry.vendorUpiId})` : '';
  return `Hello ${entry.vendorName}, ledger update from ${senderName}: ${entry.unpaidCount} pending bill${entry.unpaidCount === 1 ? '' : 's'}${billRef}${dateRef} with balance due ${formatInr(entry.unpaidAmount)}${upiSuffix}. Please confirm settlement details.`;
}

/**
 * Generates a WhatsApp/SMS supplier restock list for items at or below their low-stock alert threshold.
 */
export function buildReorderMessage(items: InventoryItem[], businessName: string): string {
  const lowItems = items.filter((item) => item.currentQty <= item.lowStockThreshold);
  if (lowItems.length === 0) return '';
  const lines = lowItems.map((item, index) => {
    const suggestedOrder = Math.max(1, item.lowStockThreshold * 2 - item.currentQty);
    return `${index + 1}. ${item.itemName} — Order ${suggestedOrder} ${item.unit || 'PCS'} (in stock: ${item.currentQty})`;
  });
  return `Reorder request from ${businessName}:\n${lines.join('\n')}\nPlease share rate & delivery availability.`;
}


