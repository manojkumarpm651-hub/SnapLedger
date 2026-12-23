import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVendorRules,
  auditLogsToCsv,
  buildDigitalInvoiceContract,
  buildFieldDiagnostics,
  buildPaymentReminderText,
  buildReorderMessage,
  buildUpiPaymentUri,
  checkMathMismatch,
  computeGstinCheckDigit,
  computeLineBreakdown,
  computeNetPayableSummary,
  computePartyKhataSummaries,
  computePaymentSummary,
  computeWeightedAvgCost,
  detectPriceVariance,
  extractLearnedVendorRules,
  findDuplicateInvoice,
  getComplianceDeadlines,
  individualRegisterToCsv,
  inventoryToCsv,
  normalizeSourceItemKey,
  normalizeVendorKey,
  parseExtractionJsonText,
  parseGstQrPayload,
  purchaseRegisterToCsv,
  recalculateReviewState,
  SUPPORTED_TARGET_LANGUAGES,
  suggestSection170RoundOff,
  validateGstin,
  validSlabsFor,
  verifyAndNormalizeExtraction,
} from './guardrails';
import { getUiCopy } from './i18n';
import {
  HINDI_DISTRIBUTOR_SAMPLE,
  LOCAL_SHOP_SAMPLE,
  MARUTI_DERISK_PAYLOAD,
} from './sample-cases';

test('validateGstin verifies format, Indian state code, and Mod-36 checksum', () => {
  const validKa = `29AABCU9603R1Z${computeGstinCheckDigit('29AABCU9603R1Z')}`;
  const res = validateGstin(validKa);
  assert.equal(res.valid, true);
  assert.equal(res.stateCode, '29');
  assert.equal(res.stateName, 'Karnataka');

  const wrongCheck = validKa.slice(0, 14) + (validKa[14] === 'A' ? 'B' : 'A');
  assert.equal(validateGstin(wrongCheck).valid, false);
  assert.equal(validateGstin('98AABCU9603R1ZM').valid, false);
});

test('validSlabsFor applies legacy slabs before 2025-09-22 and GST 2.0 slabs on/after', () => {
  const legacy = validSlabsFor('2024-06-17');
  assert.equal(legacy.has(12), true);
  assert.equal(legacy.has(28), true);
  assert.equal(legacy.has(40), false);

  const modern = validSlabsFor('2025-09-22');
  assert.equal(modern.has(12), false);
  assert.equal(modern.has(28), false);
  assert.equal(modern.has(18), true);
  assert.equal(modern.has(40), true);
});

test('computeLineBreakdown handles % discounts and tax-inclusive vs exclusive pricing', () => {
  const excl = computeLineBreakdown(2, 1000, 10, 18, 'percent', 'exclusive');
  assert.equal(excl.discountAmount, 200);
  assert.equal(excl.taxableValue, 1800);
  assert.equal(excl.taxAmount, 324);
  assert.equal(excl.lineTotal, 2124);

  const incl = computeLineBreakdown(1, 1180, 0, 18, 'amount', 'inclusive');
  assert.equal(incl.taxableValue, 1000);
  assert.equal(incl.taxAmount, 180);
  assert.equal(incl.lineTotal, 1180);

  assert.equal(suggestSection170RoundOff(1240.62), 0.38);
  assert.equal(suggestSection170RoundOff(1240.42), -0.42);
});

test('parseGstQrPayload decodes IRP JWT e-Invoice QR tokens accurately', () => {
  const inner = JSON.stringify({
    SellerGstin: '29AABCM1234K1Z5',
    BuyerGstin: '29AABCB5678L1Z2',
    DocNo: 'INV-2026-089',
    DocDt: '14/10/2026',
    DocTyp: 'INV',
    TotInvVal: 64500,
    ItemCnt: 4,
    MainHsnCode: '84733010',
    Irn: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
  });
  const payload = Buffer.from(JSON.stringify({ data: inner })).toString('base64url');
  const jwt = `eyJhbGciOiJSUzI1NiJ9.${payload}.sig`;
  const parsed = parseGstQrPayload(jwt);
  assert.ok(parsed);
  assert.equal(parsed.docNumber, 'INV-2026-089');
  assert.equal(parsed.docDate, '2026-10-14');
  assert.equal(parsed.totalValue, 64500);
  assert.equal(parsed.mainHsnCode, '84733010');
});

