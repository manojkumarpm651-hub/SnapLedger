import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  computeLineBreakdown,
  computePaymentSummary,
  computeWeightedAvgCost,
  extractLearnedVendorRules,
  getInvoicePayableTotal,
  validateGstin,
} from './guardrails';
import type {
  AuditActionType,
  AuditLogEntry,
  AuthSession,
  BusinessProfile,
  BusinessTradeType,
  CompanyGstScheme,
  CompanyMember,
  CompanyProfile,
  CompanyRole,
  ExtractionResult,
  InventoryItem,
  ParsedLineItem,
  PaymentEntry,
  PaymentMode,
  PaymentStatus,
  VendorRule,
} from './types';

const LOCAL_SESSION_KEY = 'snap_v2_auth_session';
const LOCAL_COMPANIES_KEY = 'snap_v2_local_companies';
const LOCAL_MEMBERS_KEY = 'snap_v2_local_members';
const LOCAL_INVENTORY_KEY = 'snap_v2_inventory';
const LOCAL_INVOICES_KEY = 'snap_v2_invoices';
const LOCAL_LINES_KEY = 'snap_v2_line_items';
const LOCAL_VENDOR_RULES_KEY = 'snap_v2_vendor_rules';
const LOCAL_PROFILE_KEY = 'snap_v2_business_profile';
const LOCAL_AUDIT_LOGS_KEY = 'snap_v2_audit_logs';

// Strictly isolated Individual local storage namespaces (never mixed with B2B company keys)
const LOCAL_INDIV_PROFILES_KEY = 'snap_v2_indiv_profiles';
const LOCAL_INDIV_INVENTORY_KEY = 'snap_v2_indiv_inventory';
const LOCAL_INDIV_INVOICES_KEY = 'snap_v2_indiv_invoices';
const LOCAL_INDIV_LINES_KEY = 'snap_v2_indiv_lines';
const LOCAL_INDIV_AUDIT_LOGS_KEY = 'snap_v2_indiv_audit_logs';

export const DEMO_COMPANY_ID = 'comp_apex_demo';
export const DEMO_INVITE_CODE = 'APEX-2026';
export const DEMO_INDIVIDUAL_UID = 'indiv_demo_aarav';

export const TRADE_PRESETS: {
  id: BusinessTradeType;
  label: string;
  shortLabel: string;
  hint: string;
}[] = [
  { id: 'kirana', label: 'Kirana & Grocery Shop', shortLabel: 'Kirana', hint: 'Staples, oil tins, tea & provisions' },
  { id: 'hardware', label: 'Hardware & Electrical', shortLabel: 'Hardware', hint: 'Wire coils, LEDs, paint & plumbing' },
  { id: 'pharmacy', label: 'Medical & Pharmacy', shortLabel: 'Medical', hint: 'Tablets, strips, surgicals & syrup' },
  { id: 'retail', label: 'General Retail & Garments', shortLabel: 'Retail', hint: 'Apparel, footwear, accessories & bags' },
  { id: 'distributor', label: 'Local Wholesaler / Distributor', shortLabel: 'Wholesale', hint: 'Bulk cartons, B2B supply & retail stock' },
];

export const DEFAULT_DEMO_COMPANY: CompanyProfile = {
  companyId: DEMO_COMPANY_ID,
  name: 'Apex Local Traders',
  gstin: '29AABCA1234K1ZU',
  homeStateCode: '29',
  inviteCode: DEMO_INVITE_CODE,
  requireEmployeeApproval: true,
  requireStaffCodeToJoin: false,
  gstScheme: 'regular',
  tradeType: 'distributor',
  adminUid: 'local_admin_rajesh',
  createdAt: '2026-06-01T10:00:00.000Z',
};

const DEFAULT_DEMO_MEMBERS: CompanyMember[] = [
  {
    companyId: DEMO_COMPANY_ID,
    userId: 'local_admin_rajesh',
    displayName: 'Rajesh Kumar',
    email: 'rajesh@apextraders.in',
    role: 'admin',
    department: 'Owner & Accounts',
    employeeCode: 'ADM-01',
    status: 'active',
    createdAt: '2026-06-01T10:00:00.000Z',
  },
  {
    companyId: DEMO_COMPANY_ID,
    userId: 'local_emp_priya',
    displayName: 'Priya Sharma',
    email: 'priya@apextraders.in',
    role: 'employee',
    department: 'Store Counter & Receiving',
    employeeCode: 'EMP-101',
    status: 'active',
    joinedViaInviteCode: DEMO_INVITE_CODE,
    createdAt: '2026-06-02T09:30:00.000Z',
  },
];

export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  businessName: 'Apex Local Traders',
  gstin: '',
  homeStateCode: '29',
};

export function getStarterInventoryForTrade(
  tradeType: BusinessTradeType = 'kirana',
  includeGst = false,
): InventoryItem[] {
  const now = '2026-06-01T10:00:00.000Z';
  const templates: Record<
    BusinessTradeType,
    { id: string; itemName: string; hsnCode: string; currentQty: number; unit: string; rate: number; gst: number; threshold: number }[]
  > = {
    kirana: [
      { id: 'seed-atta-10kg', itemName: 'Whole Wheat Atta Bag (10kg)', hsnCode: '11010000', currentQty: 8, unit: 'BAG', rate: 420, gst: 5, threshold: 3 },
      { id: 'seed-sunflower-oil', itemName: 'Refined Sunflower Oil Tin (15L)', hsnCode: '15121910', currentQty: 4, unit: 'TIN', rate: 2250, gst: 5, threshold: 2 },
      { id: 'seed-desi-ghee', itemName: 'Pure Desi Ghee Tin (15kg)', hsnCode: '04059020', currentQty: 2, unit: 'TIN', rate: 7200, gst: 5, threshold: 2 },
      { id: 'seed-tea-500g', itemName: 'Assam Tea Pack (500g)', hsnCode: '09024020', currentQty: 1, unit: 'PKT', rate: 215, gst: 5, threshold: 4 },
    ],
    hardware: [
      { id: 'seed-copper-wire', itemName: 'Finolex FR Copper Wire Coil (90m)', hsnCode: '85441190', currentQty: 6, unit: 'COIL', rate: 950, gst: 18, threshold: 3 },
      { id: 'seed-led-bulb', itemName: '9W LED Bulb Box (Pack of 10)', hsnCode: '85395000', currentQty: 2, unit: 'BOX', rate: 1100, gst: 18, threshold: 3 },
      { id: 'seed-wall-primer', itemName: 'Exterior Wall Primer Bucket (20L)', hsnCode: '32091090', currentQty: 3, unit: 'BKT', rate: 2450, gst: 18, threshold: 2 },
    ],
    pharmacy: [
      { id: 'seed-para-500', itemName: 'Paracetamol 500mg Strip (15 Tabs)', hsnCode: '30049099', currentQty: 24, unit: 'STRIP', rate: 28, gst: 5, threshold: 10 },
      { id: 'seed-ors-pack', itemName: 'Electrolyte ORS Sachet Box (20 PCS)', hsnCode: '21069099', currentQty: 3, unit: 'BOX', rate: 360, gst: 5, threshold: 4 },
      { id: 'seed-thermometer', itemName: 'Digital Clinical Thermometer', hsnCode: '90251910', currentQty: 5, unit: 'PCS', rate: 165, gst: 18, threshold: 2 },
    ],
    retail: [
      { id: 'seed-cotton-shirt', itemName: 'Classic Cotton Formal Shirt', hsnCode: '62052000', currentQty: 12, unit: 'PCS', rate: 580, gst: 5, threshold: 4 },
      { id: 'seed-carry-bags', itemName: 'Kraft Shop Carry Bag Pack (100 PCS)', hsnCode: '48194000', currentQty: 1, unit: 'PKT', rate: 320, gst: 18, threshold: 2 },
      { id: 'seed-canvas-shoes', itemName: 'Everyday Canvas Sneakers', hsnCode: '64041990', currentQty: 6, unit: 'PAIR', rate: 690, gst: 18, threshold: 3 },
    ],
    distributor: [
      { id: 'seed-sunflower-oil', itemName: 'Refined Sunflower Oil Tin (15L)', hsnCode: '15121910', currentQty: 10, unit: 'TIN', rate: 2250, gst: 5, threshold: 4 },
      { id: 'seed-led-bulb', itemName: '9W LED Bulb Box (Pack of 10)', hsnCode: '85395000', currentQty: 2, unit: 'BOX', rate: 1100, gst: 18, threshold: 4 },
      { id: 'seed-lan-cable', itemName: 'Cat6 LAN Patch Cable Box (100m)', hsnCode: '85444999', currentQty: 5, unit: 'BOX', rate: 1800, gst: 18, threshold: 2 },
    ],
  };

  const rows = templates[tradeType] ?? templates.kirana;
  return rows.map((r) => ({
    id: r.id,
    itemName: r.itemName,
    hsnCode: includeGst ? r.hsnCode : null,
    currentQty: r.currentQty,
    unit: r.unit,
    lastRate: r.rate,
    avgCost: r.rate,
    gstPercent: includeGst ? r.gst : null,
    lowStockThreshold: r.threshold,
    createdAt: now,
    updatedAt: now,
  }));
}

const SEED_COMPANY_INVENTORY: InventoryItem[] = getStarterInventoryForTrade('distributor', true);
const SEED_INDIVIDUAL_INVENTORY: InventoryItem[] = getStarterInventoryForTrade('kirana', false);

