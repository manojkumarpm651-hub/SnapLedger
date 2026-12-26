# SnapLedger

**SnapLedger** is a multilingual purchase bill scanner, GST & arithmetic guardrail engine, inventory ledger, and supplier cashflow workspace built for Indian retail shops, kiranas, pharmacies, hardware stores, and 2–25 staff distributors.

- **Live Web App (Cloud Run)**: [https://snapledger651-476616720929.asia-south1.run.app/](https://snapledger651-476616720929.asia-south1.run.app/)

> **Documentation Suite**
> - **[User Guides (Role Playbooks)](./docs/USER_GUIDES.md)** — Step-by-step quickstart and daily workflows for Solo Shopkeepers, Company Admins, Counter Staff, and PWA installation.
> - **[Usage Guide & Minimum Requirements](./docs/USAGE_AND_REQUIREMENTS.md)** — Hardware/software/browser prerequisites, environment setup, Local vs Cloud deployment, and reference manual.
> - **[Product Requirements Document (PRD)](./docs/PRD.md)** — Formal PM requirements (`FR-01`–`FR-08`, `NFR-01`–`NFR-06`), personas, acceptance criteria, and release milestones.
> - **[Product Manager Report](./docs/PRODUCT_MANAGER_REPORT.md)** — Full product lifecycle report covering problem discovery, user pain points, competitive triage, design evolution, and roadmap.
> - **[Technical Architecture Outline](./docs/TECHNICAL_ARCHITECTURE.md)** — System topology, Express/Vite server lifecycle, React + deterministic `src/lib/` layers, and data flows.
> - **[Security & Access Plan](./docs/SECURITY_AND_ACCESS_PLAN.md)** — 4-tier defense-in-depth, RBAC access matrix, cryptographic controls, key hygiene, and incident response playbooks.
> - **[Interface Specification](./docs/INTERFACE_SPECIFICATION.md)** — HTTP REST APIs, UI view/breakpoint contracts, Firestore paths, `localStorage` namespaces, and export/URI formats.
> - **[Buildable Tasks](./docs/BUILDABLE_TASKS.md)** — Epics (`EPIC-1`–`EPIC-8`) covering verified core tasks and ready V3 engineering backlog tasks.
> - **[Test Plan & Traceability Matrix](./docs/TEST_PLAN.md)** — Coverage matrix and verification commands (`npm test`, ESLint rules check, Playwright E2E).
> - **[Security Specification](./security_spec.md)** — Firestore RBAC invariants and blocked adversarial payloads.

---

## Key Capabilities

### 1. Multilingual Bill Capture & e-Invoice QR Scanning
- Extracts vendor bills from **camera photos, gallery uploads, or PDFs** (`JPEG`, `PNG`, `WEBP`, `HEIC/HEIF`, `PDF` up to 12 MB) using Gemini multimodal structured extraction (`@google/genai`, `store: false`).
- Detects source scripts and translates item names and notes across **10 Indian languages**: English, Hindi (`हिन्दी`), Tamil (`தமிழ்`), Telugu (`తెలుగు`), Kannada (`ಕನ್ನಡ`), Marathi (`मराठी`), Gujarati (`ગુજરાતી`), Bengali (`বাংলা`), Malayalam (`മലയാളം`), and Punjabi (`ਪੰਜਾਬੀ`), while preserving `original_item_name`.
- Client-side **GST e-Invoice QR decoding** (`jsqr`) and pasted JWT/JSON QR parsing to verify IRN, supplier/buyer GSTINs, bill number, date, and grand total.
- **Vendor Memory (Client-Side RAG)**: Retrieves saved SKU catalog hints (up to 30 SKUs) and learned vendor rules (up to 15 per-vendor mappings, HSN codes, and pack multipliers) before extraction without hallucinating unprinted items or taxes.

### 2. Deterministic Math & GST Guardrails (`src/lib/guardrails.ts`)
- **Zero-Hallucination Tax Gate**: Blocks confirmation when tax appears invented on an untaxed bill or when computed line totals diverge from the printed grand total beyond `₹2.00`.
- **GST 2.0 Date-Aware Slabs**: Validates `{0, 0.25, 3, 5, 18, 40}%` on or after `2025-09-22` and legacy `{0, 0.25, 3, 5, 12, 18, 28}%` earlier.
- **Compliance & Arithmetic Checks**: Mod-36 15-character GSTIN checksum & state mapping, Intra-state (equal CGST+SGST) vs Inter-state (IGST) split checks, Composition Scheme Section 10 Bill of Supply validation, Rule 46 4–8 digit HSN alerts, Section 170 round-off suggestions, `> ₹50,000` e-Way Bill alerts, and TDS (194C / 194J / 194Q) + TCS + Advance Paid net-payable math.
- **Inventory Costing & Price Variance**: Pack-to-base-unit conversion (`quantity × packMultiplier`), Weighted Average Cost (WAC) valuation, and automatic **Rate Hike (`>= +10%`) / Rate Drop (`<= -15%`)** alerts against stock baselines.

### 3. Dual Workspace Modes & GST Scales
- **Individual / Solo Shop Mode**: Streamlined khata, translation, math reconciliation, and stock tracking without B2B GSTIN/TDS/approval friction, isolated in separate `localStorage` keys (`snap_v2_indiv_*`) or private verified Google Firestore paths (`/users/{uid}/...`).
- **Small Company Mode (2–25 Staff)**: Supports three GST scales—**Unregistered Shop**, **Composition Scheme (Sec 10)**, and **Regular GST**—plus **5 Trade Presets** (`Kirana`, `Hardware`, `Medical`, `Retail`, `Wholesale`) and Admin / Employee role separation.

### 4. Cashflow, Bank CSV Recon & Grounded "Ask My Ledger"
- **Tranche Payments & UPI Deep-Link**: Track `Paid`, `Partial`, and `Unpaid` bills across `Cash`, `UPI`, `Bank`, and `Cheque` with UTR references and one-tap `upi://pay` links.
- **Credit Note / Goods Return**: Record return deductions linked optionally to inventory stock reductions.
- **Bank & UPI Statement CSV Reconciliation**: Parses exported bank/UPI CSV statements and scores debits against unpaid bills (`Exact` / `Suggested` / `Unmatched`) using balance difference (`<= ₹1`), bill number, vendor tokens, and UPI handle matching.
- **Cashflow Aging & Party Khata**: Groups dues into `Overdue`, `Due <= 7d`, `Upcoming`, and `Settled`, flags MSME 45-day Sec 43B(h) & 180-day ITC Sec 16(2) timelines, and generates WhatsApp/SMS settlement and 2x reorder messages.
- **Grounded "Ask My Ledger"**: Client-side retrieval summarizes deterministic ledger KPIs and matches relevant bills/SKUs before querying `/api/ask-ledger` (`store: false`) with citations.
- **Formula-Safe Exports**: Digital Invoice JSON (`snap-to-stock/digital-invoice/v2.1`), Purchase Register / Individual CSV, Inventory Valuation CSV, GSTR-2B summary, and Audit Trail CSV with formula-injection escaping.

### 5. Adaptive Multi-Device UI & 4-Tier Security Model
- **Adaptive Responsive Shell**: Automatically detects Phone (`mobile-bottom` 5-slot nav + More sheet), Tablet (`tablet-rail` 6-route touch rail), and Desktop (`desktop-top` bar) via `src/lib/displayMode.ts` with manual layout override and **Day / Night Mode** toggle.
- **Installable PWA**: Configured with `vite-plugin-pwa` (manifest + Workbox caching excluding `/api/*`).
- **4-Tier Security Architecture**:
  1. **Level 1**: Isolated local storage + optional salted **PBKDF2-SHA256 (60,000 iterations) Workspace PIN Lock** with idle auto-lock (`5` / `15` / `30` min) and 30s lockout after 5 failed attempts.
  2. **Level 2**: Verified Google Sign-In (`email_verified == true`) + strict owner-only Firestore rules.
  3. **Level 3**: Company RBAC, cryptographic 8-char invite codes + rotation, **Strict Staff Code Join Lock**, founder protection, live cloud session re-sync, and **append-only Audit Trail**.
  4. **Level 4**: Server-side Express `/api/*` proxy keeping `GEMINI_API_KEY` off the client, protected by same-origin checks, in-memory HMAC-SHA256 session Bearer tokens, sliding-window rate limits, Zod validation, and CSV escaping.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, Lucide Icons, Motion, `jsqr` |
| **Backend Proxy** | Node.js 22+ (native ESM/TS), Express 4, Zod 4, `dotenv`, `@google/genai` (Interactions API, `store: false`) |
| **Persistence & Auth** | Browser `localStorage` (Local/Demo) + Firebase 13 (Firebase Auth & Cloud Firestore via `firestore.rules`) |
| **PWA & Quality** | `vite-plugin-pwa` (Workbox), `node:test` via `tsx`, ESLint (`@firebase/eslint-plugin-security-rules`) |

---

## Project Structure

```text
├── server.ts                       # Express proxy (/api/health, /api/session-token, /api/extract-bill, /api/ask-ledger) + Vite/dist server
├── firestore.rules                 # Cloud Firestore RBAC, immutable confirmation & append-only audit log rules
├── firebase-blueprint.json         # Firestore entity & collection schema blueprint
├── firebase-applet-config.json     # Public Firebase Web SDK client configuration (non-secret project identifier)
├── security_spec.md                # B2B RBAC invariants & blocked adversarial payloads
├── vite.config.ts                  # Vite + Tailwind v4 + vendor chunking + PWA manifest & Workbox configuration
├── .env.example                    # Required environment variable placeholders
├── public/                         # PWA icons, apple-touch-icon, SVG icon, and favicon.ico
├── docs/
│   ├── USER_GUIDES.md              # Role-based quickstart guides (Solo, Admin, Staff, PWA)
│   ├── USAGE_AND_REQUIREMENTS.md   # Detailed usage manual & minimum system requirements
│   ├── PRD.md                      # Product Requirements Document (FRs, NFRs, acceptance criteria)
│   ├── PRODUCT_MANAGER_REPORT.md   # Product Manager lifecycle report
│   ├── TECHNICAL_ARCHITECTURE.md   # System topology, Express/React layers & data flows
│   ├── SECURITY_AND_ACCESS_PLAN.md # 4-tier security plan, RBAC matrix & incident playbooks
│   ├── INTERFACE_SPECIFICATION.md  # REST API, UI, Firestore, localStorage & CSV/JSON specs
│   ├── BUILDABLE_TASKS.md          # Epic-structured engineering task list (V2.1 done + V3 ready)
│   └── TEST_PLAN.md                # Test strategy & requirements traceability matrix
└── src/
    ├── App.tsx                     # Adaptive shell, workspace state orchestration & PIN lock lifecycle
    ├── firebase.ts                 # Firebase Web SDK initialization & Firestore error handler
    ├── components/                 # Views & modals (AuthGate, Capture, Review, Confirmation, History, Inventory, Manual, Team, Help, AskLedger, PIN)
    └── lib/
        ├── guardrails.ts           # Deterministic GST, math, WAC, CSV export & Khata calculations
        ├── phase2.ts               # Bank/UPI CSV parser, auto-matching, aging & spend insights
        ├── rag.ts                  # Client-side Vendor Memory & Ask My Ledger retrieval
        ├── apiSecurity.ts          # Server Zod schemas, HMAC tokens, same-origin & rate-limit helpers
        ├── apiSession.ts           # In-memory HMAC session token fetch & protected API helper
        ├── securityLock.ts         # Salted PBKDF2 Workspace PIN & audit action labels
        ├── displayMode.ts          # Phone / Tablet / Desktop breakpoint & touch detection
        ├── useDisplayProfile.ts    # Reactive viewport & touch profile hook
        ├── navigation.ts           # History stack & adaptive navigation specs
        ├── qr-scanner.ts           # Camera & JWT/JSON GST e-Invoice QR decoder
        ├── sample-cases.ts         # Built-in Kirana, Hardware & Hindi handwritten sample bills
        ├── store.ts                # Isolated Local & Cloud Firestore persistence layer
        ├── theme.ts                # Persistent Day / Night theme controller
        ├── types.ts                # Shared domain types & schemas
        ├── i18n.ts                 # 10-language UI translations
        ├── helpContent.ts          # Searchable Help topics & 4-tier security specs
        └── *.test.ts               # 54 deterministic unit, contract & security tests across core modules
```

---

## Quick Start

1. **Install dependencies** (requires **Node.js 22.18+** for native `node server.ts` execution in production):
   ```bash
   npm install
   ```
2. **Configure environment variables** (copy `.env.example` to `.env`):
   ```bash
   GEMINI_API_KEY="your_gemini_api_key"
   APP_URL="http://localhost:3000"
   ```
3. **Run in development mode** (serves Express API + Vite SPA on port `3000`):
   ```bash
   npm run dev
   ```
4. **Build and run for production**:
   ```bash
   npm run build
   npm start
   ```

> **Optional Cloud Sync & Key Hygiene**: `firebase-applet-config.json` contains only the **public Firebase Web API key** required by the client Firebase SDK (restricted in Google Cloud Console strictly to Firebase/Firestore/Auth APIs with the Gemini API disabled—never a private secret). `GEMINI_API_KEY` stays strictly server-side in `server.ts` via `process.env`. Enable Google Sign-In, add your deployment domain under **Firebase Console → Authentication → Authorized domains**, and deploy `firestore.rules` to activate Cloud Personal & Multi-Role Company workspaces.

---

## Verification & Quality Checks

| Check | Command | Purpose |
| :--- | :--- | :--- |
| **TypeScript Check** | `npm run lint` | Runs `tsc --noEmit` across client and server |
| **Production Build** | `npm run build` | Bundles Vite SPA + PWA service worker into `dist/` |
| **Unit & Contract Tests** | `npm test` | Runs 54 deterministic tests (guardrails, recon, RAG, PIN lock, API security, schemas, display & nav) |
| **Security Rules Lint** | `npx eslint firestore.rules` | Validates Firestore security rules against `@firebase/eslint-plugin-security-rules` |

---

## License & Notes
- AI bill extraction and ledger Q&A operate with `store: false` via `/api/*` and require explicit operator review whenever `mathMismatch`, unprinted GST, or low-confidence extraction flags trigger.
- Detailed operational workflows and minimum specifications are documented in [docs/USAGE_AND_REQUIREMENTS.md](./docs/USAGE_AND_REQUIREMENTS.md).
