# SnapLedger — Detailed Usage Guide & Minimum Requirements

This guide covers the **minimum hardware, software, browser, and cloud prerequisites** to run **SnapLedger**, followed by complete step-by-step instructions for every workflow in **Individual (Solo Shop)** and **Small Company (2–25 Staff)** workspaces.

---

## Part 1: Minimum Requirements to Run SnapLedger

### 1.1 End-User Device Requirements (Client / Browser)

SnapLedger adapts automatically across smartphones, tablets, and desktops (`src/lib/displayMode.ts`):

| Component | Minimum Requirement | Recommended Specification |
| :--- | :--- | :--- |
| **Operating System** | Android 9+, iOS / iPadOS 15+, Windows 10+, macOS 12+, or modern Linux | Android 12+ / iOS 16+ / Windows 11 / macOS 13+ |
| **Browser Engine** | Chromium 100+ (Chrome / Edge / Brave), Safari 15.4+, or Firefox 102+ with JavaScript, `localStorage`, and WebCrypto (`crypto.subtle`) enabled | Latest Google Chrome (Android/Desktop) or Apple Safari (iOS) for full PWA installation & camera capture |
| **Camera / Scanner** | Optional if uploading files/PDFs; **rear autofocus camera (>= 5 MP)** recommended for live paper bill & e-Invoice QR scanning | 8 MP+ rear camera in bright shop lighting for crisp small handwritten text |
| **Memory & Storage** | **2 GB RAM** and **>= 50 MB** free browser storage for PWA assets + local ledger data | **4 GB+ RAM** for smooth camera decoding, multi-page PDF handling, and large CSV exports |
| **Display Viewport** | **320 px** minimum width (auto-switches cleanly across Phone `<640px`, Tablet `640–1023px` / touch up to `1280px`, and Desktop `>=1024px`) | Touch tablet (`>=768px`) at a billing counter or desktop monitor for side-by-side bill review |
| **Network Connectivity** | **Online broadband / 4G** required for AI Bill Scanning (`/api/extract-bill`), Ask My Ledger (`/api/ask-ledger`), and Cloud Firestore sync | **Works offline** for viewing cached PWA shell, local inventory checks, local review edits, CSV exports, and Local Demo mode |

> **Important Browser Permission Note**: Live camera capture and QR scanning require a **secure context (`https://` or `http://localhost`)** and granting the browser **Camera** permission (`Permissions-Policy: camera=(self)`).

---

### 1.2 Hosting & Server Prerequisites (Self-Hosting / Development)

SnapLedger runs a unified **Node.js + Express** server (`server.ts`) that serves both the Vite/React frontend and the secure `/api/*` Gemini proxy on a single origin and port.

| Prerequisite | Minimum Version / Requirement | Notes |
| :--- | :--- | :--- |
| **Node.js** | **Node.js 22.x LTS (`>= 22.18`)** | Required for native `node server.ts` TypeScript execution in production (`npm start`), ES modules, and `node:crypto` |
| **Package Manager** | `npm` (bundled with Node) | Uses `package.json` (`type: "module"`) |
| **Server Memory / CPU** | **512 MB RAM**, 1 vCPU | Must handle up to **15 MB** Express JSON request bodies for 12 MB bill uploads |
| **Listening Port** | TCP **`3000`** (configurable via `PORT` environment variable) | Server binds to `0.0.0.0:$PORT`, exposes `/api/health`, lazily initializes AI/Vite, and handles `SIGTERM`/`SIGINT` cleanly |
| **Google Gemini API Key** | Valid key with access to Gemini multimodal Interactions API (`@google/genai`) | Stored **only** on the server in `GEMINI_API_KEY` (`store: false`) |

#### Environment Variables (`.env` / Hosting Secrets)

| Variable | Required? | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | **Yes** (for AI Scan & Ask My Ledger) | Used exclusively by `server.ts` on `/api/extract-bill` and `/api/ask-ledger`. Never exposed to client JS. |
| `APP_URL` | Recommended in production | Public origin URL of the deployed Cloud Run / server instance. |
| `PORT` | Optional (default `3000`) | HTTP listen port for `server.ts`. |
| `SESSION_SECRET` | Optional (recommended for multi-instance prod) | Secret used to sign `/api/session-token` HMAC-SHA256 Bearer tokens (falls back to a CSPRNG per-process key at startup). |
| `DISABLE_HMR` | Optional (`true` in managed preview) | Disables Vite HMR WebSocket middleware during development. |

