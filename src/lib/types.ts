export type GuardrailFlag =
  | 'None'
  | 'GST fabricated'
  | 'Slab invalid'
  | 'Duplicate-SKU'
  | 'Composition tax invalid'
  | 'Tax split mismatch'
  | 'HSN incomplete';

export type InvoiceStatus = 'Pending Review' | 'Blocked' | 'Confirmed';

export type ApprovalStatus = 'Pending Approval' | 'Approved' | 'Rejected';

export type InvoiceSource = 'ai_scan' | 'qr_scan' | 'manual';

export type BillType = 'Tax Invoice' | 'Bill of Supply' | 'Quotation / Cash Memo';

export type DiscountType = 'amount' | 'percent';

export type TaxMode = 'exclusive' | 'inclusive';

export type PaymentStatus = 'Paid' | 'Partial' | 'Unpaid';

export type PaymentMode = 'Cash' | 'UPI' | 'Bank' | 'Cheque';

export interface PaymentEntry {
  id: string;
  amount: number;
  date: string;
  mode: PaymentMode;
  utrRef?: string | null;
  note?: string | null;
}

export interface PriceVarianceAlert {
  itemName: string;
  previousRate: number;
  currentRate: number;
  deltaPercent: number;
  direction: 'hike' | 'drop';
}

export type AccountType = 'individual' | 'company';

export type CompanyGstScheme = 'unregistered' | 'composition' | 'regular';

export type BusinessTradeType = 'kirana' | 'hardware' | 'pharmacy' | 'retail' | 'distributor';

export type CompanyRole = 'admin' | 'employee';

export type SessionRole = 'individual' | CompanyRole;

export type TargetLanguage =
  | 'English'
  | 'Hindi'
  | 'Tamil'
  | 'Telugu'
  | 'Kannada'
  | 'Marathi'
  | 'Gujarati'
  | 'Bengali'
  | 'Malayalam'
  | 'Punjabi';

export interface BusinessProfile {
  businessName: string;
  gstin: string;
  homeStateCode: string;
}

export interface CompanyProfile {
  companyId: string;
  name: string;
  gstin: string;
  homeStateCode: string;
  inviteCode: string;
  requireEmployeeApproval: boolean;
  requireStaffCodeToJoin?: boolean;
  gstScheme?: CompanyGstScheme;
  tradeType?: BusinessTradeType | null;
  adminUid: string;
  createdAt?: string;
}

export interface CompanyMember {
  companyId: string;
  userId: string;
  displayName: string;
  email: string | null;
  role: CompanyRole;
  department: string;
  employeeCode?: string | null;
  status: 'active' | 'disabled';
  joinedViaInviteCode?: string | null;
  joinedViaStaffCode?: string | null;
  isPendingInvite?: boolean;
  createdAt?: string;
}

export type AuditActionType =
  | 'bill_confirmed'
  | 'bill_submitted'
  | 'bill_approved'
  | 'bill_rejected'
  | 'payment_recorded'
  | 'payment_reset'
  | 'inventory_deleted'
  | 'policy_updated'
  | 'invite_rotated'
  | 'staff_changed'
  | 'security_pin_changed';

export interface AuditLogEntry {
  id: string;
  workspaceId: string;
  actorUid: string;
  actorName: string;
  actorRole: SessionRole;
  action: AuditActionType;
  targetId?: string | null;
  summary: string;
  createdAt: string;
}

export interface AuthSession {
  accountType: AccountType;
  mode: 'cloud' | 'local';
  uid: string;
  displayName: string;
  email: string | null;
  role: SessionRole;
  department: string;
  workspaceLabel?: string | null;
  tradeType?: BusinessTradeType | null;
  company: CompanyProfile | null;
}

export interface PartyKhataEntry {
  vendorName: string;
  unpaidAmount: number;
  paidAmount: number;
  unpaidCount: number;
  totalCount: number;
  oldestUnpaidDate: string | null;
  latestBillNumber: string | null;
  vendorUpiId?: string | null;
}

export interface VendorRule {
  id: string;
  companyId: string;
  vendorKey: string;
  vendorName: string;
  supplierGstin: string | null;
  vendorIsMsme: boolean;
  creditDays: number;
  defaultCategory: string | null;
  defaultTdsPercent: number;
  sourceItemKey: string;
  mappedItemName: string;
  mappedInventoryId: string | null;
  hsnCode: string | null;
  packMultiplier: number;
  gstPercent: number | null;
  createdByUid?: string;
  updatedAt?: string;
}

export interface FieldDiagnostic {
  field: 'supplierGstin' | 'billDate' | 'grandTotal' | 'tds' | 'lineTax' | 'hsn' | 'priceVariance';
  lineIndex?: number;
  severity: 'info' | 'warning' | 'error';
  message: string;
}

export interface GstinValidation {
  valid: boolean;
  stateCode: string | null;
  stateName: string | null;
  reason?: string;
}

