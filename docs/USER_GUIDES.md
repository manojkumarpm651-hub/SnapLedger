# SnapLedger — Role-Based User Guides

These step-by-step user guides walk each SnapLedger persona through daily operations across **Phone**, **Tablet**, and **Desktop** layouts. For minimum hardware, browser, and hosting prerequisites, see [Usage Guide & Minimum Requirements](./USAGE_AND_REQUIREMENTS.md).

---

## Guide 1: Solo Shopkeeper (`Individual / Solo Shop`)

**Best for:** Kirana stores, independent pharmacies, hardware counters, and solo merchants who want fast multilingual bill capture, stock updates, and Party Khata without B2B GSTIN/TDS overhead.

### 1.1 Starting Your Workspace
1. Open SnapLedger and ensure **Individual / Solo Shop** is selected at the top of the portal.
2. Choose one of three entry paths:
   - **Try Solo Shop Demo · Aarav Patel**: Explore immediately with a 4-step Guided App Tour, starter kirana SKUs, and sample Party Khata balances (saved locally).
   - **Continue on This Device**: Enter your name and shop/ledger label, pick a Trade Preset (`Kirana`, `Hardware`, `Medical`, `Retail`, `Wholesale`) to seed starter stock, and start offline/locally.
   - **Sign in with Google & Sync**: Sign in with a verified Google account to sync your private ledger securely across devices (`/users/{uid}/...`).

### 1.2 Scanning & Translating a Regional Paper Bill
1. Select your preferred **UI & Bill Translation Language** from the top bar (10 supported languages: English, Hindi, Tamil, Telugu, Kannada, Marathi, Gujarati, Bengali, Malayalam, Punjabi).
2. In **Scan Bill**, tap **Camera Photo** (rear camera recommended) or **Upload file** (`JPG`, `PNG`, `WEBP`, `HEIC`, or `PDF` up to 12 MB).
3. Tap **Extract & Translate Bill**.
   - SnapLedger translates item descriptions and notes into your chosen language while keeping the original printed text (`original_item_name`).
4. In **Review**:
   - Check each line's **Qty**, **Pack Multiplier** (e.g., `1 Box × 10 = 10 PCS`), **Unit Rate**, and **Discount**.
   - Review inline **Price Variance** alerts if a supplier raised a unit rate by `>= +10%`.
   - Confirm whether each item creates a **New SKU** or **Merges with an Existing SKU** so Weighted Average Cost (WAC) stays accurate.
   - If the total differs from the printed receipt by more than `₹2.00` (`Blocked` status), fix the line values or freight/discount, or explicitly confirm the override.
5. Tap **Confirm & Post to Stock** to save the **Digital Invoice** and update Inventory.

### 1.3 Tracking Udhar (Party Khata), UPI Pay & Reorders
1. Open **My Ledger** (or **Bill History**) to view unpaid vendor balances grouped by supplier.
2. Tap **Pay via UPI** (when a Vendor UPI ID is saved) to open your installed UPI app pre-filled with the balance due, then tap **Record Payment** to log the UTR/reference (`Paid` or `Partial`).
3. Tap **Copy Reminder** on any vendor card to copy a ready-to-send WhatsApp/SMS payment note.
4. Open **Inventory**, filter by **Low Stock Only**, and tap the **2x WhatsApp Reorder** button to generate a supplier restock message for every low-stock item.

---

## Guide 2: SMB Owner / Company Admin (`Small Company 2–25 Staff`)

**Best for:** Shop owners and operations managers overseeing 2–25 counter/godown staff, GST compliance, employee approvals, and bank reconciliation.

### 2.1 Creating & Configuring a Company Workspace
1. Select **Small Company (2–25 Staff)** on the portal screen.
2. Choose your **GST Registration & Compliance Scale**:
   - **Non-GST Local Shop**: Hides GSTIN, HSN, and TDS rules while preserving math & duplicate checks.
   - **Composition (Sec 10)**: Enforces Bill of Supply rules (flags GST if charged separately).
   - **Regular GST**: Enables Mod-36 GSTIN checksums, date-aware GST 2.0 slabs (`{0, 0.25, 3, 5, 18, 40}%` from `2025-09-22`, legacy slabs prior), Intra/Inter-state `CGST+SGST` vs `IGST` checks, Rule 46 HSN checks, Section 170 round-off, `> ₹50,000` e-Way Bill alerts, and TDS (`194C`/`194J`/`194Q`) / TCS math.