---

### 1.3 Optional Cloud Sync & Key Security (Firebase)

If you want multi-device sync for **Individual Cloud** or multi-user **Small Company (2–25 Staff)** RBAC:
1. A configured **Firebase project** with `firebase-applet-config.json` present at the repository root.
   - *Note on `apiKey` in `firebase-applet-config.json`*: The Firebase Web API key is a **public client identifier** (not a secret credential; GitHub secret scanners may flag the `AIza...` format). Restrict it in **Google Cloud Console → Credentials** strictly to Firebase/Firestore/Auth APIs (with Gemini / Generative Language API disabled) and optionally restrict HTTP referrers to your deployment domains.
2. **Firebase Authentication** enabled with **Google Sign-In** provider (`email_verified == true` is enforced by rules), and your deployment domains (for example `snapledger651-476616720929.asia-south1.run.app` and `snapledger651.ai.studio`) added under **Authentication → Settings → Authorized domains**.
3. **Cloud Firestore** provisioned and **`firestore.rules`** deployed (`firebase deploy --only firestore:rules` or via AI Studio Firebase deploy).

---

### 1.4 Installation & Launch Commands

```bash
# 1. Clone and enter the repository
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and set GEMINI_API_KEY

# 3. Start unified development server (Express API + Vite SPA on http://localhost:3000)
npm run dev

# 4. Build and run production bundle
npm run build
npm start
```

Before deploying, you can verify everything locally with:
```bash
npm run lint                         # TypeScript type-check (tsc --noEmit)
npx tsx --test src/lib/*.test.ts     # 45 unit tests (guardrails, recon, RAG, PIN lock, display/nav)
npx eslint firestore.rules           # Firebase security rules static analysis
```

---

## Part 2: Detailed Application Usage Guide

### 2.1 Choosing Your Workspace Mode (Portal Selector)

When you first open SnapLedger (`AuthGateView`), pick between two dedicated portals:

1. **Individual / Solo Shop**
   - Designed for single-owner kiranas, small shops, pharmacies, and freelancers (`Scan Bill`, `Inventory`, `Bill History`, `My Ledger`, `Manual Entry`, `Help`).
   - Hides B2B GSTIN checksums, HSN validation warnings, TDS deductions, and employee approval queues so daily bill capture stays fast.
   - **Ways to start**:
     - **Try Solo Shop Demo · Aarav Patel**: Loads Aarav's sample shop workspace locally in your browser (`snap_v2_indiv_*`) with a 4-step Guided App Tour, starter stock, and Party Khata.
     - **Continue on This Device**: Starts your own local workspace on the current browser.
     - **Sign in with Google & Sync**: Syncs your private ledger strictly under your verified Google UID (`/users/{uid}/...`).

2. **Small Company (2–25 Staff)**
   - Built for growing shops, hardware dealers, medical distributors, and wholesalers needing multi-staff receiving, Admin approvals, and GST/TDS compliance.
   - **Trade Presets** seed realistic starting SKUs (`Kirana`, `Hardware`, `Medical`, `Retail`, `Wholesale`).
   - **Company GST Registration Scales**:
     - **Non-GST Local Shop**: Tracks stock, Khata, and receipt totals cleanly without GSTIN, HSN, or TDS rules.
     - **Composition (Sec 10)**: Enforces Bill of Supply rules (blocks charging or claiming separate GST lines).
     - **Regular GST**: Activates full GST 2.0 slab validation, Mod-36 GSTIN checks, HSN Rule 46 warnings, Section 170 round-off, e-Way Bill alerts (`> ₹50,000`), and TDS/TCS calculations.
   - **Ways to start**:
     - **Demo Admin (Rajesh · Apex Traders)** / **Demo Staff (Priya · APEX-2026)**: Test RBAC, approval queues, and GST checks immediately without login.
     - **Sign in with Google & Create**: Sets you as the founding **Admin** and generates an 8-character invite code.
     - **Sign in with Google & Join**: Enter your company's Invite Code (and a pre-issued **Staff Code** if the Admin enabled *Strict Staff Code Join Lock*) to join as a Counter / Warehouse Employee.