test('parseExtractionJsonText strips markdown fences and extracts JSON object', () => {
  const raw = '```json\n{"vendor_name":"Shree Ganesh Computers","grand_total":77880,"line_items":[]}\n```';
  const parsed = parseExtractionJsonText(raw);
  assert.equal(parsed.vendor_name, 'Shree Ganesh Computers');
  assert.equal(parsed.grand_total, 77880);
});

test('verifyAndNormalizeExtraction catches Maruti Computech fabricated 18% GST and math mismatch', () => {
  const result = verifyAndNormalizeExtraction(MARUTI_DERISK_PAYLOAD, []);
  assert.equal(result.mathMismatch, true);
  assert.equal(result.status, 'Blocked');
  assert.equal(result.computedTotal, 208860);
  assert.equal(result.ewayBillRequired, true);
  assert.equal(result.lineItems[0].guardrailFlag, 'GST fabricated');
  assert.equal(result.lineItems.some((l) => l.confidence < 0.85), true);
});

test('verifyAndNormalizeExtraction preserves multilingual original text, validates Composition & Inter/Intra state splits', () => {
  const master = [
    { id: 'seed-i5-12400f', itemName: 'Intel Core i5-12400F Processor', currentQty: 4, unit: 'PCS' },
  ];
  const hindi = verifyAndNormalizeExtraction(HINDI_DISTRIBUTOR_SAMPLE, master, {
    targetLanguage: 'English',
  });
  assert.equal(hindi.mathMismatch, false);
  assert.equal(hindi.detectedLanguage, 'Hindi (Devanagari)');
  assert.equal(hindi.taxSupplyType, 'intra');
  assert.equal(hindi.lineItems[0].originalItemName, 'शुद्ध देसी घी टिन (15 किग्रा)');
  assert.equal(hindi.lineItems[1].guardrailFlag, 'Duplicate-SKU');
  assert.equal(hindi.lineItems[2].packMultiplier, 10);

  const compBill = verifyAndNormalizeExtraction(
    {
      vendor_name: 'Small Shop',
      bill_type: 'Bill of Supply',
      bill_date: '2026-03-01',
      total_gst: 180,
      grand_total: 1180,
      line_items: [{ item_name: 'Mouse', quantity: 1, rate: 1000, gst_percent: 18, confidence: 0.95 }],
    },
    [],
  );
  assert.equal(compBill.lineItems[0].guardrailFlag, 'Composition tax invalid');

  const kaGstin = `29AABCU9603R1Z${computeGstinCheckDigit('29AABCU9603R1Z')}`;
  const mhGstin = `27AABCM1234K1Z${computeGstinCheckDigit('27AABCM1234K1Z')}`;
  const interMismatch = verifyAndNormalizeExtraction(
    {
      vendor_name: 'Mumbai Supplier',
      supplier_gstin: mhGstin,
      buyer_gstin: kaGstin,
      bill_date: '2026-03-01',
      total_gst: 180,
      grand_total: 1180,
      line_items: [
        {
          item_name: 'Keyboard',
          hsn_code: '847160',
          quantity: 1,
          rate: 1000,
          gst_percent: 18,
          cgst_percent: 9,
          sgst_percent: 9,
          confidence: 0.95,
        },
      ],
    },
    [],
  );
  assert.equal(interMismatch.taxSupplyType, 'inter');
  assert.equal(interMismatch.lineItems[0].guardrailFlag, 'Tax split mismatch');
});

test('WAC costing, duplicate bill detection, MSME/ITC deadlines, and Digital Invoice / CSV export work cleanly', () => {
  const wac = computeWeightedAvgCost(4, 13200, 2, 24000);
  assert.equal(wac, 12800);

  const sample = verifyAndNormalizeExtraction(HINDI_DISTRIBUTOR_SAMPLE, []);
  const dup = findDuplicateInvoice(
    { ...sample, invoiceId: 'new-scan-999' },
    [sample],
  );
  assert.ok(dup);

  const contract = buildDigitalInvoiceContract(sample);
  assert.equal(contract.schemaVersion, 'snap-to-stock/digital-invoice/v2.1');
  assert.equal(contract.financialSummary.mathReconciled, true);

  const csv = purchaseRegisterToCsv([sample], { [sample.invoiceId]: sample.lineItems });
  assert.equal(csv.includes('शुद्ध देसी घी टिन (15 किग्रा)'), true);
  assert.equal(csv.includes('MWT/2026-27/0418'), true);

  const deadline = getComplianceDeadlines('2026-11-01', true, 45, 'Unpaid', new Date('2026-12-22T00:00:00Z'));
  assert.equal(deadline.alertLevel, 'overdue');
});

