# Test Plan & Verification Matrix — SnapLedger

## 1. Test Strategy Overview

SnapLedger validates correctness, security, and cross-device reliability across five complementary test layers:

| Layer | Runner / Tool | Scope | Execution Command |
| :--- | :--- | :--- | :--- |
| **L1: Deterministic Domain Unit Tests** | Node.js `node:test` via `tsx` | Math, GST 2.0, GSTIN Mod-36, WAC, CSV recon, RAG, PBKDF2 PIN, display/nav | `npm test` (`npx tsx --test src/lib/*.test.ts`) |
| **L2: API, Security & Schema Contract Tests** | Node.js `node:test` via `tsx` | Zod schemas, HMAC tokens, same-origin checks, rate limiter, QR/v2.1 export, live Express route guards | `npm test` (`src/lib/contracts.test.ts`) |
| **L3: TypeScript & Production Build Check** | TypeScript + Vite | Strict static type checking (`tsc --noEmit`) & chunked PWA bundle (`vite build`) | `npm run lint && npm run build` |
| **L4: Firestore Security Rules Audit** | ESLint Security Rules Plugin | Validates `firestore.rules` against Eight Pillars & RBAC checks | `npx eslint firestore.rules` |
| **L5: Browser & Live Cloud Run E2E** | Headless Chromium (`playwright-cli`) | Live URL render, console zero-error check, `/api/health`, `/api/session-token`, Desktop/Tablet/Phone layouts | Playwright CLI verification |

---

## 2. Requirements & Security Traceability Matrix

| Requirement / Invariant | Verified Behavior | Automated Test File / Check |
| :--- | :--- | :--- |
| `FR-01` Dual-Mode & GST Scales | Individual mode strips B2B GSTIN/TDS; Unregistered & Composition Sec 10 enforce respective rules | `src/lib/guardrails.test.ts` |
| `FR-02` e-Invoice QR & Client RAG | Parses plain JSON & JWT QR codes; prioritizes vendor rules (`<=15`) & strips control chars | `src/lib/contracts.test.ts`, `src/lib/rag.test.ts` |
| `FR-03` Math & GST 2.0 Guardrails | Blocks `> ₹2.00` mismatch; validates `2025-09-22` GST 2.0 slabs; flags `GST fabricated` & split mismatches | `src/lib/guardrails.test.ts` |
| `FR-04` Inventory WAC & Price Variance | Converts packs (`qty × packMultiplier`), updates WAC, flags `>= +10%` rate hikes | `src/lib/guardrails.test.ts` |
| `FR-05` Khata, Bank CSV & Aging | Parses quoted CSVs, ignores credits, scores debits (`Exact`/`Suggested`), computes `43B(h)` & `16(2)` aging | `src/lib/phase2.test.ts`, `src/lib/guardrails.test.ts` |
| `FR-06` Grounded Ask My Ledger | Summarizes exact KPIs & matches top bills/SKUs locally; validates `AskLedgerRequestSchema` bounds | `src/lib/rag.test.ts`, `src/lib/contracts.test.ts` |
| `FR-07` PIN Lock & Audit Trail | Salted PBKDF2 hash/verify, 30s lockout after 5 bad attempts, readable audit labels & formula-safe CSV | `src/lib/securityLock.test.ts`, `src/lib/guardrails.test.ts` |
| `FR-08` Adaptive UI, Theme & v2.1 JSON | Breakpoint & touch detection, navigation history stack, `snap_v2_theme`, Digital Invoice `v2.1` schema | `src/lib/displayMode.test.ts`, `src/lib/navigation.test.ts`, `src/lib/contracts.test.ts` |
| `SEC-01` Server Proxy & HMAC Tokens | Rejects missing/forged/expired/UA-mismatched Bearer tokens (`401`), cross-site requests (`403`), rate excess (`429`), unset API key (`503`) | `src/lib/contracts.test.ts` |
| `SEC-02` Firestore RBAC Rules | Denies unauthenticated access, employee approval self-escalation, invite listing, founder demotion, audit edits | `npx eslint firestore.rules` + `security_spec.md` checklist |
| `OPS-01` Production Server Boot | `NODE_ENV=production node server.ts` boots `< 1s` with zero stderr warnings and responds `200` on `/api/health` & `/` | Production boot smoke check & live Cloud Run Playwright check |

---

## 3. Running the Complete Verification Suite

```bash
# 1. Run all unit & contract/security tests
npm test

# 2. TypeScript type-check & production Vite/PWA build
npm run lint
npm run build

# 3. Validate Firestore RBAC security rules
npx eslint firestore.rules

# 4. Smoke-test production Node 22 server startup
NODE_ENV=production PORT=3099 GEMINI_API_KEY="" node server.ts
```

---

## 4. V3 Planned Test Specifications (For Upcoming Backlog Tasks)

| Upcoming Task | Planned Test Suite | Key Cases to Cover |
| :--- | :--- | :--- |
| `SL-501` / `SL-502` (GSTR-2B Recon) | `src/lib/gstr2b.test.ts` | Exact `(GSTIN, billNo)` match, `> ₹2` tax mismatch detection, supplier-missing-2B ITC warning |
| `SL-601` / `SL-602` (Offline Queue) | `src/lib/offlineQueue.test.ts` | Persist while offline, FIFO drain on `online` event, retry on `502`/`503`, delete on confirmation |
| `SL-801` (Thermal Print) | `src/lib/thermalPrint.test.ts` | `58mm` / `80mm` column wrapping, INR formatting without Unicode breakage, barcode payload checksum |