> **Workspace Isolation Guarantee**: Individual and Company Demo data live in completely separate `localStorage` namespaces, and Cloud workspaces enforce strict tenant isolation in `firestore.rules`. Use **Switch / Exit** in the header (or **More -> Switch Workspace** on mobile) anytime.

---

### 2.2 Scanning & Capturing Purchase Bills (`Scan Bill`)

1. **Choose Output Language**: Select any of the **10 supported languages** in the top bar (or More drawer on mobile) so item names and notes translate cleanly while preserving the printed regional text (`original_item_name`).
2. **Optional e-Invoice QR Pre-Verification**:
   - Tap **Scan QR / Paste QR JSON** before or alongside the bill upload to decode signed GST e-Invoice JWT/JSON strings using your device camera (`jsqr`) or pasted text.
   - SnapLedger locks onto verified `IRN`, `Supplier GSTIN`, `Buyer GSTIN`, `Doc No`, `Doc Date`, and `TotInvVal` from the QR payload.
3. **Upload or Snap Bill**:
   - Capture a photo directly or upload `JPG`, `PNG`, `WEBP`, `HEIC`, or `PDF` (up to **12 MB**).
   - You can also test immediately with bundled **Demo / Hindi handwritten sample bills**.
4. **Vendor Memory (Client-Side RAG)**:
   - Before calling `/api/extract-bill`, SnapLedger retrieves your top **30 relevant inventory SKUs** and top **15 learned Vendor Rules** (`src/lib/rag.ts`).
   - Gemini uses these hints strictly to normalize SKU naming, pack multipliers, units, and HSN codes for items visibly printed on the bill—never inventing missing items or unprinted GST.

---

### 2.3 Deterministic Guardrails & Bill Review (`Review`)

Every extracted (or manually created) bill enters the deterministic verification stage (`src/lib/guardrails.ts`) before touching stock or financial totals:

1. **Inspect Inline Diagnostics**:
   - **GSTIN Mod-36 Check**: Validates 15-character supplier/buyer GSTIN format, state code (`01`–`38`, `97`, `99`), and checksum character.
   - **Date-Aware GST 2.0 Slabs**: Bills dated on or after **`2025-09-22`** allow `{0%, 0.25%, 3%, 5%, 18%, 40%}`; older bills validate `{0%, 0.25%, 3%, 5%, 12%, 18%, 28%}`.
   - **Intra- vs Inter-State Supply Split**: Compares the first 2 digits of Supplier and Buyer GSTIN (or Company Home State) and flags mismatches between `CGST+SGST` (must be equal halves) and `IGST`.
   - **Unprinted Tax Trap (`GST fabricated`)**: If the pre-tax item sum already matches the printed grand total, SnapLedger flags any added GST as unprinted.
   - **Price Variance Alerts**: Compares the effective unit rate against the matched stock item's baseline (`lastRate` or `avgCost`) and alerts on **Rate Hikes (`>= +10%`)** or **Rate Drops (`<= -15%`)**.
2. **Edit Line Items & Quantities**:
   - Adjust **Qty**, **Pack Multiplier** (e.g., `1 Box × 10 = 10 PCS` added to inventory), **Unit Rate**, **Discount (`₹` or `%`)**, and **Tax Mode (`Exclusive` vs `Inclusive`)**.
   - Map each line either to **Create New SKU** or **Merge with Existing SKU** (fuzzy-matched automatically).
   - For Regular GST invoices, toggle **Apply Sec 170 Round-Off**, enter **Freight**, **Additional Discount**, **TDS %** (e.g., `1%`/`2%` 194C, `10%` 194J, `0.1%` 194Q), **TCS**, **Advance Paid**, **Credit Days**, and **MSME (Sec 43B(h))** status.
3. **Math Reconciliation Blocker**:
   - If `|Computed Total - Printed Grand Total| > ₹2.00`, the bill status turns **`Blocked`** and confirmation is locked until you fix the line/freight/discount values or explicitly accept overriding the printed total.
   - Duplicate bill detection warns if the same supplier + bill number already exists in history.
