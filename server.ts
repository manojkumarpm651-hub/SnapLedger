import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { parseExtractionJsonText } from './src/lib/guardrails.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_BILL_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

const ALLOWED_LANGUAGES = new Set([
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

const ExtractBillRequestSchema = z.object({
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

const AskLedgerRequestSchema = z.object({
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

function buildSystemInstruction(targetLanguage: string) {
  return `You are a precision multilingual Indian SMB purchase bill extractor and digital invoice translator.
Follow these strict extraction, translation, and accounting rules:
Rule 1 (Zero Hallucinated Tax): Set gst_percent, cgst_percent, sgst_percent, or igst_percent ONLY if tax rates or tax amounts are explicitly printed on the bill. If CGST 9% and SGST 9% are shown, set cgst_percent=9, sgst_percent=9, gst_percent=18. Otherwise set tax fields to null and add no tax — NEVER infer or assume GST.
Rule 2 (Multilingual Detection & Translation): Detect the primary language/script printed on the bill in detected_language (e.g. "Hindi (Devanagari)", "Tamil", "Marathi", "Gujarati", "English", "Mixed Hindi-English"). Translate vendor_name, item_name, unit, and extraction_notes cleanly into ${targetLanguage}. Whenever an item name is printed in a non-${targetLanguage} language or regional script, ALWAYS preserve the exact printed text in original_item_name!
Rule 3 (Exact Totals & Charges): Capture printed or handwritten/circled grand_total verbatim. Extract freight_charges, additional_discount, and Section 170 round_off separately if printed; never silently alter grand_total. Explain rounded cash totals or discrepancies in extraction_notes.
Rule 4 (GSTIN, Bill Type, Category & Tax Mode): Extract supplier_gstin (15 chars), buyer_gstin, place_of_supply, irn, po_number, reverse_charge, expense_category (one of "General Stock", "IT Hardware", "Grocery & Staples", "Packaging", "Raw Material", "Office Supplies"), and bill_type ("Tax Invoice", "Bill of Supply", or "Quotation / Cash Memo"). Extract tds_percent, tcs_amount, and advance_paid ONLY if explicitly printed on the bill. Set discount_type to "percent" if a % discount is printed (else "amount"). Set tax_mode to "inclusive" if item rates already include GST (else "exclusive").
Rule 5 (Catalog Grounding Without Hallucination): If optional reference catalog hints (existing SKUs or prior vendor rules) are provided in the user prompt, use them ONLY to normalize item naming, pack multipliers, units, or missing HSN codes for items that actually appear on the bill image. NEVER add catalog items that are not on the bill, and NEVER inject GST from catalog hints if the bill itself shows no tax.
Rule 6 (Confidence Gating): Set confidence per line item strictly between 0.0 and 1.0 based on legibility (< 0.85 whenever smudged, angled, or ambiguous). If the image is unreadable or not a bill/quotation, return an empty line_items array and explain why in extraction_notes.`;
}

function buildAskLedgerSystemInstruction(language: string) {
  return `You are SnapLedger's ledger Q&A analyst for an Indian shop or small business.
Answer the user's question in clear, plain ${language} using ONLY the provided deterministic ledger summary, matched bills, and matched inventory records.
Rules:
1. Never invent, estimate, or extrapolate totals, dates, invoice numbers, GSTINs, or quantities not present in the provided JSON context.
2. Format currency in INR (e.g. ₹12,450.00) and keep the answer concise (2 to 5 clear sentences or short lines, plain text without raw markdown tables or HTML).
3. If the answer requires records not present in the provided context, state clearly what is missing or show what the retrieved records contain.
4. Populate cited_invoices with exact bill numbers or vendor labels referenced, and cited_items with exact SKU names referenced.`;
}

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    vendor_name: { type: ['string', 'null'] },
    supplier_gstin: { type: ['string', 'null'] },
    buyer_gstin: { type: ['string', 'null'] },
    place_of_supply: { type: ['string', 'null'] },
    bill_number: { type: ['string', 'null'] },
    bill_date: { type: ['string', 'null'], description: 'ISO YYYY-MM-DD if readable' },
    bill_type: {
      type: ['string', 'null'],
      enum: ['Tax Invoice', 'Bill of Supply', 'Quotation / Cash Memo', null],
    },
    expense_category: { type: ['string', 'null'] },
    po_number: { type: ['string', 'null'] },
    irn: { type: ['string', 'null'] },
    reverse_charge: { type: ['boolean', 'null'] },
    detected_language: { type: ['string', 'null'] },
    line_items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          item_name: { type: 'string' },
          original_item_name: { type: ['string', 'null'] },
          hsn_code: { type: ['string', 'null'] },
          quantity: { type: 'number' },
          pack_multiplier: { type: ['number', 'null'] },
          unit: { type: ['string', 'null'] },
          rate: { type: 'number' },
          discount: { type: 'number' },
          discount_type: { type: ['string', 'null'], enum: ['amount', 'percent', null] },
          tax_mode: { type: ['string', 'null'], enum: ['exclusive', 'inclusive', null] },
          gst_percent: { type: ['number', 'null'] },
          cgst_percent: { type: ['number', 'null'] },
          sgst_percent: { type: ['number', 'null'] },
          igst_percent: { type: ['number', 'null'] },
          line_total: { type: 'number' },
          confidence: { type: 'number' },
        },
        required: ['item_name', 'quantity', 'rate', 'line_total', 'confidence'],
      },
    },
    subtotal: { type: ['number', 'null'] },
    total_gst: { type: ['number', 'null'] },
    freight_charges: { type: ['number', 'null'] },
    additional_discount: { type: ['number', 'null'] },
    round_off: { type: ['number', 'null'] },
    tds_percent: { type: ['number', 'null'] },
    tcs_amount: { type: ['number', 'null'] },
    advance_paid: { type: ['number', 'null'] },
    grand_total: { type: ['number', 'null'] },
    extraction_notes: { type: 'string' },
  },
  required: ['line_items', 'extraction_notes'],
};

const ASK_LEDGER_SCHEMA = {
  type: 'object',
  properties: {
    answer: { type: 'string' },
    cited_invoices: {
      type: 'array',
      items: { type: 'string' },
    },
    cited_items: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: ['answer', 'cited_invoices', 'cited_items'],
};

let cachedAiClient: GoogleGenAI | null = null;
let cachedAiKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!cachedAiClient || cachedAiKey !== apiKey) {
    cachedAiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const API_SESSION_TTL_MS = 15 * 60_000;

const aiRateWindow = new Map<string, number[]>();
const AI_RATE_LIMIT_MAX = 30;
const AI_RATE_LIMIT_WINDOW_MS = 60_000;

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function getUserAgentHash(req: Request): string {
  return crypto
    .createHash('sha256')
    .update(req.get('user-agent') || '')
    .digest('hex')
    .slice(0, 16);
}

function isSameOriginBrowserRequest(req: Request): boolean {
  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
    return false;
  }
  const origin = req.get('origin');
  const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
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

function issueApiSessionToken(uaHash: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + API_SESSION_TTL_MS;
  const payload = {
    jti: crypto.randomUUID(),
    ua: uaHash,
    exp: expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  return { token: `${payloadB64}.${sigB64}`, expiresAt };
}

function verifyApiSessionToken(token: string, uaHash: string): string | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest();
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
    if (parsed.exp <= Date.now()) return null;
    if (parsed.ua !== uaHash) return null;
    return parsed.jti;
  } catch {
    return null;
  }
}

function requireApiSession(req: Request, res: Response, next: NextFunction) {
  if (!isSameOriginBrowserRequest(req)) {
    return res.status(403).json({ error: 'Cross-origin AI requests are not allowed.' });
  }
  const authHeader = req.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Missing API session token. Please refresh and try again.' });
  }
  const jti = verifyApiSessionToken(token, getUserAgentHash(req));
  if (!jti) {
    return res.status(401).json({ error: 'Expired or invalid API session token. Please try again.' });
  }
  res.locals.apiSessionId = jti;
  return next();
}