test('computeNetPayableSummary calculates TDS on taxable value minus advance and TCS cleanly', () => {
  const summary = computeNetPayableSummary({
    taxableSubtotal: 10000,
    computedTotal: 11800,
    tdsPercent: 2,
    tcsAmount: 50,
    advancePaid: 1000,
  });
  assert.equal(summary.tdsAmount, 200);
  assert.equal(summary.netPayable, 10650);
});

test('Vendor Memory extracts learned SKU/HSN/TDS rules and auto-applies on subsequent bills', () => {
  const master = [
    { id: 'sku-lan-cat6', itemName: 'Cat6 LAN Patch Cable 100m', currentQty: 20, unit: 'MTR' },
  ];
  const editedInvoice = verifyAndNormalizeExtraction(HINDI_DISTRIBUTOR_SAMPLE, master);
  editedInvoice.expenseCategory = 'IT Hardware';
  editedInvoice.tdsPercent = 1;
  editedInvoice.lineItems[2] = {
    ...editedInvoice.lineItems[2],
    mergeWithId: 'sku-lan-cat6',
    packMultiplier: 12,
    hsnCode: '85444999',
  };

  const learned = extractLearnedVendorRules(editedInvoice, 'comp_1', 'uid_1', master);
  assert.equal(learned.length, 3);
  const fullRules = learned.map((r, i) => ({ ...r, id: `rule-${i}` }));

  // Re-run extraction on a fresh bill from the same vendor
  const nextScan = verifyAndNormalizeExtraction(HINDI_DISTRIBUTOR_SAMPLE, master);
  const applied = applyVendorRules(nextScan, fullRules, master);
  assert.equal(applied.expenseCategory, 'IT Hardware');
  assert.equal(applied.tdsPercent, 1);
  assert.equal(applied.vendorRulesAppliedCount, 3);
  assert.equal(applied.lineItems[2].mergeWithId, 'sku-lan-cat6');
  assert.equal(applied.lineItems[2].packMultiplier, 12);
  assert.equal(applied.lineItems[2].learnedRuleApplied, true);
  assert.equal(
    normalizeVendorKey('Test', HINDI_DISTRIBUTOR_SAMPLE.supplier_gstin),
    `gstin:${HINDI_DISTRIBUTOR_SAMPLE.supplier_gstin}`,
  );
  assert.equal(normalizeSourceItemKey('  Box  Cat6 '), 'box cat6');
});

test('buildFieldDiagnostics emits exact inline math & GST 2.0 explanations', () => {
  const hindi = verifyAndNormalizeExtraction(HINDI_DISTRIBUTOR_SAMPLE, []);
  const diags = buildFieldDiagnostics(hindi);
  assert.equal(diags.some((d) => d.field === 'billDate' && d.message.includes('GST 2.0')), true);
  assert.equal(diags.some((d) => d.field === 'lineTax' && d.lineIndex === 0 && d.message.includes('CGST')), true);

  const maruti = verifyAndNormalizeExtraction(MARUTI_DERISK_PAYLOAD, []);
  const marutiDiags = buildFieldDiagnostics(maruti);
  assert.equal(marutiDiags.some((d) => d.field === 'grandTotal' && d.severity === 'error'), true);
});

test('recalculateReviewState unblocks math mismatch once lines are corrected', () => {
  const blocked = verifyAndNormalizeExtraction(
    {
      vendor_name: 'Shree Ganesh Computers',
      bill_date: '2023-10-15',
      total_gst: null,
      grand_total: 10000,
      line_items: [
        { item_name: 'SSD 1TB', quantity: 2, rate: 5000, gst_percent: 18, confidence: 0.9 },
      ],
    },
    [],
  );
  assert.equal(blocked.status, 'Blocked');
  assert.equal(checkMathMismatch(blocked.computedTotal, blocked.grandTotal), true);

  const edited = {
    ...blocked,
    lineItems: [{ ...blocked.lineItems[0], gstPercent: null }],
  };
  const resolved = recalculateReviewState(edited, []);
  assert.equal(resolved.mathMismatch, false);
  assert.equal(resolved.status, 'Pending Review');
  assert.equal(resolved.computedTotal, 10000);
});