function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function makeFirestoreId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`, prefix);
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCodeString(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function generateInviteCode(companyName: string): string {
  const prefix =
    companyName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'SNAP';
  return `${prefix}-${randomCodeString(8)}`;
}

export function generateEmployeeCode(employeeName: string): string {
  const prefix =
    employeeName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3) || 'EMP';
  return `${prefix}-${randomCodeString(5)}`;
}

function clampStr(val: string | null | undefined, max: number): string | null {
  if (val === null || val === undefined) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function loadBusinessProfile(): BusinessProfile {
  const parsed = readJson<Partial<BusinessProfile>>(LOCAL_PROFILE_KEY, DEFAULT_BUSINESS_PROFILE);
  return {
    businessName: String(parsed.businessName || DEFAULT_BUSINESS_PROFILE.businessName),
    gstin: String(parsed.gstin || '').toUpperCase().slice(0, 15),
    homeStateCode: String(parsed.homeStateCode || '29').slice(0, 2),
  };
}

export function saveBusinessProfile(profile: BusinessProfile): BusinessProfile {
  const gstCheck = profile.gstin ? validateGstin(profile.gstin) : null;
  const cleaned: BusinessProfile = {
    businessName: profile.businessName.trim() || DEFAULT_BUSINESS_PROFILE.businessName,
    gstin: profile.gstin.trim().toUpperCase().slice(0, 15),
    homeStateCode: gstCheck?.stateCode || profile.homeStateCode || '29',
  };
  writeJson(LOCAL_PROFILE_KEY, cleaned);
  return cleaned;
}

// ============================================================================
// Session Helpers
// ============================================================================

export function loadLocalSession(): AuthSession | null {
  const raw = readJson<Partial<AuthSession> | null>(LOCAL_SESSION_KEY, null);
  if (!raw || !raw.uid) return null;
  const accountType = raw.accountType || (raw.company ? 'company' : 'individual');
  return {
    mode: raw.mode === 'cloud' ? 'cloud' : 'local',
    accountType,
    uid: String(raw.uid),
    displayName: String(raw.displayName || 'User'),
    email: raw.email ?? null,
    role: accountType === 'individual' ? 'individual' : raw.role === 'admin' ? 'admin' : 'employee',
    department: String(raw.department || (accountType === 'individual' ? 'Personal Ledger' : 'Operations')),
    workspaceLabel: raw.workspaceLabel ?? null,
    tradeType: raw.tradeType,
    company:
      accountType === 'company' && raw.company
        ? {
            ...raw.company,
            requireStaffCodeToJoin: Boolean(raw.company.requireStaffCodeToJoin),
            gstScheme: raw.company.gstScheme ?? 'regular',
            tradeType: raw.company.tradeType ?? 'distributor',
          }
        : null,
  };
}

export function clearLocalSession() {
  localStorage.removeItem(LOCAL_SESSION_KEY);
}

export function saveLocalSession(session: AuthSession): AuthSession {
  writeJson(LOCAL_SESSION_KEY, session);
  return session;
}

// ============================================================================
// Individual Local & Cloud Session Helpers (Strictly Separate From Company)
// ============================================================================

interface LocalIndividualProfile {
  uid: string;
  displayName: string;
  workspaceLabel: string;
  tradeType?: BusinessTradeType;
  createdAt: string;
}

function getLocalIndividualProfiles(): LocalIndividualProfile[] {
  return readJson<LocalIndividualProfile[]>(LOCAL_INDIV_PROFILES_KEY, []);
}

export function registerLocalIndividualSession(params: {
  displayName: string;
  workspaceLabel?: string;
  tradeType?: BusinessTradeType;
}): AuthSession {
  const cleanName = params.displayName.trim().slice(0, 120) || 'Shop Owner';
  const cleanLabel = params.workspaceLabel?.trim().slice(0, 160) || 'Personal & Shop Ledger';
  const chosenTrade: BusinessTradeType = params.tradeType || 'kirana';
  const profiles = getLocalIndividualProfiles();

  const existing = profiles.find(
    (p) => p.displayName.toLowerCase() === cleanName.toLowerCase(),
  );
  const profile: LocalIndividualProfile = existing
    ? { ...existing, workspaceLabel: cleanLabel, tradeType: params.tradeType || existing.tradeType || chosenTrade }
    : {
        uid: makeFirestoreId('indiv'),
        displayName: cleanName,
        workspaceLabel: cleanLabel,
        tradeType: chosenTrade,
        createdAt: new Date().toISOString(),
      };

  const nextProfiles = existing
    ? profiles.map((p) => (p.uid === profile.uid ? profile : p))
    : [profile, ...profiles];
  writeJson(LOCAL_INDIV_PROFILES_KEY, nextProfiles);

  const invMap = readJson<Record<string, InventoryItem[]>>(LOCAL_INDIV_INVENTORY_KEY, {});
  if (!invMap[profile.uid]) {
    invMap[profile.uid] = getStarterInventoryForTrade(profile.tradeType || chosenTrade, false);
    writeJson(LOCAL_INDIV_INVENTORY_KEY, invMap);
  }

  const session: AuthSession = {
    mode: 'local',
    accountType: 'individual',
    uid: profile.uid,
    displayName: profile.displayName,
    email: null,
    role: 'individual',
    department: 'Solo Shop / Personal',
    workspaceLabel: profile.workspaceLabel,
    tradeType: profile.tradeType || chosenTrade,
    company: null,
  };
  return saveLocalSession(session);
}

export function loginLocalIndividualDemoSession(): AuthSession {
  const invMap = readJson<Record<string, InventoryItem[]>>(LOCAL_INDIV_INVENTORY_KEY, {});
  if (!invMap[DEMO_INDIVIDUAL_UID]) {
    invMap[DEMO_INDIVIDUAL_UID] = getStarterInventoryForTrade('kirana', false);
    writeJson(LOCAL_INDIV_INVENTORY_KEY, invMap);
  }
  const session: AuthSession = {
    mode: 'local',
    accountType: 'individual',
    uid: DEMO_INDIVIDUAL_UID,
    displayName: 'Aarav Patel',
    email: null,
    role: 'individual',
    department: 'Solo Shop / Personal',
    workspaceLabel: 'Aarav Kirana Store',
    tradeType: 'kirana',
    company: null,
  };
  return saveLocalSession(session);
}

export async function createOrLoadCloudIndividualSession(
  user: User,
  params?: { displayName?: string; workspaceLabel?: string; tradeType?: BusinessTradeType },
): Promise<AuthSession> {
  const profilePath = `users/${user.uid}/personalProfiles/main`;
  try {
    const existingSnap = await getDoc(doc(db, profilePath));
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      const nextName = params?.displayName?.trim().slice(0, 120) || String(data.displayName || user.displayName || 'Personal User');
      const nextLabel = params?.workspaceLabel?.trim().slice(0, 160) ?? (data.workspaceLabel || 'Personal & Shop Ledger');
      const nextTrade: BusinessTradeType = params?.tradeType || (data.tradeType as BusinessTradeType) || 'kirana';
      if (params?.displayName || params?.workspaceLabel || params?.tradeType) {
        await updateDoc(doc(db, profilePath), {
          displayName: nextName,
          workspaceLabel: nextLabel,
          tradeType: nextTrade,
          updatedAt: serverTimestamp(),
        });
      }
      return {
        mode: 'cloud',
        accountType: 'individual',
        uid: user.uid,
        displayName: nextName,
        email: user.email || null,
        role: 'individual',
        department: 'Solo Shop / Personal',
        workspaceLabel: nextLabel,
        tradeType: nextTrade,
        company: null,
      };
    }

    const displayName = (params?.displayName?.trim() || user.displayName || 'Shop Owner').slice(0, 120);
    const workspaceLabel = (params?.workspaceLabel?.trim() || 'Personal & Shop Ledger').slice(0, 160);
    const chosenTrade: BusinessTradeType = params?.tradeType || 'kirana';
    const starterItems = getStarterInventoryForTrade(chosenTrade, false);
    const batch = writeBatch(db);
    batch.set(doc(db, profilePath), {
      userId: user.uid,
      displayName,
      workspaceLabel,
      tradeType: chosenTrade,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const item of starterItems) {
      batch.set(doc(db, `users/${user.uid}/personalInventory/${item.id}`), {
        ownerId: user.uid,
        itemName: item.itemName,
        currentQty: item.currentQty,
        unit: item.unit,
        lastRate: item.lastRate,
        avgCost: item.avgCost,
        gstPercent: item.gstPercent,
        lowStockThreshold: item.lowStockThreshold,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return {
      mode: 'cloud',
      accountType: 'individual',
      uid: user.uid,
      displayName,
      email: user.email || null,
      role: 'individual',
      department: 'Solo Shop / Personal',
      workspaceLabel,
      tradeType: chosenTrade,
      company: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function updateIndividualProfile(
  user: User | null,
  session: AuthSession,
  patch: { displayName: string; workspaceLabel: string; tradeType?: BusinessTradeType },
): Promise<AuthSession> {
  const displayName = patch.displayName.trim().slice(0, 120) || session.displayName;
  const workspaceLabel = patch.workspaceLabel.trim().slice(0, 160) || 'Personal & Shop Ledger';
  const tradeType: BusinessTradeType = patch.tradeType || session.tradeType || 'kirana';
  const next: AuthSession = { ...session, displayName, workspaceLabel, tradeType };

  if (!isCloudSession(user, session)) {
    const profiles = getLocalIndividualProfiles();
    const updated = profiles.some((p) => p.uid === session.uid)
      ? profiles.map((p) =>
          p.uid === session.uid ? { ...p, displayName, workspaceLabel, tradeType } : p,
        )
      : [{ uid: session.uid, displayName, workspaceLabel, tradeType, createdAt: new Date().toISOString() }, ...profiles];
    writeJson(LOCAL_INDIV_PROFILES_KEY, updated);
    return saveLocalSession(next);
  }

  const profilePath = `users/${user.uid}/personalProfiles/main`;
  try {
    await updateDoc(doc(db, profilePath), {
      displayName,
      workspaceLabel,
      tradeType,
      updatedAt: serverTimestamp(),
    });
    return saveLocalSession(next);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }
}

// ============================================================================
// Local B2B Auth & Company Registry Helpers (Sandbox / Offline Mode)
// ============================================================================

function getLocalCompanies(): CompanyProfile[] {
  const list = readJson<CompanyProfile[]>(LOCAL_COMPANIES_KEY, []);
  if (list.length === 0) {
    writeJson(LOCAL_COMPANIES_KEY, [DEFAULT_DEMO_COMPANY]);
    return [DEFAULT_DEMO_COMPANY];
  }
  return list;
}

function saveLocalCompanies(list: CompanyProfile[]) {
  writeJson(LOCAL_COMPANIES_KEY, list);
}

function getLocalMembersMap(): Record<string, CompanyMember[]> {
  const map = readJson<Record<string, CompanyMember[]>>(LOCAL_MEMBERS_KEY, {});
  if (!map[DEMO_COMPANY_ID]) {
    const next = { ...map, [DEMO_COMPANY_ID]: DEFAULT_DEMO_MEMBERS };
    writeJson(LOCAL_MEMBERS_KEY, next);
    return next;
  }
  return map;
}

function saveLocalMembersMap(map: Record<string, CompanyMember[]>) {
  writeJson(LOCAL_MEMBERS_KEY, map);
}

export function registerLocalCompanySession(params: {
  companyName: string;
  gstin: string;
  homeStateCode: string;
  adminName: string;
  requireEmployeeApproval: boolean;
  requireStaffCodeToJoin?: boolean;
  gstScheme?: CompanyGstScheme;
  tradeType?: BusinessTradeType;
}): AuthSession {
  const companies = getLocalCompanies();
  const gstScheme: CompanyGstScheme = params.gstScheme || (params.gstin.trim() ? 'regular' : 'unregistered');
  const tradeType: BusinessTradeType = params.tradeType || 'retail';
  const cleanGstin = gstScheme === 'unregistered' ? '' : params.gstin.trim().toUpperCase().slice(0, 15);
  const gstCheck = cleanGstin ? validateGstin(cleanGstin) : null;
  const companyId = makeFirestoreId('comp');
  const adminUid = makeFirestoreId('admin');
  const inviteCode = generateInviteCode(params.companyName);

  const company: CompanyProfile = {
    companyId,
    name: params.companyName.trim().slice(0, 160),
    gstin: cleanGstin,
    homeStateCode: gstCheck?.stateCode || params.homeStateCode || '29',
    inviteCode,
    requireEmployeeApproval: params.requireEmployeeApproval,
    requireStaffCodeToJoin: Boolean(params.requireStaffCodeToJoin),
    gstScheme,
    tradeType,
    adminUid,
    createdAt: new Date().toISOString(),
  };
  saveLocalCompanies([company, ...companies]);

  const membersMap = getLocalMembersMap();
  const adminMember: CompanyMember = {
    companyId,
    userId: adminUid,
    displayName: params.adminName.trim() || 'Shop Owner / Admin',
    email: null,
    role: 'admin',
    department: 'Owner & Accounts',
    employeeCode: 'ADM-01',
    status: 'active',
    createdAt: new Date().toISOString(),
  };
  saveLocalMembersMap({ ...membersMap, [companyId]: [adminMember] });

  const invMap = readJson<Record<string, InventoryItem[]>>(LOCAL_INVENTORY_KEY, {});
  invMap[companyId] = getStarterInventoryForTrade(tradeType, gstScheme !== 'unregistered');
  writeJson(LOCAL_INVENTORY_KEY, invMap);

  const session: AuthSession = {
    mode: 'local',
    accountType: 'company',
    uid: adminUid,
    displayName: adminMember.displayName,
    email: null,
    role: 'admin',
    department: adminMember.department,
    tradeType,
    company,
  };
  return saveLocalSession(session);
}

export function joinLocalCompanyAsEmployee(params: {
  inviteCode: string;
  employeeName: string;
  department: string;
  employeeCode?: string;
}): AuthSession {
  const code = params.inviteCode.trim().toUpperCase();
  const companies = getLocalCompanies();
  const company = companies.find((c) => c.inviteCode.toUpperCase() === code);
  if (!company) {
    throw new Error(`No registered company found for invite code "${code}". Try ${DEMO_INVITE_CODE}.`);
  }

  const membersMap = getLocalMembersMap();
  const existingMembers = membersMap[company.companyId] ?? [];
  const staffCodeInput = params.employeeCode?.trim().toUpperCase();
  const nameInput = params.employeeName.trim().toLowerCase();

  if (company.requireStaffCodeToJoin && !staffCodeInput) {
    throw new Error('This company requires an Admin-assigned Staff Code to join.');
  }

  const matchedExisting = existingMembers.find((m) => {
    if (staffCodeInput && m.employeeCode?.toUpperCase() === staffCodeInput) return true;
    if (!company.requireStaffCodeToJoin && nameInput && m.displayName.toLowerCase() === nameInput) return true;
    return false;
  });

  if (company.requireStaffCodeToJoin && !matchedExisting) {
    throw new Error(
      `Staff Code "${staffCodeInput}" was not found for ${company.name}. Ask your Company Admin to issue an active Staff Code first.`,
    );
  }

  if (matchedExisting?.status === 'disabled') {
    throw new Error('This employee account has been disabled by your Company Admin.');
  }

  const member: CompanyMember = matchedExisting ?? {
    companyId: company.companyId,
    userId: makeFirestoreId('emp'),
    displayName: params.employeeName.trim().slice(0, 120) || 'Store Employee',
    email: null,
    role: 'employee',
    department: params.department.trim().slice(0, 64) || 'Receiving & Stock',
    employeeCode: staffCodeInput || generateEmployeeCode(params.employeeName || 'EMP'),
    status: 'active',
    joinedViaInviteCode: company.inviteCode,
    joinedViaStaffCode: staffCodeInput || null,
    createdAt: new Date().toISOString(),
  };

  if (!matchedExisting) {
    saveLocalMembersMap({
      ...membersMap,
      [company.companyId]: [...existingMembers, member],
    });
  }

  const session: AuthSession = {
    mode: 'local',
    accountType: 'company',
    uid: member.userId,
    displayName: member.displayName,
    email: member.email,
    role: member.role,
    department: member.department,
    company,
  };
  return saveLocalSession(session);
}

export function loginLocalDemoSession(role: CompanyRole): AuthSession {
  const companies = getLocalCompanies();
  const company = companies.find((c) => c.companyId === DEMO_COMPANY_ID) || DEFAULT_DEMO_COMPANY;
  const membersMap = getLocalMembersMap();
  const members = membersMap[company.companyId] || DEFAULT_DEMO_MEMBERS;
  const chosen = members.find((m) => m.role === role) || members[0];

  const invMap = readJson<Record<string, InventoryItem[]>>(LOCAL_INVENTORY_KEY, {});
  if (!invMap[company.companyId]) {
    invMap[company.companyId] = SEED_COMPANY_INVENTORY;
    writeJson(LOCAL_INVENTORY_KEY, invMap);
  }

  const session: AuthSession = {
    mode: 'local',
    accountType: 'company',
    uid: chosen.userId,
    displayName: chosen.displayName,
    email: chosen.email,
    role: chosen.role,
    department: chosen.department,
    company,
  };
  return saveLocalSession(session);
}

// ============================================================================
// Cloud B2B Auth & Company Registry Helpers (Firebase Firestore + Auth)
// ============================================================================

function isCloudSession(user: User | null, session: AuthSession | null): user is User {
  return Boolean(session?.mode === 'cloud' && user && user.uid && user.emailVerified);
}

export async function fetchUserCloudSessions(user: User): Promise<AuthSession[]> {
  if (!user.emailVerified) return [];
  const path = `users/${user.uid}/memberships`;
  try {
    const sessions: AuthSession[] = [];

    // 1. Check if user has a personal Individual Cloud profile
    const indivSnap = await getDoc(doc(db, `users/${user.uid}/personalProfiles/main`));
    if (indivSnap.exists()) {
      const p = indivSnap.data();
      sessions.push({
        mode: 'cloud',
        accountType: 'individual',
        uid: user.uid,
        displayName: String(p.displayName || user.displayName || 'Personal User'),
        email: user.email || null,
        role: 'individual',
        department: 'Solo Shop / Personal',
        workspaceLabel: p.workspaceLabel ?? 'Personal & Shop Ledger',
        tradeType: (p.tradeType as BusinessTradeType) || 'kirana',
        company: null,
      });
    }

    // 2. Load Company workspace memberships
    const q = query(collection(db, path), limit(20));
    const snap = await getDocs(q);
    for (const linkDoc of snap.docs) {
      const link = linkDoc.data();
      if (link.status !== 'active') continue;
      const compId = String(link.companyId);
      const compSnap = await getDoc(doc(db, `companies/${compId}`));
      if (!compSnap.exists()) continue;
      const c = compSnap.data();
      const memSnap = await getDoc(doc(db, `companies/${compId}/members/${user.uid}`));
      if (!memSnap.exists() || memSnap.data().status !== 'active') continue;
      const m = memSnap.data();
      const gstScheme = (c.gstScheme as CompanyGstScheme) || (c.gstin ? 'regular' : 'unregistered');
      const tradeType = (c.tradeType as BusinessTradeType) || 'distributor';
      sessions.push({
        mode: 'cloud',
        accountType: 'company',
        uid: user.uid,
        displayName: String(m.displayName || user.displayName || 'Team Member'),
        email: user.email || null,
        role: m.role === 'admin' ? 'admin' : 'employee',
        department: String(m.department || 'Store Counter'),
        tradeType,
        company: {
          companyId: compId,
          name: String(c.name),
          gstin: String(c.gstin || ''),
          homeStateCode: String(c.homeStateCode || '29'),
          inviteCode: String(c.inviteCode),
          requireEmployeeApproval: Boolean(c.requireEmployeeApproval),
          requireStaffCodeToJoin: Boolean(c.requireStaffCodeToJoin),
          gstScheme,
          tradeType,
          adminUid: String(c.adminUid),
        },
      });
    }
    return sessions;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function registerCloudCompany(
  user: User,
  params: {
    companyName: string;
    gstin: string;
    homeStateCode: string;
    adminName: string;
    requireEmployeeApproval: boolean;
    requireStaffCodeToJoin?: boolean;
    gstScheme?: CompanyGstScheme;
    tradeType?: BusinessTradeType;
  },
): Promise<AuthSession> {
  const companyId = makeFirestoreId('comp');
  const inviteCode = sanitizeId(generateInviteCode(params.companyName), 'CODE');
  const gstScheme: CompanyGstScheme = params.gstScheme || (params.gstin.trim() ? 'regular' : 'unregistered');
  const tradeType: BusinessTradeType = params.tradeType || 'retail';
  const cleanGstin = gstScheme === 'unregistered' ? '' : params.gstin.trim().toUpperCase().slice(0, 15);
  const gstCheck = cleanGstin ? validateGstin(cleanGstin) : null;
  const homeStateCode = (gstCheck?.stateCode || params.homeStateCode || '29').slice(0, 2);
  const cleanName = params.companyName.trim().slice(0, 160);
  const displayName = (params.adminName.trim() || user.displayName || 'Shop Owner / Admin').slice(0, 120);
  const starterItems = getStarterInventoryForTrade(tradeType, gstScheme !== 'unregistered');
  const requireStaffCode = Boolean(params.requireStaffCodeToJoin);

  const compPath = `companies/${companyId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, compPath), {
      companyId,
      name: cleanName,
      gstin: cleanGstin || null,
      homeStateCode,
      adminUid: user.uid,
      inviteCode,
      requireEmployeeApproval: params.requireEmployeeApproval,
      requireStaffCodeToJoin: requireStaffCode,
      gstScheme,
      tradeType,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `companies/${companyId}/members/${user.uid}`), {
      companyId,
      userId: user.uid,
      displayName,
      email: user.email || null,
      role: 'admin',
      department: 'Owner & Accounts',
      status: 'active',
      joinedViaInviteCode: null,
      joinedViaStaffCode: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `inviteCodes/${inviteCode}`), {
      inviteCode,
      companyId,
      companyName: cleanName,
      active: true,
      requireStaffCodeToJoin: requireStaffCode,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `users/${user.uid}/memberships/${companyId}`), {
      userId: user.uid,
      companyId,
      companyName: cleanName,
      role: 'admin',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const item of starterItems) {
      batch.set(doc(db, `companies/${companyId}/inventory/${item.id}`), {
        companyId,
        ownerId: user.uid,
        itemName: item.itemName,
        hsnCode: item.hsnCode,
        currentQty: item.currentQty,
        unit: item.unit,
        lastRate: item.lastRate,
        avgCost: item.avgCost,
        gstPercent: item.gstPercent,
        lowStockThreshold: item.lowStockThreshold,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      mode: 'cloud',
      accountType: 'company',
      uid: user.uid,
      displayName,
      email: user.email || null,
      role: 'admin',
      department: 'Owner & Accounts',
      tradeType,
      company: {
        companyId,
        name: cleanName,
        gstin: cleanGstin,
        homeStateCode,
        inviteCode,
        requireEmployeeApproval: params.requireEmployeeApproval,
        requireStaffCodeToJoin: requireStaffCode,
        gstScheme,
        tradeType,
        adminUid: user.uid,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, compPath);
  }
}

export async function joinCloudCompanyAsEmployee(
  user: User,
  params: { inviteCode: string; employeeName: string; department: string; employeeCode?: string },
): Promise<AuthSession> {
  const code = sanitizeId(params.inviteCode.trim().toUpperCase(), 'BAD');
  const invitePath = `inviteCodes/${code}`;
  try {
    const inviteSnap = await getDoc(doc(db, invitePath));
    if (!inviteSnap.exists() || !inviteSnap.data().active) {
      throw new Error(`Invalid or inactive Company Invite Code (${code}).`);
    }
    const inviteData = inviteSnap.data();
    const companyId = String(inviteData.companyId);

    let displayName = (params.employeeName.trim() || user.displayName || 'Employee').slice(0, 120);
    let department = (params.department.trim() || 'Warehouse & Receiving').slice(0, 64);

    // Optional or policy-required Admin pre-created Staff Code lookup
    const cleanStaffCode = params.employeeCode?.trim()
      ? sanitizeId(params.employeeCode.trim().toUpperCase(), '')
      : '';
    if (inviteData.requireStaffCodeToJoin && !cleanStaffCode) {
      throw new Error('This company requires an Admin-assigned Staff Code to join.');
    }

    let rosterSlotPath: string | null = null;
    if (cleanStaffCode) {
      rosterSlotPath = `companies/${companyId}/staffRoster/${cleanStaffCode}`;
      const slotSnap = await getDoc(doc(db, rosterSlotPath));
      if (!slotSnap.exists()) {
        throw new Error(`Staff Code "${cleanStaffCode}" was not found for this company.`);
      }
      const slot = slotSnap.data();
      if (slot.status === 'disabled') {
        throw new Error(`Staff Code "${cleanStaffCode}" has been disabled by the Company Admin.`);
      }
      if (slot.claimedByUid && slot.claimedByUid !== user.uid) {
        throw new Error(`Staff Code "${cleanStaffCode}" is already claimed by another user.`);
      }
      displayName = String(slot.displayName || displayName).slice(0, 120);
      department = String(slot.department || department).slice(0, 64);
    }

    const existingMemberSnap = await getDoc(doc(db, `companies/${companyId}/members/${user.uid}`));
    if (!existingMemberSnap.exists()) {
      const batch = writeBatch(db);
      batch.set(doc(db, `companies/${companyId}/members/${user.uid}`), {
        companyId,
        userId: user.uid,
        displayName,
        email: user.email || null,
        role: 'employee',
        department,
        status: 'active',
        joinedViaInviteCode: code,
        joinedViaStaffCode: cleanStaffCode || null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, `users/${user.uid}/memberships/${companyId}`), {
        userId: user.uid,
        companyId,
        companyName: String(inviteData.companyName),
        role: 'employee',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (rosterSlotPath) {
        batch.update(doc(db, rosterSlotPath), {
          claimedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (commitErr) {
        if (
          !cleanStaffCode &&
          commitErr instanceof Error &&
          commitErr.message.toLowerCase().includes('permission')
        ) {
          throw new Error('This company requires an Admin-assigned Staff Code to join.');
        }
        throw commitErr;
      }
    } else if (existingMemberSnap.data().status === 'disabled') {
      throw new Error('Your access to this company has been disabled by the Admin.');
    }

    const compSnap = await getDoc(doc(db, `companies/${companyId}`));
    const c = compSnap.data() || {};
    const memSnap = await getDoc(doc(db, `companies/${companyId}/members/${user.uid}`));
    const m = memSnap.data() || {};
    const gstScheme = (c.gstScheme as CompanyGstScheme) || (c.gstin ? 'regular' : 'unregistered');
    const tradeType = (c.tradeType as BusinessTradeType) || 'distributor';

    return {
      mode: 'cloud',
      accountType: 'company',
      uid: user.uid,
      displayName: String(m.displayName || displayName),
      email: user.email || null,
      role: m.role === 'admin' ? 'admin' : 'employee',
      department: String(m.department || department),
      tradeType,
      company: {
        companyId,
        name: String(c.name || inviteData.companyName),
        gstin: String(c.gstin || ''),
        homeStateCode: String(c.homeStateCode || '29'),
        inviteCode: String(c.inviteCode || code),
        requireEmployeeApproval: Boolean(c.requireEmployeeApproval),
        requireStaffCodeToJoin: Boolean(c.requireStaffCodeToJoin),
        gstScheme,
        tradeType,
        adminUid: String(c.adminUid || ''),
      },
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Invalid or inactive') ||
        error.message.includes('Staff Code') ||
        error.message.includes('disabled'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, invitePath);
  }
}

// ============================================================================
// Company Admin Staff Management (Create, Modify, Disable, Remove Employees)
// ============================================================================

export async function createCompanyEmployee(
  user: User | null,
  session: AuthSession,
  params: {
    displayName: string;
    department: string;
    employeeCode?: string;
    email?: string;
    role?: CompanyRole;
  },
): Promise<CompanyMember> {
  if (session.accountType !== 'company' || !session.company || session.role !== 'admin') {
    throw new Error('Only a Company Admin can create employee records.');
  }
  const companyId = session.company.companyId;
  const cleanName = params.displayName.trim().slice(0, 120);
  if (!cleanName) throw new Error('Employee name is required.');
  const cleanDept = params.department.trim().slice(0, 64) || 'Receiving & Warehouse';
  const staffCode = sanitizeId(
    (params.employeeCode?.trim() || generateEmployeeCode(cleanName)).toUpperCase(),
    'EMP',
  ).slice(0, 64);

  if (!isCloudSession(user, session)) {
    const membersMap = getLocalMembersMap();
    const list = membersMap[companyId] ?? [];
    if (list.some((m) => m.employeeCode?.toUpperCase() === staffCode)) {
      throw new Error(`Employee code "${staffCode}" already exists.`);
    }
    const created: CompanyMember = {
      companyId,
      userId: makeFirestoreId('emp'),
      displayName: cleanName,
      email: clampStr(params.email, 160),
      role: params.role === 'admin' ? 'admin' : 'employee',
      department: cleanDept,
      employeeCode: staffCode,
      status: 'active',
      joinedViaInviteCode: session.company.inviteCode,
      createdAt: new Date().toISOString(),
    };
    saveLocalMembersMap({ ...membersMap, [companyId]: [...list, created] });
    await appendAuditLog(null, session, {
      action: 'staff_changed',
      targetId: created.userId,
      summary: `Created staff ${cleanName} (${staffCode}) in ${cleanDept}`,
    });
    return created;
  }

  const slotPath = `companies/${companyId}/staffRoster/${staffCode}`;
  try {
    const existing = await getDoc(doc(db, slotPath));
    if (existing.exists()) {
      throw new Error(`Staff Code "${staffCode}" already exists.`);
    }
    await setDoc(doc(db, slotPath), {
      companyId,
      staffCode,
      displayName: cleanName,
      department: cleanDept,
      role: 'employee',
      status: 'active',
      claimedByUid: null,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await appendAuditLog(user, session, {
      action: 'staff_changed',
      targetId: staffCode,
      summary: `Created pre-authorized Staff Code ${staffCode} for ${cleanName} (${cleanDept})`,
    });
    return {
      companyId,
      userId: staffCode,
      displayName: cleanName,
      email: null,
      role: 'employee',
      department: cleanDept,
      employeeCode: staffCode,
      status: 'active',
      isPendingInvite: true,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) throw error;
    handleFirestoreError(error, OperationType.WRITE, slotPath);
  }
}

export async function updateCompanyEmployee(
  user: User | null,
  session: AuthSession,
  memberId: string,
  patch: {
    displayName: string;
    department: string;
    role: CompanyRole;
    status: 'active' | 'disabled';
    employeeCode?: string | null;
    isPendingInvite?: boolean;
  },
): Promise<void> {
  if (session.accountType !== 'company' || !session.company || session.role !== 'admin') {
    throw new Error('Only a Company Admin can modify employee records.');
  }
  const companyId = session.company.companyId;
  const cleanName = patch.displayName.trim().slice(0, 120);
  if (!cleanName) throw new Error('Employee name cannot be empty.');
  const cleanDept = patch.department.trim().slice(0, 64) || 'Operations';
  const safeRole: CompanyRole =
    memberId === session.uid ? 'admin' : patch.role === 'admin' ? 'admin' : 'employee';

  if (!isCloudSession(user, session)) {
    const membersMap = getLocalMembersMap();
    membersMap[companyId] = (membersMap[companyId] ?? []).map((m) =>
      m.userId === memberId
        ? {
            ...m,
            displayName: cleanName,
            department: cleanDept,
            role: safeRole,
            status: memberId === session.uid ? 'active' : patch.status,
            employeeCode: patch.employeeCode?.trim().toUpperCase() || m.employeeCode || null,
          }
        : m,
    );
    saveLocalMembersMap(membersMap);
    await appendAuditLog(null, session, {
      action: 'staff_changed',
      targetId: memberId,
      summary: `Updated staff ${cleanName} (${safeRole}, ${memberId === session.uid ? 'active' : patch.status})`,
    });
    return;
  }

  if (patch.isPendingInvite) {
    const slotPath = `companies/${companyId}/staffRoster/${memberId}`;
    try {
      await updateDoc(doc(db, slotPath), {
        displayName: cleanName,
        department: cleanDept,
        role: safeRole,
        status: patch.status,
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog(user, session, {
        action: 'staff_changed',
        targetId: memberId,
        summary: `Updated pending Staff Code ${memberId} (${cleanName}, ${patch.status})`,
      });
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, slotPath);
    }
  }

  const memberPath = `companies/${companyId}/members/${memberId}`;
  try {
    await updateDoc(doc(db, memberPath), {
      displayName: cleanName,
      department: cleanDept,
      role: safeRole,
      status: memberId === session.uid ? 'active' : patch.status,
      updatedAt: serverTimestamp(),
    });
    await appendAuditLog(user, session, {
      action: 'staff_changed',
      targetId: memberId,
      summary: `Updated member ${cleanName} (${safeRole}, ${memberId === session.uid ? 'active' : patch.status})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, memberPath);
  }
}

export async function removeCompanyEmployee(
  user: User | null,
  session: AuthSession,
  memberId: string,
  options?: { isPendingInvite?: boolean },
): Promise<void> {
  if (session.accountType !== 'company' || !session.company || session.role !== 'admin') {
    throw new Error('Only a Company Admin can remove employee records.');
  }
  if (memberId === session.uid) {
    throw new Error('You cannot remove your own active Admin account.');
  }
  const companyId = session.company.companyId;
  if (!isCloudSession(user, session)) {
    const membersMap = getLocalMembersMap();
    membersMap[companyId] = (membersMap[companyId] ?? []).filter((m) => m.userId !== memberId);
    saveLocalMembersMap(membersMap);
    await appendAuditLog(null, session, {
      action: 'staff_changed',
      targetId: memberId,
      summary: `Removed staff record ${memberId}`,
    });
    return;
  }
  const path = options?.isPendingInvite
    ? `companies/${companyId}/staffRoster/${memberId}`
    : `companies/${companyId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, path));
    await appendAuditLog(user, session, {
      action: 'staff_changed',
      targetId: memberId,
      summary: `Removed ${options?.isPendingInvite ? 'pending Staff Code' : 'team member'} ${memberId}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Inventory, Invoices, Members & Vendor Rules (Cleanly Branched by AccountType)
// ============================================================================

function readLocalCompanyInventory(companyId: string): InventoryItem[] {
  const map = readJson<Record<string, InventoryItem[]>>(LOCAL_INVENTORY_KEY, {});
  if (!map[companyId]) {
    map[companyId] = SEED_COMPANY_INVENTORY;
    writeJson(LOCAL_INVENTORY_KEY, map);
  }
  return map[companyId].map((item) => ({
    ...item,
    avgCost: Number(item.avgCost ?? item.lastRate ?? 0),
  }));
}

function writeLocalCompanyInventory(companyId: string, items: InventoryItem[]) {
  const map = readJson<Record<string, InventoryItem[]>>(LOCAL_INVENTORY_KEY, {});
  map[companyId] = items;
  writeJson(LOCAL_INVENTORY_KEY, map);
}

function readLocalIndividualInventory(uid: string): InventoryItem[] {
  const map = readJson<Record<string, InventoryItem[]>>(LOCAL_INDIV_INVENTORY_KEY, {});
  if (!map[uid]) {
    map[uid] = SEED_INDIVIDUAL_INVENTORY;
    writeJson(LOCAL_INDIV_INVENTORY_KEY, map);
  }
  return map[uid].map((item) => ({
    ...item,
    hsnCode: null,
    avgCost: Number(item.avgCost ?? item.lastRate ?? 0),
  }));
}

function writeLocalIndividualInventory(uid: string, items: InventoryItem[]) {
  const map = readJson<Record<string, InventoryItem[]>>(LOCAL_INDIV_INVENTORY_KEY, {});
  map[uid] = items;
  writeJson(LOCAL_INDIV_INVENTORY_KEY, map);
}

function readLocalCompanyInvoices(companyId: string): ExtractionResult[] {
  const map = readJson<Record<string, ExtractionResult[]>>(LOCAL_INVOICES_KEY, {});
  const list = Array.isArray(map[companyId]) ? map[companyId] : [];
  return list.map((inv) => {
    const merged: ExtractionResult = {
      workspaceMode: 'company',
      billType: 'Tax Invoice',
      supplierGstin: null,
      buyerGstin: null,
      placeOfSupply: null,
      irn: null,
      reverseCharge: false,
      ewayBillRequired: false,
      freightCharges: 0,
      additionalDiscount: 0,
      roundOff: 0,
      tdsPercent: 0,
      tdsAmount: 0,
      tcsAmount: 0,
      advancePaid: 0,
      netPayable: Number(inv.computedTotal ?? 0),
      detectedLanguage: null,
      targetLanguage: 'English',
      paymentStatus: 'Unpaid',
      approvalStatus: 'Approved',
      vendorIsMsme: false,
      creditDays: 45,
      ...inv,
    };
    const paySummary = computePaymentSummary(
      getInvoicePayableTotal(merged),
      merged.paymentEntries,
      merged.paymentStatus,
      merged.paidAmount,
    );
    return {
      ...merged,
      paymentStatus: paySummary.paymentStatus,
      paidAmount: paySummary.paidAmount,
      balanceDue: paySummary.balanceDue,
      paymentEntries: Array.isArray(merged.paymentEntries) ? merged.paymentEntries : [],
    };
  });
}

function writeLocalCompanyInvoices(companyId: string, invoices: ExtractionResult[]) {
  const map = readJson<Record<string, ExtractionResult[]>>(LOCAL_INVOICES_KEY, {});
  map[companyId] = invoices;
  writeJson(LOCAL_INVOICES_KEY, map);
}

function readLocalIndividualInvoices(uid: string): ExtractionResult[] {
  const map = readJson<Record<string, ExtractionResult[]>>(LOCAL_INDIV_INVOICES_KEY, {});
  const list = Array.isArray(map[uid]) ? map[uid] : [];
  return list.map((inv) => {
    const merged: ExtractionResult = {
      workspaceMode: 'individual',
      billType: 'Quotation / Cash Memo',
      supplierGstin: null,
      buyerGstin: null,
      placeOfSupply: null,
      irn: null,
      reverseCharge: false,
      ewayBillRequired: false,
      freightCharges: 0,
      additionalDiscount: 0,
      roundOff: 0,
      tdsPercent: 0,
      tdsAmount: 0,
      tcsAmount: 0,
      advancePaid: 0,
      netPayable: Number(inv.computedTotal ?? 0),
      detectedLanguage: null,
      targetLanguage: 'English',
      paymentStatus: 'Unpaid',
      approvalStatus: 'Approved',
      vendorIsMsme: false,
      creditDays: 45,
      ...inv,
    };
    const paySummary = computePaymentSummary(
      getInvoicePayableTotal(merged),
      merged.paymentEntries,
      merged.paymentStatus,
      merged.paidAmount,
    );
    return {
      ...merged,
      paymentStatus: paySummary.paymentStatus,
      paidAmount: paySummary.paidAmount,
      balanceDue: paySummary.balanceDue,
      paymentEntries: Array.isArray(merged.paymentEntries) ? merged.paymentEntries : [],
    };
  });
}

function writeLocalIndividualInvoices(uid: string, invoices: ExtractionResult[]) {
  const map = readJson<Record<string, ExtractionResult[]>>(LOCAL_INDIV_INVOICES_KEY, {});
  map[uid] = invoices;
  writeJson(LOCAL_INDIV_INVOICES_KEY, map);
}

function readLocalLinesMap(isIndividual = false): Record<string, ParsedLineItem[]> {
  return readJson<Record<string, ParsedLineItem[]>>(
    isIndividual ? LOCAL_INDIV_LINES_KEY : LOCAL_LINES_KEY,
    {},
  );
}

function writeLocalLinesMap(map: Record<string, ParsedLineItem[]>, isIndividual = false) {
  writeJson(isIndividual ? LOCAL_INDIV_LINES_KEY : LOCAL_LINES_KEY, map);
}

function readLocalVendorRules(companyId: string): VendorRule[] {
  const map = readJson<Record<string, VendorRule[]>>(LOCAL_VENDOR_RULES_KEY, {});
  return Array.isArray(map[companyId]) ? map[companyId] : [];
}

function writeLocalVendorRules(companyId: string, rules: VendorRule[]) {
  const map = readJson<Record<string, VendorRule[]>>(LOCAL_VENDOR_RULES_KEY, {});
  map[companyId] = rules;
  writeJson(LOCAL_VENDOR_RULES_KEY, map);
}

function readLocalAuditLogs(workspaceId: string, isIndividual = false): AuditLogEntry[] {
  const key = isIndividual ? LOCAL_INDIV_AUDIT_LOGS_KEY : LOCAL_AUDIT_LOGS_KEY;
  const map = readJson<Record<string, AuditLogEntry[]>>(key, {});
  return Array.isArray(map[workspaceId]) ? map[workspaceId] : [];
}

function writeLocalAuditLogs(workspaceId: string, logs: AuditLogEntry[], isIndividual = false) {
  const key = isIndividual ? LOCAL_INDIV_AUDIT_LOGS_KEY : LOCAL_AUDIT_LOGS_KEY;
  const map = readJson<Record<string, AuditLogEntry[]>>(key, {});
  map[workspaceId] = logs.slice(0, 200);
  writeJson(key, map);
}

async function appendAuditLog(
  user: User | null,
  session: AuthSession,
  params: {
    action: AuditActionType;
    targetId?: string | null;
    summary: string;
  },
): Promise<void> {
  const isIndividual = session.accountType === 'individual';
  const workspaceId = isIndividual ? session.uid : session.company?.companyId || '';
  if (!workspaceId) return;

  const logId = makeFirestoreId('aud');
  const actorName = (session.displayName || 'User').trim().slice(0, 120) || 'User';
  const cleanSummary = params.summary.trim().slice(0, 240) || 'Workspace activity logged';
  const cleanTarget = clampStr(params.targetId, 128);
  const nowIso = new Date().toISOString();

  if (!isCloudSession(user, session)) {
    const entry: AuditLogEntry = {
      id: logId,
      workspaceId,
      actorUid: session.uid,
      actorName,
      actorRole: session.role,
      action: params.action,
      targetId: cleanTarget,
      summary: cleanSummary,
      createdAt: nowIso,
    };
    const existing = readLocalAuditLogs(workspaceId, isIndividual);
    writeLocalAuditLogs(workspaceId, [entry, ...existing], isIndividual);
    return;
  }

  const path = isIndividual
    ? `users/${user.uid}/personalAuditLogs/${logId}`
    : `companies/${workspaceId}/auditLogs/${logId}`;
  try {
    await setDoc(doc(db, path), {
      workspaceId,
      actorUid: user.uid,
      actorName,
      actorRole: session.role,
      action: params.action,
      targetId: cleanTarget,
      summary: cleanSummary,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export async function logPinChangeAudit(
  user: User | null,
  session: AuthSession | null,
  summary: string,
): Promise<void> {
  if (!session) return;
  await appendAuditLog(user, session, {
    action: 'security_pin_changed',
    targetId: session.accountType === 'company' ? session.company?.companyId : session.uid,
    summary,
  });
}

export async function fetchAuditLogs(
  user: User | null,
  session: AuthSession | null,
): Promise<AuditLogEntry[]> {
  if (!session) return [];
  const isIndividual = session.accountType === 'individual';
  if (!isIndividual && session.role !== 'admin') {
    return [];
  }
  const workspaceId = isIndividual ? session.uid : session.company?.companyId || '';
  if (!workspaceId) return [];

  if (!isCloudSession(user, session)) {
    return readLocalAuditLogs(workspaceId, isIndividual);
  }

  const path = isIndividual
    ? `users/${user.uid}/personalAuditLogs`
    : `companies/${workspaceId}/auditLogs`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        workspaceId: String(data.workspaceId || workspaceId),
        actorUid: String(data.actorUid || ''),
        actorName: String(data.actorName || 'User'),
        actorRole: (data.actorRole as AuthSession['role']) || 'individual',
        action: (data.action as AuditActionType) || 'bill_confirmed',
        targetId: data.targetId ?? null,
        summary: String(data.summary || ''),
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchInventory(
  user: User | null,
  session: AuthSession | null,
): Promise<InventoryItem[]> {
  if (!session) return [];

  if (session.accountType === 'individual') {
    if (!isCloudSession(user, session)) {
      return readLocalIndividualInventory(session.uid);
    }
    const path = `users/${user.uid}/personalInventory`;
    try {
      const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(200));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        const lastRate = Number(data.lastRate ?? 0);
        return {
          id: d.id,
          itemName: String(data.itemName ?? ''),
          hsnCode: null,
          currentQty: Number(data.currentQty ?? 0),
          unit: data.unit ?? 'PCS',
          lastRate,
          avgCost: Number(data.avgCost ?? lastRate),
          gstPercent: data.gstPercent == null ? null : Number(data.gstPercent),
          lowStockThreshold: Number(data.lowStockThreshold ?? 2),
          createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? undefined,
          updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? undefined,
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  const companyId = session.company!.companyId;
  if (!isCloudSession(user, session)) {
    return readLocalCompanyInventory(companyId);
  }
  const path = `companies/${companyId}/inventory`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const lastRate = Number(data.lastRate ?? 0);
      return {
        id: d.id,
        itemName: String(data.itemName ?? ''),
        hsnCode: data.hsnCode ?? null,
        currentQty: Number(data.currentQty ?? 0),
        unit: data.unit ?? 'PCS',
        lastRate,
        avgCost: Number(data.avgCost ?? lastRate),
        gstPercent: data.gstPercent == null ? null : Number(data.gstPercent),
        lowStockThreshold: Number(data.lowStockThreshold ?? 2),
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? undefined,
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchInvoices(
  user: User | null,
  session: AuthSession | null,
): Promise<ExtractionResult[]> {
  if (!session) return [];

  if (session.accountType === 'individual') {
    if (!isCloudSession(user, session)) {
      return readLocalIndividualInvoices(session.uid);
    }
    const path = `users/${user.uid}/personalInvoices`;
    try {
      const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        const computedTotal = Number(data.computedTotal ?? 0);
        const paymentEntries: PaymentEntry[] = Array.isArray(data.paymentEntries)
          ? data.paymentEntries
          : [];
        const rawStatus: PaymentStatus =
          data.paymentStatus === 'Paid' || data.paymentStatus === 'Partial'
            ? data.paymentStatus
            : 'Unpaid';
        const paySummary = computePaymentSummary(
          computedTotal,
          paymentEntries,
          rawStatus,
          data.paidAmount == null ? null : Number(data.paidAmount),
        );
        return {
          invoiceId: d.id,
          workspaceMode: 'individual',
          approvalStatus: 'Approved',
          vendorName: data.vendorName ?? null,
          supplierGstin: null,
          buyerGstin: null,
          placeOfSupply: null,
          billNumber: data.billNumber ?? null,
          billDate: data.billDate ?? null,
          billType: 'Quotation / Cash Memo',
          expenseCategory: data.expenseCategory ?? 'General Stock',
          poNumber: null,
          irn: null,
          reverseCharge: false,
          ewayBillRequired: false,
          subtotal: data.subtotal == null ? null : Number(data.subtotal),
          totalGst: data.totalGst == null ? null : Number(data.totalGst),
          freightCharges: Number(data.freightCharges ?? 0),
          additionalDiscount: Number(data.additionalDiscount ?? 0),
          roundOff: 0,
          tdsPercent: 0,
          tdsAmount: 0,
          tcsAmount: 0,
          advancePaid: 0,
          netPayable: computedTotal,
          grandTotal: data.grandTotal == null ? null : Number(data.grandTotal),
          computedTotal,
          mathMismatch: Boolean(data.mathMismatch),
          status: data.status ?? 'Confirmed',
          source: data.source ?? 'ai_scan',
          detectedLanguage: data.detectedLanguage ?? null,
          targetLanguage: data.targetLanguage ?? 'English',
          paymentStatus: paySummary.paymentStatus,
          paidAmount: paySummary.paidAmount,
          balanceDue: paySummary.balanceDue,
          paymentEntries,
          lastPaymentMode: data.lastPaymentMode ?? null,
          lastPaymentRef: data.lastPaymentRef ?? null,
          vendorUpiId: data.vendorUpiId ?? null,
          vendorIsMsme: false,
          creditDays: 45,
          extractionNotes: String(data.extractionNotes ?? ''),
          lineItems: [],
          createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? undefined,
          updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? undefined,
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  const companyId = session.company!.companyId;
  if (!isCloudSession(user, session)) {
    return readLocalCompanyInvoices(companyId);
  }
  const path = `companies/${companyId}/invoices`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const netPayable = Number(data.netPayable ?? data.computedTotal ?? 0);
      const paymentEntries: PaymentEntry[] = Array.isArray(data.paymentEntries)
        ? data.paymentEntries
        : [];
      const rawStatus: PaymentStatus =
        data.paymentStatus === 'Paid' || data.paymentStatus === 'Partial'
          ? data.paymentStatus
          : 'Unpaid';
      const paySummary = computePaymentSummary(
        netPayable,
        paymentEntries,
        rawStatus,
        data.paidAmount == null ? null : Number(data.paidAmount),
      );
      return {
        invoiceId: d.id,
        workspaceMode: 'company',
        companyId,
        submittedByUid: data.submittedByUid ?? '',
        submittedByName: data.submittedByName ?? null,
        approvalStatus: data.approvalStatus ?? 'Approved',
        approvedByUid: data.approvedByUid ?? null,
        rejectionNote: data.rejectionNote ?? null,
        vendorName: data.vendorName ?? null,
        supplierGstin: data.supplierGstin ?? null,
        buyerGstin: data.buyerGstin ?? null,
        placeOfSupply: data.placeOfSupply ?? null,
        billNumber: data.billNumber ?? null,
        billDate: data.billDate ?? null,
        billType: data.billType ?? 'Tax Invoice',
        expenseCategory: data.expenseCategory ?? 'General Stock',
        poNumber: data.poNumber ?? null,
        irn: data.irn ?? null,
        reverseCharge: Boolean(data.reverseCharge),
        ewayBillRequired: Boolean(data.ewayBillRequired),
        subtotal: data.subtotal == null ? null : Number(data.subtotal),
        totalGst: data.totalGst == null ? null : Number(data.totalGst),
        freightCharges: Number(data.freightCharges ?? 0),
        additionalDiscount: Number(data.additionalDiscount ?? 0),
        roundOff: Number(data.roundOff ?? 0),
        tdsPercent: Number(data.tdsPercent ?? 0),
        tdsAmount: Number(data.tdsAmount ?? 0),
        tcsAmount: Number(data.tcsAmount ?? 0),
        advancePaid: Number(data.advancePaid ?? 0),
        netPayable,
        grandTotal: data.grandTotal == null ? null : Number(data.grandTotal),
        computedTotal: Number(data.computedTotal ?? 0),
        mathMismatch: Boolean(data.mathMismatch),
        status: data.status ?? 'Pending Review',
        source: data.source ?? 'ai_scan',
        detectedLanguage: data.detectedLanguage ?? null,
        targetLanguage: data.targetLanguage ?? 'English',
        paymentStatus: paySummary.paymentStatus,
        paidAmount: paySummary.paidAmount,
        balanceDue: paySummary.balanceDue,
        paymentEntries,
        lastPaymentMode: data.lastPaymentMode ?? null,
        lastPaymentRef: data.lastPaymentRef ?? null,
        vendorUpiId: data.vendorUpiId ?? null,
        vendorIsMsme: Boolean(data.vendorIsMsme),
        creditDays: Number(data.creditDays ?? 45),
        extractionNotes: String(data.extractionNotes ?? ''),
        lineItems: [],
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? undefined,
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchInvoiceLineItems(
  user: User | null,
  session: AuthSession | null,
  invoiceId: string,
): Promise<ParsedLineItem[]> {
  if (!session) return [];
  const isIndividual = session.accountType === 'individual';

  if (!isCloudSession(user, session)) {
    return readLocalLinesMap(isIndividual)[invoiceId] ?? [];
  }

  const path = isIndividual
    ? `users/${user.uid}/personalInvoices/${invoiceId}/lineItems`
    : `companies/${session.company!.companyId}/invoices/${invoiceId}/lineItems`;
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        itemName: String(data.itemName ?? ''),
        originalItemName: data.originalItemName ?? null,
        hsnCode: isIndividual ? null : (data.hsnCode ?? null),
        quantity: Number(data.quantity ?? 0),
        packMultiplier: Number(data.packMultiplier ?? 1),
        unit: data.unit ?? 'PCS',
        rate: Number(data.rate ?? 0),
        discount: Number(data.discount ?? 0),
        discountType: data.discountType ?? 'amount',
        taxMode: data.taxMode ?? 'exclusive',
        gstPercent: data.gstPercent == null ? null : Number(data.gstPercent),
        cgstPercent: isIndividual || data.cgstPercent == null ? null : Number(data.cgstPercent),
        sgstPercent: isIndividual || data.sgstPercent == null ? null : Number(data.sgstPercent),
        igstPercent: isIndividual || data.igstPercent == null ? null : Number(data.igstPercent),
        lineTotal: Number(data.lineTotal ?? 0),
        confidence: Number(data.confidence ?? 1),
        guardrailFlag: data.guardrailFlag ?? 'None',
        mergeWithId: data.mergedInventoryId ?? null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCompanyMembers(
  user: User | null,
  session: AuthSession | null,
): Promise<CompanyMember[]> {
  if (!session || session.accountType !== 'company' || !session.company) return [];
  const companyId = session.company.companyId;
  if (!isCloudSession(user, session)) {
    return getLocalMembersMap()[companyId] ?? [];
  }
  const path = `companies/${companyId}/members`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const activeList: CompanyMember[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        companyId,
        userId: String(data.userId),
        displayName: String(data.displayName || 'Member'),
        email: data.email ?? null,
        role: data.role === 'admin' ? 'admin' : 'employee',
        department: String(data.department || 'Operations'),
        status: data.status === 'disabled' ? 'disabled' : 'active',
        joinedViaInviteCode: data.joinedViaInviteCode ?? null,
        joinedViaStaffCode: data.joinedViaStaffCode ?? null,
        isPendingInvite: false,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? undefined,
      };
    });

    // Company Admins also see unclaimed pre-created staffRoster slots
    if (session.role === 'admin') {
      const rosterSnap = await getDocs(query(collection(db, `companies/${companyId}/staffRoster`), limit(100)));
      for (const slotDoc of rosterSnap.docs) {
        const s = slotDoc.data();
        if (s.claimedByUid) continue;
        activeList.push({
          companyId,
          userId: String(s.staffCode),
          displayName: String(s.displayName || 'Pre-created Staff'),
          email: null,
          role: s.role === 'admin' ? 'admin' : 'employee',
          department: String(s.department || 'Receiving & Stock'),
          employeeCode: String(s.staffCode),
          status: s.status === 'disabled' ? 'disabled' : 'active',
          isPendingInvite: true,
          createdAt: s.createdAt?.toDate?.()?.toISOString?.() ?? undefined,
        });
      }
    }

    return activeList;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchVendorRules(
  user: User | null,
  session: AuthSession | null,
): Promise<VendorRule[]> {
  if (!session || session.accountType !== 'company' || !session.company) return [];
  const companyId = session.company.companyId;
  if (!isCloudSession(user, session)) {
    return readLocalVendorRules(companyId);
  }
  const path = `companies/${companyId}/vendorRules`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        companyId,
        vendorKey: String(data.vendorKey),
        vendorName: String(data.vendorName),
        supplierGstin: data.supplierGstin ?? null,
        vendorIsMsme: Boolean(data.vendorIsMsme),
        creditDays: Number(data.creditDays ?? 45),
        defaultCategory: data.defaultCategory ?? null,
        defaultTdsPercent: Number(data.defaultTdsPercent ?? 0),
        sourceItemKey: String(data.sourceItemKey),
        mappedItemName: String(data.mappedItemName),
        mappedInventoryId: data.mappedInventoryId ?? null,
        hsnCode: data.hsnCode ?? null,
        packMultiplier: Number(data.packMultiplier ?? 1),
        gstPercent: data.gstPercent == null ? null : Number(data.gstPercent),
        createdByUid: data.createdByUid ?? undefined,
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function saveLearnedRulesLocally(companyId: string, newRules: Omit<VendorRule, 'id' | 'updatedAt'>[]) {
  if (newRules.length === 0) return;
  const existing = readLocalVendorRules(companyId);
  const byKey = new Map<string, VendorRule>();
  for (const r of existing) {
    byKey.set(`${r.vendorKey}::${r.sourceItemKey}`, r);
  }
  const now = new Date().toISOString();
  for (const rule of newRules) {
    const key = `${rule.vendorKey}::${rule.sourceItemKey}`;
    const prev = byKey.get(key);
    byKey.set(key, {
      ...rule,
      id: prev?.id || makeFirestoreId('vr'),
      updatedAt: now,
    });
  }
  writeLocalVendorRules(companyId, Array.from(byKey.values()));
}

async function saveLearnedRulesCloud(
  companyId: string,
  uid: string,
  newRules: Omit<VendorRule, 'id' | 'updatedAt'>[],
) {
  for (const rule of newRules.slice(0, 12)) {
    const deterministicId = sanitizeId(
      `vr_${rule.vendorKey}_${rule.sourceItemKey}`.slice(0, 96),
      'vr',
    );
    const rulePath = `companies/${companyId}/vendorRules/${deterministicId}`;
    try {
      const existingSnap = await getDoc(doc(db, rulePath));
      if (existingSnap.exists()) {
        await updateDoc(doc(db, rulePath), {
          vendorName: rule.vendorName,
          supplierGstin: rule.supplierGstin,
          vendorIsMsme: rule.vendorIsMsme,
          creditDays: rule.creditDays,
          defaultCategory: rule.defaultCategory,
          defaultTdsPercent: rule.defaultTdsPercent,
          mappedItemName: rule.mappedItemName,
          mappedInventoryId: rule.mappedInventoryId,
          hsnCode: rule.hsnCode,
          packMultiplier: rule.packMultiplier,
          gstPercent: rule.gstPercent,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, rulePath), {
          ...rule,
          createdByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, rulePath);
    }
  }
}

export async function deleteVendorRule(
  user: User | null,
  session: AuthSession | null,
  ruleId: string,
): Promise<void> {
  if (!session || session.accountType !== 'company' || !session.company) return;
  const companyId = session.company.companyId;
  if (!isCloudSession(user, session)) {
    writeLocalVendorRules(
      companyId,
      readLocalVendorRules(companyId).filter((r) => r.id !== ruleId),
    );
    return;
  }
  const path = `companies/${companyId}/vendorRules/${ruleId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function commitIndividualExtraction(
  user: User | null,
  session: AuthSession,
  invoice: ExtractionResult,
  existingInventory: InventoryItem[],
): Promise<{
  outcome: 'committed';
  committed: { itemName: string; quantity: number; action: 'merged' | 'created' }[];
}> {
  const committed: { itemName: string; quantity: number; action: 'merged' | 'created' }[] = [];

  if (!isCloudSession(user, session)) {
    const now = new Date().toISOString();
    const invList = [...existingInventory];

    for (const line of invoice.lineItems) {
      const qty = Math.max(0, Number(line.quantity) || 0);
      const pack = Math.max(0.01, Number(line.packMultiplier) || 1);
      const addedUnits = Number((qty * pack).toFixed(2));
      const breakdown = computeLineBreakdown(
        qty,
        Number(line.rate) || 0,
        Number(line.discount) || 0,
        line.gstPercent,
        line.discountType ?? 'amount',
        line.taxMode ?? 'exclusive',
      );
      const unitRate =
        addedUnits > 0 ? Number((breakdown.taxableValue / addedUnits).toFixed(2)) : Number(line.rate) || 0;

      if (line.mergeWithId) {
        const idx = invList.findIndex((item) => item.id === line.mergeWithId);
        if (idx >= 0) {
          const prev = invList[idx];
          const nextAvg = computeWeightedAvgCost(
            prev.currentQty,
            prev.avgCost ?? prev.lastRate,
            addedUnits,
            breakdown.taxableValue,
          );
          invList[idx] = {
            ...prev,
            hsnCode: null,
            currentQty: Number((prev.currentQty + addedUnits).toFixed(2)),
            lastRate: unitRate,
            avgCost: nextAvg,
            gstPercent: line.gstPercent ?? prev.gstPercent,
            updatedAt: now,
          };
          committed.push({ itemName: invList[idx].itemName, quantity: addedUnits, action: 'merged' });
          continue;
        }
      }
      const stockUnit = pack > 1 ? 'PCS' : clampStr(line.unit, 24) ?? 'PCS';
      const newItem: InventoryItem = {
        id: makeFirestoreId('pinv'),
        itemName: line.itemName.slice(0, 160),
        hsnCode: null,
        currentQty: addedUnits,
        unit: stockUnit,
        lastRate: unitRate,
        avgCost: unitRate,
        gstPercent: line.gstPercent,
        lowStockThreshold: 2,
        createdAt: now,
        updatedAt: now,
      };
      invList.unshift(newItem);
      committed.push({ itemName: newItem.itemName, quantity: addedUnits, action: 'created' });
    }
    writeLocalIndividualInventory(session.uid, invList);

    const indivPaySummary = computePaymentSummary(
      Math.max(0, Number(invoice.computedTotal)),
      invoice.paymentEntries ?? [],
      invoice.paymentStatus ?? 'Unpaid',
      invoice.paidAmount,
    );
    const savedInvoice: ExtractionResult = {
      ...invoice,
      workspaceMode: 'individual',
      companyId: undefined,
      supplierGstin: null,
      buyerGstin: null,
      placeOfSupply: null,
      irn: null,
      reverseCharge: false,
      ewayBillRequired: false,
      roundOff: 0,
      tdsPercent: 0,
      tdsAmount: 0,
      tcsAmount: 0,
      advancePaid: 0,
      vendorIsMsme: false,
      paymentStatus: indivPaySummary.paymentStatus,
      paidAmount: indivPaySummary.paidAmount,
      balanceDue: indivPaySummary.balanceDue,
      paymentEntries: invoice.paymentEntries ?? [],
      vendorUpiId: clampStr(invoice.vendorUpiId, 100),
      approvalStatus: 'Approved',
      status: 'Confirmed',
      mathMismatch: false,
      createdAt: invoice.createdAt ?? now,
      updatedAt: now,
    };
    const existingInvoices = readLocalIndividualInvoices(session.uid).filter(
      (i) => i.invoiceId !== savedInvoice.invoiceId,
    );
    writeLocalIndividualInvoices(session.uid, [savedInvoice, ...existingInvoices]);
    const linesMap = readLocalLinesMap(true);
    linesMap[savedInvoice.invoiceId] = invoice.lineItems;
    writeLocalLinesMap(linesMap, true);
    await appendAuditLog(null, session, {
      action: 'bill_confirmed',
      targetId: savedInvoice.invoiceId,
      summary: `Confirmed ${savedInvoice.vendorName || 'receipt'}${savedInvoice.billNumber ? ` #${savedInvoice.billNumber}` : ''} (₹${savedInvoice.computedTotal.toFixed(2)}, ${invoice.lineItems.length} items)`,
    });
    return { outcome: 'committed', committed };
  }

  // Individual Cloud Firestore atomic write strictly matching isValidPersonal* rules
  const uid = user.uid;
  const invoiceId = sanitizeId(invoice.invoiceId, 'pinv');
  const invPath = `users/${uid}/personalInvoices/${invoiceId}`;
  const cloudIndivPay = computePaymentSummary(
    Math.max(0, Number(invoice.computedTotal)),
    invoice.paymentEntries ?? [],
    invoice.paymentStatus ?? 'Unpaid',
    invoice.paidAmount,
  );
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, invPath), {
      ownerId: uid,
      vendorName: clampStr(invoice.vendorName, 160),
      billNumber: clampStr(invoice.billNumber, 80),
      billDate: clampStr(invoice.billDate, 32),
      expenseCategory: clampStr(invoice.expenseCategory, 64),
      subtotal: invoice.subtotal == null ? null : Math.max(0, Number(invoice.subtotal)),
      totalGst: invoice.totalGst == null ? null : Math.max(0, Number(invoice.totalGst)),
      freightCharges: Math.max(0, Number(invoice.freightCharges) || 0),
      additionalDiscount: Math.max(0, Number(invoice.additionalDiscount) || 0),
      grandTotal: invoice.grandTotal == null ? null : Math.max(0, Number(invoice.grandTotal)),
      computedTotal: Math.max(0, Number(invoice.computedTotal)),
      mathMismatch: false,
      status: 'Confirmed',
      source: invoice.source,
      detectedLanguage: clampStr(invoice.detectedLanguage, 64),
      targetLanguage: clampStr(invoice.targetLanguage, 32),
      paymentStatus: cloudIndivPay.paymentStatus,
      paidAmount: cloudIndivPay.paidAmount,
      balanceDue: cloudIndivPay.balanceDue,
      paymentEntries: [],
      lastPaymentMode: invoice.lastPaymentMode ?? null,
      lastPaymentRef: clampStr(invoice.lastPaymentRef, 80),
      vendorUpiId: clampStr(invoice.vendorUpiId, 100),
      extractionNotes: (invoice.extractionNotes || '').slice(0, 1000),
      itemCount: invoice.lineItems.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const mergeQtyAccum: Record<string, number> = {};
    const mergeValAccum: Record<string, number> = {};

    for (let i = 0; i < invoice.lineItems.length; i++) {
      const line = invoice.lineItems[i];
      const qty = Math.max(0, Number(line.quantity) || 0);
      const pack = Math.max(0.01, Number(line.packMultiplier) || 1);
      const addedUnits = Number((qty * pack).toFixed(2));
      const rate = Math.max(0, Number(line.rate) || 0);
      const breakdown = computeLineBreakdown(
        qty,
        rate,
        Math.max(0, Number(line.discount) || 0),
        line.gstPercent,
        line.discountType ?? 'amount',
        line.taxMode ?? 'exclusive',
      );
      const unitRate =
        addedUnits > 0 ? Number((breakdown.taxableValue / addedUnits).toFixed(2)) : rate;
      const safeFlag =
        line.guardrailFlag === 'GST fabricated' || line.guardrailFlag === 'Duplicate-SKU'
          ? line.guardrailFlag
          : 'None';

      const lineId = makeFirestoreId(`pli${i + 1}`);
      batch.set(doc(db, `users/${uid}/personalInvoices/${invoiceId}/lineItems/${lineId}`), {
        ownerId: uid,
        invoiceId,
        itemName: (line.itemName || 'Unknown Item').trim().slice(0, 160),
        originalItemName: clampStr(line.originalItemName, 160),
        quantity: qty,
        packMultiplier: pack,
        unit: clampStr(line.unit, 24) ?? 'PCS',
        rate,
        discount: Math.max(0, Number(line.discount) || 0),
        discountType: line.discountType ?? 'amount',
        taxMode: line.taxMode ?? 'exclusive',
        gstPercent: line.gstPercent == null ? null : Math.min(100, Math.max(0, Number(line.gstPercent))),
        lineTotal: Math.max(0, Number(line.lineTotal) || 0),
        confidence: Math.min(1, Math.max(0, Number(line.confidence) || 0)),
        guardrailFlag: safeFlag,
        mergedInventoryId: line.mergeWithId ? line.mergeWithId.slice(0, 128) : null,
        createdAt: serverTimestamp(),
      });

      const targetMatch = line.mergeWithId
        ? existingInventory.find((item) => item.id === line.mergeWithId)
        : undefined;

      if (targetMatch) {
        const newAddedQty = (mergeQtyAccum[targetMatch.id] ?? 0) + addedUnits;
        const newAddedVal = (mergeValAccum[targetMatch.id] ?? 0) + breakdown.taxableValue;
        mergeQtyAccum[targetMatch.id] = newAddedQty;
        mergeValAccum[targetMatch.id] = newAddedVal;
        const nextAvg = computeWeightedAvgCost(
          targetMatch.currentQty,
          targetMatch.avgCost ?? targetMatch.lastRate,
          newAddedQty,
          newAddedVal,
        );
        batch.update(doc(db, `users/${uid}/personalInventory/${targetMatch.id}`), {
          currentQty: Math.max(0, Number((targetMatch.currentQty + newAddedQty).toFixed(2))),
          lastRate: unitRate,
          avgCost: nextAvg,
          gstPercent: line.gstPercent ?? targetMatch.gstPercent ?? null,
          updatedAt: serverTimestamp(),
        });
        committed.push({ itemName: targetMatch.itemName, quantity: addedUnits, action: 'merged' });
      } else {
        const stockId = makeFirestoreId('psku');
        const cleanName = (line.itemName || 'Unknown Item').trim().slice(0, 160);
        const stockUnit = pack > 1 ? 'PCS' : clampStr(line.unit, 24) ?? 'PCS';
        batch.set(doc(db, `users/${uid}/personalInventory/${stockId}`), {
          ownerId: uid,
          itemName: cleanName,
          currentQty: addedUnits,
          unit: stockUnit,
          lastRate: unitRate,
          avgCost: unitRate,
          gstPercent: line.gstPercent == null ? null : Math.min(100, Math.max(0, Number(line.gstPercent))),
          lowStockThreshold: 2,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        committed.push({ itemName: cleanName, quantity: addedUnits, action: 'created' });
      }
    }

    await batch.commit();
    await appendAuditLog(user, session, {
      action: 'bill_confirmed',
      targetId: invoiceId,
      summary: `Confirmed ${invoice.vendorName || 'receipt'}${invoice.billNumber ? ` #${invoice.billNumber}` : ''} (₹${Math.max(0, Number(invoice.computedTotal)).toFixed(2)}, ${invoice.lineItems.length} items)`,
    });
    return { outcome: 'committed', committed };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, invPath);
  }
}

/**
 * Commits or submits a bill:
 * - Individual Mode: commits directly to private personal stock & receipt ledger without B2B approval/rules.
 * - Company Admin (or when requireEmployeeApproval === false): commits stock immediately ('Confirmed' / 'Approved').
 * - Company Employee (when requireEmployeeApproval === true): saves as 'Pending Review' / 'Pending Approval'.
 */
export async function commitOrSubmitExtraction(
  user: User | null,
  session: AuthSession,
  invoice: ExtractionResult,
  existingInventory: InventoryItem[],
): Promise<{
  outcome: 'committed' | 'submitted_for_approval';
  committed: { itemName: string; quantity: number; action: 'merged' | 'created' }[];
}> {
  if (session.accountType === 'individual') {
    return commitIndividualExtraction(user, session, invoice, existingInventory);
  }

  const company = session.company!;
  const companyId = company.companyId;
  const needsApproval = session.role === 'employee' && company.requireEmployeeApproval;
  const committed: { itemName: string; quantity: number; action: 'merged' | 'created' }[] = [];
  const learnedRules = extractLearnedVendorRules(invoice, companyId, session.uid, existingInventory);

  if (!isCloudSession(user, session)) {
    const now = new Date().toISOString();
    if (!needsApproval) {
      const invList = [...existingInventory];
      for (const line of invoice.lineItems) {
        const qty = Math.max(0, Number(line.quantity) || 0);
        const pack = Math.max(0.01, Number(line.packMultiplier) || 1);
        const addedUnits = Number((qty * pack).toFixed(2));
        const breakdown = computeLineBreakdown(
          qty,
          Number(line.rate) || 0,
          Number(line.discount) || 0,
          line.gstPercent,
          line.discountType ?? 'amount',
          line.taxMode ?? 'exclusive',
        );
        const unitLandingRate =
          addedUnits > 0 ? Number((breakdown.taxableValue / addedUnits).toFixed(2)) : Number(line.rate) || 0;

        if (line.mergeWithId) {
          const idx = invList.findIndex((item) => item.id === line.mergeWithId);
          if (idx >= 0) {
            const prev = invList[idx];
            const nextAvg = computeWeightedAvgCost(
              prev.currentQty,
              prev.avgCost ?? prev.lastRate,
              addedUnits,
              breakdown.taxableValue,
            );
            invList[idx] = {
              ...prev,
              currentQty: Number((prev.currentQty + addedUnits).toFixed(2)),
              lastRate: unitLandingRate,
              avgCost: nextAvg,
              gstPercent: line.gstPercent ?? prev.gstPercent,
              hsnCode: line.hsnCode ?? prev.hsnCode,
              updatedAt: now,
            };
            committed.push({ itemName: invList[idx].itemName, quantity: addedUnits, action: 'merged' });
            continue;
          }
        }
        const stockUnit = pack > 1 ? 'PCS' : clampStr(line.unit, 24) ?? 'PCS';
        const newItem: InventoryItem = {
          id: makeFirestoreId('inv'),
          itemName: line.itemName.slice(0, 160),
          hsnCode: clampStr(line.hsnCode, 32),
          currentQty: addedUnits,
          unit: stockUnit,
          lastRate: unitLandingRate,
          avgCost: unitLandingRate,
          gstPercent: line.gstPercent,
          lowStockThreshold: 2,
          createdAt: now,
          updatedAt: now,
        };
        invList.unshift(newItem);
        committed.push({ itemName: newItem.itemName, quantity: addedUnits, action: 'created' });
      }
      writeLocalCompanyInventory(companyId, invList);
    }

    const localCoPay = computePaymentSummary(
      Math.max(0, Number(invoice.netPayable ?? invoice.computedTotal) || 0),
      invoice.paymentEntries ?? [],
      invoice.paymentStatus ?? 'Unpaid',
      invoice.paidAmount,
    );
    const savedInvoice: ExtractionResult = {
      ...invoice,
      workspaceMode: 'company',
      companyId,
      submittedByUid: session.uid,
      submittedByName: session.displayName,
      approvalStatus: needsApproval ? 'Pending Approval' : 'Approved',
      approvedByUid: needsApproval ? null : session.uid,
      status: needsApproval ? 'Pending Review' : 'Confirmed',
      paymentStatus: localCoPay.paymentStatus,
      paidAmount: localCoPay.paidAmount,
      balanceDue: localCoPay.balanceDue,
      paymentEntries: invoice.paymentEntries ?? [],
      vendorUpiId: clampStr(invoice.vendorUpiId, 100),
      mathMismatch: false,
      createdAt: invoice.createdAt ?? now,
      updatedAt: now,
    };
    const existingInvoices = readLocalCompanyInvoices(companyId).filter(
      (i) => i.invoiceId !== savedInvoice.invoiceId,
    );
    writeLocalCompanyInvoices(companyId, [savedInvoice, ...existingInvoices]);
    const linesMap = readLocalLinesMap(false);
    linesMap[savedInvoice.invoiceId] = invoice.lineItems;
    writeLocalLinesMap(linesMap, false);

    if (!needsApproval) {
      saveLearnedRulesLocally(companyId, learnedRules);
    }
    await appendAuditLog(null, session, {
      action: needsApproval ? 'bill_submitted' : 'bill_confirmed',
      targetId: savedInvoice.invoiceId,
      summary: `${needsApproval ? 'Submitted for approval' : 'Confirmed'}: ${savedInvoice.vendorName || 'Supplier Bill'}${savedInvoice.billNumber ? ` #${savedInvoice.billNumber}` : ''} (₹${(savedInvoice.netPayable ?? savedInvoice.computedTotal).toFixed(2)})`,
    });
    return {
      outcome: needsApproval ? 'submitted_for_approval' : 'committed',
      committed,
    };
  }

  // Cloud Firestore atomic write (Company B2B)
  const uid = user.uid;
  const invoiceId = sanitizeId(invoice.invoiceId, 'inv');
  const invPath = `companies/${companyId}/invoices/${invoiceId}`;
  const cloudCoPay = computePaymentSummary(
    Math.max(0, Number(invoice.netPayable ?? invoice.computedTotal) || 0),
    invoice.paymentEntries ?? [],
    invoice.paymentStatus ?? 'Unpaid',
    invoice.paidAmount,
  );

  try {
    const batch = writeBatch(db);
    const invRef = doc(db, invPath);

    batch.set(invRef, {
      companyId,
      ownerId: uid,
      submittedByUid: uid,
      submittedByName: session.displayName.slice(0, 120),
      approvalStatus: needsApproval ? 'Pending Approval' : 'Approved',
      approvedByUid: needsApproval ? null : uid,
      rejectionNote: null,
      vendorName: clampStr(invoice.vendorName, 160),
      supplierGstin: clampStr(invoice.supplierGstin, 15),
      buyerGstin: clampStr(invoice.buyerGstin, 15),
      placeOfSupply: clampStr(invoice.placeOfSupply, 64),
      billNumber: clampStr(invoice.billNumber, 80),
      billDate: clampStr(invoice.billDate, 32),
      billType: invoice.billType ?? 'Tax Invoice',
      expenseCategory: clampStr(invoice.expenseCategory, 64),
      poNumber: clampStr(invoice.poNumber, 64),
      irn: clampStr(invoice.irn, 64),
      reverseCharge: Boolean(invoice.reverseCharge),
      ewayBillRequired: Boolean(invoice.ewayBillRequired),
      subtotal: invoice.subtotal == null ? null : Math.max(0, Number(invoice.subtotal)),
      totalGst: invoice.totalGst == null ? null : Math.max(0, Number(invoice.totalGst)),
      freightCharges: Math.max(0, Number(invoice.freightCharges) || 0),
      additionalDiscount: Math.max(0, Number(invoice.additionalDiscount) || 0),
      roundOff: Math.max(-100, Math.min(100, Number(invoice.roundOff) || 0)),
      tdsPercent: Math.min(30, Math.max(0, Number(invoice.tdsPercent) || 0)),
      tdsAmount: Math.max(0, Number(invoice.tdsAmount) || 0),
      tcsAmount: Math.max(0, Number(invoice.tcsAmount) || 0),
      advancePaid: Math.max(0, Number(invoice.advancePaid) || 0),
      netPayable: Math.max(0, Number(invoice.netPayable) || 0),
      grandTotal: invoice.grandTotal == null ? null : Math.max(0, Number(invoice.grandTotal)),
      computedTotal: Math.max(0, Number(invoice.computedTotal)),
      mathMismatch: false,
      status: needsApproval ? 'Pending Review' : 'Confirmed',
      source: invoice.source,
      detectedLanguage: clampStr(invoice.detectedLanguage, 64),
      targetLanguage: clampStr(invoice.targetLanguage, 32),
      paymentStatus: cloudCoPay.paymentStatus,
      paidAmount: cloudCoPay.paidAmount,
      balanceDue: cloudCoPay.balanceDue,
      paymentEntries: [],
      lastPaymentMode: invoice.lastPaymentMode ?? null,
      lastPaymentRef: clampStr(invoice.lastPaymentRef, 80),
      vendorUpiId: clampStr(invoice.vendorUpiId, 100),
      vendorIsMsme: Boolean(invoice.vendorIsMsme),
      creditDays: Math.max(0, Number(invoice.creditDays) || 45),
      extractionNotes: (invoice.extractionNotes || '').slice(0, 1000),
      itemCount: invoice.lineItems.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const mergeQtyAccum: Record<string, number> = {};
    const mergeValAccum: Record<string, number> = {};

    for (let i = 0; i < invoice.lineItems.length; i++) {
      const line = invoice.lineItems[i];
      const qty = Math.max(0, Number(line.quantity) || 0);
      const pack = Math.max(0.01, Number(line.packMultiplier) || 1);
      const addedUnits = Number((qty * pack).toFixed(2));
      const rate = Math.max(0, Number(line.rate) || 0);
      const breakdown = computeLineBreakdown(
        qty,
        rate,
        Math.max(0, Number(line.discount) || 0),
        line.gstPercent,
        line.discountType ?? 'amount',
        line.taxMode ?? 'exclusive',
      );
      const unitLandingRate =
        addedUnits > 0 ? Number((breakdown.taxableValue / addedUnits).toFixed(2)) : rate;

      const lineId = makeFirestoreId(`li${i + 1}`);
      batch.set(doc(db, `companies/${companyId}/invoices/${invoiceId}/lineItems/${lineId}`), {
        companyId,
        ownerId: uid,
        invoiceId,
        itemName: (line.itemName || 'Unknown Item').trim().slice(0, 160),
        originalItemName: clampStr(line.originalItemName, 160),
        hsnCode: clampStr(line.hsnCode, 32),
        quantity: qty,
        packMultiplier: pack,
        unit: clampStr(line.unit, 24) ?? 'PCS',
        rate,
        discount: Math.max(0, Number(line.discount) || 0),
        discountType: line.discountType ?? 'amount',
        taxMode: line.taxMode ?? 'exclusive',
        gstPercent: line.gstPercent == null ? null : Math.min(100, Math.max(0, Number(line.gstPercent))),
        cgstPercent: line.cgstPercent == null ? null : Math.min(100, Math.max(0, Number(line.cgstPercent))),
        sgstPercent: line.sgstPercent == null ? null : Math.min(100, Math.max(0, Number(line.sgstPercent))),
        igstPercent: line.igstPercent == null ? null : Math.min(100, Math.max(0, Number(line.igstPercent))),
        lineTotal: Math.max(0, Number(line.lineTotal) || 0),
        confidence: Math.min(1, Math.max(0, Number(line.confidence) || 0)),
        guardrailFlag: line.guardrailFlag,
        mergedInventoryId: line.mergeWithId ? line.mergeWithId.slice(0, 128) : null,
        createdAt: serverTimestamp(),
      });

      if (!needsApproval) {
        const targetMatch = line.mergeWithId
          ? existingInventory.find((item) => item.id === line.mergeWithId)
          : undefined;

        if (targetMatch) {
          const newAddedQty = (mergeQtyAccum[targetMatch.id] ?? 0) + addedUnits;
          const newAddedVal = (mergeValAccum[targetMatch.id] ?? 0) + breakdown.taxableValue;
          mergeQtyAccum[targetMatch.id] = newAddedQty;
          mergeValAccum[targetMatch.id] = newAddedVal;

          const nextAvg = computeWeightedAvgCost(
            targetMatch.currentQty,
            targetMatch.avgCost ?? targetMatch.lastRate,
            newAddedQty,
            newAddedVal,
          );

          batch.update(doc(db, `companies/${companyId}/inventory/${targetMatch.id}`), {
            currentQty: Math.max(0, Number((targetMatch.currentQty + newAddedQty).toFixed(2))),
            lastRate: unitLandingRate,
            avgCost: nextAvg,
            gstPercent: line.gstPercent ?? targetMatch.gstPercent ?? null,
            hsnCode: clampStr(line.hsnCode, 32) ?? targetMatch.hsnCode ?? null,
            updatedAt: serverTimestamp(),
          });
          committed.push({ itemName: targetMatch.itemName, quantity: addedUnits, action: 'merged' });
        } else {
          const stockId = makeFirestoreId('sku');
          const cleanName = (line.itemName || 'Unknown Item').trim().slice(0, 160);
          const stockUnit = pack > 1 ? 'PCS' : clampStr(line.unit, 24) ?? 'PCS';
          batch.set(doc(db, `companies/${companyId}/inventory/${stockId}`), {
            companyId,
            ownerId: uid,
            itemName: cleanName,
            hsnCode: clampStr(line.hsnCode, 32),
            currentQty: addedUnits,
            unit: stockUnit,
            lastRate: unitLandingRate,
            avgCost: unitLandingRate,
            gstPercent: line.gstPercent == null ? null : Math.min(100, Math.max(0, Number(line.gstPercent))),
            lowStockThreshold: 2,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          committed.push({ itemName: cleanName, quantity: addedUnits, action: 'created' });
        }
      }
    }

    await batch.commit();
    if (!needsApproval) {
      await saveLearnedRulesCloud(companyId, uid, learnedRules);
    }
    await appendAuditLog(user, session, {
      action: needsApproval ? 'bill_submitted' : 'bill_confirmed',
      targetId: invoiceId,
      summary: `${needsApproval ? 'Submitted for approval' : 'Confirmed'}: ${invoice.vendorName || 'Supplier Bill'}${invoice.billNumber ? ` #${invoice.billNumber}` : ''} (₹${(invoice.netPayable ?? invoice.computedTotal).toFixed(2)})`,
    });

    return {
      outcome: needsApproval ? 'submitted_for_approval' : 'committed',
      committed,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, invPath);
  }
}

export async function approvePendingInvoice(
  user: User | null,
  session: AuthSession,
  invoice: ExtractionResult,
  existingInventory: InventoryItem[],
): Promise<{ committed: { itemName: string; quantity: number; action: 'merged' | 'created' }[] }> {
  if (session.accountType !== 'company' || !session.company) {
    throw new Error('Approvals apply to Company workspaces only.');
  }
  const companyId = session.company.companyId;
  const lines =
    invoice.lineItems.length > 0
      ? invoice.lineItems
      : await fetchInvoiceLineItems(user, session, invoice.invoiceId);
  const committed: { itemName: string; quantity: number; action: 'merged' | 'created' }[] = [];

  if (!isCloudSession(user, session)) {
    const now = new Date().toISOString();
    const invList = [...existingInventory];

    for (const line of lines) {
      const qty = Math.max(0, Number(line.quantity) || 0);
      const pack = Math.max(0.01, Number(line.packMultiplier) || 1);
      const addedUnits = Number((qty * pack).toFixed(2));
      const breakdown = computeLineBreakdown(
        qty,
        Number(line.rate) || 0,
        Number(line.discount) || 0,
        line.gstPercent,
        line.discountType ?? 'amount',
        line.taxMode ?? 'exclusive',
      );
      const unitLandingRate =
        addedUnits > 0 ? Number((breakdown.taxableValue / addedUnits).toFixed(2)) : Number(line.rate) || 0;

      if (line.mergeWithId) {
        const idx = invList.findIndex((item) => item.id === line.mergeWithId);
        if (idx >= 0) {
          const prev = invList[idx];
          const nextAvg = computeWeightedAvgCost(
            prev.currentQty,
            prev.avgCost ?? prev.lastRate,
            addedUnits,
            breakdown.taxableValue,
          );
          invList[idx] = {
            ...prev,
            currentQty: Number((prev.currentQty + addedUnits).toFixed(2)),
            lastRate: unitLandingRate,
            avgCost: nextAvg,
            updatedAt: now,
          };
          committed.push({ itemName: invList[idx].itemName, quantity: addedUnits, action: 'merged' });
          continue;
        }
      }
      const stockUnit = pack > 1 ? 'PCS' : clampStr(line.unit, 24) ?? 'PCS';
      const newItem: InventoryItem = {
        id: makeFirestoreId('inv'),
        itemName: line.itemName.slice(0, 160),
        hsnCode: clampStr(line.hsnCode, 32),
        currentQty: addedUnits,
        unit: stockUnit,
        lastRate: unitLandingRate,
        avgCost: unitLandingRate,
        gstPercent: line.gstPercent,
        lowStockThreshold: 2,
        createdAt: now,
        updatedAt: now,
      };
      invList.unshift(newItem);
      committed.push({ itemName: newItem.itemName, quantity: addedUnits, action: 'created' });
    }
    writeLocalCompanyInventory(companyId, invList);
    writeLocalCompanyInvoices(
      companyId,
      readLocalCompanyInvoices(companyId).map((inv) =>
        inv.invoiceId === invoice.invoiceId
          ? { ...inv, approvalStatus: 'Approved', approvedByUid: session.uid, status: 'Confirmed', updatedAt: now }
          : inv,
      ),
    );
    const learnedRules = extractLearnedVendorRules(
      { ...invoice, lineItems: lines },
      companyId,
      session.uid,
      existingInventory,
    );
    saveLearnedRulesLocally(companyId, learnedRules);
    await appendAuditLog(null, session, {
      action: 'bill_approved',
      targetId: invoice.invoiceId,
      summary: `Approved ${invoice.vendorName || 'Supplier Bill'}${invoice.billNumber ? ` #${invoice.billNumber}` : ''} (${committed.length} SKUs updated)`,
    });
    return { committed };
  }

  const uid = user.uid;
  const invPath = `companies/${companyId}/invoices/${invoice.invoiceId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, invPath), {
      approvalStatus: 'Approved',
      approvedByUid: uid,
      status: 'Confirmed',
      updatedAt: serverTimestamp(),
    });

    const mergeQtyAccum: Record<string, number> = {};
    const mergeValAccum: Record<string, number> = {};

    for (const line of lines) {
      const qty = Math.max(0, Number(line.quantity) || 0);
      const pack = Math.max(0.01, Number(line.packMultiplier) || 1);
      const addedUnits = Number((qty * pack).toFixed(2));
      const rate = Math.max(0, Number(line.rate) || 0);
      const breakdown = computeLineBreakdown(
        qty,
        rate,
        Math.max(0, Number(line.discount) || 0),
        line.gstPercent,
        line.discountType ?? 'amount',
        line.taxMode ?? 'exclusive',
      );
      const unitLandingRate =
        addedUnits > 0 ? Number((breakdown.taxableValue / addedUnits).toFixed(2)) : rate;

      const targetMatch = line.mergeWithId
        ? existingInventory.find((item) => item.id === line.mergeWithId)
        : undefined;

      if (targetMatch) {
        const newAddedQty = (mergeQtyAccum[targetMatch.id] ?? 0) + addedUnits;
        const newAddedVal = (mergeValAccum[targetMatch.id] ?? 0) + breakdown.taxableValue;
        mergeQtyAccum[targetMatch.id] = newAddedQty;
        mergeValAccum[targetMatch.id] = newAddedVal;
        const nextAvg = computeWeightedAvgCost(
          targetMatch.currentQty,
          targetMatch.avgCost ?? targetMatch.lastRate,
          newAddedQty,
          newAddedVal,
        );
        batch.update(doc(db, `companies/${companyId}/inventory/${targetMatch.id}`), {
          currentQty: Math.max(0, Number((targetMatch.currentQty + newAddedQty).toFixed(2))),
          lastRate: unitLandingRate,
          avgCost: nextAvg,
          gstPercent: line.gstPercent ?? targetMatch.gstPercent ?? null,
          hsnCode: clampStr(line.hsnCode, 32) ?? targetMatch.hsnCode ?? null,
          updatedAt: serverTimestamp(),
        });
        committed.push({ itemName: targetMatch.itemName, quantity: addedUnits, action: 'merged' });
      } else {
        const stockId = makeFirestoreId('sku');
        const cleanName = (line.itemName || 'Unknown Item').trim().slice(0, 160);
        const stockUnit = pack > 1 ? 'PCS' : clampStr(line.unit, 24) ?? 'PCS';
        batch.set(doc(db, `companies/${companyId}/inventory/${stockId}`), {
          companyId,
          ownerId: uid,
          itemName: cleanName,
          hsnCode: clampStr(line.hsnCode, 32),
          currentQty: addedUnits,
          unit: stockUnit,
          lastRate: unitLandingRate,
          avgCost: unitLandingRate,
          gstPercent: line.gstPercent == null ? null : Math.min(100, Math.max(0, Number(line.gstPercent))),
          lowStockThreshold: 2,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        committed.push({ itemName: cleanName, quantity: addedUnits, action: 'created' });
      }
    }

    await batch.commit();
    const learnedRules = extractLearnedVendorRules(
      { ...invoice, lineItems: lines },
      companyId,
      uid,
      existingInventory,
    );
    await saveLearnedRulesCloud(companyId, uid, learnedRules);
    await appendAuditLog(user, session, {
      action: 'bill_approved',
      targetId: invoice.invoiceId,
      summary: `Approved ${invoice.vendorName || 'Supplier Bill'}${invoice.billNumber ? ` #${invoice.billNumber}` : ''} (${committed.length} SKUs updated)`,
    });
    return { committed };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, invPath);
  }
}

export async function rejectPendingInvoice(
  user: User | null,
  session: AuthSession,
  invoiceId: string,
  rejectionNote: string,
): Promise<void> {
  if (session.accountType !== 'company' || !session.company) return;
  const companyId = session.company.companyId;
  const note = rejectionNote.trim().slice(0, 300) || 'Rejected by Company Admin';
  if (!isCloudSession(user, session)) {
    writeLocalCompanyInvoices(
      companyId,
      readLocalCompanyInvoices(companyId).map((inv) =>
        inv.invoiceId === invoiceId
          ? {
              ...inv,
              approvalStatus: 'Rejected',
              approvedByUid: session.uid,
              rejectionNote: note,
              status: 'Blocked',
              updatedAt: new Date().toISOString(),
            }
          : inv,
      ),
    );
    await appendAuditLog(null, session, {
      action: 'bill_rejected',
      targetId: invoiceId,
      summary: `Rejected bill ${invoiceId}: ${note}`,
    });
    return;
  }
  const path = `companies/${companyId}/invoices/${invoiceId}`;
  try {
    await updateDoc(doc(db, path), {
      approvalStatus: 'Rejected',
      approvedByUid: user.uid,
      rejectionNote: note,
      status: 'Blocked',
      updatedAt: serverTimestamp(),
    });
    await appendAuditLog(user, session, {
      action: 'bill_rejected',
      targetId: invoiceId,
      summary: `Rejected bill ${invoiceId}: ${note}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCompanySettings(
  user: User | null,
  session: AuthSession,
  patch: Pick<CompanyProfile, 'name' | 'gstin' | 'homeStateCode' | 'requireEmployeeApproval'> & {
    requireStaffCodeToJoin?: boolean;
    gstScheme?: CompanyGstScheme;
    tradeType?: BusinessTradeType;
  },
): Promise<CompanyProfile> {
  if (session.accountType !== 'company' || !session.company) {
    throw new Error('Company settings apply to Company workspaces only.');
  }
  const company = session.company;
  const companyId = company.companyId;
  const nextScheme: CompanyGstScheme = patch.gstScheme || company.gstScheme || 'regular';
  const nextTrade: BusinessTradeType = patch.tradeType || company.tradeType || 'distributor';
  const nextRequireStaffCode =
    patch.requireStaffCodeToJoin !== undefined
      ? Boolean(patch.requireStaffCodeToJoin)
      : Boolean(company.requireStaffCodeToJoin);
  const cleanGstin =
    nextScheme === 'unregistered' ? '' : patch.gstin.trim().toUpperCase().slice(0, 15);
  const gstCheck = cleanGstin ? validateGstin(cleanGstin) : null;
  const next: CompanyProfile = {
    ...company,
    name: patch.name.trim().slice(0, 160) || company.name,
    gstin: cleanGstin,
    homeStateCode: (gstCheck?.stateCode || patch.homeStateCode || company.homeStateCode).slice(0, 2),
    requireEmployeeApproval: patch.requireEmployeeApproval,
    requireStaffCodeToJoin: nextRequireStaffCode,
    gstScheme: nextScheme,
    tradeType: nextTrade,
  };

  if (!isCloudSession(user, session)) {
    saveLocalCompanies(
      getLocalCompanies().map((c) => (c.companyId === companyId ? next : c)),
    );
    saveLocalSession({ ...session, tradeType: nextTrade, company: next });
    await appendAuditLog(null, session, {
      action: 'policy_updated',
      targetId: companyId,
      summary: `Policy updated (${nextScheme}, Approval: ${next.requireEmployeeApproval ? 'On' : 'Off'}, Staff Code Lock: ${nextRequireStaffCode ? 'On' : 'Off'})`,
    });
    return next;
  }

  const path = `companies/${companyId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, path), {
      name: next.name,
      gstin: next.gstin || null,
      homeStateCode: next.homeStateCode,
      requireEmployeeApproval: next.requireEmployeeApproval,
      requireStaffCodeToJoin: nextRequireStaffCode,
      gstScheme: nextScheme,
      tradeType: nextTrade,
      updatedAt: serverTimestamp(),
    });
    if (company.inviteCode) {
      const invRef = doc(db, `inviteCodes/${company.inviteCode}`);
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        batch.update(invRef, {
          companyName: next.name,
          requireStaffCodeToJoin: nextRequireStaffCode,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    await appendAuditLog(user, session, {
      action: 'policy_updated',
      targetId: companyId,
      summary: `Policy updated (${nextScheme}, Approval: ${next.requireEmployeeApproval ? 'On' : 'Off'}, Staff Code Lock: ${nextRequireStaffCode ? 'On' : 'Off'})`,
    });
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rotateCompanyInviteCode(
  user: User | null,
  session: AuthSession,
): Promise<CompanyProfile> {
  if (session.accountType !== 'company' || !session.company || session.role !== 'admin') {
    throw new Error('Only a Company Admin can rotate the company invite code.');
  }
  const company = session.company;
  const companyId = company.companyId;
  const newInviteCode = sanitizeId(generateInviteCode(company.name), 'CODE');
  const next: CompanyProfile = { ...company, inviteCode: newInviteCode };

  if (!isCloudSession(user, session)) {
    saveLocalCompanies(
      getLocalCompanies().map((c) => (c.companyId === companyId ? next : c)),
    );
    saveLocalSession({ ...session, company: next });
    await appendAuditLog(null, session, {
      action: 'invite_rotated',
      targetId: newInviteCode,
      summary: `Rotated company invite code (${company.inviteCode} -> ${newInviteCode})`,
    });
    return next;
  }

  const compPath = `companies/${companyId}`;
  try {
    const batch = writeBatch(db);
    if (company.inviteCode) {
      const oldRef = doc(db, `inviteCodes/${company.inviteCode}`);
      const oldSnap = await getDoc(oldRef);
      if (oldSnap.exists()) {
        batch.update(oldRef, {
          active: false,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.set(doc(db, `inviteCodes/${newInviteCode}`), {
      inviteCode: newInviteCode,
      companyId,
      companyName: company.name,
      active: true,
      requireStaffCodeToJoin: Boolean(company.requireStaffCodeToJoin),
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, compPath), {
      inviteCode: newInviteCode,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await appendAuditLog(user, session, {
      action: 'invite_rotated',
      targetId: newInviteCode,
      summary: `Rotated company invite code (${company.inviteCode} -> ${newInviteCode})`,
    });
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, compPath);
  }
}

export async function toggleMemberStatus(
  user: User | null,
  session: AuthSession,
  memberUid: string,
  nextStatus: 'active' | 'disabled',
  options?: { isPendingInvite?: boolean },
): Promise<void> {
  if (session.accountType !== 'company' || !session.company) return;
  const companyId = session.company.companyId;
  if (!isCloudSession(user, session)) {
    const map = getLocalMembersMap();
    map[companyId] = (map[companyId] ?? []).map((m) =>
      m.userId === memberUid ? { ...m, status: nextStatus } : m,
    );
    saveLocalMembersMap(map);
    await appendAuditLog(null, session, {
      action: 'staff_changed',
      targetId: memberUid,
      summary: `Set staff ${memberUid} status to ${nextStatus}`,
    });
    return;
  }
  const path = options?.isPendingInvite
    ? `companies/${companyId}/staffRoster/${memberUid}`
    : `companies/${companyId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, path), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await appendAuditLog(user, session, {
      action: 'staff_changed',
      targetId: memberUid,
      summary: `Set ${options?.isPendingInvite ? 'Staff Code' : 'member'} ${memberUid} status to ${nextStatus}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sanitizePaymentEntryForStorage(entry: PaymentEntry): PaymentEntry {
  const safe: PaymentEntry = {
    id: sanitizeId(entry.id, 'pay').slice(0, 64),
    amount: Math.max(0, Number(Number(entry.amount || 0).toFixed(2))),
    date: (entry.date || new Date().toISOString().slice(0, 10)).slice(0, 32),
    mode: entry.mode,
  };
  if (entry.utrRef && entry.utrRef.trim()) {
    safe.utrRef = entry.utrRef.trim().slice(0, 80);
  }
  if (entry.note && entry.note.trim()) {
    safe.note = entry.note.trim().slice(0, 140);
  }
  return safe;
}

export async function recordInvoicePayment(
  user: User | null,
  session: AuthSession | null,
  invoice: ExtractionResult,
  payment: {
    amount: number;
    date: string;
    mode: PaymentMode;
    utrRef?: string | null;
    note?: string | null;
    vendorUpiId?: string | null;
  },
): Promise<ExtractionResult> {
  if (!session) return invoice;
  const totalPayable = getInvoicePayableTotal(invoice);
  const existingEntries = Array.isArray(invoice.paymentEntries) ? invoice.paymentEntries : [];
  const cleanAmount = Math.max(0, Number(Number(payment.amount || 0).toFixed(2)));
  const cleanVendorUpi =
    payment.vendorUpiId !== undefined
      ? clampStr(payment.vendorUpiId, 100)
      : clampStr(invoice.vendorUpiId, 100);

  let nextEntries = existingEntries.map(sanitizePaymentEntryForStorage);
  if (cleanAmount > 0) {
    const newEntry = sanitizePaymentEntryForStorage({
      id: makeFirestoreId('pay'),
      amount: cleanAmount,
      date: payment.date || new Date().toISOString().slice(0, 10),
      mode: payment.mode,
      utrRef: payment.utrRef ?? null,
      note: payment.note ?? null,
    });
    nextEntries = [...nextEntries, newEntry].slice(-20);
  }

  const summary = computePaymentSummary(totalPayable, nextEntries, invoice.paymentStatus, invoice.paidAmount);
  const lastEntry = nextEntries.length > 0 ? nextEntries[nextEntries.length - 1] : null;
  const nowIso = new Date().toISOString();

  const updatedInvoice: ExtractionResult = {
    ...invoice,
    paymentStatus: summary.paymentStatus,
    paidAmount: summary.paidAmount,
    balanceDue: summary.balanceDue,
    paymentEntries: nextEntries,
    lastPaymentMode: lastEntry?.mode ?? invoice.lastPaymentMode ?? null,
    lastPaymentRef: lastEntry?.utrRef ?? invoice.lastPaymentRef ?? null,
    vendorUpiId: cleanVendorUpi,
    updatedAt: nowIso,
  };

  if (session.accountType === 'individual') {
    if (!isCloudSession(user, session)) {
      writeLocalIndividualInvoices(
        session.uid,
        readLocalIndividualInvoices(session.uid).map((inv) =>
          inv.invoiceId === invoice.invoiceId ? updatedInvoice : inv,
        ),
      );
      await appendAuditLog(null, session, {
        action: 'payment_recorded',
        targetId: invoice.invoiceId,
        summary: `Recorded ₹${cleanAmount.toFixed(2)} (${payment.mode}) on ${invoice.vendorName || 'bill'} -> ${summary.paymentStatus}`,
      });
      return updatedInvoice;
    }
    const path = `users/${user.uid}/personalInvoices/${invoice.invoiceId}`;
    try {
      await updateDoc(doc(db, path), {
        paymentStatus: summary.paymentStatus,
        paidAmount: summary.paidAmount,
        balanceDue: summary.balanceDue,
        paymentEntries: nextEntries,
        lastPaymentMode: updatedInvoice.lastPaymentMode ?? null,
        lastPaymentRef: updatedInvoice.lastPaymentRef ?? null,
        vendorUpiId: cleanVendorUpi ?? null,
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog(user, session, {
        action: 'payment_recorded',
        targetId: invoice.invoiceId,
        summary: `Recorded ₹${cleanAmount.toFixed(2)} (${payment.mode}) on ${invoice.vendorName || 'bill'} -> ${summary.paymentStatus}`,
      });
      return updatedInvoice;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const companyId = session.company!.companyId;
  if (!isCloudSession(user, session)) {
    writeLocalCompanyInvoices(
      companyId,
      readLocalCompanyInvoices(companyId).map((inv) =>
        inv.invoiceId === invoice.invoiceId ? updatedInvoice : inv,
      ),
    );
    await appendAuditLog(null, session, {
      action: 'payment_recorded',
      targetId: invoice.invoiceId,
      summary: `Recorded ₹${cleanAmount.toFixed(2)} (${payment.mode}) on ${invoice.vendorName || 'bill'} -> ${summary.paymentStatus}`,
    });
    return updatedInvoice;
  }
  const path = `companies/${companyId}/invoices/${invoice.invoiceId}`;
  try {
    await updateDoc(doc(db, path), {
      paymentStatus: summary.paymentStatus,
      paidAmount: summary.paidAmount,
      balanceDue: summary.balanceDue,
      paymentEntries: nextEntries,
      lastPaymentMode: updatedInvoice.lastPaymentMode ?? null,
      lastPaymentRef: updatedInvoice.lastPaymentRef ?? null,
      vendorUpiId: cleanVendorUpi ?? null,
      updatedAt: serverTimestamp(),
    });
    await appendAuditLog(user, session, {
      action: 'payment_recorded',
      targetId: invoice.invoiceId,
      summary: `Recorded ₹${cleanAmount.toFixed(2)} (${payment.mode}) on ${invoice.vendorName || 'bill'} -> ${summary.paymentStatus}`,
    });
    return updatedInvoice;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetInvoicePayments(
  user: User | null,
  session: AuthSession | null,
  invoice: ExtractionResult,
): Promise<ExtractionResult> {
  if (!session) return invoice;
  const totalPayable = getInvoicePayableTotal(invoice);
  const nowIso = new Date().toISOString();
  const updatedInvoice: ExtractionResult = {
    ...invoice,
    paymentStatus: 'Unpaid',
    paidAmount: 0,
    balanceDue: totalPayable,
    paymentEntries: [],
    lastPaymentMode: null,
    lastPaymentRef: null,
    updatedAt: nowIso,
  };

  if (session.accountType === 'individual') {
    if (!isCloudSession(user, session)) {
      writeLocalIndividualInvoices(
        session.uid,
        readLocalIndividualInvoices(session.uid).map((inv) =>
          inv.invoiceId === invoice.invoiceId ? updatedInvoice : inv,
        ),
      );
      await appendAuditLog(null, session, {
        action: 'payment_reset',
        targetId: invoice.invoiceId,
        summary: `Reset payments to Unpaid on ${invoice.vendorName || invoice.invoiceId}`,
      });
      return updatedInvoice;
    }
    const path = `users/${user.uid}/personalInvoices/${invoice.invoiceId}`;
    try {
      await updateDoc(doc(db, path), {
        paymentStatus: 'Unpaid',
        paidAmount: 0,
        balanceDue: totalPayable,
        paymentEntries: [],
        lastPaymentMode: null,
        lastPaymentRef: null,
        updatedAt: serverTimestamp(),
      });
      await appendAuditLog(user, session, {
        action: 'payment_reset',
        targetId: invoice.invoiceId,
        summary: `Reset payments to Unpaid on ${invoice.vendorName || invoice.invoiceId}`,
      });
      return updatedInvoice;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const companyId = session.company!.companyId;
  if (!isCloudSession(user, session)) {
    writeLocalCompanyInvoices(
      companyId,
      readLocalCompanyInvoices(companyId).map((inv) =>
        inv.invoiceId === invoice.invoiceId ? updatedInvoice : inv,
      ),
    );
    await appendAuditLog(null, session, {
      action: 'payment_reset',
      targetId: invoice.invoiceId,
      summary: `Reset payments to Unpaid on ${invoice.vendorName || invoice.invoiceId}`,
    });
    return updatedInvoice;
  }
  const path = `companies/${companyId}/invoices/${invoice.invoiceId}`;
  try {
    await updateDoc(doc(db, path), {
      paymentStatus: 'Unpaid',
      paidAmount: 0,
      balanceDue: totalPayable,
      paymentEntries: [],
      lastPaymentMode: null,
      lastPaymentRef: null,
      updatedAt: serverTimestamp(),
    });
    await appendAuditLog(user, session, {
      action: 'payment_reset',
      targetId: invoice.invoiceId,
      summary: `Reset payments to Unpaid on ${invoice.vendorName || invoice.invoiceId}`,
    });
    return updatedInvoice;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateInvoicePaymentStatus(
  user: User | null,
  session: AuthSession | null,
  invoiceId: string,
  paymentStatus: PaymentStatus,
): Promise<void> {
  if (!session) return;

  if (session.accountType === 'individual') {
    if (!isCloudSession(user, session)) {
      writeLocalIndividualInvoices(
        session.uid,
        readLocalIndividualInvoices(session.uid).map((inv) => {
          if (inv.invoiceId !== invoiceId) return inv;
          const total = getInvoicePayableTotal(inv);
          return {
            ...inv,
            paymentStatus,
            paidAmount: paymentStatus === 'Paid' ? total : 0,
            balanceDue: paymentStatus === 'Paid' ? 0 : total,
            paymentEntries: paymentStatus === 'Unpaid' ? [] : inv.paymentEntries,
            updatedAt: new Date().toISOString(),
          };
        }),
      );
      return;
    }
    const path = `users/${user.uid}/personalInvoices/${invoiceId}`;
    try {
      await updateDoc(doc(db, path), {
        paymentStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const companyId = session.company!.companyId;
  if (!isCloudSession(user, session)) {
    writeLocalCompanyInvoices(
      companyId,
      readLocalCompanyInvoices(companyId).map((inv) => {
        if (inv.invoiceId !== invoiceId) return inv;
        const total = getInvoicePayableTotal(inv);
        return {
          ...inv,
          paymentStatus,
          paidAmount: paymentStatus === 'Paid' ? total : 0,
          balanceDue: paymentStatus === 'Paid' ? 0 : total,
          paymentEntries: paymentStatus === 'Unpaid' ? [] : inv.paymentEntries,
          updatedAt: new Date().toISOString(),
        };
      }),
    );
    return;
  }
  const path = `companies/${companyId}/invoices/${invoiceId}`;
  try {
    await updateDoc(doc(db, path), {
      paymentStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateInventoryItem(
  user: User | null,
  session: AuthSession | null,
  item: InventoryItem,
): Promise<void> {
  if (!session) return;

  if (session.accountType === 'individual') {
    if (!isCloudSession(user, session)) {
      writeLocalIndividualInventory(
        session.uid,
        readLocalIndividualInventory(session.uid).map((existing) =>
          existing.id === item.id
            ? { ...item, hsnCode: null, updatedAt: new Date().toISOString() }
            : existing,
        ),
      );
      return;
    }
    const path = `users/${user.uid}/personalInventory/${item.id}`;
    try {
      await updateDoc(doc(db, path), {
        itemName: item.itemName.trim().slice(0, 160),
        currentQty: Math.max(0, Number(item.currentQty) || 0),
        unit: clampStr(item.unit, 24),
        lastRate: Math.max(0, Number(item.lastRate) || 0),
        avgCost: Math.max(0, Number(item.avgCost ?? item.lastRate) || 0),
        gstPercent: item.gstPercent == null ? null : Math.min(100, Math.max(0, Number(item.gstPercent))),
        lowStockThreshold: Math.max(0, Number(item.lowStockThreshold) || 0),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const companyId = session.company!.companyId;
  if (!isCloudSession(user, session)) {
    writeLocalCompanyInventory(
      companyId,
      readLocalCompanyInventory(companyId).map((existing) =>
        existing.id === item.id ? { ...item, updatedAt: new Date().toISOString() } : existing,
      ),
    );
    return;
  }
  const path = `companies/${companyId}/inventory/${item.id}`;
  try {
    await updateDoc(doc(db, path), {
      itemName: item.itemName.trim().slice(0, 160),
      hsnCode: clampStr(item.hsnCode, 32),
      currentQty: Math.max(0, Number(item.currentQty) || 0),
      unit: clampStr(item.unit, 24),
      lastRate: Math.max(0, Number(item.lastRate) || 0),
      avgCost: Math.max(0, Number(item.avgCost ?? item.lastRate) || 0),
      gstPercent: item.gstPercent == null ? null : Math.min(100, Math.max(0, Number(item.gstPercent))),
      lowStockThreshold: Math.max(0, Number(item.lowStockThreshold) || 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeInventoryItem(
  user: User | null,
  session: AuthSession | null,
  itemId: string,
): Promise<void> {
  if (!session) return;

  if (session.accountType === 'individual') {
    if (!isCloudSession(user, session)) {
      const target = readLocalIndividualInventory(session.uid).find((i) => i.id === itemId);
      writeLocalIndividualInventory(
        session.uid,
        readLocalIndividualInventory(session.uid).filter((i) => i.id !== itemId),
      );
      await appendAuditLog(null, session, {
        action: 'inventory_deleted',
        targetId: itemId,
        summary: `Deleted inventory item ${target?.itemName || itemId}`,
      });
      return;
    }
    const path = `users/${user.uid}/personalInventory/${itemId}`;
    try {
      await deleteDoc(doc(db, path));
      await appendAuditLog(user, session, {
        action: 'inventory_deleted',
        targetId: itemId,
        summary: `Deleted inventory SKU ${itemId}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    return;
  }

  const companyId = session.company!.companyId;
  if (!isCloudSession(user, session)) {
    const target = readLocalCompanyInventory(companyId).find((i) => i.id === itemId);
    writeLocalCompanyInventory(
      companyId,
      readLocalCompanyInventory(companyId).filter((i) => i.id !== itemId),
    );
    await appendAuditLog(null, session, {
      action: 'inventory_deleted',
      targetId: itemId,
      summary: `Deleted inventory SKU ${target?.itemName || itemId}`,
    });
    return;
  }
  const path = `companies/${companyId}/inventory/${itemId}`;
  try {
    await deleteDoc(doc(db, path));
    await appendAuditLog(user, session, {
      action: 'inventory_deleted',
      targetId: itemId,
      summary: `Deleted inventory SKU ${itemId}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
