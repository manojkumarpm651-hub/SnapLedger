# Product Requirements Document (PRD) — SnapLedger

| Field | Value |
| :--- | :--- |
| **Product Name** | SnapLedger — Multilingual Bill Scanner, Tax Guardrail Engine & SMB Ledger |
| **Document Owner** | Product Management |
| **Status** | Production Live (`V2.1`) · V3 Backlog Defined |
| **Live Production URL** | `https://snapledger651-476616720929.asia-south1.run.app/` |
| **Target Users** | Solo Indian Retailers (Kirana, Pharmacy, Hardware) & 2–25 Staff SMB Distributors |

---

## 1. Problem Statement & Opportunity

Indian neighborhood retailers and 2–25 staff distributors receive dozens of paper, handwritten, and regional-language supplier bills daily. Existing workflows fail at the handoff between physical receipts and accounting:
1. **Language & Format Fragmentation**: Bills arrive in 10+ regional scripts, handwritten notes, or thermal slips while inventory and GST ledgers are tracked in English or another local language.
2. **Stock & Costing Corruption**: Staff confuse carton quantities with base units (`2 BOX` vs `20 PCS`), distorting Weighted Average Cost (WAC) and triggering silent stockouts.
3. **LLM Tax Hallucination**: Generic AI OCR engines invent `18% GST` on non-GST cash memos or Composition bills, creating invalid Input Tax Credit (ITC) claims.
4. **Heavy B2B Software Rejection**: Traditional ERPs force solo or unregistered shopkeepers through corporate GSTIN/TDS screens, driving them back to paper *khata* notebooks.
5. **Cashflow & Shared-Device Risks**: Partial payments, supplier rate hikes, MSME 45-day (`Sec 43B(h)`) deadlines, and shared counter tablets create operational leakage.

**Product Thesis:** Pair multimodal LLM vision OCR (for messy pixels and translation) with a **100% deterministic TypeScript guardrail & accounting engine** (for every rupee, tax slab, WAC calculation, and RBAC boundary).

---

## 2. Target Personas & Jobs-to-be-Done (JTBD)

| Persona | Context | Primary Job-to-be-Done |
| :--- | :--- | :--- |
| **Aarav — Solo Shopkeeper** | 1-person kirana/retail counter, Android phone | *"When a regional delivery slip arrives, let me snap it in 10 seconds, verify the total, add stock, and track what I owe the supplier without GST/TDS clutter."* |
| **Rajesh — SMB Owner / Admin** | 2–25 staff distributor, laptop + counter tablet | *"Let my staff receive deliveries while blocking unverified stock edits, catching supplier price hikes and GST mistakes, and reconciling bank CSVs cleanly."* |
| **Priya — Receiving / Counter Clerk** | Warehouse/counter staff on a shared tablet | *"Help me translate bills I can't read, convert boxes into pieces accurately, and submit bills for approval without breaking company accounts."* |

---

## 3. Scope & Non-Goals

### In Scope (`V1`–`V2.1`)
- Dual-mode onboarding (**Individual / Solo Shop** vs **Small Company 2–25 Staff**).
- Multimodal bill capture (image/PDF upload, camera capture, e-Invoice QR decoding) across 10 Indian languages.
- Deterministic GST, GSTIN Mod-36, GST 2.0 date-aware slabs, TDS/TCS, Section 170 round-off, and arithmetic reconciliation guardrails.
- Pack-to-base-unit inventory updates with Weighted Average Cost (WAC) and learned Vendor Memory hints.
- Tranche payments, `upi://pay` deep-links, Party Khata, Credit Notes, Bank/UPI CSV auto-matching, and grounded **Ask My Ledger** Q&A.
- 4-tier security model (Workspace PBKDF2 PIN Lock, Verified Google Auth, B2B RBAC + Strict Staff Code Join Lock + Append-Only Audit Trail, Server `/api/*` Proxy).
- Adaptive Phone / Tablet / Desktop UI, Day / Night theme, and installable PWA.

### Out of Scope (Explicit Non-Goals)
- Direct GST Portal API filing (`GSTR-1` / `GSTR-3B` submission) or full double-entry general ledger journal balancing.
- Live Open-Banking / Account Aggregator credential scraping (replaced with zero-credential CSV statement upload).
- In-app payment gateway processing (replaced with `upi://pay` deep-links + manual/CSV UTR tracking).

---

## 4. Functional Requirements

