import crypto from 'node:crypto';
import { z } from 'zod';

export const ALLOWED_BILL_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

export const ALLOWED_LANGUAGES = new Set([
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
]);

export const ExtractBillRequestSchema = z.object({
  imageBase64: z
    .string()
    .min(16, 'Bill image data is required')
    .max(16_000_000, 'Bill file exceeds 12MB size limit'),
  imageMime: z
    .string()
    .default('image/jpeg')
    .refine((m) => ALLOWED_BILL_MIMES.has(m.toLowerCase()), 'Unsupported bill file MIME type'),
  billDateHint: z.string().max(24).optional(),
  targetLanguage: z
    .string()
    .default('English')
    .transform((lang) => (ALLOWED_LANGUAGES.has(lang) ? lang : 'English')),
  qrHint: z
    .object({
      irn: z.string().max(120).nullable().optional(),
      supplierGstin: z.string().max(20).nullable().optional(),
      buyerGstin: z.string().max(20).nullable().optional(),
      docNumber: z.string().max(60).nullable().optional(),
      docDate: z.string().max(30).nullable().optional(),
      totalValue: z.number().nullable().optional(),
      mainHsnCode: z.string().max(16).nullable().optional(),
    })
    .nullable()
    .optional(),
  ragHints: z
    .object({
      inventoryHints: z
        .array(
          z.object({
            itemName: z.string().max(80),
            hsnCode: z.string().max(16).nullable().optional(),
            unit: z.string().max(20).nullable().optional(),
            gstPercent: z.number().nullable().optional(),
            lastRate: z.number().optional(),
          }),
        )
        .max(30)
        .default([]),
      vendorRuleHints: z
        .array(
          z.object({
            vendorName: z.string().max(70),
            sourceItemKey: z.string().max(70),
            mappedItemName: z.string().max(80),
            hsnCode: z.string().max(16).nullable().optional(),
            packMultiplier: z.number().positive().max(10000).optional(),
            gstPercent: z.number().nullable().optional(),
          }),
        )
        .max(15)
        .default([]),
    })
    .optional(),
});

export const AskLedgerRequestSchema = z.object({
  question: z.string().trim().min(2, 'Please enter a question').max(500, 'Question is too long'),
  language: z
    .string()
    .default('English')
    .transform((lang) => (ALLOWED_LANGUAGES.has(lang) ? lang : 'English')),
  summary: z.object({
    accountType: z.enum(['individual', 'company']),
    gstScheme: z.enum(['unregistered', 'composition', 'regular']).default('regular'),
    totalBills: z.number(),
    totalPayable: z.number(),
    totalPaid: z.number(),
    totalDue: z.number(),
    overdueCount: z.number(),
    overdueAmount: z.number(),
    dueSoonCount: z.number(),
    dueSoonAmount: z.number(),
    totalGstPaid: z.number(),
    totalTdsDeducted: z.number(),
    msmeUnpaidCount: z.number(),
    pendingApprovalCount: z.number(),
    totalSkus: z.number(),
    totalStockUnits: z.number(),
    totalWacValuation: z.number(),
    lowStockCount: z.number(),
    lowStockNames: z.array(z.string().max(60)).max(15),
    topVendorsDue: z
      .array(
        z.object({
          vendorName: z.string().max(60),
          unpaidAmount: z.number(),
          unpaidCount: z.number(),
        }),
      )
      .max(10),
    topCategories: z
      .array(
        z.object({
          category: z.string().max(50),
          amount: z.number(),
          count: z.number(),
        }),
      )
      .max(8),
  }),
  matchedBills: z
    .array(
      z.object({
        invoiceId: z.string().max(60),
        billNumber: z.string().max(40).nullable(),
        vendorName: z.string().max(70).nullable(),
        billDate: z.string().max(24).nullable(),
        billType: z.string().max(40),
        expenseCategory: z.string().max(45).nullable(),
        netPayable: z.number(),
        paidAmount: z.number(),
        balanceDue: z.number(),
        paymentStatus: z.string().max(20),
        approvalStatus: z.string().max(30),
        totalGst: z.number(),
        tdsAmount: z.number(),
        vendorIsMsme: z.boolean(),
        creditDays: z.number(),
        itemPreview: z.array(z.string().max(80)).max(6),
      }),
    )
    .max(15),
  matchedInventory: z
    .array(
      z.object({
        itemName: z.string().max(70),
        currentQty: z.number(),
        lowStockThreshold: z.number(),
        unit: z.string().max(20).nullable(),
        lastRate: z.number(),
        avgCost: z.number(),
        hsnCode: z.string().max(16).nullable(),
        gstPercent: z.number().nullable(),
        isLowStock: z.boolean(),
      }),
    )
    .max(25),
});

export function hashUserAgent(userAgent: string): string {
  return crypto.createHash('sha256').update(userAgent).digest('hex').slice(0, 16);
}

export function isSameOriginHeaders(getHeader: (name: string) => string | undefined): boolean {
  const fetchSite = getHeader('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
    return false;
  }
  const origin = getHeader('origin');
  const expectedHost = (getHeader('x-forwarded-host') || getHeader('host') || '')
    .split(',')[0]
    .trim();
  if (origin && expectedHost) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.host !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

export function issueSignedApiSessionToken(
  uaHash: string,
  signingKey: string,
  ttlMs = 15 * 60_000,
  nowMs = Date.now(),
): { token: string; expiresAt: number } {
  const expiresAt = nowMs + ttlMs;
  const payload = {
    jti: crypto.randomUUID(),
    ua: uaHash,
    exp: expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', signingKey)
    .update(payloadB64)
    .digest('base64url');
  return { token: `${payloadB64}.${sigB64}`, expiresAt };
}

export function verifySignedApiSessionToken(
  token: string,
  uaHash: string,
  signingKey: string,
  nowMs = Date.now(),
): string | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);

  const expectedSig = crypto.createHmac('sha256', signingKey).update(payloadB64).digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      jti?: unknown;
      ua?: unknown;
      exp?: unknown;
    };
    if (
      typeof parsed.jti !== 'string' ||
      typeof parsed.ua !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp <= nowMs) return null;
    if (parsed.ua !== uaHash) return null;
    return parsed.jti;
  } catch {
    return null;
  }
}

export function checkSlidingRateLimit(
  rateWindow: Map<string, number[]>,
  bucketKey: string,
  limitMax: number,
  windowMs = 60_000,
  nowMs = Date.now(),
): boolean {
  const timestamps = (rateWindow.get(bucketKey) ?? []).filter((ts) => nowMs - ts < windowMs);
  if (timestamps.length >= limitMax) {
    rateWindow.set(bucketKey, timestamps);
    return false;
  }
  timestamps.push(nowMs);
  rateWindow.set(bucketKey, timestamps);
  if (rateWindow.size > 500) {
    for (const [key, list] of rateWindow.entries()) {
      if (list.every((ts) => nowMs - ts >= windowMs)) {
        rateWindow.delete(key);
      }
    }
  }
  return true;
}

export function getUpstreamErrorStatus(message: string): number {
  if (message.includes('403') || message.includes('PERMISSION_DENIED')) return 403;
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) return 429;
  return 500;
}

export function getSafeUpstreamErrorMessage(status: number, fallback: string): string {
  if (status === 403) {
    return 'AI service permission denied. Please verify server API key permissions.';
  }
  if (status === 429) {
    return 'AI service rate limit reached. Please wait a moment and try again.';
  }
  return fallback;
}