test('getUiCopy provides complete UI translations for all supported target languages', () => {
  for (const lang of SUPPORTED_TARGET_LANGUAGES) {
    const copy = getUiCopy(lang);
    assert.ok(copy.navScan.length > 0);
    assert.ok(copy.heroTitle.length > 0);
    assert.ok(copy.commitBtn.length > 0);
  }
  assert.notEqual(getUiCopy('Hindi').navScan, getUiCopy('English').navScan);
});

test('Individual mode disables corporate GSTIN, HSN, e-Way, TDS, and GST slab rules while keeping math & duplicate guards', () => {
  const indivMaruti = verifyAndNormalizeExtraction(MARUTI_DERISK_PAYLOAD, [], {
    mode: 'individual',
  });
  assert.equal(indivMaruti.workspaceMode, 'individual');
  assert.equal(indivMaruti.supplierGstin, null);
  assert.equal(indivMaruti.ewayBillRequired, false);
  assert.equal(indivMaruti.tdsPercent, 0);
  assert.equal(indivMaruti.roundOff, 0);
  assert.equal(indivMaruti.mathMismatch, true);
  assert.equal(indivMaruti.status, 'Blocked');
  assert.equal(indivMaruti.lineItems[0].guardrailFlag, 'GST fabricated');
  assert.equal(indivMaruti.lineItems[0].hsnCode, null);

  // An out-of-slab rate (12% post GST 2.0) + missing HSN + tax split is allowed in Individual mode
  const indivReceipt = verifyAndNormalizeExtraction(
    {
      vendor_name: 'Corner Hardware',
      bill_date: '2026-03-01',
      supplier_gstin: '98INVALIDGSTIN9',
      total_gst: 120,
      tds_percent: 2,
      grand_total: 1120,
      line_items: [
        {
          item_name: 'Paint Bucket',
          hsn_code: '32',
          quantity: 1,
          rate: 1000,
          gst_percent: 12,
          cgst_percent: 6,
          sgst_percent: 6,
          confidence: 0.96,
        },
      ],
    },
    [{ id: 'sku-paint', itemName: 'Paint Bucket', currentQty: 2, unit: 'TIN' }],
    { mode: 'individual' },
  );
  assert.equal(indivReceipt.mathMismatch, false);
  assert.equal(indivReceipt.tdsAmount, 0);
  assert.equal(indivReceipt.taxSupplyType, 'none');
  assert.equal(indivReceipt.lineItems[0].cgstPercent, null);
  assert.equal(indivReceipt.lineItems[0].guardrailFlag, 'Duplicate-SKU');

  const indivDiags = buildFieldDiagnostics(indivReceipt, 'individual');
  assert.equal(indivDiags.some((d) => d.field === 'supplierGstin'), false);
  assert.equal(indivDiags.some((d) => d.field === 'billDate'), false);
  assert.equal(indivDiags.some((d) => d.field === 'tds'), false);

  const recalced = recalculateReviewState(indivReceipt, [], { mode: 'individual' });
  assert.equal(recalced.workspaceMode, 'individual');
  assert.equal(recalced.ewayBillRequired, false);
  assert.equal(recalced.lineItems[0].hsnCode, null);
});

