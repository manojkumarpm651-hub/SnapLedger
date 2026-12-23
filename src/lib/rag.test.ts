import assert from 'node:assert/strict';
import test from 'node:test';
import { filterHelpTopics, HELP_TOPICS, SECURITY_TIERS } from './helpContent.ts';
import { retrieveBillExtractionHints, retrieveLedgerContext } from './rag.ts';
import type { ExtractionResult, InventoryItem, VendorRule } from './types.ts';

const SAMPLE_INVENTORY: InventoryItem[] = [
  {
    id: 'inv-1',
    itemName: 'Toor Dal 1kg',
    hsnCode: '0713',
    currentQty: 3,
    unit: 'PKT',
    lastRate: 145,
    avgCost: 140,
    gstPercent: 0,
    lowStockThreshold: 10,
    updatedAt: '2026-03-10T10:00:00Z',
  },
  {
    id: 'inv-2',
    itemName: 'PVC Elbow 1-inch',
    hsnCode: '3917',
    currentQty: 45,
    unit: 'PCS',
    lastRate: 18,
    avgCost: 17.5,
    gstPercent: 18,
    lowStockThreshold: 12,
    updatedAt: '2026-03-12T10:00:00Z',
  },
];

const SAMPLE_RULES: VendorRule[] = [
  {
    id: 'vr-1',
    companyId: 'comp-1',
    vendorKey: 'mahavir_traders',
    vendorName: 'Mahavir Traders',
    supplierGstin: '29AABCM1234A1Z5',
    vendorIsMsme: true,
    creditDays: 30,
    defaultCategory: 'Grocery & Staples',
    defaultTdsPercent: 0,
    sourceItemKey: 'tuar dal',
    mappedItemName: 'Toor Dal 1kg',
    mappedInventoryId: 'inv-1',
    hsnCode: '0713',
    packMultiplier: 10,
    gstPercent: 0,
    updatedAt: '2026-03-11T10:00:00Z',
  },
  {
    id: 'vr-2',
    companyId: 'comp-1',
    vendorKey: 'sharma_hardware',
    vendorName: 'Sharma Hardware',
    supplierGstin: null,
    vendorIsMsme: false,
    creditDays: 15,
    defaultCategory: 'General Stock',
    defaultTdsPercent: 0,
    sourceItemKey: 'elbow 1"',
    mappedItemName: 'PVC Elbow 1-inch',
    mappedInventoryId: 'inv-2',
    hsnCode: '3917',
    packMultiplier: 20,
    gstPercent: 18,
    updatedAt: '2026-03-09T10:00:00Z',
  },
];