3. Click **Sign in with Google & Create** (or test locally with **Demo Admin · Rajesh · Apex Traders**).
4. In the **Company** tab:
   - Copy your **8-character Company Invite Code** for staff.
   - Enable **Require Admin Approval for Employee Bills** to prevent unreviewed bills from changing live inventory.
   - Enable **Strict Staff Code Join Lock** and pre-issue **Staff Codes** (`EMP-XXXXX`) so only authorized staff can join even if an invite code is forwarded.

### 2.2 Reviewing Staff Submissions & Managing Team Access
1. When staff submit bills, a badge appears on **Company** (or **More → Company** on mobile).
2. Open the **Pending Approval** queue, inspect guardrail flags (`GST fabricated`, `Slab invalid`, `Tax split mismatch`, `Duplicate-SKU`, price hikes), and click **Approve & Post Stock** or **Reject** (with reason).
3. To offboard an employee immediately: change their status to **Disabled** in the Member Roster and click **Rotate Invite Code**.
4. Click **Export Audit CSV** anytime to download an immutable log of confirmations, approvals, payments, stock deletions, and policy changes.

### 2.3 Bank / UPI CSV Reconciliation & Credit Notes
1. Open **Bill History → Bank / UPI CSV Recon**.
2. Upload your exported bank/UPI `.csv` statement (or load the built-in **Sample CSV**).
3. SnapLedger scores every debit row against unpaid bills (`Exact`, `Suggested`, `Unmatched`). Click **Apply Match** to record the payment tranche and UTR automatically.
4. For damaged goods or supplier returns, click **Record Credit Note** on the bill to deduct `balanceDue` and optionally reduce Inventory stock.
5. Use **Ask My Ledger** in History to query overdue MSME (`45-day Sec 43B(h)`) or `180-day ITC (Sec 16(2))` bills and export **Purchase Register CSV** or **GSTR-2B CSV**.

---

## Guide 3: Counter / Godown Staff (`Employee`)

**Best for:** Receiving clerks and counter staff entering incoming supplier deliveries on shared tablets or phones.

1. Select **Small Company (2–25 Staff)** → **Join Existing Company** (or test with **Demo Staff · Priya · APEX-2026**).
2. Sign in with Google, enter the **Company Invite Code**, and enter your **Admin-issued Staff Code** if Strict Staff Code Join Lock is enabled.
3. For printed e-Invoices, tap **Scan QR / Paste QR JSON** first to lock verified `IRN`, `Supplier GSTIN`, `Doc No`, and `TotInvVal` before photographing the bill.
4. Verify **Pack Multiplier** carefully (`Boxes × Units/Box`) so carton deliveries add exact base units to stock.
5. Tap **Submit for Admin Approval** (if approval is enabled). Your submission enters the Admin queue without modifying live stock until approved.
6. Before handing over a shared counter tablet, tap **Lock Now** in the top bar (or More drawer) if a **Workspace PIN** is configured.

---

## Guide 4: Troubleshooting, PIN Lock & Mobile PWA Installation

### Common Alerts & Fixes
| Alert / Issue | Cause | What to Do |
| :--- | :--- | :--- |
| **`Blocked` (Math Mismatch `> ₹2.00`)** | Extracted line totals + freight − discount do not match printed `Grand Total`. | Edit the misread qty/rate/discount/tax mode in **Review**, or tick override if the paper bill itself was misprinted. |
| **`GST fabricated` Flag** | Bill pre-tax items already equal the printed total, meaning tax was not actually charged. | Clear the GST % on those lines (`0%` / `null`) or verify whether rates are **Tax-Inclusive**. |
| **Camera Permission Denied** | Browser camera access blocked or page opened on insecure HTTP. | Open via `https://` (e.g., `https://snapledger651-476616720929.asia-south1.run.app/`), allow Camera permission, or use **Upload file**. |
| **Workspace PIN Lockout (30s)** | 5 consecutive wrong PIN attempts on shared device. | Wait 30 seconds for the lockout timer to expire, then re-enter the 4–8 digit PIN. |
| **Google Sign-In Popup Blocked** | Custom deployment domain missing from Firebase Authorized Domains or popups blocked. | Ensure your domain is listed in Firebase Authentication Authorized Domains and allow popups for the site. |

### Installing on Android / iOS (PWA)
- **Android (Chrome)**: Open the live HTTPS URL, tap **Install App** in the banner (or browser menu → **Add to Home Screen**).
- **iOS / iPadOS (Safari)**: Open in Safari, tap **Share** → **Add to Home Screen**.
- **Android APK / Play Store (TWA)**: Wrap the live HTTPS PWA URL with **PWABuilder** or **`@bubblewrap/cli`** to produce a signed `.apk` / `.aab` backed by the same `/api/*` server.
