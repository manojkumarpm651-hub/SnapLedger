export type HelpCategory = 'all' | 'app' | 'govt' | 'math' | 'security';

export interface HelpTopic {
  id: string;
  category: Exclude<HelpCategory, 'all'>;
  audience: 'All' | 'Individual' | 'Company';
  title: string;
  summary: string;
  details: string[];
  formulaOrRule?: string;
  example?: string;
}

export interface SecurityTierSpec {
  id: string;
  levelLabel: string;
  title: string;
  storageAndAuth: string;
  whoCanAccess: string;
  useCase: string;
  keyGuarantees: string[];
  tone: 'slate' | 'teal' | 'indigo' | 'amber';
}

export const HELP_CATEGORIES: Array<{ id: HelpCategory; label: string }> = [
  { id: 'all', label: 'All Topics' },
  { id: 'app', label: 'App Guide & FAQs' },
  { id: 'govt', label: 'Govt Rules & Tax' },
  { id: 'math', label: 'Math & Logic' },
  { id: 'security', label: 'Security & Use Cases' },
];

export const SECURITY_TIERS: SecurityTierSpec[] = [
  {
    id: 'tier-local',
    levelLabel: 'Level 1',
    title: 'Local-Only Device Mode + Optional PIN Lock',
    storageAndAuth: 'Browser localStorage with optional salted PBKDF2 Security PIN lock',
    whoCanAccess: 'Anyone with device access unless the Workspace Security PIN is enabled',
    useCase:
      'Solo shopkeepers testing the app, offline counter billing, or shared shop tablets where you want fast PIN locking without Google sign-in.',
    keyGuarantees: [
      'Individual bills and Company Demo data live in separate local storage keys so rules never leak across portals.',
      'Optional 4–8 digit Security PIN (PBKDF2-SHA256 salted hash) locks the workspace on reload, idle timeout (5/15/30 min), or Lock Now, with a 30s lockout after 5 failed attempts.',
    ],
    tone: 'slate',
  },
  {
    id: 'tier-individual-cloud',
    levelLabel: 'Level 2',
    title: 'Verified Individual Cloud Ledger',
    storageAndAuth: 'Google Sign-In (verified email) + private Firestore user path',
    whoCanAccess: 'Strictly the signed-in owner (uid === userId)',
    useCase:
      'Solo shop owners, kirana counters, or freelancers who scan bills on a phone and check Party Khata or stock from a laptop.',
    keyGuarantees: [
      'Firestore rules lock personal profiles, inventory, and receipts strictly to your own verified Google UID.',
      'Other users cannot read, list, or modify your personal ledger documents.',
    ],
    tone: 'teal',
  },
  {
    id: 'tier-company-rbac',
    levelLabel: 'Level 3',
    title: 'Company Admin & Employee RBAC + Audit Trail',
    storageAndAuth: 'Verified Google Auth + Strict Staff Code Join Lock + Role Rules',
    whoCanAccess: 'Admin (full control + Audit Trail) & Active Employees (scoped receiving)',
    useCase:
      'Small businesses (2–25 staff) where warehouse or counter clerks scan vendor bills while the owner controls approvals, onboarding codes, payments, and audit logs.',
    keyGuarantees: [
      'Admins can enable Strict Staff Code Join Lock so invitees must hold an active Admin-issued Staff Code, rotate invite codes anytime, and founding Admins cannot be demoted or removed.',
      'Append-only Audit Trail records confirmations, approvals, payments, staff updates, policy changes, and PIN updates with CSV export and no update/delete access.',
      'Disabled employees lose Firestore access immediately and active cloud sessions re-verify membership on reload.',
    ],
    tone: 'indigo',
  },
  {
    id: 'tier-ai-proxy',
    levelLabel: 'Level 4',
    title: 'Signed AI Proxy, Rate Limits & CSV Guardrails',
    storageAndAuth: 'Backend /api/* proxy with signed in-memory Bearer token',
    whoCanAccess: 'Verified same-origin app sessions with per-IP & per-session rate limits',
    useCase:
      'Protects every bill scan, Ask My Ledger query, and CSV export against key exposure, automated quota abuse, and spreadsheet formula injection.',
    keyGuarantees: [
      'Gemini API key stays strictly in server environment variables; requests require a signed short-lived session token held only in memory.',
      'MIME allowlists, payload caps, sliding-window rate limits, store: false, and CSV formula escaping safeguard data end-to-end.',
    ],
    tone: 'amber',
  },
];