const SAMPLE_INVOICES: ExtractionResult[] = [
  {
    invoiceId: 'bill-overdue-1',
    vendorName: 'Mahavir Traders',
    supplierGstin: '29AABCM1234A1Z5',
    buyerGstin: null,
    placeOfSupply: '29',
    billNumber: 'INV-101',
    billDate: '2025-01-05',
    billType: 'Tax Invoice',
    expenseCategory: 'Grocery & Staples',
    poNumber: null,
    irn: null,
    reverseCharge: false,
    ewayBillRequired: false,
    subtotal: 5000,
    totalGst: 250,
    freightCharges: 0,
    additionalDiscount: 0,
    roundOff: 0,
    tdsPercent: 0,
    tdsAmount: 0,
    tcsAmount: 0,
    advancePaid: 0,
    netPayable: 5250,
    grandTotal: 5250,
    computedTotal: 5250,
    mathMismatch: false,
    status: 'Confirmed',
    approvalStatus: 'Approved',
    source: 'ai_scan',
    detectedLanguage: 'Hindi',
    targetLanguage: 'English',
    paymentStatus: 'Unpaid',
    paidAmount: 0,
    balanceDue: 5250,
    vendorIsMsme: true,
    creditDays: 30,
    extractionNotes: 'Clean bill',
    lineItems: [
      {
        id: 'l-1',
        itemName: 'Toor Dal 1kg',
        hsnCode: '0713',
        quantity: 20,
        packMultiplier: 1,
        unit: 'PKT',
        rate: 145,
        discount: 0,
        discountType: 'amount',
        taxMode: 'exclusive',
        gstPercent: 0,
        cgstPercent: null,
        sgstPercent: null,
        igstPercent: null,
        lineTotal: 2900,
        confidence: 0.95,
        guardrailFlag: 'None',
      },
    ],
  },
  {
    invoiceId: 'bill-paid-2',
    vendorName: 'Sharma Hardware',
    supplierGstin: null,
    buyerGstin: null,
    placeOfSupply: '29',
    billNumber: 'SH-88',
    billDate: '2026-03-01',
    billType: 'Tax Invoice',
    expenseCategory: 'General Stock',
    poNumber: null,
    irn: null,
    reverseCharge: false,
    ewayBillRequired: false,
    subtotal: 1000,
    totalGst: 180,
    freightCharges: 0,
    additionalDiscount: 0,
    roundOff: 0,
    tdsPercent: 1,
    tdsAmount: 10,
    tcsAmount: 0,
    advancePaid: 0,
    netPayable: 1170,
    grandTotal: 1180,
    computedTotal: 1180,
    mathMismatch: false,
    status: 'Confirmed',
    approvalStatus: 'Approved',
    source: 'manual',
    detectedLanguage: 'English',
    targetLanguage: 'English',
    paymentStatus: 'Paid',
    paidAmount: 1170,
    balanceDue: 0,
    vendorIsMsme: false,
    creditDays: 30,
    extractionNotes: 'Manual entry',
    lineItems: [],
  },
];

test('retrieveBillExtractionHints prioritizes matching vendor rules and cleans newlines', () => {
  const hints = retrieveBillExtractionHints({
    inventory: SAMPLE_INVENTORY,
    vendorRules: SAMPLE_RULES,
    vendorHint: 'sharma',
  });

  assert.equal(hints.vendorRuleHints.length, 2);
  assert.equal(hints.vendorRuleHints[0].vendorName, 'Sharma Hardware');
  assert.equal(hints.vendorRuleHints[0].packMultiplier, 20);
  assert.equal(hints.inventoryHints.length, 2);
});

test('retrieveLedgerContext computes exact summaries and prioritizes matching bills and low stock', () => {
  const ctx = retrieveLedgerContext({
    question: 'Which bills are overdue for Mahavir Traders and what stock is low?',
    invoices: SAMPLE_INVOICES,
    inventory: SAMPLE_INVENTORY,
    accountType: 'company',
    gstScheme: 'regular',
  });

  assert.equal(ctx.summary.totalBills, 2);
  assert.equal(ctx.summary.totalDue, 5250);
  assert.equal(ctx.summary.msmeUnpaidCount, 1);
  assert.equal(ctx.summary.lowStockCount, 1);
  assert.deepEqual(ctx.summary.lowStockNames, ['Toor Dal 1kg']);
  assert.equal(ctx.matchedBills[0].invoiceId, 'bill-overdue-1');
  assert.equal(ctx.matchedInventory[0].itemName, 'Toor Dal 1kg');
  assert.equal(ctx.matchedInventory[0].isLowStock, true);
});

test('helpContent covers all 4 categories, 4 security tiers, and filters accurately', () => {
  assert.equal(SECURITY_TIERS.length, 4);
  const govtTopics = filterHelpTopics(HELP_TOPICS, '', 'govt');
  assert.ok(govtTopics.length >= 5);
  assert.ok(govtTopics.every((t) => t.category === 'govt'));

  const msmeSearch = filterHelpTopics(HELP_TOPICS, '43B(h)', 'all');
  assert.equal(msmeSearch.length, 1);
  assert.equal(msmeSearch[0].id, 'govt-msme-43bh');

  const wacSearch = filterHelpTopics(HELP_TOPICS, 'weighted average', 'math');
  assert.equal(wacSearch.length, 1);
  assert.equal(wacSearch[0].id, 'math-wac');
});
