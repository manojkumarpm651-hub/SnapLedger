# Product Manager Report — SnapLedger

**Product:** SnapLedger (Multilingual Purchase Bill Scanner, Tax Guardrail Engine & SMB Cashflow Ledger)  
**Target Market:** Indian Kirana Stores, Retailers, Pharmacies, Hardware Shops, and 2–25 Staff Distributors  
**Live Deployment:** [https://snapledger651-476616720929.asia-south1.run.app/](https://snapledger651-476616720929.asia-south1.run.app/)  
**Document Scope:** End-to-end Product Ownership Report covering the initial concept, user pain-point discovery, competitive triage, architectural & design evolution, guardrail/AI strategy, security posture, production Cloud Run deployment, and post-launch roadmap.

---

## 1. Executive Summary & Initial Product Vision

**SnapLedger** began with a focused, practical hypothesis:

> *Small Indian businesses already capture supplier bills on WhatsApp and phone cameras every day, yet translating handwritten/multilingual paper invoices into accurate stock counts, tax-compliant ledgers, and vendor payment balances still breaks down between paper receipts and heavy accounting ERPs.*

Rather than building another general ledger or accounting suite that requires a chartered accountant to operate, the initial v1 vision focused on one critical reliability problem: **converting raw, messy, multilingual vendor bill images into verified inventory and accounting records without allowing AI hallucinations to corrupt stock valuation or GST figures.**

Over successive iterations driven by real SMB shop workflows, competitive benchmarking, and operational security reviews, that extraction engine evolved into **SnapLedger**—a dual-mode (Individual Solo Shop + Small Company 2–25 Staff) mobile-first ledger platform combining multimodal AI OCR, deterministic Indian GST/arithmetic guardrails, tranche cashflow tracking, bank CSV reconciliation, grounded "Ask My Ledger" Q&A, and a 4-tier security model.

---

## 2. User Research: Personas & Core Pain Points Recognized

Through analysis of daily workflows in Indian retail counters, godowns, and wholesale distributorships, three distinct personas and eight recurring pain points shaped the product backlog:

### Target Personas

| Persona | Profile | Primary Environment | Core Goal |
| :--- | :--- | :--- | :--- |
| **Aarav (Solo Shopkeeper)** | Owns a neighborhood kirana or medical counter; handles buying, counter billing, and supplier payments alone | Personal Android phone, often dim evening lighting, intermittent 4G | Snap a bill in 10 seconds, check the math, update stock, and remember who still needs payment (*Udhar / Khata*) |
| **Rajesh (SMB Owner / Admin)** | Runs a 5–20 person hardware or wholesale business; files Regular GST returns and manages godown staff | Office laptop/desktop + shop counter tablet | Prevent employee stock/rate errors, enforce GST/TDS/MSME compliance, approve bills cleanly, and audit staff actions |
| **Priya (Store / Receiving Clerk)** | Checks incoming cartons at the counter or warehouse from regional distributors | Shared Android tablet or counter phone | Translate bills printed in Hindi/Tamil/Marathi/Gujarati, convert cartons/boxes into base units, and submit bills without breaking accounts |

### Pain Points Identified & Product Responses

1. **Multilingual Script Barrier**: Wholesale supplier bills arrive in regional scripts (Hindi, Tamil, Marathi, Gujarati, Telugu, Kannada, Bengali, Malayalam, Punjabi) even when the owner maintains inventory in English (or vice versa).
   - *Product Response*: Full 10-language UI + AI translation preserving printed `original_item_name` for auditability.
2. **Pack vs. Piece Stock Inflation**: A bill says `2 BOX @ ₹1,100` where each box holds `10 PCS`, causing staff to add `2` instead of `20` units—destroying Weighted Average Cost (WAC).
   - *Product Response*: Explicit `packMultiplier` (`Qty × Pack = Added Base Units`) paired with **Vendor Memory** so the system remembers carton sizes per supplier.
3. **LLM Tax Hallucination ("Ghost GST")**: Standard OCR/LLM tools frequently infer `18% GST` on non-GST cash memos or Composition bills, silently overstating Input Tax Credit (ITC) and payable balances.
   - *Product Response*: Strict prompt prohibition + deterministic `GST fabricated` guardrail that blocks confirmation whenever tax appears invented.
4. **Heavy B2B ERP Friction for Non-GST Shops**: Forcing solo shopkeepers or unregistered kiranas to fill GSTINs, HSNs, and TDS fields causes immediate abandonment.
   - *Product Response*: Complete **Dual-Mode Architecture**—**Individual / Solo Shop** removes GST/TDS/approval friction entirely, while **Small Company** adapts dynamically across **Unregistered**, **Composition (Sec 10)**, and **Regular GST**.
5. **Hidden Supplier Price Hikes**: Wholesalers quietly raise per-unit rates by 10–25% between deliveries without counter staff noticing.
   - *Product Response*: Automatic **Price Variance Alerts** (`>= +10%` hike warning, `<= -15%` drop info) surfaced inline during review.
6. **Split Supplier Payments & CSV Reconciliation Gap**: Shopkeepers pay bills in parts (e.g., ₹5,000 cash today + ₹7,450 UPI next week) and cross-check bank SMS/CSV exports manually.
   - *Product Response*: **Payment Tranches (`Paid` / `Partial` / `Unpaid`)**, one-tap **`upi://pay` Deep-Links**, **Credit Notes**, and zero-credential **Bank/UPI CSV Auto-Matching**.
7. **Compliance Blind Spots (GST 2.0, MSME 45-Day, 180-Day ITC)**: Small businesses miss Income Tax Section `43B(h)` disallowances on unpaid MSME bills or Sec `16(2)` 180-day ITC reversal deadlines.
   - *Product Response*: Contextual compliance flags in History + searchable **Help & Govt Rules** reference tab.
8. **Shared Counter Device Exposure**: Counter tablets are passed between clerks all day, creating risks of unauthorized deletions, staff joining without permission, or unrecorded changes.
   - *Product Response*: **Workspace PBKDF2 PIN Lock + Idle Auto-Lock**, **Strict Staff Code Join Lock**, founding-admin protection, and an **Append-Only Audit Trail**.

---

## 3. Competitive Landscape & PM Feature Triage

During Phase 1 and Phase 2 expansion, SnapLedger was benchmarked against popular Indian SMB tools (**Vyapar**, **Khatabook / OkCredit**, **Zoho Books / Tally**, and **Neobank / RazorpayX Vendor Payouts**).

### PM Prioritization Matrix (What We Built vs. What We Intentionally Excluded)

| Feature Area | Benchmark Observation | PM Decision | Rationale |
| :--- | :--- | :--- | :--- |
| **Part-Payments, Party Khata & WhatsApp Reminders** | Core reason shopkeepers use Khatabook/Vyapar daily | **Built (Phase 1)** | Zero onboarding friction; immediately replaces paper khata notebooks |
| **Rate Hike Alerts & 2x Restock WhatsApp List** | Missing in generic receipt scanners | **Built (Phase 1)** | Directly protects shop margins and cuts stockout ordering to one click |
| **UPI Deep-Link (`upi://pay`)** | Instant settlement via existing installed UPI apps | **Built (Phase 1)** | Avoids payment-gateway KYC/settlement delays while still logging UTRs |
| **Bank & UPI Statement CSV Recon** | Live Open-Banking/Account Aggregator APIs require bank credentials & heavy compliance | **Built via CSV Upload (Phase 2)** | Delivers 80% of automated reconciliation value with zero credential/API risk |
| **Credit Notes / Damaged Return Deductions** | Common wholesale adjustment after delivery | **Built (Phase 2)** | Prevents overstated payables and deducts returned units from WAC stock |
| **Full Double-Entry Accounting / Tax Filing Portal** | Covered deeply by Tally / Zoho Books | **Excluded (Out of Scope)** | Keeps SnapLedger focused on *capture -> verify -> stock -> settle*, exporting clean CSV/GSTR-2B/JSON data for accountants |
| **Unconstrained Open Chatbot** | High risk of hallucinated ledger numbers | **Replaced with Grounded RAG Q&A** | Only answers from pre-computed TypeScript summaries and top matched records (`store: false`) |

---

## 4. Application Flow & Architectural Evolution

The product progressed across seven deliberate stages, each validated against concrete acceptance criteria:

```text
[Stage 1: V1 Extraction Core]
  Photo/PDF -> Gemini OCR -> Deterministic Math/GST Guardrails -> Inventory WAC Commit

[Stage 2: Dual-Mode & GST Scaling]
  Portal Gate (Individual vs Small Company) + 3 GST Schemes + 5 Trade Presets + Employee Approval Queue

[Stage 3: Phase 1 & Phase 2 Cashflow Engine]
  Tranche Payments -> UPI Pay -> Price Variance -> Bank/UPI CSV Scoring -> Credit Notes -> Cashflow Aging

[Stage 4: Adaptive Device Shell & Night Mode]
  Auto Display Detection (Phone Bottom Bar / Tablet Rail / Desktop Top Bar) + Dark Godown Mode

[Stage 5: Client-Side RAG + Grounded Ask My Ledger + Help Center]
  Catalog/Vendor Memory Hints -> Bill Scan | Deterministic Retrieval -> Ask My Ledger | Searchable Rules Tab

[Stage 6: 4-Tier Security & Enterprise SMB Hardening]
  Signed /api/* Session Tokens + PBKDF2 Workspace PIN Lock + Strict Staff Code Join Lock + Append-Only Audit Trail

[Stage 7: Cloud Run Production Hardening & Live Launch]
  Node 22 Native ESM Fix + Lazy AI & Dev-Only Vite Imports + Vendor Chunking + API Key & Auth Domain Lockdown
```

### Core End-to-End User Flow
1. **Portal Entry (`AuthGateView`)**: User selects **Individual** or **Small Company** (Local Demo or Verified Google Cloud), choosing Trade Preset and GST scale.
2. **Capture (`CaptureView`)**: User snaps a bill or scans an e-Invoice QR. `rag.ts` retrieves matching SKUs and learned Vendor Rules locally and sends sanitized hints alongside the image to `/api/extract-bill`.
3. **Deterministic Review (`ReviewView`)**: TypeScript (`guardrails.ts`) immediately validates Mod-36 GSTINs, GST 2.0 date-aware slabs, CGST/SGST vs IGST splits, Rule 46 HSNs, Section 170 round-off, TDS/TCS, and line math (`<= ₹2.00` tolerance). `Blocked` bills cannot confirm until reconciled.
4. **Atomic Commit & Governance (`store.ts`)**:
   - *Admin / Individual*: Updates Invoice status (`Confirmed`), increments Inventory quantities & WAC, saves learned Vendor Rules, writes an `auditLogs` entry, and displays the **Digital Invoice** view (`ConfirmationView`).
   - *Employee (Approval On)*: Persists invoice as `Pending Approval` without touching live stock until an Admin approves in `TeamWorkflowView`.
5. **Reconcile & Query (`HistoryView` + `InventoryView`)**: Track aging, import Bank CSVs, process Credit Notes, trigger 2x reorder WhatsApp lists, export formula-escaped CSVs, or ask grounded financial questions via **Ask My Ledger**.

---

## 5. UX & Design Evolution

### Visual System ("Financial Clarity")
- **Color Roles with Domain Meaning**:
  - **Teal (`#0E7C7B`)**: Primary trusted action color for Individual / Verified Ledger workflows.
  - **Indigo**: Distinguishes Small Company B2B & Admin governance controls so users never confuse personal vs company mode.
  - **Semantic Guardrail Colors**: Emerald (verified/settled), Amber (price hike/low-stock/HSN warnings), Rose (math mismatch blocker/overdue/rejected).
- **Tabular Numerals (`tabular-nums`)**: Enforced across quantities, GST splits, INR totals, and aging tables so columns align vertically during rapid auditing.
- **Day & Night Mode**: Added a persistent high-contrast dark theme tuned specifically for dimly lit retail counters, godowns, and evening cash-register reconciliation.

### Adaptive Multi-Device Navigation (`displayMode.ts` & `navigation.ts`)
Early desktop-oriented multi-tab bars truncated or overflowed on 360px–430px smartphones. Rather than hiding features, SnapLedger evolved a **3-shell responsive architecture**:
1. **Phone (`<640px` or compact touch landscape `<520px` height)**: Thumb-reachable **5-slot Bottom Bar** (`Scan`, `Stock`, `Manual`, `Bills`, `More`) + slide-up `MobileMoreSheet` holding Company/Profile, Approvals badge, Help, Language, Layout switcher, PIN Lock, and Switch Workspace.
2. **Tablet (`640–1023px` or touch devices `<=1280px`)**: Compact **Vertical Touch Rail (`TabletNavRail`)** preserving screen width for side-by-side bill tables.
3. **Desktop (`>=1024px` pointer)**: Clean single-row top navigation (`TopBar`) with role badge, language selector, lock button, and workspace switcher.

---

## 6. AI vs. Deterministic Engineering Tradeoffs

A foundational PM principle in SnapLedger is **"AI reads messy pixels and writes clear summaries; TypeScript owns every rupee and rule."**

| Responsibility | Owner | Why This Split Matters |
| :--- | :--- | :--- |
| Multilingual OCR, layout parsing, script translation | **Gemini (`@google/genai`, `store: false`)** | Handles handwritten, skewed, mixed-language bills where brittle regex OCR fails |
| GST slab validation, Mod-36 GSTIN check, arithmetic totals, WAC costing | **TypeScript (`guardrails.ts`)** | 100% reproducible, unit-tested, zero hallucination risk |
| Vendor SKU normalization hints before OCR | **Client RAG (`rag.ts`)** | Sends up to 30 SKUs + 15 vendor rules with prompt rules forbidding hallucinated items/taxes |
| Bank CSV auto-matching | **Deterministic Scoring (`phase2.ts`)** | Weighted rule scoring (`45` exact ₹ + `45` bill # + `30–45` vendor/UPI handle) avoids opaque black-box payment matching |
| Natural-language ledger Q&A | **Deterministic Retrieval + Grounded LLM (`AskLedgerPanel`)** | Pre-calculates exact totals, aging, and matched lines in TypeScript before Gemini summarizes strictly from that JSON context |

---

## 7. Security Architecture & Threat Model

Because SnapLedger handles financial documents, staff permissions, and API keys, security was engineered as a **4-Tier Defense-in-Depth Model** (documented in detail in `security_spec.md` and the in-app Help tab):

1. **Tier 1 — Isolated Local Storage & Shared-Device PIN Lock**:
   - Individual (`snap_v2_indiv_*`) and Company Demo (`snap_v2_*`) storage keys are strictly separated.
   - Optional 4–8 digit Workspace PIN hashed with **60,000-iteration salted PBKDF2-SHA256**, supporting idle auto-lock (`5/15/30 min`) and a 30s lockout after 5 failed guesses (`securityLock.ts`).
2. **Tier 2 — Verified Personal Cloud**:
   - Google Sign-In with `email_verified == true`; Firestore rules enforce `request.auth.uid == userId` on all `/users/{uid}/...` documents.
3. **Tier 3 — Multi-Tenant B2B RBAC & Append-Only Audit Trail**:
   - Invite-code enumeration blocked (`list` denied on `/companies` and `/inviteCodes`); joining defaults strictly to `employee`.
   - **Strict Staff Code Join Lock** prevents unauthorized users with a leaked invite link from joining unless they claim an Admin-issued `staffRoster` slot atomically.
   - Founding Admins (`adminUid`) cannot be demoted, disabled, or removed; disabled staff lose Firestore access immediately and active sessions re-verify membership on reload.
   - `auditLogs` / `personalAuditLogs` allow `create` only (`update`/`delete` denied at the database rule layer).
4. **Tier 4 — Server-Side AI Proxy & Export Hygiene**:
   - `GEMINI_API_KEY` stays strictly in `server.ts`. Browser clients authenticate via short-lived in-memory HMAC-SHA256 Bearer tokens (`/api/session-token`), same-origin checks, Zod schemas, MIME allowlists, 12 MB payload limits, and per-IP/per-session rate limits.
   - All CSV exports neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`).

---

## 8. Engineering Quality, Recommended KPIs & Future Roadmap

### Quality Assurance & Production Verification Baseline
- **Automated Unit Verification**: **45/45 passing deterministic tests** (`src/lib/*.test.ts`) covering GST guardrails, phase 2 bank reconciliation/aging, RAG retrieval, PBKDF2 PIN locking, navigation stacks, and display breakpoint detection.
- **Security Rules Linting & Deployment**: Verified cleanly against `@firebase/eslint-plugin-security-rules`, with API restrictions (`25` Firebase/Auth/Firestore APIs, Gemini disabled) and Authorized Domains configured for `snapledger651-476616720929.asia-south1.run.app` and `snapledger651.ai.studio`.
- **Live Cloud Run & Browser E2E Verification**: Verified TypeScript (`tsc --noEmit`), Vite production build with vendor chunking (`dist/`), and live Cloud Run endpoints (`/api/health` returning `200`, `/api/session-token` returning `200`, Firestore connectivity `200`, and zero browser console errors in headless Chromium).

### Recommended Product KPIs (Post-Launch Tracking)
1. **Median Time-to-Confirmed-Bill**: Target `< 35 seconds` from photo upload to verified Digital Invoice commit.
2. **Guardrail Catch Rate**: % of uploaded bills where SnapLedger catches a math discrepancy, GSTIN error, price hike, or fabricated tax before posting.
3. **Pending-to-Approved Turnaround Time**: Median time for Company Admins to approve employee-submitted bills.
4. **Bank Recon Exact-Match Rate**: % of CSV bank/UPI debit lines matched automatically with `Exact` confidence.
5. **Audit & PIN Adoption**: % of multi-staff Company workspaces enabling Strict Staff Code Join Lock and Shared-Device PIN Lock.

### V3 Product Roadmap
1. **GSTR-2B JSON / Portal Reconciliation**: Match recorded vendor tax invoices directly against monthly GST portal 2B JSON downloads to highlight missing supplier filings before claiming ITC.
2. **Offline Background Sync Queue (IndexedDB)**: Allow field/godown staff in zero-signal basements to queue captured bill photos locally and auto-submit once connectivity returns.
3. **Signed Android APK / Play Store Release (TWA)**: Package the deployed HTTPS PWA via `PWABuilder` / `Bubblewrap` with Android intent-share support so users can tap *"Share to SnapLedger"* directly from WhatsApp bill images.
4. **Barcode / Thermal Printer Support**: Bluetooth thermal label/receipt printing and camera barcode lookup for rapid retail SKU check-in.
