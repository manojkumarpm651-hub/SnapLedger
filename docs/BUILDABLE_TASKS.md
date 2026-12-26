# Buildable Task List — SnapLedger

This backlog organizes **SnapLedger** into concrete, buildable engineering tasks across the verified production baseline (`V2.1`) and the ready-to-build `V3` roadmap, each with target modules, dependencies, acceptance criteria, and verification tests.

---

## Legend
- **`[DONE]`**: Built, integrated, and verified in the current repository.
- **`[READY]`**: Scoped, dependency-mapped V3 task ready for implementation.

---

## EPIC 1: Capture, Multilingual Extraction & e-Invoice QR (`V2.1 [DONE]`)
| Task ID | Task Title | Status | Target Files | Acceptance Criteria & Verification |
| :--- | :--- | :---: | :--- | :--- |
| `SL-101` | Server-side `/api/extract-bill` Gemini proxy (`store: false`, 10-language prompt) | `[DONE]` | `server.ts`, `src/lib/apiSecurity.ts` | Accepts `JPEG/PNG/WEBP/HEIC/PDF` <= 12 MB; preserves `original_item_name`; never infers GST. Tested in `contracts.test.ts`. |
| `SL-102` | Client e-Invoice QR scanner (`jsqr`) & JWT/JSON parser | `[DONE]` | `src/lib/qr-scanner.ts`, `src/lib/guardrails.ts` | Extracts `irn`, `supplierGstin`, `buyerGstin`, `docNumber`, `docDate`, `totalValue`, `mainHsnCode`. Tested in `contracts.test.ts` & `guardrails.test.ts`. |
| `SL-103` | Client-side Vendor Memory RAG (`<=30` SKUs, `<=15` vendor rules) | `[DONE]` | `src/lib/rag.ts`, `src/lib/rag.test.ts` | Prioritizes matching vendor rules and strips control/newline characters before upload. |

## EPIC 2: Deterministic Math, GST 2.0 & Inventory WAC (`V2.1 [DONE]`)
| Task ID | Task Title | Status | Target Files | Acceptance Criteria & Verification |
| :--- | :--- | :---: | :--- | :--- |
| `SL-201` | Line math (`Exclusive`/`Inclusive`, `%`/`₹` discount) & `> ₹2.00` blocker | `[DONE]` | `src/lib/guardrails.ts`, `src/lib/guardrails.test.ts` | Blocks confirmation whenever `|computedTotal - grandTotal| > 2.00`. |
| `SL-202` | Date-aware GST 2.0 slabs (`2025-09-22` cutoff) & Mod-36 GSTIN check | `[DONE]` | `src/lib/guardrails.ts`, `src/lib/guardrails.test.ts` | Validates `12%`/`28%` legacy vs `18%`/`40%` GST 2.0 and flags intra/inter-state split errors. |
| `SL-203` | Pack-to-base-unit conversion, WAC costing & Price Variance alerts (`+10%`/`-15%`) | `[DONE]` | `src/lib/guardrails.ts`, `src/lib/store.ts` | Updates SKU `avgCost` and flags rate hikes/drops inline during Review. |

## EPIC 3: Dual Workspaces, Cashflow, Bank CSV Recon & Ask My Ledger (`V2.1 [DONE]`)
| Task ID | Task Title | Status | Target Files | Acceptance Criteria & Verification |
| :--- | :--- | :---: | :--- | :--- |
| `SL-301` | Isolated Individual (`snap_v2_indiv_*`) vs Small Company (`snap_v2_*`) stores | `[DONE]` | `src/lib/store.ts`, `src/components/AuthGateView.tsx` | Zero data leakage between modes; 3 GST scales & 5 trade presets. |
| `SL-302` | Tranche payments, UPI deep-links, Party Khata & 2x WhatsApp reorder | `[DONE]` | `src/lib/guardrails.ts`, `src/components/HistoryView.tsx`, `src/components/InventoryView.tsx` | Tracks `Paid/Partial/Unpaid`, generates valid `upi://pay` URIs and reorder messages. |
| `SL-303` | Bank/UPI CSV parser, deterministic match scoring & aging (`43B(h)` / `16(2)`) | `[DONE]` | `src/lib/phase2.ts`, `src/lib/phase2.test.ts` | Scores debits (`Exact` / `Suggested` / `Unmatched`) and classifies overdue MSME & ITC risks. |
| `SL-304` | Grounded "Ask My Ledger" RAG retrieval + `/api/ask-ledger` endpoint | `[DONE]` | `src/lib/rag.ts`, `src/components/AskLedgerPanel.tsx`, `server.ts` | Summarizes strictly from computed KPIs and `<=15` bills / `<=25` SKUs with citations. |

