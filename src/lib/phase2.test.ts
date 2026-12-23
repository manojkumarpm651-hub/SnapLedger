import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCreditNoteAdjustmentNote,
  buildSampleBankStatementCsv,
  computeCashflowAging,
  computeSpendInsights,
  matchBankTransactionsToBills,
  parseBankStatementCsv,
} from './phase2';
import { loadThemePreference, saveThemePreference, THEME_STORAGE_KEY } from './theme';
import type { ExtractionResult } from './types';

function makeInvoice(overrides: Partial<ExtractionResult> = {}): ExtractionResult {
  return {
    invoiceId: 'inv-1',
    source: 'ai_scan',
    vendorName: 'Mahavir Traders',
    supplierGstin: null,
    buyerGstin: null,
    placeOfSupply: null,
    billNumber: 'INV-401',
    billDate: '2026-04-01',
    billType: 'Tax Invoice',
    expenseCategory: 'Groceries & FMCG',
    irn: null,
    reverseCharge: false,
    ewayBillRequired: false,
    subtotal: 2000,
    totalGst: 100,
    freightCharges: 0,
    additionalDiscount: 0,
    roundOff: 0,
    tdsPercent: 0,
    tdsAmount: 0,
    tcsAmount: 0,
    advancePaid: 0,
    netPayable: 2100,
    grandTotal: 2100,
    computedTotal: 2100,
    computedSubtotal: 2000,
    computedTax: 100,
    taxSupplyType: 'intra',
    supplierGstinValid: null,
    buyerGstinValid: null,
    mathMismatch: false,
    status: 'Confirmed',
    detectedLanguage: 'English',
    targetLanguage: 'English',
    paymentStatus: 'Unpaid',
    creditDays: 30,
    vendorIsMsme: false,
    extractionNotes: '',
    lineItems: [],
    ...overrides,
  };
}

test('theme preference defaults to light and persists dark toggle cleanly', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.equal(loadThemePreference(mockStorage), 'light');
  saveThemePreference('dark', mockStorage);
  assert.equal(mem.get(THEME_STORAGE_KEY), 'dark');
  assert.equal(loadThemePreference(mockStorage), 'dark');
});

test('parseBankStatementCsv parses quoted narration, skips credits, and infers UPI vs Bank', () => {
  const csv = [
    'Date,Narration,UTR / Ref,Debit,Credit',
    '15/04/2026,"UPI/DR/4128990010/Mahavir Traders, INV-401",4128990010,"2,100.00",0.00',
    '16/04/2026,"IMPS SETTLEMENT RECEIVED",IMPS111,0.00,5000.00',
    '17/04/2026,"NEFT-OUT/HDFCN2608/Sri Sai Provisions",HDFCN2608,4250.50,0.00',
  ].join('\n');

  const txns = parseBankStatementCsv(csv);
  assert.equal(txns.length, 2);
  assert.equal(txns[0].date, '2026-04-15');
  assert.equal(txns[0].debitAmount, 2100);
  assert.equal(txns[0].modeHint, 'UPI');
  assert.equal(txns[1].modeHint, 'Bank');
  assert.equal(txns[1].debitAmount, 4250.5);
});

test('matchBankTransactionsToBills ranks exact UTR/vendor+amount and partial tranches deterministically', () => {
  const invoices: ExtractionResult[] = [
    makeInvoice({
      invoiceId: 'inv-1',
      vendorName: 'Mahavir Traders',
      billNumber: 'INV-401',
      netPayable: 2100,
      paymentStatus: 'Unpaid',
    }),
    makeInvoice({
      invoiceId: 'inv-2',
      vendorName: 'Sri Sai Provisions',
      billNumber: 'SSP-99',
      netPayable: 8000,
      paymentStatus: 'Unpaid',
    }),
  ];

  const txns = parseBankStatementCsv(
    [
      'Date,Narration,UTR / Ref,Debit,Credit',
      '2026-04-15,"UPI/DR/Mahavir INV-401",UTR101,2100,0',
      '2026-04-16,"NEFT/Sri Sai Provisions",UTR102,4000,0',
      '2026-04-17,"ATM SMS CHARGES",CHG01,118,0',
    ].join('\n'),
  );

  const matches = matchBankTransactionsToBills(txns, invoices);
  assert.equal(matches[0].matchedInvoiceId, 'inv-1');
  assert.equal(matches[0].confidence, 'Exact');
  assert.equal(matches[1].matchedInvoiceId, 'inv-2');
  assert.equal(matches[1].confidence, 'Suggested');
  assert.equal(matches[2].matchedInvoiceId, null);
  assert.equal(matches[2].confidence, 'Unmatched');
});