test('Party Khata, WhatsApp reminder text, and simple Individual CSV export work cleanly', () => {
  const unpaidBill = verifyAndNormalizeExtraction(
    {
      vendor_name: 'Ramesh Kirana Store',
      bill_number: 'RK-101',
      bill_date: '2026-04-02',
      grand_total: 2500,
      line_items: [{ item_name: 'Basmati Rice', quantity: 25, rate: 100, confidence: 0.95 }],
    },
    [],
    { mode: 'individual', invoiceId: 'inv-khata-1' },
  );
  const paidBill = {
    ...verifyAndNormalizeExtraction(
      {
        vendor_name: 'Ramesh Kirana Store',
        bill_number: 'RK-099',
        bill_date: '2026-03-20',
        grand_total: 1200,
        line_items: [{ item_name: 'Sugar', quantity: 20, rate: 60, confidence: 0.95 }],
      },
      [],
      { mode: 'individual', invoiceId: 'inv-khata-2' },
    ),
    paymentStatus: 'Paid' as const,
  };

  const khata = computePartyKhataSummaries([unpaidBill, paidBill]);
  assert.equal(khata.length, 1);
  assert.equal(khata[0].vendorName, 'Ramesh Kirana Store');
  assert.equal(khata[0].unpaidAmount, 2500);
  assert.equal(khata[0].paidAmount, 1200);
  assert.equal(khata[0].unpaidCount, 1);
  assert.equal(khata[0].oldestUnpaidDate, '2026-04-02');

  const reminder = buildPaymentReminderText(khata[0], 'Aarav Patel');
  assert.equal(reminder.includes('Ramesh Kirana Store'), true);
  assert.equal(reminder.includes('Aarav Patel'), true);
  assert.equal(reminder.includes('RK-101'), true);

  const csv = individualRegisterToCsv([unpaidBill], { [unpaidBill.invoiceId]: unpaidBill.lineItems });
  assert.equal(csv.includes('Shop / Party Name'), true);
  assert.equal(csv.includes('Supplier GSTIN'), false);
  assert.equal(csv.includes('HSN Code'), false);
  assert.equal(csv.includes('Basmati Rice'), true);
});

test('Company unregistered scheme strips GSTIN/HSN/CGST/TDS/Sec170/e-Way while preserving math & Duplicate-SKU', () => {
  const res = verifyAndNormalizeExtraction(
    {
      vendor_name: 'Sri Ganesh Agro Agency',
      supplier_gstin: '29AABCM1234K1Z5',
      bill_number: 'SGA-402',
      bill_date: '2026-10-12',
      total_gst: 90,
      round_off: 0.4,
      tds_percent: 2,
      grand_total: 1090,
      line_items: [
        {
          item_name: 'Basmati Rice 25kg Bag',
          hsn_code: '10063020',
          quantity: 1,
          rate: 1000,
          gst_percent: 9,
          cgst_percent: 4.5,
          sgst_percent: 4.5,
          confidence: 0.96,
        },
      ],
    },
    [{ id: 'sku-rice', itemName: 'Basmati Rice 25kg Bag', currentQty: 3, unit: 'BAG' }],
    { mode: 'company', gstScheme: 'unregistered' },
  );

  assert.equal(res.workspaceMode, 'company');
  assert.equal(res.billType, 'Quotation / Cash Memo');
  assert.equal(res.supplierGstin, null);
  assert.equal(res.roundOff, 0);
  assert.equal(res.tdsPercent, 0);
  assert.equal(res.tdsAmount, 0);
  assert.equal(res.ewayBillRequired, false);
  assert.equal(res.taxSupplyType, 'none');
  assert.equal(res.lineItems[0].hsnCode, null);
  assert.equal(res.lineItems[0].cgstPercent, null);
  assert.equal(res.lineItems[0].sgstPercent, null);
  assert.equal(res.lineItems[0].igstPercent, null);
  assert.equal(res.lineItems[0].guardrailFlag, 'Duplicate-SKU');
  assert.equal(res.computedTotal, 1090);
  assert.equal(res.mathMismatch, false);

  const diags = buildFieldDiagnostics(res, 'company', 'unregistered');
  assert.equal(diags.some((d) => d.field === 'supplierGstin'), false);
  assert.equal(diags.some((d) => d.field === 'billDate'), false);
  assert.equal(diags.some((d) => d.field === 'tds'), false);
});

test('Company composition scheme flags tax on Bill of Supply, suppresses TDS, and checks e-Way threshold', () => {
  const res = verifyAndNormalizeExtraction(
    {
      vendor_name: 'Metro Cash Traders',
      supplier_gstin: `29AABCM1234K1Z${computeGstinCheckDigit('29AABCM1234K1Z')}`,
      bill_date: '2026-10-15',
      tds_percent: 2,
      total_gst: 180,
      grand_total: 60180,
      line_items: [
        { item_name: 'Bulk Hardware Kit', quantity: 60, rate: 1000, gst_percent: 0.3, confidence: 0.95 },
      ],
    },
    [],
    { mode: 'company', gstScheme: 'composition' },
  );

  assert.equal(res.billType, 'Bill of Supply');
  assert.equal(res.tdsAmount, 0);
  assert.equal(res.ewayBillRequired, true);
  assert.equal(res.lineItems[0].guardrailFlag, 'Composition tax invalid');

  const diags = buildFieldDiagnostics(res, 'company', 'composition');
  assert.equal(
    diags.some((d) => d.field === 'lineTax' && d.message.includes('Composition Dealer (Sec 10)')),
    true,
  );
});

