import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AskLedgerRequestSchema,
  checkSlidingRateLimit,
  ExtractBillRequestSchema,
  getSafeUpstreamErrorMessage,
  getUpstreamErrorStatus,
  hashUserAgent,
  isSameOriginHeaders,
  issueSignedApiSessionToken,
  verifySignedApiSessionToken,
} from './apiSecurity.ts';
import { buildDigitalInvoiceContract, parseGstQrPayload } from './guardrails.ts';
import { loadThemePreference, saveThemePreference, THEME_STORAGE_KEY } from './theme.ts';
import type { ExtractionResult } from './types.ts';

test('ExtractBillRequestSchema enforces MIME allowlist, base64 size bounds, and language fallback', () => {
  const valid = ExtractBillRequestSchema.safeParse({
    imageBase64: 'A'.repeat(64),
    imageMime: 'application/pdf',
    targetLanguage: 'Tamil',
    ragHints: {
      inventoryHints: [{ itemName: 'Tata Salt 1kg', hsnCode: '2501', unit: 'PKT', gstPercent: 0 }],
      vendorRuleHints: [],
    },
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.targetLanguage, 'Tamil');
  }

  const normalizedLang = ExtractBillRequestSchema.safeParse({
    imageBase64: 'A'.repeat(64),
    imageMime: 'image/png',
    targetLanguage: 'Klingon',
  });
  assert.equal(normalizedLang.success, true);
  if (normalizedLang.success) {
    assert.equal(normalizedLang.data.targetLanguage, 'English');
  }

  const badMime = ExtractBillRequestSchema.safeParse({
    imageBase64: 'A'.repeat(64),
    imageMime: 'text/html',
  });
  assert.equal(badMime.success, false);

  const tooSmall = ExtractBillRequestSchema.safeParse({
    imageBase64: 'short',
    imageMime: 'image/jpeg',
  });
  assert.equal(tooSmall.success, false);
});

test('AskLedgerRequestSchema validates question bounds and summary contract', () => {
  const valid = AskLedgerRequestSchema.safeParse({
    question: 'Which MSME bills are overdue?',
    language: 'Hindi',
    summary: {
      accountType: 'company',
      gstScheme: 'regular',
      totalBills: 2,
      totalPayable: 12500,
      totalPaid: 2500,
      totalDue: 10000,
      overdueCount: 1,
      overdueAmount: 5000,
      dueSoonCount: 1,
      dueSoonAmount: 5000,
      totalGstPaid: 1800,
      totalTdsDeducted: 0,
      msmeUnpaidCount: 1,
      pendingApprovalCount: 0,
      totalSkus: 4,
      totalStockUnits: 40,
      totalWacValuation: 9500,
      lowStockCount: 1,
      lowStockNames: ['Cable Tie 100mm'],
      topVendorsDue: [{ vendorName: 'Bharat Traders', unpaidAmount: 10000, unpaidCount: 2 }],
      topCategories: [{ category: 'General Stock', amount: 12500, count: 2 }],
    },
    matchedBills: [],
    matchedInventory: [],
  });
  assert.equal(valid.success, true);

  const tooShort = AskLedgerRequestSchema.safeParse({
    question: '?',
    summary: {
      accountType: 'individual',
      totalBills: 0,
      totalPayable: 0,
      totalPaid: 0,
      totalDue: 0,
      overdueCount: 0,
      overdueAmount: 0,
      dueSoonCount: 0,
      dueSoonAmount: 0,
      totalGstPaid: 0,
      totalTdsDeducted: 0,
      msmeUnpaidCount: 0,
      pendingApprovalCount: 0,
      totalSkus: 0,
      totalStockUnits: 0,
      totalWacValuation: 0,
      lowStockCount: 0,
      lowStockNames: [],
      topVendorsDue: [],
      topCategories: [],
    },
    matchedBills: [],
    matchedInventory: [],
  });
  assert.equal(tooShort.success, false);
});