export interface GstQrParsedData {
  irn: string | null;
  supplierGstin: string | null;
  buyerGstin: string | null;
  docNumber: string | null;
  docDate: string | null;
  docType: string | null;
  totalValue: number | null;
  itemCount: number | null;
  mainHsnCode: string | null;
  rawText: string;
}

export interface InventoryItem {
  id: string;
  itemName: string;
  hsnCode: string | null;
  currentQty: number;
  unit: string | null;
  lastRate: number;
  avgCost: number;
  gstPercent: number | null;
  lowStockThreshold: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ParsedLineItem {
  id: string;
  itemName: string;
  originalItemName?: string | null;
  hsnCode: string | null;
  quantity: number;
  packMultiplier: number;
  unit: string | null;
  rate: number;
  discount: number;
  discountType: DiscountType;
  taxMode: TaxMode;
  gstPercent: number | null;
  cgstPercent: number | null;
  sgstPercent: number | null;
  igstPercent: number | null;
  lineTotal: number;
  taxableValue?: number;
  taxAmount?: number;
  confidence: number;
  guardrailFlag: GuardrailFlag;
  mergeWithId?: string | null;
  learnedRuleApplied?: boolean;
  matchCandidates?: {
    id: string;
    itemName: string;
    currentQty: number;
    unit: string | null;
    lastRate?: number;
    avgCost?: number;
  }[];
}

export interface ExtractionResult {
  invoiceId: string;
  workspaceMode?: AccountType;
  companyId?: string;
  submittedByUid?: string;
  submittedByName?: string | null;
  approvalStatus?: ApprovalStatus;
  approvedByUid?: string | null;
  rejectionNote?: string | null;
  vendorName: string | null;
  supplierGstin: string | null;
  buyerGstin: string | null;
  placeOfSupply: string | null;
  billNumber: string | null;
  billDate: string | null;
  billType: BillType;
  expenseCategory?: string | null;
  poNumber?: string | null;
  irn: string | null;
  reverseCharge: boolean;
  ewayBillRequired: boolean;
  subtotal: number | null;
  totalGst: number | null;
  freightCharges: number;
  additionalDiscount: number;
  roundOff: number;
  tdsPercent: number;
  tdsAmount: number;
  tcsAmount: number;
  advancePaid: number;
  netPayable: number;
  grandTotal: number | null;
  computedTotal: number;
  computedSubtotal?: number;
  computedTax?: number;
  taxSupplyType?: 'intra' | 'inter' | 'none';
  supplierGstinValid?: boolean | null;
  buyerGstinValid?: boolean | null;
  mathMismatch: boolean;
  status: InvoiceStatus;
  source: InvoiceSource;
  detectedLanguage: string | null;
  targetLanguage: string | null;
  paymentStatus: PaymentStatus;
  paidAmount?: number;
  balanceDue?: number;
  paymentEntries?: PaymentEntry[];
  lastPaymentMode?: PaymentMode | null;
  lastPaymentRef?: string | null;
  vendorUpiId?: string | null;
  vendorIsMsme: boolean;
  creditDays: number;
  extractionNotes: string;
  fieldDiagnostics?: FieldDiagnostic[];
  vendorRulesAppliedCount?: number;
  lineItems: ParsedLineItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface RawExtractionLine {
  item_name?: string | null;
  original_item_name?: string | null;
  name?: string | null;
  hsn_code?: string | null;
  quantity?: number | string | null;
  qty?: number | string | null;
  pack_multiplier?: number | string | null;
  unit?: string | null;
  rate?: number | string | null;
  discount?: number | string | null;
  discount_type?: string | null;
  tax_mode?: string | null;
  gst_percent?: number | string | null;
  cgst_percent?: number | string | null;
  sgst_percent?: number | string | null;
  igst_percent?: number | string | null;
  line_total?: number | string | null;
  total?: number | string | null;
  confidence?: number | string | null;
}

export interface RawExtractionPayload {
  vendor_name?: string | null;
  supplier_gstin?: string | null;
  buyer_gstin?: string | null;
  place_of_supply?: string | null;
  bill_number?: string | null;
  bill_date?: string | null;
  bill_type?: string | null;
  expense_category?: string | null;
  po_number?: string | null;
  irn?: string | null;
  reverse_charge?: boolean | null;
  subtotal?: number | string | null;
  total_gst?: number | string | null;
  freight_charges?: number | string | null;
  additional_discount?: number | string | null;
  round_off?: number | string | null;
  tds_percent?: number | string | null;
  tcs_amount?: number | string | null;
  advance_paid?: number | string | null;
  grand_total?: number | string | null;
  detected_language?: string | null;
  target_language?: string | null;
  extraction_notes?: string | null;
  line_items?: RawExtractionLine[] | string;
  items?: RawExtractionLine[] | string;
  lines?: RawExtractionLine[] | string;
}