export const HELP_TOPICS: HelpTopic[] = [
  // ── App Guide & FAQs ──────────────────────────────────────────────────────
  {
    id: 'app-individual-vs-company',
    category: 'app',
    audience: 'All',
    title: 'How is Individual Mode different from Small Company Mode?',
    summary:
      'Individual Mode is built for solo shops needing fast translation, math checks, and Party Khata without GST paperwork. Small Company Mode loads GST, TDS, approvals, and team roles.',
    details: [
      'Individual / Solo Shop skips GSTIN checksums, HSN prompts, TDS deductions, MSME 45-day alerts, and Employee approval queues.',
      'Small Company Mode lets you choose your GST scheme (Unregistered Shopkeeper, Composition Scheme Sec 10, or Regular GST) and manage Employees with role-based permissions.',
      'Use Switch / Exit in the top bar anytime to return to the portal selector.',
    ],
  },
  {
    id: 'app-rag-extraction',
    category: 'app',
    audience: 'All',
    title: 'How does Bill Scanning + Vendor Memory (RAG) work?',
    summary:
      'When you upload a photo or PDF, SnapLedger retrieves your existing SKUs and learned vendor mappings first so regional/handwritten bills map cleanly to your catalog.',
    details: [
      'Relevant inventory items (name, HSN, unit, last rate) and Company Vendor Rules (pack multipliers, mapped SKU names) are sent as reference hints alongside the bill image.',
      'Regional scripts (Hindi, Tamil, Marathi, Gujarati, Bengali, etc.) are translated into your chosen UI language while keeping the original printed text in original_item_name.',
      'If an e-Invoice QR code is detected or pasted, its IRN, GSTINs, bill number, and total are used to cross-check the extraction.',
    ],
  },
  {
    id: 'app-ask-ledger',
    category: 'app',
    audience: 'All',
    title: 'What can I ask the "Ask My Ledger" AI assistant?',
    summary:
      'Located inside Bill History, Ask My Ledger retrieves matching bills, stock levels, and exact ledger totals first, then answers in plain language without inventing numbers.',
    details: [
      'Try asking: "Which bills are overdue?", "Which items are low on stock?", "How much do I owe Mahavir Traders?", or "What is my total GST and TDS so far?"',
      'Every number in the answer is grounded in deterministic summary figures and matched bill records sent with your question.',
      'All retrieved data is sent with store: false so the AI does not retain your ledger.',
    ],
  },
  {
    id: 'app-bank-recon',
    category: 'app',
    audience: 'All',
    title: 'How do Bank & UPI CSV Reconciliation and Credit Notes work?',
    summary:
      'Upload a bank/UPI statement CSV in Bill History to auto-match debit entries against unpaid supplier bills, or record partial payments and damaged-goods Credit Notes.',
    details: [
      'Click "Reconcile Bank / UPI" in Bill History to upload a CSV or load a sample CSV.',
      'Only debit (outflow) rows are matched; credits/inflows and bank charges are safely ignored or shown as Unmatched.',
      'Inside any bill Settlement modal, switch to "Credit Note / Return" to reduce payable balance and optionally deduct damaged units from inventory in one step.',
    ],
  },
  {
    id: 'app-offline-theme',
    category: 'app',
    audience: 'All',
    title: 'Can I use Night Mode or install this as an offline app?',
    summary:
      'Yes. Toggle Day/Night Mode in the top bar for dimly lit godowns, and install SnapLedger as a PWA on Android or desktop.',
    details: [
      'Night Mode preference is saved automatically in your browser.',
      'Manual Entry, Inventory, and Bill History work offline in Local Mode; AI Bill Scanning and Ask My Ledger require an internet connection to reach the server.',
    ],
  },

  // ── Government Rules & Tax ────────────────────────────────────────────────
  {
    id: 'govt-gstin-checksum',
    category: 'govt',
    audience: 'Company',
    title: '15-Digit GSTIN Structure & Mod-36 Checksum',
    summary:
      'Every GSTIN is validated offline using the official Mod-36 check-digit algorithm and Indian State/UT codes (01 to 38, plus 97/99).',
    formulaOrRule:
      'Format: [2-digit State Code] + [10-char PAN] + [1-char Entity #] + [Z] + [1-char Mod-36 Check Digit]',
    details: [
      'Example: 29AABCM1234A1Z5 -> State 29 (Karnataka), PAN AABCM1234A, check digit 5.',
      'If a scanned supplier GSTIN fails the Mod-36 check, Review highlights a warning so you can fix a misread character before saving.',
    ],
  },
  {
    id: 'govt-intra-inter-supply',
    category: 'govt',
    audience: 'Company',
    title: 'CGST + SGST (Intra-State) vs IGST (Inter-State)',
    summary:
      'Tax split depends on whether the Supplier State matches your Company Home State (or Place of Supply).',
    formulaOrRule:
      'Supplier State == Company State -> CGST (rate/2) + SGST (rate/2) | Different State -> IGST (full rate)',
    details: [
      'If an intra-state bill wrongly carries IGST (or an inter-state bill carries CGST+SGST), SnapLedger raises a "Tax split mismatch" guardrail alert.',
      'Make sure your Company Home State or Company GSTIN is set under Scan Bill or Company Settings.',
    ],
  },
  {
    id: 'govt-gst-schemes',
    category: 'govt',
    audience: 'Company',
    title: 'Regular GST vs Composition (Sec 10) vs Unregistered Shop',
    summary:
      'Your Company Tax Scheme controls which tax rules, ITC warnings, and export formats appear.',
    details: [
      'Regular GST: Validates 0%, 5%, 18%, 40% (and pre-2025-09-22 12%/28% slabs), checks CGST/SGST vs IGST, 4/6-digit HSN, and exports GSTR-2B CSV.',
      'Composition Scheme (Section 10): Issues/records Bills of Supply with 0% tax lines, blocks invalid tax on Bills of Supply, and hides ITC recovery claims.',
      'Unregistered Shopkeeper: Disables GSTIN/HSN/ITC compliance alerts while preserving clean stock, Udhar Khata, and bank reconciliation.',
    ],
  },
  {
    id: 'govt-gst2-slabs',
    category: 'govt',
    audience: 'Company',
    title: 'Date-Aware GST 2.0 Slabs (From 22 Sep 2025)',
    summary:
      'Slab validation checks the Bill Date automatically so old bills and new GST 2.0 bills are both verified accurately.',
    formulaOrRule:
      'Bill Date >= 2025-09-22: Allowed slabs 0%, 5%, 18%, 40% | Prior dates: 0%, 5%, 12%, 18%, 28%',
    details: [
      'If a bill date is on or after 22 September 2025 and shows a 12% or 28% rate, Review flags "Slab invalid" so you can verify whether it is an old-stock bill or OCR misread.',
      'Zero-hallucination guardrail: If no tax rate is printed on a bill, SnapLedger never invents 18% GST.',
    ],
  },
  {
    id: 'govt-msme-43bh',
    category: 'govt',
    audience: 'Company',
    title: 'MSME 45-Day Payment Limit — Section 43B(h)',
    summary:
      'Under Income Tax Act Section 43B(h), payments to registered Micro & Small suppliers must be cleared within agreed credit days (max 45 days) to claim expense deduction in the same year.',
    formulaOrRule: 'Deadline = Bill Date + min(Credit Days, 45 days) when Vendor is MSME',
    details: [
      'Mark a supplier as "MSME" in Review, Manual Entry, or Vendor Rules to start the 45-day countdown.',
      'Bill History flags unpaid MSME bills approaching or past 45 days so you prioritize clearing them before year-end.',
    ],
  },
  {
    id: 'govt-itc-180d',
    category: 'govt',
    audience: 'Company',
    title: '180-Day Input Tax Credit (ITC) Rule — Section 16(2)',
    summary:
      'Under CGST Act Section 16(2), if a Regular GST buyer does not pay the supplier within 180 days from the invoice date, claimed ITC must be reversed with interest.',
    formulaOrRule: 'ITC Reversal Warning = Bill Date + 180 days (Regular GST unpaid Tax Invoices)',
    details: [
      'SnapLedger tracks remaining days on unpaid Regular GST Tax Invoices and shows urgent badges when 180 days are close or crossed.',
    ],
  },
  {
    id: 'govt-eway-tds-sec170',
    category: 'govt',
    audience: 'Company',
    title: 'e-Way Bill (Rule 138), TDS (194C/194J/194Q) & Sec 170 Round-Off',
    summary:
      'Tracks consignment e-Way thresholds, statutory TDS deductions on Net Payable, and Section 170 rounding to the nearest rupee.',
    details: [
      'e-Way Bill (Rule 138): Highlighted automatically whenever computed invoice value exceeds ₹50,000.',
      'TDS (Sec 194C Contractors 1%/2%, 194J Professional 10%, 194Q Goods >₹50L 0.1%): Reduces Net Payable to the vendor without altering inventory landed cost.',
      'Section 170 Round-Off: Adjusts final payable paise difference (up to ±₹1.00) cleanly to match printed rounded cash totals.',
    ],
  },

  // ── Math & Logic ──────────────────────────────────────────────────────────
  {
    id: 'math-line-tax',
    category: 'math',
    audience: 'All',
    title: 'Line Item Math: Exclusive vs Inclusive Tax & Discounts',
    summary:
      'Every line item supports Qty × Pack Multiplier × Rate, percentage or flat ₹ discounts, and either Exclusive or Inclusive GST calculation.',
    formulaOrRule:
      'Gross = Qty × Rate | Discounted = Gross − Disc | Exclusive: Tax = Discounted × GST% | Inclusive: Taxable = Discounted / (1 + GST%)',
    details: [
      'Effective Stock Units Added = Qty × Pack Multiplier (for example, 2 Boxes × 12 Pcs = 24 Pcs added to inventory).',
      'Line Total always equals Taxable Value + Tax Amount, rounded cleanly to 2 decimal places.',
    ],
    example: '10 units × ₹100 − 10% discount = ₹900 taxable + 18% GST (₹162) = ₹1,062.00',
  },
  {
    id: 'math-net-payable',
    category: 'math',
    audience: 'Company',
    title: 'Invoice Gross Total vs Net Payable',
    summary:
      'Distinguishes total bill value (including freight and round-off) from actual vendor cash due after TDS, TCS, and Advance.',
    formulaOrRule:
      'Gross Total = Line Totals + Freight − Addl. Discount + Round Off | Net Payable = max(0, Gross Total − TDS + TCS − Advance Paid)',
    details: [
      'TDS Amount = Taxable Subtotal × TDS%.',
      'Party Khata and Cashflow Aging always track Balance Due against Net Payable.',
    ],
  },
  {
    id: 'math-wac',
    category: 'math',
    audience: 'All',
    title: 'Weighted Average Cost (WAC) & Price Variance Alerts',
    summary:
      'Inventory valuation updates automatically using Weighted Average Cost whenever confirmed stock is received.',
    formulaOrRule:
      'New WAC = ((Old Qty × Old WAC) + (Added Qty × Effective Unit Cost)) / (Old Qty + Added Qty)',
    details: [
      'Effective Unit Cost divides Taxable Line Value by (Qty × Pack Multiplier) so pack purchases (e.g. cartons of 12) update per-piece cost accurately.',
      'Price Variance Alert triggers whenever the current unit rate rises or drops by 10% or more compared to the SKU’s last recorded rate.',
    ],
    example: '10 pcs @ ₹50 WAC + 10 pcs @ ₹70 -> ((500 + 700) / 20) = ₹60.00 new WAC',
  },
  {
    id: 'math-aging-recon',
    category: 'math',
    audience: 'All',
    title: 'Cashflow Aging & Bank CSV Matching Score',
    summary:
      'Explains how bills are grouped into Overdue/Due Soon buckets and how Bank CSV rows auto-match unpaid bills.',
    formulaOrRule:
      'Bank Match Score: +45 Exact Balance (±₹1) +45 Bill # in Narration/UTR +30..45 Vendor Name/UPI match',
    details: [
      'Aging Buckets compare (Bill Date + Credit Days) against today: Overdue (< 0 days left), Due <=7d (0–7 days), Upcoming (> 7 days), Settled (₹0 due).',
      'Bank CSV Recon marks a match "Exact" when score >= 75 with exact balance + vendor/bill match, or "Suggested" when score >= 70 (or >= 35 with partial vendor/bill match).',
    ],
  },
  {
    id: 'math-guardrails',
    category: 'math',
    audience: 'All',
    title: 'When does Review Block Saving ("Blocked" status)?',
    summary:
      'Certain discrepancies lock "Confirm & Commit Stock" until you verify or fix them so bad math never corrupts stock or tax logs.',
    details: [
      'Math Mismatch > ₹2.00 between Printed Total and Computed Total (use "Match Printed Total" or "Apply Sec 170 Round-off", or fix a line qty/rate).',
      'Fabricated or Invalid Tax flags (e.g., Composition Tax on Bill of Supply, or Intra/Inter-state CGST/IGST mismatch).',
      'Duplicate Bill Warning appears when the same Vendor + Bill Number already exists in Bill History.',
    ],
  },

  // ── Security Levels & Use Cases ───────────────────────────────────────────
  {
    id: 'sec-why-four-tiers',
    category: 'security',
    audience: 'All',
    title: 'How to choose between Local Mode, Individual Cloud, and Company RBAC',
    summary:
      'Start with Local Mode for single-device counter use, upgrade to Individual Cloud for personal multi-device sync, or use Company RBAC when staff enter bills.',
    details: [
      'Solo shopkeeper on 1 phone/PC -> Level 1 (Local Mode) or Level 2 (Verified Individual Cloud).',
      'Small business with 2–25 employees -> Level 3 (Company Admin + Employee RBAC) with "Require Admin Approval" enabled.',
      'All modes automatically benefit from Level 4 (server-side AI proxy with zero key exposure in the browser).',
    ],
  },
  {
    id: 'sec-employee-restrictions',
    category: 'security',
    audience: 'Company',
    title: 'What are Employees allowed vs blocked from doing?',
    summary:
      'Employee permissions follow least-privilege rules enforced both in the UI and in Firestore backend security rules.',
    details: [
      'Allowed: Scan/upload bills, enter manual bills, view inventory/history, submit Pending Approval invoices (or direct stock update if Admin turns approval off).',
      'Blocked: Cannot approve/reject bills, cannot mark bills Paid or record Credit Notes, cannot delete inventory SKUs or invoices, and cannot add/disable staff.',
    ],
  },
  {
    id: 'sec-pin-joinlock-audit',
    category: 'security',
    audience: 'All',
    title: 'How do Workspace PIN Lock, Staff Code Join Lock & Audit Trail work?',
    summary:
      'Protect shared shop counters with an idle PIN lock, lock down company onboarding to Admin-issued Staff Codes, and review every critical change in an append-only Audit Trail.',
    details: [
      'Device PIN Lock (Settings / Team -> Security): Set a 4–8 digit PIN with 5/15/30 min auto-lock. After 5 wrong tries, unlocking pauses for 30 seconds.',
      'Strict Staff Code Join Lock (Company Admin -> Policy): Require every joining employee to present both the Invite Code and an unclaimed Admin-created Staff Code.',
      'Tamper-Evident Audit Trail: Every bill confirmation, approval, rejection, payment, stock deletion, staff update, policy change, and PIN change is logged permanently and exportable as CSV.',
    ],
  },
];

export function filterHelpTopics(
  topics: HelpTopic[],
  query: string,
  category: HelpCategory,
): HelpTopic[] {
  const q = query.trim().toLowerCase();
  return topics.filter((topic) => {
    if (category !== 'all' && topic.category !== category) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      topic.title,
      topic.summary,
      topic.formulaOrRule || '',
      topic.example || '',
      topic.audience,
      ...topic.details,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