test('HMAC-SHA256 API session token verifies valid requests and rejects tampering, expiry, or UA mismatch', () => {
  const key = 'test-signing-key-32-bytes-minimum';
  const uaHash = hashUserAgent('Mozilla/5.0 SnapLedgerTest');
  const t0 = 1_700_000_000_000;

  const { token, expiresAt } = issueSignedApiSessionToken(uaHash, key, 60_000, t0);
  assert.equal(expiresAt, t0 + 60_000);

  const jti = verifySignedApiSessionToken(token, uaHash, key, t0 + 10_000);
  assert.ok(jti && jti.length > 10);

  // Tampered payload
  const [payloadPart, sigPart] = token.split('.');
  const forged = `${payloadPart}x.${sigPart}`;
  assert.equal(verifySignedApiSessionToken(forged, uaHash, key, t0 + 10_000), null);

  // Expired
  assert.equal(verifySignedApiSessionToken(token, uaHash, key, t0 + 60_001), null);

  // Different User-Agent hash
  const otherUa = hashUserAgent('curl/8.0');
  assert.equal(verifySignedApiSessionToken(token, otherUa, key, t0 + 10_000), null);
});

test('isSameOriginHeaders blocks cross-site Sec-Fetch-Site and mismatched Origin hosts', () => {
  const makeGetter = (map: Record<string, string | undefined>) => (name: string) => map[name.toLowerCase()];

  assert.equal(
    isSameOriginHeaders(
      makeGetter({
        'sec-fetch-site': 'same-origin',
        origin: 'https://snapledger651-476616720929.asia-south1.run.app',
        host: 'snapledger651-476616720929.asia-south1.run.app',
      }),
    ),
    true,
  );

  assert.equal(
    isSameOriginHeaders(
      makeGetter({
        'sec-fetch-site': 'cross-site',
        origin: 'https://evil.example',
        host: 'snapledger651-476616720929.asia-south1.run.app',
      }),
    ),
    false,
  );

  assert.equal(
    isSameOriginHeaders(
      makeGetter({
        'sec-fetch-site': 'same-origin',
        origin: 'https://spoofed.example',
        'x-forwarded-host': 'snapledger651-476616720929.asia-south1.run.app',
      }),
    ),
    false,
  );
});

test('checkSlidingRateLimit enforces window ceiling and resets after window expiry', () => {
  const buckets = new Map<string, number[]>();
  const t0 = 1_000_000;
  assert.equal(checkSlidingRateLimit(buckets, 'ip:1', 2, 10_000, t0), true);
  assert.equal(checkSlidingRateLimit(buckets, 'ip:1', 2, 10_000, t0 + 100), true);
  assert.equal(checkSlidingRateLimit(buckets, 'ip:1', 2, 10_000, t0 + 200), false);
  // After 10s window elapses
  assert.equal(checkSlidingRateLimit(buckets, 'ip:1', 2, 10_000, t0 + 10_500), true);
});

test('Upstream error mapper sanitizes 403/429/500 responses safely', () => {
  assert.equal(getUpstreamErrorStatus('403 PERMISSION_DENIED'), 403);
  assert.equal(getUpstreamErrorStatus('429 RESOURCE_EXHAUSTED'), 429);
  assert.equal(getUpstreamErrorStatus('unexpected socket hang up'), 500);
  assert.match(getSafeUpstreamErrorMessage(403, 'fallback'), /permission denied/i);
  assert.match(getSafeUpstreamErrorMessage(429, 'fallback'), /rate limit/i);
  assert.equal(getSafeUpstreamErrorMessage(500, 'Safe fallback'), 'Safe fallback');
});