## EPIC 4: 4-Tier Security, Adaptive UI & Cloud Run Launch (`V2.1 [DONE]`)
| Task ID | Task Title | Status | Target Files | Acceptance Criteria & Verification |
| :--- | :--- | :---: | :--- | :--- |
| `SL-401` | Ephemeral HMAC-SHA256 `/api/session-token` & rate-limited proxy | `[DONE]` | `server.ts`, `src/lib/apiSecurity.ts`, `src/lib/apiSession.ts` | Constant-time HMAC + UA binding + IP/session rate limits. Tested in `contracts.test.ts`. |
| `SL-402` | Salted PBKDF2-SHA256 (`60k`) Workspace PIN Lock & 30s lockout | `[DONE]` | `src/lib/securityLock.ts`, `src/lib/securityLock.test.ts`, `src/components/SecurityPinModal.tsx` | Never stores plaintext PIN; locks after idle timeout or 5 failed guesses. |
| `SL-403` | Hardened `firestore.rules` (RBAC, Strict Staff Code Join Lock, Append-Only Audit) | `[DONE]` | `firestore.rules`, `firebase-blueprint.json`, `security_spec.md` | Passes `npx eslint firestore.rules` with zero findings. |
| `SL-404` | Adaptive Phone/Tablet/Desktop navigation + Day/Night mode + Cloud Run boot | `[DONE]` | `src/lib/displayMode.ts`, `src/lib/navigation.ts`, `src/lib/theme.ts`, `vite.config.ts`, `server.ts` | Native Node 22 boot `< 1s`; vendor chunking; passes Playwright checks at `390px`/`768px`/`1440px`. |

---

## EPIC 5: V3 GSTR-2B JSON Portal Reconciliation (`[READY]`)
- **Dependencies**: `SL-202`, `SL-303`
- **Task `SL-501` — Build GSTR-2B JSON Parser & Normalization**:
  - *Target*: `src/lib/gstr2b.ts` (new), `src/lib/types.ts`
  - *Scope*: Parse official GST portal `GSTR-2B` JSON (`data.docdata.b2b[]` supplier GSTIN, `inum`, `dt`, `val`, `txval`, `igst`, `cgst`, `sgst`) into typed `Gstr2bRecord[]`.
  - *Acceptance Criteria*: Handles missing optional fields gracefully and rejects malformed JSON with user-friendly errors.
- **Task `SL-502` — Deterministic 2B-to-Ledger Matcher & ITC Mismatch View**:
  - *Target*: `src/lib/gstr2b.ts`, `src/components/HistoryView.tsx`
  - *Scope*: Match confirmed Regular-GST company bills against `Gstr2bRecord[]` by `(supplierGstin, billNumber)` and classify into `Matched`, `Value/Tax Mismatch`, `Missing in SnapLedger`, or `Missing in Supplier 2B (ITC at Risk)`.
  - *Tests*: `src/lib/gstr2b.test.ts` covering exact match, `> ₹2` tax delta flag, and missing supplier filing alert.

## EPIC 6: V3 Offline Capture Queue & Background Sync (`[READY]`)
- **Dependencies**: `SL-101`, `SL-404`
- **Task `SL-601` — IndexedDB Offline Bill Capture Store**:
  - *Target*: `src/lib/offlineQueue.ts` (new), `src/components/CaptureView.tsx`
  - *Scope*: When `navigator.onLine === false`, persist compressed bill blob/dataUrl, target language, and `qrHint` in IndexedDB with status `'queued'`.
  - *Acceptance Criteria*: Queued bills survive page reload and render a pending badge in `OfflineIndicator.tsx`.
- **Task `SL-602` — Auto-Flush Queue on Reconnect**:
  - *Target*: `src/App.tsx`, `src/lib/offlineQueue.ts`
  - *Scope*: Listen to `window.addEventListener('online')`, refresh `/api/session-token`, process queued captures sequentially through `/api/extract-bill`, and move completed items to `Review`.
  - *Tests*: Unit tests using an in-memory IndexedDB stub verifying FIFO ordering, retry-on-5xx backoff, and queue cleanup after confirmation.

## EPIC 7: V3 Android TWA APK & WhatsApp Share Target (`[READY]`)
- **Dependencies**: `SL-404`, Live HTTPS deployment
- **Task `SL-701` — Web Share Target Manifest & Handler**:
  - *Target*: `vite.config.ts`, `src/App.tsx`
  - *Scope*: Add `share_target` (`POST` multipart/form-data or GET/SW intercept) in PWA manifest and handle shared bill images directly into `CaptureView`.
  - *Acceptance Criteria*: Sharing an image from Android Gallery/WhatsApp opens SnapLedger pre-loaded with the bill image.
- **Task `SL-702` — Digital Asset Links & Bubblewrap TWA Packaging**:
  - *Target*: `public/.well-known/assetlinks.json` (new), `docs/USAGE_AND_REQUIREMENTS.md`
  - *Scope*: Configure Android SHA-256 signing fingerprint in `assetlinks.json` and build signed `.apk` / `.aab` via `@bubblewrap/cli` targeting `https://snapledger651-476616720929.asia-south1.run.app/`.
  - *Acceptance Criteria*: Installed TWA opens fullscreen without Chrome address bar and passes camera capture + Google Sign-In.

## EPIC 8: V3 Thermal Label Printing & Barcode Scan (`[READY]`)
- **Dependencies**: `SL-203`
- **Task `SL-801` — ESC/POS Thermal Receipt & SKU Label Formatter**:
  - *Target*: `src/lib/thermalPrint.ts` (new), `src/components/DigitalInvoicePanel.tsx`, `src/components/InventoryView.tsx`
  - *Scope*: Generate `58mm`/`80mm` printable receipt & shelf-tag layouts (and optional Web Bluetooth ESC/POS byte stream for compatible printers) with unit tests verifying line wrapping and currency alignment.