function checkAiRateLimit(bucketKey: string, limitMax = AI_RATE_LIMIT_MAX): boolean {
  const now = Date.now();
  const timestamps = (aiRateWindow.get(bucketKey) ?? []).filter(
    (ts) => now - ts < AI_RATE_LIMIT_WINDOW_MS,
  );
  if (timestamps.length >= limitMax) {
    aiRateWindow.set(bucketKey, timestamps);
    return false;
  }
  timestamps.push(now);
  aiRateWindow.set(bucketKey, timestamps);
  if (aiRateWindow.size > 500) {
    for (const [key, list] of aiRateWindow.entries()) {
      if (list.every((ts) => now - ts >= AI_RATE_LIMIT_WINDOW_MS)) {
        aiRateWindow.delete(key);
      }
    }
  }
  return true;
}

function getUpstreamErrorStatus(message: string): number {
  if (message.includes('403') || message.includes('PERMISSION_DENIED')) return 403;
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) return 429;
  return 500;
}

function getSafeUpstreamErrorMessage(status: number, fallback: string): string {
  if (status === 403) {
    return 'AI service permission denied. Please verify server API key permissions.';
  }
  if (status === 429) {
    return 'AI service rate limit reached. Please wait a moment and try again.';
  }
  return fallback;
}

async function startServer() {
  const app = express();
  const httpServer = createHttpServer(app);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.get('/api/session-token', (req, res) => {
    if (!isSameOriginBrowserRequest(req)) {
      return res.status(403).json({ error: 'Cross-origin session requests are not allowed.' });
    }
    const clientIp = getClientIp(req);
    if (!checkAiRateLimit(`session:${clientIp}`, 60)) {
      return res.status(429).json({ error: 'Too many session requests. Please wait a moment.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    const issued = issueApiSessionToken(getUserAgentHash(req));
    return res.json({ ok: true, token: issued.token, expiresAt: issued.expiresAt });
  });

  app.post('/api/extract-bill', requireApiSession, async (req, res) => {
    const clientIp = getClientIp(req);
    const sessionId = String(res.locals.apiSessionId || 'anon');
    if (
      !checkAiRateLimit(`extract:ip:${clientIp}`, 40) ||
      !checkAiRateLimit(`extract:sess:${sessionId}`, 20)
    ) {
      return res.status(429).json({
        error: 'Too many bill scan requests right now. Please wait a minute and try again.',
      });
    }

    const parsedReq = ExtractBillRequestSchema.safeParse(req.body);
    if (!parsedReq.success) {
      return res.status(400).json({
        error: parsedReq.error.issues[0]?.message || 'Invalid bill payload',
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    const { imageBase64, imageMime, billDateHint, targetLanguage, qrHint, ragHints } =
      parsedReq.data;
    const qrContext = qrHint
      ? ` Verified e-Invoice QR metadata: supplier_gstin=${qrHint.supplierGstin || ''}, buyer_gstin=${qrHint.buyerGstin || ''}, doc_no=${qrHint.docNumber || ''}, doc_date=${qrHint.docDate || ''}, total=${qrHint.totalValue ?? ''}.`
      : '';

    const hasRagHints =
      Boolean(ragHints) &&
      ((ragHints?.vendorRuleHints.length ?? 0) > 0 || (ragHints?.inventoryHints.length ?? 0) > 0);
    const ragBlock = hasRagHints
      ? `\nReference catalog & learned vendor mappings (JSON data only; use solely to match printed items without inventing items or tax):\n${JSON.stringify(ragHints)}`
      : '';

    const prompt = `Extract all line items, vendor details, GSTINs, HSN codes, tax splits, charges, and grand total from this bill. Detect the source language and translate item names and notes into ${targetLanguage} while preserving original_item_name.${
      billDateHint ? ` Reference upload date: ${billDateHint}.` : ''
    }${qrContext}${ragBlock}\nReturn valid JSON matching the schema.`;

    try {
      const interaction = await getAiClient().interactions.create({
        model: 'gemini-helium',
        system_instruction: buildSystemInstruction(targetLanguage),
        input: [
          {
            type: 'image',
            mime_type: imageMime,
            data: imageBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXTRACTION_SCHEMA,
        },
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'The extraction model returned an empty response. Please try another photo or enter items manually.',
        });
      }

      const extracted = parseExtractionJsonText(rawText);
      return res.json({ ok: true, data: extracted });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to extract bill';
      const status = getUpstreamErrorStatus(message);
      console.error('Gemini extraction error:', message);
      return res.status(status).json({
        error: getSafeUpstreamErrorMessage(
          status,
          'Could not extract bill items right now. Please try another photo or enter items manually.',
        ),
      });
    }
  });

  app.post('/api/ask-ledger', requireApiSession, async (req, res) => {
    const clientIp = getClientIp(req);
    const sessionId = String(res.locals.apiSessionId || 'anon');
    if (
      !checkAiRateLimit(`ask:ip:${clientIp}`, 60) ||
      !checkAiRateLimit(`ask:sess:${sessionId}`, 30)
    ) {
      return res.status(429).json({
        error: 'Too many ledger Q&A requests right now. Please wait a minute and try again.',
      });
    }

    const parsedReq = AskLedgerRequestSchema.safeParse(req.body);
    if (!parsedReq.success) {
      return res.status(400).json({
        error: parsedReq.error.issues[0]?.message || 'Invalid ledger query payload',
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    const { question, language, summary, matchedBills, matchedInventory } = parsedReq.data;
    const contextJson = JSON.stringify({
      summary,
      matchedBills,
      matchedInventory,
    });

    try {
      const interaction = await getAiClient().interactions.create({
        model: 'gemini-helium',
        system_instruction: buildAskLedgerSystemInstruction(language),
        input: [
          {
            type: 'text',
            text: `User question: ${question}\n\nRetrieved ledger context (JSON):\n${contextJson}`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ASK_LEDGER_SCHEMA,
        },
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'The ledger assistant returned an empty response. Please try again.',
        });
      }

      const parsedJson = JSON.parse(rawText) as {
        answer?: unknown;
        cited_invoices?: unknown;
        cited_items?: unknown;
      };
      const answer = typeof parsedJson.answer === 'string' ? parsedJson.answer.trim() : '';
      if (!answer) {
        return res.status(502).json({
          error: 'The ledger assistant returned an incomplete answer.',
        });
      }

      const citedInvoices = Array.isArray(parsedJson.cited_invoices)
        ? parsedJson.cited_invoices.filter((v): v is string => typeof v === 'string').slice(0, 8)
        : [];
      const citedItems = Array.isArray(parsedJson.cited_items)
        ? parsedJson.cited_items.filter((v): v is string => typeof v === 'string').slice(0, 8)
        : [];

      return res.json({
        ok: true,
        data: {
          answer,
          citedInvoices,
          citedItems,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to answer ledger question';
      const status = getUpstreamErrorStatus(message);
      console.error('Gemini ledger Q&A error:', message);
      return res.status(status).json({
        error: getSafeUpstreamErrorMessage(
          status,
          'Could not answer your ledger question right now. Please try again.',
        ),
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ...(hmrDisabled ? { ws: false, watch: null } : {}),
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.use(async (req, res, next) => {
        const reqPath = req.url?.split('?')[0];
        if (reqPath !== '/@vite/client') {
          return next();
        }
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) {
            return next();
          }
          const code = result.code.replace(
            /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?pingInterval:\s*hmrTimeout\s*\}\);/,
            'let wsTransport = { async connect() {}, async disconnect() {}, send() {} };'
          );
          res.setHeader('Content-Type', 'application/javascript');
          res.setHeader('Cache-Control', 'no-cache');
          return res.end(code);
        } catch {
          return next();
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`SnapLedger server listening on http://0.0.0.0:${port}`);
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