4. **Confirm or Submit**:
   - **Individual / Company Admin (or Auto-Approve Employees)**: Confirming atomically commits the invoice, updates SKU stock quantities and **Weighted Average Cost (WAC)**, saves learned **Vendor Memory** rules, opens the **Digital Invoice** summary, and writes an Audit Trail entry.
   - **Employee (when Admin approval is required)**: Submits the bill to the **Pending Approval** queue without mutating live inventory until the Admin approves.

---

### 2.4 Manual Entry (`Manual Entry`)

When you do not have a scannable receipt (cash purchase, phone order, or local cartage):
1. Open **Manual Entry** from the navigation bar.
2. Enter vendor details, bill date, bill type, category, and add line items with quantity, pack size, rate, discount, and (in GST modes) HSN / tax rate.
3. All math guardrails, GST splits, WAC costing, and employee approval workflows apply identically to scanned bills.

---

### 2.5 Inventory & Restock (`Inventory`)

- **Search & Filter**: Filter SKUs by name, HSN code, or **Low Stock Only** (`currentQty <= lowStockThreshold`).
- **Quick Stock Adjustments**: Use `+` / `-` counter controls to adjust physical shelf counts (or edit Low Stock Thresholds).
- **Weighted Average Cost (WAC)**: Automatically recalculated on every confirmed purchase as:
  $$\text{New WAC} = \frac{(\text{Existing Qty} \times \text{Existing Avg Cost}) + \text{Added Taxable Value}}{\text{Existing Qty} + \text{Added Base Units}}$$
- **2x WhatsApp Reorder List**: One-click generator (`buildReorderMessage`) calculates `Suggested Order = max(1, threshold × 2 − currentQty)` for all low-stock items and copies a ready-to-send supplier WhatsApp message.
- **CSV Export**: Downloads a formula-safe inventory valuation CSV (`Item Name, HSN, Qty, Unit, WAC, Last Rate, Total Valuation, GST %, Threshold`).

---

### 2.6 Bill History, Payments, Bank Recon & Ask My Ledger (`History`)

1. **Cashflow Aging & Spend Insights**:
   - View payable totals split across **Overdue**, **Due <= 7 Days**, **Upcoming**, and **Settled**, plus GST paid, TDS deducted, payment mode shares (`UPI`, `Bank`, `Cash`, `Cheque`), and top spend categories.
   - Highlights **MSME 45-Day (Sec 43B(h))** and **180-Day ITC (Sec 16(2))** compliance risks on unpaid bills.
2. **Record Partial / Full Payments & UPI Deep-Link**:
   - Click **Record Payment** on any approved bill to log full or partial tranches with `Mode` (`UPI`, `Bank`, `Cash`, `Cheque`), `Date`, `UTR / Reference`, and notes.
   - If a **Vendor UPI ID** (`name@bank`) is saved, click **Pay via UPI** to launch your mobile UPI app pre-filled with payee, invoice note, and exact balance due (`upi://pay?...`).
3. **Credit Notes / Goods Return**:
   - Record a supplier Credit Note / damaged-goods return against an unpaid/partially paid bill to reduce `balanceDue` and optionally deduct the returned quantity from Inventory stock.
4. **Bank & UPI Statement CSV Reconciliation**:
   - Upload a `.csv` bank or UPI statement (or load the built-in **Sample CSV** to test).
   - SnapLedger parses debits (`Date`, `Narration`, `UTR / Ref`, `Debit`, `Amount`) and scores each row against unpaid bills:
     - `+45 pts`: Exact balance due match (`<= ₹1`)
     - `+45 pts`: Bill number found in narration/UTR
     - `+30 to +45 pts`: Significant vendor name token or UPI handle match
   - Classified as **`Exact`** (`score >= 70` or exact amount `>= 45`), **`Suggested`** (`score >= 35` with vendor/bill match), or **`Unmatched`**. Click **Apply Match** to record the payment tranche with UTR automatically.
5. **Party Khata & WhatsApp Reminders**:
   - Grouped supplier ledger showing unpaid vs paid totals per vendor with a one-click **Copy Reminder** message (`buildPaymentReminderText`).