test('buildSampleBankStatementCsv produces parseable rows matching workspace unpaid bills', () => {
  const invoices = [
    makeInvoice({ invoiceId: 'inv-a', vendorName: 'Balaji Hardware', netPayable: 3500 }),
  ];
  const sampleCsv = buildSampleBankStatementCsv(invoices);
  const parsed = parseBankStatementCsv(sampleCsv);
  const matches = matchBankTransactionsToBills(parsed, invoices);
  assert.ok(matches.some((m) => m.matchedInvoiceId === 'inv-a'));
});

test('computeCashflowAging classifies overdue, due_soon, upcoming, and settled bills accurately', () => {
  const ref = '2026-05-05';
  const invoices: ExtractionResult[] = [
    makeInvoice({ invoiceId: 'overdue', billDate: '2026-03-15', creditDays: 30, netPayable: 1000 }), // due Apr 14
    makeInvoice({ invoiceId: 'due-soon', billDate: '2026-04-10', creditDays: 30, netPayable: 2000 }), // due May 10 (+5d)
    makeInvoice({ invoiceId: 'upcoming', billDate: '2026-05-01', creditDays: 30, netPayable: 3000 }), // due May 31 (+26d)
    makeInvoice({
      invoiceId: 'settled',
      billDate: '2026-04-01',
      netPayable: 1500,
      paymentStatus: 'Paid',
      paidAmount: 1500,
    }),
  ];

  const aging = computeCashflowAging(invoices, ref);
  assert.equal(aging.buckets.overdue.count, 1);
  assert.equal(aging.buckets.overdue.amount, 1000);
  assert.equal(aging.buckets.due_soon.count, 1);
  assert.equal(aging.buckets.due_soon.amount, 2000);
  assert.equal(aging.buckets.upcoming.count, 1);
  assert.equal(aging.buckets.upcoming.amount, 3000);
  assert.equal(aging.buckets.settled.count, 1);
  assert.equal(aging.buckets.settled.amount, 1500);
  assert.equal(aging.totalDue, 6000);
});

test('computeSpendInsights aggregates payment modes and top categories cleanly', () => {
  const invoices: ExtractionResult[] = [
    makeInvoice({
      invoiceId: '1',
      expenseCategory: 'Groceries & FMCG',
      netPayable: 2000,
      totalGst: 100,
      paymentStatus: 'Paid',
      paymentEntries: [{ id: 'p1', amount: 2000, date: '2026-04-02', mode: 'UPI' }],
    }),
    makeInvoice({
      invoiceId: '2',
      expenseCategory: 'Packaging & Utilities',
      netPayable: 1000,
      totalGst: 180,
      tdsAmount: 20,
      paymentStatus: 'Paid',
      lastPaymentMode: 'Bank',
    }),
  ];

  const insights = computeSpendInsights(invoices);
  assert.equal(insights.totalSpend, 3000);
  assert.equal(insights.totalGstPaid, 280);
  assert.equal(insights.totalTdsDeducted, 20);
  const upi = insights.modeTotals.find((m) => m.mode === 'UPI');
  const bank = insights.modeTotals.find((m) => m.mode === 'Bank');
  assert.equal(upi?.amount, 2000);
  assert.equal(upi?.sharePct, 67);
  assert.equal(bank?.amount, 1000);
  assert.equal(insights.topCategories[0].category, 'Groceries & FMCG');
  assert.equal(insights.topCategories[0].sharePct, 67);
});

test('buildCreditNoteAdjustmentNote clamps safely to 140 chars for storage rules', () => {
  const note = buildCreditNoteAdjustmentNote(
    'Damaged leak pack returned to driver',
    'Sunflower Oil 15L Tin',
    2,
  );
  assert.ok(note.includes('Credit Note / Return'));
  assert.ok(note.includes('2x Sunflower Oil 15L Tin'));
  assert.ok(note.length <= 140);
});