test('parseGstQrPayload parses signed JWT and plain JSON e-Invoice QR strings cleanly', () => {
  const inner = JSON.stringify({
    SellerGstin: '27AAACB1234C1Z5',
    BuyerGstin: '27AABCS1429B1Z1',
    DocNo: 'INV-2026-091',
    DocDt: '22/09/2025',
    TotInvVal: 11800,
    Irn: 'a'.repeat(64),
    MainHsnCode: '8471',
    ItemCnt: 2,
  });
  const jwtPayload = Buffer.from(JSON.stringify({ data: inner })).toString('base64url');
  const jwtParsed = parseGstQrPayload(`header.${jwtPayload}.sig`);
  assert.ok(jwtParsed);
  assert.equal(jwtParsed.docNumber, 'INV-2026-091');
  assert.equal(jwtParsed.docDate, '2025-09-22');
  assert.equal(jwtParsed.totalValue, 11800);
  assert.equal(jwtParsed.mainHsnCode, '8471');

  const jsonParsed = parseGstQrPayload(inner);
  assert.ok(jsonParsed);
  assert.equal(jsonParsed.supplierGstin, '27AAACB1234C1Z5');
});

test('buildDigitalInvoiceContract conforms to snap-to-stock/digital-invoice/v2.1 schema', () => {
  const sampleInvoice: ExtractionResult = {
    invoiceId: 'inv_test_1',
    workspaceMode: 'company',
    approvalStatus: 'Approved',
    vendorName: 'Apex Distributors',
    supplierGstin: '27AAACB1234C1Z5',
    buyerGstin: '27AABCS1429B1Z1',
    placeOfSupply: 'Maharashtra (27)',
    billNumber: 'APX-101',
    billDate: '2026-01-15',
    billType: 'Tax Invoice',
    expenseCategory: 'General Stock',
    poNumber: 'PO-9',
    irn: null,
    reverseCharge: false,
    ewayBillRequired: false,
    subtotal: 1000,
    totalGst: 180,
    freightCharges: 0,
    additionalDiscount: 0,
    roundOff: 0,
    tdsPercent: 0,
    tdsAmount: 0,
    tcsAmount: 0,
    advancePaid: 0,
    netPayable: 1180,
    grandTotal: 1180,
    computedTotal: 1180,
    computedSubtotal: 1000,
    computedTax: 180,
    supplierGstinValid: true,
    buyerGstinValid: true,
    mathMismatch: false,
    status: 'Confirmed',
    source: 'ai_scan',
    detectedLanguage: 'Hindi',
    targetLanguage: 'English',
    paymentStatus: 'Unpaid',
    paidAmount: 0,
    balanceDue: 1180,
    vendorIsMsme: true,
    creditDays: 45,
    extractionNotes: 'Verified clean invoice',
    lineItems: [
      {
        id: 'li_1',
        itemName: 'LED Bulb 9W',
        originalItemName: 'एलईडी बल्ब 9W',
        hsnCode: '8539',
        quantity: 2,
        packMultiplier: 10,
        unit: 'BOX',
        rate: 500,
        discount: 0,
        discountType: 'amount',
        taxMode: 'exclusive',
        gstPercent: 18,
        cgstPercent: 9,
        sgstPercent: 9,
        igstPercent: null,
        lineTotal: 1180,
        taxableValue: 1000,
        taxAmount: 180,
        confidence: 0.96,
        guardrailFlag: 'None',
        mergeWithId: 'sku_led_9w',
      },
    ],
  };

  const payload = buildDigitalInvoiceContract(sampleInvoice);
  assert.equal(payload.schemaVersion, 'snap-to-stock/digital-invoice/v2.1');
  assert.equal(payload.financialSummary.cgstTotal, 90);
  assert.equal(payload.financialSummary.sgstTotal, 90);
  assert.equal(payload.financialSummary.igstTotal, 0);
  assert.equal(payload.ledgerLines[0]?.stockUnitsAdded, 20);
  assert.equal(payload.ledgerLines[0]?.targetInventoryAction, 'MERGE_EXISTING_SKU');
});

test('theme helpers load default light mode and persist dark preference safely', () => {
  const storeMap = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storeMap.set(k, v);
    },
  };
  assert.equal(loadThemePreference(mockStorage), 'light');
  saveThemePreference('dark', mockStorage);
  assert.equal(storeMap.get(THEME_STORAGE_KEY), 'dark');
  assert.equal(loadThemePreference(mockStorage), 'dark');
});