6. **Ask My Ledger (Grounded AI Q&A)**:
   - Ask plain-language questions (e.g., *"Which MSME bills are overdue?"*, *"What is my total stock WAC value and low stock items?"*, *"How much GST did I pay this month?"*).
   - SnapLedger retrieves deterministic KPIs plus the top matching bills and SKUs locally (`src/lib/rag.ts`) and asks `/api/ask-ledger` (`store: false`) to summarize strictly from those records with cited bill numbers and SKUs.
7. **Exports & Digital Invoice**:
   - View any bill's **Digital Invoice JSON (`v2.1`)** or download formula-safe **Purchase Register CSV** / **Individual Register CSV** / **GSTR-2B CSV**.

---

### 2.7 Company Approvals, Team Governance & Security Controls (`Company` / `Profile`)

Available under **Company** (or **Profile** in Individual mode, and **More -> Company / Profile** on mobile):

- **Pending Approval Queue (Company Admin)**: Review employee-submitted bills, inspect guardrail flags, and click **Approve & Post Stock** or **Reject** (with reason).
- **GST Scale & Policy Settings (Company Admin)**:
  - Switch between **Unregistered**, **Composition (Sec 10)**, and **Regular GST**.
  - Toggle **Require Admin Approval for Employee Bills**.
  - Toggle **Strict Staff Code Join Lock**: When enabled, new employees using the Company Invite Code must also provide an active, unclaimed **Admin-issued Staff Code** from the Staff Roster (`staffRoster`).
- **Member Roster & Invite Code Management (Company Admin)**:
  - Pre-issue Staff Codes (`EMP-XXXXX`), assign/change roles (`admin` / `employee`), disable departing staff (blocking cloud access immediately), or **Rotate Invite Code**.
  - Founding Admins (`adminUid`) are protected against demotion, disabling, or removal by secondary admins.
- **Shared-Device Workspace PIN Lock & Idle Auto-Lock**:
  - Set a **4–8 digit Security PIN** (stored as a salted 60,000-iteration **PBKDF2-SHA256** hash per workspace).
  - Configure auto-lock timeout (**Off**, **5 min**, **15 min**, or **30 min** of inactivity), or click **Lock Now** in the top bar / More drawer before handing the shop tablet to someone else.
  - 5 wrong PIN entries trigger a **30-second lockout**.
- **Tamper-Evident Audit Trail**:
  - Append-only log recording bill confirmations, approvals/rejections, payments/credit notes, inventory deletions, policy updates, invite rotations, staff updates, and PIN changes.
  - View the last 40 entries in-app or click **Export Audit CSV** (Admins in Company mode; Owner in Individual mode).

---

### 2.8 Display Modes, Night Mode, Help Tab & Mobile Installation

- **Adaptive Display & Manual Override**: SnapLedger auto-selects **Phone Bottom Bar** (`<640px` or landscape touch `<520px` height), **Tablet Vertical Rail** (`640–1023px` or touch `<=1280px`), or **Desktop Top Bar** (`>=1024px`). You can manually override the layout (`Auto / Phone / Tablet / Desktop`) from the header switcher or **More** drawer.
- **Day / Night Mode**: Toggle light vs dark high-contrast surfaces anytime (especially helpful in dim godowns/warehouses).
- **Searchable Help Center (`Help` tab)**: Browse **App Guide & FAQs**, **Govt Rules & Tax**, **Math & Logic**, and **4 Security Tiers & Use Cases** inside the app.
- **Install on Mobile (PWA & APK Path)**:
  - **Direct Mobile Install (PWA)**: Open the deployed HTTPS URL (e.g., [https://snapledger651-476616720929.asia-south1.run.app/](https://snapledger651-476616720929.asia-south1.run.app/)) in **Chrome (Android)** or **Safari (iOS)** and tap **Install App** or **Add to Home Screen** for a full-screen home-screen app experience with camera access and cached offline assets.
  - **Packaging an Android `.apk`**: Because SnapLedger is a web PWA backed by an Express `/api/*` server, it does not compile an `.apk` directly inside the browser. Once hosted on a public HTTPS URL, you can wrap that URL into a signed Play-Store-ready **Trusted Web Activity (TWA) APK / AAB** using **PWABuilder** (`pwabuilder.com`) or **`@bubblewrap/cli`**.