### `FR-01`: Dual-Mode Workspaces & GST Scale Adaptation (`P0`)
- **FR-01.1**: Users shall choose between **Individual / Solo Shop** and **Small Company (2–25 Staff)** before entering the workspace.
- **FR-01.2**: Local Individual (`snap_v2_indiv_*`) and Local Company (`snap_v2_*`) data shall remain strictly isolated in `localStorage`.
- **FR-01.3**: Small Company workspaces shall support three GST scales (`unregistered`, `composition`, `regular`) and five trade presets (`kirana`, `hardware`, `pharmacy`, `retail`, `distributor`).
- **Acceptance Criteria**: Switching from Company Regular GST to Individual hides GSTIN, HSN, e-Way Bill, TDS, and approval queues while keeping line math, duplicate-bill detection, and Party Khata active.

### `FR-02`: Multilingual Bill Capture & e-Invoice QR Pre-Verification (`P0`)
- **FR-02.1**: System shall accept `JPEG`, `PNG`, `WEBP`, `HEIC/HEIF`, and `PDF` files up to `12 MB` (`16,000,000` base64 chars on `/api/extract-bill`).
- **FR-02.2**: System shall detect source script and translate vendor name, item names, units, and notes into any of **10 supported languages** while preserving `original_item_name`.
- **FR-02.3**: Client shall decode GST e-Invoice QR codes via camera (`jsqr`) or pasted JWT/JSON strings and pass verified QR metadata (`irn`, `supplierGstin`, `buyerGstin`, `docNumber`, `docDate`, `totalValue`, `mainHsnCode`) as extraction hints.
- **FR-02.4**: Client RAG (`rag.ts`) shall retrieve up to 30 inventory SKU hints and 15 learned vendor rules to aid SKU normalization without inventing unprinted items or taxes.
- **Acceptance Criteria**: Extracting an untaxed handwritten bill returns `gstPercent: null` across line items and preserves original non-target script wording.

### `FR-03`: Deterministic Arithmetic & Tax Guardrails (`P0`)
- **FR-03.1**: Line math shall support `Exclusive` and `Inclusive` tax modes and `Amount` (`₹`) or `Percent` (`%`) line discounts.
- **FR-03.2**: Any bill with `|computedTotal - grandTotal| > ₹2.00` shall transition to `Blocked` (`mathMismatch: true`) and prevent confirmation unless reconciled or explicitly overridden.
- **FR-03.3**: System shall enforce GST 2.0 date-aware slabs (`{0, 0.25, 3, 5, 18, 40}%` for `billDate >= 2025-09-22`; `{0, 0.25, 3, 5, 12, 18, 28}%` earlier).
- **FR-03.4**: Regular GST mode shall validate 15-char GSTIN Mod-36 checksums, intra (`CGST == SGST`) vs inter (`IGST`) state splits, Rule 46 4–8 digit HSN codes, `> ₹50,000` e-Way Bill alerts, Section 170 round-off, and TDS/TCS/Advance net payable math.
- **FR-03.5**: Composition mode (`Sec 10`) shall flag `Composition tax invalid` if any GST > 0 is present on a Bill of Supply and suppress TDS.
- **FR-03.6**: System shall detect duplicate supplier + bill-number entries and flag `GST fabricated` when pre-tax lines already sum to the printed grand total.
- **Acceptance Criteria**: 100% of deterministic guardrail behaviors pass automated unit verification (`guardrails.test.ts`).

### `FR-04`: Inventory & Weighted Average Cost (WAC) Engine (`P0`)
- **FR-04.1**: Confirming or approving a bill shall add `quantity × packMultiplier` base units to matched SKUs (or create new SKUs).
- **FR-04.2**: WAC shall recalculate deterministically using existing quantity, existing average cost, added taxable value, and added base units.
- **FR-04.3**: Review shall surface inline **Price Variance Alerts** when a unit rate increases by `>= +10%` (`hike`) or drops by `<= -15%` (`drop`).
- **FR-04.4**: Inventory shall generate one-tap `2x` threshold WhatsApp reorder lists for low-stock items (`currentQty <= lowStockThreshold`).

### `FR-05`: Payments, Party Khata, Credit Notes & Bank CSV Recon (`P1`)
- **FR-05.1**: Approved bills shall support `Paid`, `Partial`, and `Unpaid` tranche payment entries (`Cash`, `UPI`, `Bank`, `Cheque`) with UTR tracking and `upi://pay` deep-links.
- **FR-05.2**: Users shall record supplier Credit Notes / returns reducing `balanceDue` and optionally deducting Inventory stock.
- **FR-05.3**: Bank/UPI CSV parser (`phase2.ts`) shall ignore credit inflows, infer payment mode, and score debits against unpaid bills (`Exact` / `Suggested` / `Unmatched`) using balance (`<= ₹1`), bill number, vendor tokens, and UPI handle matching.
- **FR-05.4**: Cashflow aging shall classify payables into `Overdue`, `Due <= 7d`, `Upcoming`, and `Settled`, highlighting MSME 45-day (`Sec 43B(h)`) and 180-day ITC (`Sec 16(2)`) timelines.