test('buildReorderMessage filters low-stock items and computes 2x restock targets', () => {
  const msg = buildReorderMessage(
    [
      {
        id: '1',
        itemName: 'Assam Tea Pack (500g)',
        hsnCode: null,
        currentQty: 2,
        unit: 'PKT',
        lastRate: 220,
        avgCost: 220,
        gstPercent: 5,
        lowStockThreshold: 5,
        updatedAt: '2026-10-01',
      },
      {
        id: '2',
        itemName: 'Toor Dal Bag',
        hsnCode: null,
        currentQty: 10,
        unit: 'BAG',
        lastRate: 1400,
        avgCost: 1400,
        gstPercent: 5,
        lowStockThreshold: 4,
        updatedAt: '2026-10-01',
      },
    ],
    'Balaji Kirana',
  );
  assert.equal(msg.includes('Balaji Kirana'), true);
  assert.equal(msg.includes('Assam Tea Pack (500g) — Order 8 PKT (in stock: 2)'), true);
  assert.equal(msg.includes('Toor Dal Bag'), false);

  const emptyMsg = buildReorderMessage(
    [
      {
        id: '3',
        itemName: 'Sugar Sack',
        hsnCode: null,
        currentQty: 12,
        unit: 'BAG',
        lastRate: 1800,
        avgCost: 1800,
        gstPercent: 5,
        lowStockThreshold: 4,
        updatedAt: '2026-10-01',
      },
    ],
    'Balaji Kirana',
  );
  assert.equal(emptyMsg, '');
});

test('LOCAL_SHOP_SAMPLE passes Regular GST and Unregistered shop extraction accurately', () => {
  const reg = verifyAndNormalizeExtraction(LOCAL_SHOP_SAMPLE, [], {
    mode: 'company',
    gstScheme: 'regular',
  });
  assert.equal(reg.mathMismatch, false);
  assert.equal(reg.computedTotal, 17154);
  assert.equal(reg.detectedLanguage, 'Hindi (Devanagari)');
  assert.equal(reg.lineItems.length, 3);
  assert.equal(reg.lineItems[0].originalItemName, 'रिफाइंड सूरजमुखी तेल टिन (15 लीटर)');

  const unreg = verifyAndNormalizeExtraction(LOCAL_SHOP_SAMPLE, [], {
    mode: 'company',
    gstScheme: 'unregistered',
  });
  assert.equal(unreg.supplierGstin, null);
  assert.equal(unreg.roundOff, 0);
  assert.equal(unreg.computedTotal, 17153.88);
  assert.equal(unreg.mathMismatch, false);
  assert.equal(unreg.lineItems[2].hsnCode, null);
});

test('computePaymentSummary tracks Partial and Paid tranches accurately and Party Khata aggregates true balanceDue', () => {
  const step1 = computePaymentSummary(17154, [
    { id: 'p1', amount: 7154, date: '2026-12-20', mode: 'Cash' },
  ]);
  assert.equal(step1.paymentStatus, 'Partial');
  assert.equal(step1.paidAmount, 7154);
  assert.equal(step1.balanceDue, 10000);

  const step2 = computePaymentSummary(17154, [
    { id: 'p1', amount: 7154, date: '2026-12-20', mode: 'Cash' },
    { id: 'p2', amount: 10000, date: '2026-12-22', mode: 'UPI', utrRef: 'UPI442291' },
  ]);
  assert.equal(step2.paymentStatus, 'Paid');
  assert.equal(step2.paidAmount, 17154);
  assert.equal(step2.balanceDue, 0);

  const partialInv = {
    ...verifyAndNormalizeExtraction(LOCAL_SHOP_SAMPLE, [], { mode: 'individual', invoiceId: 'p-khata-1' }),
    paymentStatus: 'Partial' as const,
    paidAmount: 7153.88,
    balanceDue: 10000,
    vendorUpiId: 'mahavir@okicici',
    paymentEntries: [
      { id: 'p1', amount: 7153.88, date: '2026-12-20', mode: 'Cash' as const },
    ],
  };

  const khata = computePartyKhataSummaries([partialInv]);
  assert.equal(khata.length, 1);
  assert.equal(khata[0].paidAmount, 7153.88);
  assert.equal(khata[0].unpaidAmount, 10000);
  assert.equal(khata[0].vendorUpiId, 'mahavir@okicici');

  const csv = purchaseRegisterToCsv([partialInv], { [partialInv.invoiceId]: partialInv.lineItems });
  assert.equal(csv.includes('Paid Amount (INR)'), true);
  assert.equal(csv.includes('10000'), true);
});