### `FR-06`: Grounded "Ask My Ledger" Q&A (`P1`)
- **FR-06.1**: Client RAG (`retrieveLedgerContext`) shall pre-compute exact KPIs and select up to 15 matched bills and 25 matched inventory items locally.
- **FR-06.2**: `/api/ask-ledger` shall instruct Gemini (`store: false`) to answer strictly from that JSON context in the selected language and return `citedInvoices` and `citedItems`.

### `FR-07`: Multi-Role Governance, PIN Lock & Audit Trail (`P0`)
- **FR-07.1**: When `requireEmployeeApproval == true`, employees shall submit bills as `Pending Approval` without modifying inventory until a Company Admin approves.
- **FR-07.2**: When `requireStaffCodeToJoin == true`, joining a Cloud Company shall atomically claim an active, unclaimed Admin-created `staffRoster` slot.
- **FR-07.3**: Workspaces shall support an optional 4–8 digit PBKDF2-SHA256 (60,000 iterations) **Workspace PIN Lock** with configurable idle auto-lock (`5/15/30 min`) and 30s lockout after 5 failed attempts.
- **FR-07.4**: All critical mutations shall write append-only entries to `auditLogs` / `personalAuditLogs` exportable as formula-safe CSV.

### `FR-08`: Adaptive Multi-Device UI, Exports & PWA (`P1`)
- **FR-08.1**: UI shall automatically switch between `mobile-bottom`, `tablet-rail`, and `desktop-top` layouts with manual override and Day/Night theme persistence.
- **FR-08.2**: Exports shall include Digital Invoice JSON (`v2.1`), Purchase/Individual Register CSV, Inventory CSV, GSTR-2B CSV, and Audit CSV with spreadsheet formula-injection neutralization.
- **FR-08.3**: Application shall install as an offline-capable PWA excluding `/api/*` from navigation fallback caching.

---

## 5. Non-Functional Requirements

| ID | Category | Requirement | Target / Enforcement |
| :--- | :--- | :--- | :--- |
| **NFR-01** | **Secret & Key Isolation** | `GEMINI_API_KEY` must never enter client JS or Git commits; AI calls use `store: false`. | Enforced via `server.ts` proxy + `/api/session-token` HMAC Bearer auth |
| **NFR-02** | **Tenant & Role Isolation** | Zero cross-tenant reads; employees cannot self-escalate or approve own bills. | Enforced by `firestore.rules` + `@firebase/eslint-plugin-security-rules` |
| **NFR-03** | **Startup & Availability** | Production container must bind `0.0.0.0:$PORT` quickly and pass Cloud Run health checks. | Lazy AI init + dev-only dynamic Vite import (`< 1s` boot, `SIGTERM` handler) |
| **NFR-04** | **Deterministic Correctness** | Zero AI dependency for arithmetic, tax checks, WAC, aging, or CSV scoring. | Verified via TypeScript strict check + 45+ unit tests (`node:test`) |
| **NFR-05** | **Responsive & Low-Light Usability** | Touch targets `>= 44–48px` on mobile/tablet; high-contrast dark mode; `tabular-nums` alignment. | CSS tokens + Playwright viewport checks across 390px, 768px, 1440px |
| **NFR-06** | **Quota & Cost Control** | Prevent runaway API/Firestore billing. | Per-IP/session sliding rate limits; bounded Firestore listeners (`limit`) |

---

## 6. Release Milestones & Success Metrics

| Release | Scope | Status |
| :--- | :--- | :--- |
| **V1.0** | Multimodal OCR extraction, deterministic GST/math guardrails, Inventory WAC | Shipped |
| **V2.0** | Dual-mode portals, 3 GST scales, Party Khata, UPI Pay, Bank CSV Recon, Adaptive UI, RAG + Ask My Ledger | Shipped |
| **V2.1** | 4-Tier Security (HMAC `/api/*` tokens, PBKDF2 PIN Lock, Strict Staff Code Join Lock, Append-Only Audit), Cloud Run launch | **Live** |
| **V3.0** | GSTR-2B JSON reconciliation, IndexedDB offline upload queue, TWA Android APK + WhatsApp Share Target, Bluetooth thermal printing | Planned (see [Buildable Tasks](./BUILDABLE_TASKS.md)) |

### Primary Success KPIs
- **Time-to-Confirmed-Bill**: `< 35s` median from capture to stock commit.
- **Guardrail Catch Rate**: `%` of scans catching math mismatches, fabricated tax, GSTIN errors, or `>= 10%` supplier rate hikes before posting.
- **Bank Recon Exact-Match Rate**: `%` of CSV debits auto-matched at `Exact` confidence.
- **Zero Security Regressions**: `0` ESLint security-rule violations and `100%` pass rate on security & contract tests before every release.