test('detectPriceVariance & buildFieldDiagnostics flag >= 10% rate hikes and buildUpiPaymentUri encodes valid links', () => {
  const hike = detectPriceVariance(2520, { itemName: 'Refined Oil Tin', lastRate: 2250, avgCost: 2200 });
  assert.ok(hike);
  assert.equal(hike.direction, 'hike');
  assert.equal(hike.deltaPercent, 12);

  const drop = detectPriceVariance(1800, { itemName: 'Refined Oil Tin', lastRate: 2250 });
  assert.ok(drop);
  assert.equal(drop.direction, 'drop');
  assert.equal(drop.deltaPercent, -20);

  const stable = detectPriceVariance(2300, { itemName: 'Refined Oil Tin', lastRate: 2250 });
  assert.equal(stable, null);

  const withHike = verifyAndNormalizeExtraction(
    {
      vendor_name: 'Mahavir Wholesale',
      bill_date: '2026-12-22',
      grand_total: 2600,
      line_items: [{ item_name: 'Sunflower Oil Tin', quantity: 1, rate: 2600, confidence: 0.96 }],
    },
    [{ id: 'sku-oil', itemName: 'Sunflower Oil Tin', currentQty: 4, unit: 'TIN', lastRate: 2250, avgCost: 2250 }],
    { mode: 'individual' },
  );
  const diags = buildFieldDiagnostics(withHike, 'individual');
  assert.equal(diags.some((d) => d.field === 'priceVariance' && d.severity === 'warning'), true);

  const upi = buildUpiPaymentUri({
    vpa: 'vendor@okhdfcbank',
    payeeName: 'Mahavir Wholesale',
    amount: 10000,
    billNumber: 'INV-418',
  });
  assert.equal(upi.startsWith('upi://pay?'), true);
  assert.equal(upi.includes('pa=vendor%40okhdfcbank'), true);
  assert.equal(upi.includes('am=10000.00'), true);
  assert.equal(buildUpiPaymentUri({ vpa: 'not-a-vpa', payeeName: 'Test', amount: 500 }), '');
});

test('inventoryToCsv and purchaseRegisterToCsv neutralize spreadsheet formula injection strings', () => {
  const maliciousCsv = inventoryToCsv([
    {
      id: 'sku-sec-1',
      itemName: '=HYPERLINK("http://evil.example","Click")',
      hsnCode: '+cmd|/C calc!A0',
      currentQty: 5,
      unit: '@SUM(A1)',
      lastRate: 100,
      avgCost: 100,
      gstPercent: 18,
      lowStockThreshold: 2,
    },
  ]);
  assert.equal(maliciousCsv.includes('"\'=HYPERLINK('), true);
  assert.equal(maliciousCsv.includes('"\'+cmd|/C calc!A0"'), true);
  assert.equal(maliciousCsv.includes('"\'@SUM(A1)"'), true);
});

test('auditLogsToCsv exports readable action labels and neutralizes formula payloads', () => {
  const csv = auditLogsToCsv([
    {
      id: 'audit-1',
      workspaceId: 'comp-1',
      actorUid: 'u1',
      actorName: '=SUM(1,2)',
      actorRole: 'admin',
      action: 'policy_updated',
      targetId: 'comp-1',
      summary: '+CMD|calc!A0',
      createdAt: '2026-12-23T04:00:00.000Z',
    },
  ]);
  assert.equal(csv.includes('Company Policy Updated'), true);
  assert.equal(csv.includes('"\'=SUM(1,2)"'), true);
  assert.equal(csv.includes('"\'+CMD|calc!A0"'), true);
});


