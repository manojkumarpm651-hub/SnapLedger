import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ClipboardEdit,
  FileText,
  Menu,
  Package,
  ScanLine,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { AuthGateView } from './components/AuthGateView';
import { CaptureView } from './components/CaptureView';
import { ConfirmationView } from './components/ConfirmationView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HelpView } from './components/HelpView';
import { HistoryView } from './components/HistoryView';
import { IndividualTourModal } from './components/IndividualTourModal';
import { InventoryView } from './components/InventoryView';
import { ManualEntryView } from './components/ManualEntryView';
import { MobileMoreSheet } from './components/MobileMoreSheet';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ReviewView } from './components/ReviewView';
import { SecurityPinModal } from './components/SecurityPinModal';
import { TabletNavRail } from './components/TabletNavRail';
import { TeamWorkflowView } from './components/TeamWorkflowView';
import { TopBar, type AppView } from './components/TopBar';
import {
  findDuplicateInvoice,
  isGstComplianceEnabled,
  parseGstQrPayload,
  recalculateReviewState,
  verifyAndNormalizeExtraction,
} from './lib/guardrails';
import { clearApiSessionToken, postProtectedApiJson } from './lib/apiSession';
import { getUiCopy, loadUiLanguage, saveUiLanguage } from './lib/i18n';
import {
  getMobileBottomBarItems,
  popViewHistory,
  pushViewHistory,
  resolveActiveMobileBottomTab,
  shouldShowCompactBack,
  type MobileBottomItemId,
} from './lib/navigation';
import { retrieveBillExtractionHints } from './lib/rag';
import { useDisplayProfile } from './lib/useDisplayProfile';
import {
  applyThemeClass,
  loadThemePreference,
  saveThemePreference,
  type ThemeMode,
} from './lib/theme';
import {
  createWorkspacePinRecord,
  loadWorkspacePinRecord,
  removeWorkspacePinRecord,
  saveWorkspacePinRecord,
  verifyWorkspacePinRecord,
  type WorkspacePinRecord,
} from './lib/securityLock';
import { detectGstQrFromImage } from './lib/qr-scanner';
import { LOCAL_SHOP_SAMPLE, MARUTI_DERISK_PAYLOAD } from './lib/sample-cases';
import {
  approvePendingInvoice,
  clearLocalSession,
  commitOrSubmitExtraction,
  createCompanyEmployee,
  createOrLoadCloudIndividualSession,
  deleteVendorRule,
  fetchAuditLogs,
  fetchCompanyMembers,
  fetchInventory,
  fetchInvoiceLineItems,
  fetchInvoices,
  fetchUserCloudSessions,
  fetchVendorRules,
  joinCloudCompanyAsEmployee,
  joinLocalCompanyAsEmployee,
  loadLocalSession,
  logPinChangeAudit,
  loginLocalDemoSession,
  loginLocalIndividualDemoSession,
  recordInvoicePayment,
  registerCloudCompany,
  registerLocalCompanySession,
  registerLocalIndividualSession,
  rejectPendingInvoice,
  removeCompanyEmployee,
  removeInventoryItem,
  resetInvoicePayments,
  rotateCompanyInviteCode,
  saveLocalSession,
  toggleMemberStatus,
  updateCompanyEmployee,
  updateCompanySettings,
  updateIndividualProfile,
  updateInventoryItem,
} from './lib/store';
import type {
  AuditLogEntry,
  AuthSession,
  BusinessTradeType,
  CompanyGstScheme,
  CompanyMember,
  CompanyProfile,
  CompanyRole,
  ExtractionResult,
  GstQrParsedData,
  InventoryItem,
  ParsedLineItem,
  PaymentMode,
  TargetLanguage,
  VendorRule,
} from './lib/types';

const EXTRACTION_STEPS_COMPANY = [
  'Detecting language & scanning e-Invoice QR…',
  'Translating line items & reading GST/HSN…',
  'Applying Vendor Memory, GSTIN & TDS math…',
];

const EXTRACTION_STEPS_LOCAL_SHOP = [
  'Detecting language & reading supplier bill…',
  'Translating line items & units…',
  'Applying Vendor Memory & verifying shop totals…',
];

const EXTRACTION_STEPS_INDIVIDUAL = [
  'Detecting language & reading receipt…',
  'Translating item names & units…',
  'Verifying totals & matching personal stock…',
];

const TOUR_SEEN_PREFIX = 'snap_v2_indiv_tour_seen_';

function SnapToStockApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudSessions, setCloudSessions] = useState<AuthSession[]>([]);
  const [session, setSession] = useState<AuthSession | null>(() => loadLocalSession());

  const [view, setView] = useState<AppView>('scan');
  const [viewHistory, setViewHistory] = useState<AppView[]>(['scan']);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [invoices, setInvoices] = useState<ExtractionResult[]>([]);
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [vendorRules, setVendorRules] = useState<VendorRule[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [unlockedWorkspaces, setUnlockedWorkspaces] = useState<Record<string, boolean>>({});
  const [activePinRecord, setActivePinRecord] = useState<WorkspacePinRecord | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>(() => loadUiLanguage());
  const t = useMemo(() => getUiCopy(targetLanguage), [targetLanguage]);

  const [theme, setTheme] = useState<ThemeMode>(() => loadThemePreference());
  useEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      saveThemePreference(next);
      return next;
    });
  }, []);

  const [showTour, setShowTour] = useState(false);
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const { profile: displayProfile, setDisplayOverride } = useDisplayProfile();

  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [detectedQrData, setDetectedQrData] = useState<GstQrParsedData | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractStepIndex, setExtractStepIndex] = useState(0);
  const [extractError, setExtractError] = useState<string | null>(null);

  const [reviewResult, setReviewResult] = useState<ExtractionResult | null>(null);
  const [committing, setCommitting] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [commitOutcome, setCommitOutcome] = useState<'committed' | 'submitted_for_approval'>('committed');
  const [committedItems, setCommittedItems] = useState<
    { itemName: string; quantity: number; action: 'merged' | 'created' }[]
  >([]);
  const [committedVendor, setCommittedVendor] = useState<string | null>(null);

  const activeWorkspacePinKey = useMemo(() => {
    if (!session) return '';
    return session.accountType === 'company'
      ? session.company?.companyId || session.uid
      : session.uid;
  }, [session]);

  useEffect(() => {
    if (!activeWorkspacePinKey) {
      setActivePinRecord(null);
      return;
    }
    setActivePinRecord(loadWorkspacePinRecord(activeWorkspacePinKey));
  }, [activeWorkspacePinKey]);

  const isWorkspaceLocked = Boolean(
    session && activePinRecord && !unlockedWorkspaces[activeWorkspacePinKey],
  );

  // Idle auto-lock when workspace has a PIN & timeout > 0
  useEffect(() => {
    if (!session || !activePinRecord || activePinRecord.idleMinutes <= 0 || isWorkspaceLocked) {
      return;
    }
    const timeoutMs = activePinRecord.idleMinutes * 60_000;
    let lastActivityMs = Date.now();
    let timer = setTimeout(() => {
      setUnlockedWorkspaces((prev) => {
        const next = { ...prev };
        delete next[activeWorkspacePinKey];
        return next;
      });
    }, timeoutMs);

    const resetTimer = () => {
      lastActivityMs = Date.now();
      clearTimeout(timer);
      timer = setTimeout(() => {
        setUnlockedWorkspaces((prev) => {
          const next = { ...prev };
          delete next[activeWorkspacePinKey];
          return next;
        });
      }, timeoutMs);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastActivityMs >= timeoutMs) {
        setUnlockedWorkspaces((prev) => {
          const next = { ...prev };
          delete next[activeWorkspacePinKey];
          return next;
        });
      }
    };

    window.addEventListener('pointerdown', resetTimer, { passive: true });
    window.addEventListener('keydown', resetTimer, { passive: true });
    window.addEventListener('touchstart', resetTimer, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('touchstart', resetTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [session, activePinRecord, activeWorkspacePinKey, isWorkspaceLocked]);

  // Trigger basic guided tour automatically the first time an Individual session opens
  useEffect(() => {
    if (!session || session.accountType !== 'individual' || isWorkspaceLocked) {
      setShowTour(false);
      return;
    }
    const key = `${TOUR_SEEN_PREFIX}${session.uid}`;
    if (!localStorage.getItem(key)) {
      setShowTour(true);
    }
  }, [session, isWorkspaceLocked]);

  function handleCloseTour() {
    if (session?.accountType === 'individual') {
      localStorage.setItem(`${TOUR_SEEN_PREFIX}${session.uid}`, '1');
    }
    setShowTour(false);
  }

  // Subscribe to Firebase Google Auth state and re-verify active cloud workspace membership
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        try {
          const found = await fetchUserCloudSessions(nextUser);
          setCloudSessions(found);
          setSession((prev) => {
            if (!prev || prev.mode !== 'cloud') return prev;
            const liveMatch = found.find((candidate) =>
              prev.accountType === 'individual'
                ? candidate.accountType === 'individual'
                : candidate.accountType === 'company' &&
                  candidate.company?.companyId === prev.company?.companyId,
            );
            if (!liveMatch) {
              clearLocalSession();
              setAuthError('Your cloud workspace access is no longer active. Please sign in or re-select a workspace.');
              return null;
            }
            saveLocalSession(liveMatch);
            return liveMatch;
          });
        } catch (err) {
          console.error('Failed to fetch cloud workspaces:', err);
          setCloudSessions([]);
        }
      } else {
        setCloudSessions([]);
        setSession((prev) => {
          if (prev?.mode === 'cloud') {
            clearLocalSession();
            return null;
          }
          return prev;
        });
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadWorkspaceData = useCallback(
    async (activeSession: AuthSession, currentUser: User | null) => {
      setLoadingData(true);
      try {
        const [invItems, invHistory, teamList, rulesList, logsList] = await Promise.all([
          fetchInventory(currentUser, activeSession),
          fetchInvoices(currentUser, activeSession),
          fetchCompanyMembers(currentUser, activeSession),
          fetchVendorRules(currentUser, activeSession),
          fetchAuditLogs(currentUser, activeSession),
        ]);
        setInventory(invItems);
        setInvoices(invHistory);
        setMembers(teamList);
        setVendorRules(rulesList);
        setAuditLogs(logsList);
      } catch (err) {
        console.error('Failed to load workspace:', err);
      } finally {
        setLoadingData(false);
      }
    },
    [],
  );

  // Load scoped inventory, bills, team members & vendor rules whenever session changes
  useEffect(() => {
    if (!authReady || !session) return;
    if (session.mode === 'cloud' && !user) return;
    loadWorkspaceData(session, user);
  }, [authReady, session, user, loadWorkspaceData]);

  // Scroll to top whenever switching screens so mobile navigation always lands cleanly
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [view]);

  // Navigate to a view while recording in-app history & browser history state
  const navigateTo = useCallback((nextView: AppView) => {
    setExtractError(null);
    setView((current) => {
      if (current === nextView) return current;
      setViewHistory((prev) => pushViewHistory(prev, nextView));
      try {
        window.history.pushState({ snapView: nextView }, '');
      } catch {
        // Ignore history API restrictions in embedded sandboxes
      }
      return nextView;
    });
  }, []);

  const navigateBack = useCallback(
    (fallback: AppView = 'scan') => {
      setExtractError(null);
      setViewHistory((prev) => {
        const { previousView, nextStack } = popViewHistory(prev, fallback);
        setView(previousView);
        return nextStack;
      });
    },
    [],
  );

  // Sync browser/mobile hardware Back button with in-app navigation stack
  useEffect(() => {
    if (!session) return;
    function handlePopState(event: PopStateEvent) {
      const targetView = (event.state as { snapView?: AppView } | null)?.snapView;
      if (targetView) {
        if (targetView === 'review' && !reviewResult) {
          setView('scan');
          return;
        }
        setView(targetView);
        return;
      }
      navigateBack('scan');
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [session, reviewResult, navigateBack]);

  // Rotate status message while Gemini Vision runs
  useEffect(() => {
    if (!extracting) return;
    const timer = setInterval(() => {
      setExtractStepIndex((prev) => (prev + 1) % 3);
    }, 2000);
    return () => clearInterval(timer);
  }, [extracting]);

  const duplicateMatch = useMemo(() => {
    if (!reviewResult) return null;
    return findDuplicateInvoice(reviewResult, invoices);
  }, [reviewResult, invoices]);

  const pendingApprovalCount = useMemo(
    () =>
      session?.accountType === 'company'
        ? invoices.filter((inv) => inv.approvalStatus === 'Pending Approval').length
        : 0,
    [invoices, session],
  );

  async function handleGoogleSignIn(): Promise<User | null> {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user?.emailVerified) {
        const found = await fetchUserCloudSessions(cred.user);
        setCloudSessions(found);
      }
      return cred.user;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In was cancelled.');
      return null;
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleGoogleSignOut() {
    setAuthBusy(true);
    try {
      clearApiSessionToken();
      await signOut(auth);
      setCloudSessions([]);
      if (session?.mode === 'cloud') {
        clearLocalSession();
        setSession(null);
      }
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleRegisterIndividual(
    mode: 'local' | 'cloud',
    params: { displayName: string; workspaceLabel: string; tradeType?: BusinessTradeType },
  ) {
    if (mode === 'local') {
      const next = registerLocalIndividualSession(params);
      setSession(next);
      setView('scan');
      return;
    }
    const currentUser = auth.currentUser || user;
    if (!currentUser) {
      throw new Error('Sign in with Google first to sync your Individual ledger in the cloud.');
    }
    const next = await createOrLoadCloudIndividualSession(currentUser, params);
    setCloudSessions((prev) => {
      const filtered = prev.filter((s) => s.accountType !== 'individual');
      return [next, ...filtered];
    });
    saveLocalSession(next);
    setSession(next);
    setView('scan');
  }

  function handleEnterIndividualDemo() {
    const next = loginLocalIndividualDemoSession();
    setSession(next);
    setView('scan');
  }

  async function handleRegisterCompany(
    mode: 'local' | 'cloud',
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
  ) {
    if (mode === 'local') {
      const next = registerLocalCompanySession(params);
      setSession(next);
      setView('scan');
      return;
    }
    const currentUser = auth.currentUser || user;
    if (!currentUser) {
      throw new Error('Sign in with Google first to create a Cloud Company.');
    }
    const next = await registerCloudCompany(currentUser, params);
    setCloudSessions((prev) => [next, ...prev]);
    saveLocalSession(next);
    setSession(next);
    setView('scan');
  }

  async function handleJoinEmployee(
    mode: 'local' | 'cloud',
    params: {
      inviteCode: string;
      employeeName: string;
      department: string;
      employeeCode?: string;
    },
  ) {
    if (mode === 'local') {
      const next = joinLocalCompanyAsEmployee(params);
      setSession(next);
      setView('scan');
      return;
    }
    const currentUser = auth.currentUser || user;
    if (!currentUser) {
      throw new Error('Sign in with Google first to join a Cloud Company.');
    }
    const next = await joinCloudCompanyAsEmployee(currentUser, params);
    setCloudSessions((prev) => {
      const exists = prev.some(
        (s) => s.accountType === 'company' && s.company?.companyId === next.company?.companyId,
      );
      return exists ? prev : [next, ...prev];
    });
    saveLocalSession(next);
    setSession(next);
    setView('scan');
  }

  function handleEnterDemo(role: CompanyRole) {
    const next = loginLocalDemoSession(role);
    setSession(next);
    setView('scan');
  }

  function handleEnterCloudSession(next: AuthSession) {
    saveLocalSession(next);
    setSession(next);
    setView('scan');
  }

  async function handleExitWorkspace() {
    clearApiSessionToken();
    clearLocalSession();
    setUnlockedWorkspaces({});
    setSession(null);
    setShowTour(false);
    setMenuSheetOpen(false);
    setReviewResult(null);
    setImageDataUrl(null);
    setDetectedQrData(null);
    setInventory([]);
    setInvoices([]);
    setMembers([]);
    setVendorRules([]);
    setAuditLogs([]);
    setViewHistory(['scan']);
    setView('scan');
  }

  function handleLanguageChange(nextLang: TargetLanguage) {
    setTargetLanguage(nextLang);
    saveUiLanguage(nextLang);
  }

  async function handleImageSelected(url: string | null) {
    setExtractError(null);
    setImageDataUrl(url);
    if (!url || !session || !isGstComplianceEnabled(session.accountType, session.company?.gstScheme)) {
      setDetectedQrData(null);
      return;
    }
    const qr = await detectGstQrFromImage(url);
    setDetectedQrData(qr);
  }

  function handlePasteQrText(rawText: string): boolean {
    if (!session || !isGstComplianceEnabled(session.accountType, session.company?.gstScheme)) {
      return false;
    }
    const parsed = parseGstQrPayload(rawText);
    if (!parsed) return false;
    setDetectedQrData(parsed);
    return true;
  }

  async function handleExtractBill() {
    if (!imageDataUrl || !session) return;
    const match = imageDataUrl.match(/^data:(.+?);base64,(.*)$/);
    if (!match) {
      setExtractError('Invalid image data format. Please choose another bill image.');
      return;
    }
    const [, imageMime, imageBase64] = match;

    setExtracting(true);
    setExtractStepIndex(0);
    setExtractError(null);
    setCommitError(null);

    try {
      const isCompany = session.accountType === 'company';
      const taxCompliance = isGstComplianceEnabled(session.accountType, session.company?.gstScheme);
      const ragHints = retrieveBillExtractionHints({
        inventory,
        vendorRules: isCompany ? vendorRules : [],
      });
      const { response, payload } = await postProtectedApiJson('/api/extract-bill', {
        imageBase64,
        imageMime,
        billDateHint: new Date().toISOString().slice(0, 10),
        targetLanguage,
        ragHints,
        qrHint:
          taxCompliance && detectedQrData
            ? {
                irn: detectedQrData.irn,
                supplierGstin: detectedQrData.supplierGstin,
                buyerGstin: detectedQrData.buyerGstin,
                docNumber: detectedQrData.docNumber,
                docDate: detectedQrData.docDate,
                totalValue: detectedQrData.totalValue,
                mainHsnCode: detectedQrData.mainHsnCode,
              }
            : null,
      });
      if (!response.ok || !payload?.ok) {
        throw new Error(
          (typeof payload?.error === 'string' && payload.error) ||
            `Extraction failed (${response.status})`,
        );
      }

      const verified = verifyAndNormalizeExtraction(payload.data as Parameters<typeof verifyAndNormalizeExtraction>[0], inventory, {
        mode: session.accountType,
        gstScheme: session.company?.gstScheme,
        billDateHint: new Date().toISOString().slice(0, 10),
        targetLanguage,
        homeStateCode: session.company?.homeStateCode || '29',
        buyerGstinHint: taxCompliance ? session.company?.gstin || null : null,
        qrData: taxCompliance ? detectedQrData : null,
        source: taxCompliance && detectedQrData ? 'qr_scan' : 'ai_scan',
        vendorRules: isCompany ? vendorRules : [],
      });
      setReviewResult(verified);
      navigateTo('review');
    } catch (err) {
      setExtractError(
        err instanceof Error ? err.message : 'Could not extract line items from that photo.',
      );
    } finally {
      setExtracting(false);
    }
  }

  function handleLoadMarutiCaseStudy() {
    if (!session || session.accountType !== 'company') return;
    setExtractError(null);
    setCommitError(null);
    setImageDataUrl(null);
    setDetectedQrData(null);
    const verified = verifyAndNormalizeExtraction(MARUTI_DERISK_PAYLOAD, inventory, {
      mode: 'company',
      gstScheme: session.company?.gstScheme,
      targetLanguage,
      homeStateCode: session.company?.homeStateCode || '29',
      buyerGstinHint: session.company?.gstin || null,
      vendorRules,
    });
    setReviewResult(verified);
    navigateTo('review');
  }

  function handleLoadHindiSample() {
    if (!session) return;
    setExtractError(null);
    setCommitError(null);
    setImageDataUrl(null);
    setDetectedQrData(null);
    const taxCompliance = isGstComplianceEnabled(session.accountType, session.company?.gstScheme);
    const verified = verifyAndNormalizeExtraction(LOCAL_SHOP_SAMPLE, inventory, {
      mode: session.accountType,
      gstScheme: session.company?.gstScheme,
      targetLanguage,
      homeStateCode: session.company?.homeStateCode || '29',
      buyerGstinHint: taxCompliance ? session.company?.gstin || null : null,
      vendorRules: session.accountType === 'company' ? vendorRules : [],
    });
    setReviewResult(verified);
    navigateTo('review');
  }

  function handleUpdateReviewHeader(
    patch: Partial<
      Pick<
        ExtractionResult,
        | 'vendorName'
        | 'supplierGstin'
        | 'buyerGstin'
        | 'placeOfSupply'
        | 'billNumber'
        | 'billDate'
        | 'billType'
        | 'expenseCategory'
        | 'poNumber'
        | 'reverseCharge'
        | 'vendorIsMsme'
        | 'creditDays'
        | 'freightCharges'
        | 'additionalDiscount'
        | 'roundOff'
        | 'tdsPercent'
        | 'tcsAmount'
        | 'advancePaid'
        | 'vendorUpiId'
        | 'grandTotal'
        | 'extractionNotes'
      >
    >,
  ) {
    if (!reviewResult || !session) return;
    const merged: ExtractionResult = { ...reviewResult, ...patch };
    setReviewResult(
      recalculateReviewState(merged, inventory, {
        mode: session.accountType,
        gstScheme: session.company?.gstScheme,
        homeStateCode: session.company?.homeStateCode || '29',
      }),
    );
  }

  function handleUpdateReviewLine(index: number, patch: Partial<ParsedLineItem>) {
    if (!reviewResult || !session) return;
    const nextLines = reviewResult.lineItems.map((line, i) =>
      i === index ? { ...line, ...patch } : line,
    );
    const merged: ExtractionResult = { ...reviewResult, lineItems: nextLines };
    setReviewResult(
      recalculateReviewState(merged, inventory, {
        mode: session.accountType,
        gstScheme: session.company?.gstScheme,
        homeStateCode: session.company?.homeStateCode || '29',
      }),
    );
  }

  function handleAddReviewLine() {
    if (!reviewResult || !session) return;
    const newLine: ParsedLineItem = {
      id: `line-${Date.now()}`,
      itemName: 'New Item',
      originalItemName: null,
      hsnCode: null,
      quantity: 1,
      packMultiplier: 1,
      unit: 'PCS',
      rate: 0,
      discount: 0,
      discountType: 'amount',
      taxMode: 'exclusive',
      gstPercent: null,
      cgstPercent: null,
      sgstPercent: null,
      igstPercent: null,
      lineTotal: 0,
      taxableValue: 0,
      taxAmount: 0,
      confidence: 1,
      guardrailFlag: 'None',
    };
    const merged = { ...reviewResult, lineItems: [...reviewResult.lineItems, newLine] };
    setReviewResult(
      recalculateReviewState(merged, inventory, {
        mode: session.accountType,
        gstScheme: session.company?.gstScheme,
        homeStateCode: session.company?.homeStateCode || '29',
      }),
    );
  }

  function handleDeleteReviewLine(index: number) {
    if (!reviewResult || !session) return;
    const merged = {
      ...reviewResult,
      lineItems: reviewResult.lineItems.filter((_, i) => i !== index),
    };
    setReviewResult(
      recalculateReviewState(merged, inventory, {
        mode: session.accountType,
        gstScheme: session.company?.gstScheme,
        homeStateCode: session.company?.homeStateCode || '29',
      }),
    );
  }

  function handleStripFabricatedGst() {
    if (!reviewResult || !session) return;
    const stripped = {
      ...reviewResult,
      lineItems: reviewResult.lineItems.map((l) =>
        l.guardrailFlag === 'GST fabricated' ? { ...l, gstPercent: null } : l,
      ),
    };
    setReviewResult(
      recalculateReviewState(stripped, inventory, {
        mode: session.accountType,
        gstScheme: session.company?.gstScheme,
        homeStateCode: session.company?.homeStateCode || '29',
      }),
    );
  }

  function handleMatchGrandTotalToComputed() {
    if (!reviewResult || !session) return;
    setReviewResult(
      recalculateReviewState(reviewResult, inventory, {
        mode: session.accountType,
        gstScheme: session.company?.gstScheme,
        overrideGrandTotal: true,
        homeStateCode: session.company?.homeStateCode || '29',
      }),
    );
  }

  function handleApplySection170RoundOff() {
    if (!reviewResult || !session || session.accountType !== 'company') return;
    setReviewResult(
      recalculateReviewState(reviewResult, inventory, {
        mode: 'company',
        gstScheme: session.company?.gstScheme,
        applySection170RoundOff: true,
        homeStateCode: session.company?.homeStateCode || '29',
      }),
    );
  }

  async function handleCommitReview() {
    if (!session || !reviewResult || reviewResult.mathMismatch || reviewResult.lineItems.length === 0) {
      return;
    }
    setCommitting(true);
    setCommitError(null);
    try {
      const { outcome, committed } = await commitOrSubmitExtraction(
        user,
        session,
        reviewResult,
        inventory,
      );
      await loadWorkspaceData(session, user);
      setCommitOutcome(outcome);
      setCommittedItems(committed);
      setCommittedVendor(reviewResult.vendorName);
      setReviewResult(null);
      setImageDataUrl(null);
      setDetectedQrData(null);
      navigateTo('confirmation');
    } catch (err) {
      setCommitError(err instanceof Error ? err.message : 'Failed to save bill.');
    } finally {
      setCommitting(false);
    }
  }

  async function handleSaveManual(invoice: ExtractionResult) {
    if (!session) return;
    setCommitting(true);
    try {
      const { outcome, committed } = await commitOrSubmitExtraction(
        user,
        session,
        invoice,
        inventory,
      );
      await loadWorkspaceData(session, user);
      setCommitOutcome(outcome);
      setCommittedItems(committed);
      setCommittedVendor(invoice.vendorName);
      navigateTo('confirmation');
    } finally {
      setCommitting(false);
    }
  }

  async function handleApproveInvoice(invoice: ExtractionResult) {
    if (!session) return;
    setBusyActionId(invoice.invoiceId);
    try {
      await approvePendingInvoice(user, session, invoice, inventory);
      await loadWorkspaceData(session, user);
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleRejectInvoice(invoiceId: string, reason: string) {
    if (!session) return;
    setBusyActionId(invoiceId);
    try {
      await rejectPendingInvoice(user, session, invoiceId, reason);
      await loadWorkspaceData(session, user);
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleUpdateCompanyProfile(
    patch: Pick<CompanyProfile, 'name' | 'gstin' | 'homeStateCode' | 'requireEmployeeApproval'> & {
      requireStaffCodeToJoin?: boolean;
      gstScheme?: CompanyGstScheme;
      tradeType?: BusinessTradeType;
    },
  ) {
    if (!session || session.accountType !== 'company') return;
    const updatedCompany = await updateCompanySettings(user, session, patch);
    const nextSession = { ...session, company: updatedCompany };
    if (nextSession.mode === 'cloud') {
      saveLocalSession(nextSession);
    }
    setSession(nextSession);
    setAuditLogs(await fetchAuditLogs(user, nextSession));
  }

  async function handleRotateInviteCode() {
    if (!session || session.accountType !== 'company') return;
    const updatedCompany = await rotateCompanyInviteCode(user, session);
    const nextSession = { ...session, company: updatedCompany };
    if (nextSession.mode === 'cloud') {
      saveLocalSession(nextSession);
    }
    setSession(nextSession);
    setAuditLogs(await fetchAuditLogs(user, nextSession));
  }

  async function handleUnlockWithPin(candidatePin: string) {
    if (!activePinRecord || !activeWorkspacePinKey) {
      return { ok: true };
    }
    const res = await verifyWorkspacePinRecord(activePinRecord, candidatePin);
    saveWorkspacePinRecord(res.updatedRecord);
    setActivePinRecord(res.updatedRecord);
    if (res.ok) {
      setUnlockedWorkspaces((prev) => ({ ...prev, [activeWorkspacePinKey]: true }));
    }
    return {
      ok: res.ok,
      reason: res.reason,
      retryAfterSeconds: res.retryAfterSeconds,
    };
  }

  async function handleSaveWorkspacePin(params: {
    currentPin?: string;
    newPin: string;
    idleMinutes: 0 | 5 | 15 | 30;
  }) {
    if (!session || !activeWorkspacePinKey) return;
    if (session.accountType === 'company' && session.role !== 'admin') {
      throw new Error('Only the Company Admin can configure Workspace PIN locks.');
    }
    if (activePinRecord) {
      const check = await verifyWorkspacePinRecord(activePinRecord, params.currentPin || '');
      saveWorkspacePinRecord(check.updatedRecord);
      setActivePinRecord(check.updatedRecord);
      if (!check.ok) {
        throw new Error(check.reason || 'Current Security PIN is incorrect.');
      }
    }
    const nextRecord = await createWorkspacePinRecord(
      activeWorkspacePinKey,
      params.newPin,
      params.idleMinutes,
    );
    saveWorkspacePinRecord(nextRecord);
    setActivePinRecord(nextRecord);
    setUnlockedWorkspaces((prev) => ({ ...prev, [activeWorkspacePinKey]: true }));
    await logPinChangeAudit(
      user,
      session,
      activePinRecord
        ? `Updated workspace Security PIN (auto-lock: ${params.idleMinutes === 0 ? 'manual/reload' : `${params.idleMinutes} min`})`
        : `Enabled workspace Security PIN (auto-lock: ${params.idleMinutes === 0 ? 'manual/reload' : `${params.idleMinutes} min`})`,
    );
    setAuditLogs(await fetchAuditLogs(user, session));
  }

  async function handleRemoveWorkspacePin(currentPin: string) {
    if (!session || !activeWorkspacePinKey || !activePinRecord) return;
    if (session.accountType === 'company' && session.role !== 'admin') {
      throw new Error('Only the Company Admin can disable Workspace PIN locks.');
    }
    const check = await verifyWorkspacePinRecord(activePinRecord, currentPin);
    if (!check.ok) {
      saveWorkspacePinRecord(check.updatedRecord);
      setActivePinRecord(check.updatedRecord);
      throw new Error(check.reason || 'Current Security PIN is incorrect.');
    }
    removeWorkspacePinRecord(activeWorkspacePinKey);
    setActivePinRecord(null);
    await logPinChangeAudit(user, session, 'Disabled workspace Security PIN lock');
    setAuditLogs(await fetchAuditLogs(user, session));
  }

  function handleLockWorkspaceNow() {
    if (!activePinRecord || !activeWorkspacePinKey) return;
    setMenuSheetOpen(false);
    setUnlockedWorkspaces((prev) => {
      const next = { ...prev };
      delete next[activeWorkspacePinKey];
      return next;
    });
  }

  async function handleUpdateIndividualProfile(patch: {
    displayName: string;
    workspaceLabel: string;
    tradeType?: BusinessTradeType;
  }) {
    if (!session || session.accountType !== 'individual') return;
    const nextSession = await updateIndividualProfile(user, session, patch);
    setSession(nextSession);
  }

  async function handleCreateEmployee(params: {
    displayName: string;
    department: string;
    employeeCode?: string;
    email?: string;
    role?: CompanyRole;
  }) {
    if (!session) return;
    await createCompanyEmployee(user, session, params);
    await loadWorkspaceData(session, user);
  }

  async function handleUpdateEmployee(
    memberId: string,
    patch: {
      displayName: string;
      department: string;
      role: CompanyRole;
      status: 'active' | 'disabled';
      employeeCode?: string | null;
      isPendingInvite?: boolean;
    },
  ) {
    if (!session) return;
    await updateCompanyEmployee(user, session, memberId, patch);
    await loadWorkspaceData(session, user);
  }

  async function handleDeleteEmployee(
    memberId: string,
    options?: { isPendingInvite?: boolean },
  ) {
    if (!session) return;
    await removeCompanyEmployee(user, session, memberId, options);
    await loadWorkspaceData(session, user);
  }

  async function handleToggleMemberStatus(
    memberUid: string,
    nextStatus: 'active' | 'disabled',
    options?: { isPendingInvite?: boolean },
  ) {
    if (!session) return;
    await toggleMemberStatus(user, session, memberUid, nextStatus, options);
    await loadWorkspaceData(session, user);
  }

  async function handleDeleteVendorRule(ruleId: string) {
    if (!session) return;
    await deleteVendorRule(user, session, ruleId);
    setVendorRules((prev) => prev.filter((r) => r.id !== ruleId));
  }

  async function handleRecordPayment(
    invoice: ExtractionResult,
    payment: {
      amount: number;
      date: string;
      mode: PaymentMode;
      utrRef?: string | null;
      note?: string | null;
      vendorUpiId?: string | null;
    },
  ) {
    if (!session) return;
    const updated = await recordInvoicePayment(user, session, invoice, payment);
    setInvoices((prev) =>
      prev.map((inv) => (inv.invoiceId === invoice.invoiceId ? updated : inv)),
    );
    setAuditLogs(await fetchAuditLogs(user, session));
  }

  async function handleResetPayments(invoice: ExtractionResult) {
    if (!session) return;
    const updated = await resetInvoicePayments(user, session, invoice);
    setInvoices((prev) =>
      prev.map((inv) => (inv.invoiceId === invoice.invoiceId ? updated : inv)),
    );
    setAuditLogs(await fetchAuditLogs(user, session));
  }

  async function handleAdjustInventoryQty(item: InventoryItem, delta: number) {
    if (!session) return;
    const updated: InventoryItem = {
      ...item,
      currentQty: Math.max(0, Number((item.currentQty + delta).toFixed(2))),
    };
    setInventory((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    await updateInventoryItem(user, session, updated);
  }

  async function handleUpdateThreshold(item: InventoryItem, nextThreshold: number) {
    if (!session) return;
    const updated: InventoryItem = {
      ...item,
      lowStockThreshold: Math.max(0, nextThreshold),
    };
    setInventory((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    await updateInventoryItem(user, session, updated);
  }

  async function handleDeleteInventory(itemId: string) {
    if (!session) return;
    setInventory((prev) => prev.filter((i) => i.id !== itemId));
    await removeInventoryItem(user, session, itemId);
    setAuditLogs(await fetchAuditLogs(user, session));
  }

  // Gate workspace on first-screen Individual vs Company Choice
  if (!session) {
    return (
      <>
        <AuthGateView
          t={t}
          language={targetLanguage}
          onLanguageChange={handleLanguageChange}
          theme={theme}
          onToggleTheme={toggleTheme}
          user={user}
          cloudSessions={cloudSessions}
          authBusy={authBusy}
          authError={authError}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onEnterCloudSession={handleEnterCloudSession}
          onRegisterIndividual={handleRegisterIndividual}
          onEnterIndividualDemo={handleEnterIndividualDemo}
          onRegisterCompany={handleRegisterCompany}
          onJoinEmployee={handleJoinEmployee}
          onEnterDemo={handleEnterDemo}
        />
        <OfflineIndicator />
      </>
    );
  }

  const isIndividual = session.accountType === 'individual';
  const taxCompliance = isGstComplianceEnabled(session.accountType, session.company?.gstScheme);
  const requiresAdminApproval =
    !isIndividual &&
    session.role === 'employee' &&
    Boolean(session.company?.requireEmployeeApproval);
  const canDeleteAndManagePayments = isIndividual || session.role === 'admin';
  const stepMessages = isIndividual
    ? EXTRACTION_STEPS_INDIVIDUAL
    : taxCompliance
      ? EXTRACTION_STEPS_COMPANY
      : EXTRACTION_STEPS_LOCAL_SHOP;
  const activeBusinessName = isIndividual
    ? session.workspaceLabel || session.displayName
    : session.company?.name || 'Our Shop';

  const mobileBottomIconMap: Record<MobileBottomItemId, typeof ScanLine> = {
    scan: ScanLine,
    inventory: Package,
    manual: ClipboardEdit,
    history: FileText,
    more: Menu,
  };

  const mobileBottomItems = getMobileBottomBarItems({
    isIndividual,
    isAdmin: !isIndividual && session.role === 'admin',
    pendingApprovalCount,
    labels: {
      scan: 'Scan',
      inventory: 'Stock',
      manual: 'Manual',
      history: 'Bills',
      more: 'More',
    },
  });

  const activeMobileTab = resolveActiveMobileBottomTab(view);
  const showCompactBack = shouldShowCompactBack(view, viewHistory);
  const isTabletRail = displayProfile.navShell === 'tablet-rail';
  const isMobileBottom = displayProfile.navShell === 'mobile-bottom';

  // Fail closed: do not mount ledger, inventory, or billing UI while PIN-locked
  if (isWorkspaceLocked && activePinRecord) {
    return (
      <div className="min-h-screen bg-[#090E1A]">
        <SecurityPinModal
          open={true}
          workspaceName={activeBusinessName}
          pinRecord={activePinRecord}
          onUnlock={handleUnlockWithPin}
          onExitWorkspace={handleExitWorkspace}
        />
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div
      data-display-mode={displayProfile.formFactor}
      data-nav-shell={displayProfile.navShell}
      className={`min-h-screen bg-[#F4F6F9] dark:bg-[#090E1A] text-slate-900 dark:text-slate-100 transition-colors ${
        isTabletRail ? 'flex flex-row' : 'flex flex-col'
      }`}
    >
      {isTabletRail && (
        <TabletNavRail
          activeView={view}
          session={session}
          t={t}
          theme={theme}
          pendingApprovalCount={pendingApprovalCount}
          onNavigate={navigateTo}
          onToggleTheme={toggleTheme}
          onOpenMenuSheet={() => setMenuSheetOpen(true)}
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeView={view}
          displayProfile={displayProfile}
          showCompactBack={showCompactBack}
          onBack={() => navigateBack('scan')}
          onNavigate={navigateTo}
          language={targetLanguage}
          onLanguageChange={handleLanguageChange}
          theme={theme}
          onToggleTheme={toggleTheme}
          t={t}
          session={session}
          pendingApprovalCount={pendingApprovalCount}
          hasPinLock={Boolean(activePinRecord)}
          onLockWorkspace={handleLockWorkspaceNow}
          onOpenTour={isIndividual ? () => setShowTour(true) : undefined}
          onOpenMenuSheet={() => setMenuSheetOpen(true)}
          onSignOut={handleExitWorkspace}
        />

        <main className={`flex-1 ${isMobileBottom ? 'pb-20' : 'pb-8'}`}>
        {/* Contextual Draft Review Resume Banner when inspecting Stock/History mid-review */}
        {reviewResult && view !== 'review' && (
          <div className="bg-teal-50 dark:bg-teal-950/60 border-b border-teal-200 dark:border-teal-800 px-4 py-2">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <div className="text-xs text-teal-900 dark:text-teal-100 min-w-0 truncate">
                <span className="font-semibold">Draft bill open:</span>{' '}
                <span>{reviewResult.vendorName || 'Extracted Receipt'}</span>{' '}
                <span className="text-teal-700 dark:text-teal-300 font-mono">
                  ({reviewResult.lineItems.length}{' '}
                  {reviewResult.lineItems.length === 1 ? 'item' : 'items'})
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('review')}
                className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Resume Review →
              </button>
            </div>
          </div>
        )}

        {view === 'scan' && (
          <CaptureView
            imageDataUrl={imageDataUrl}
            t={t}
            session={session}
            invoices={invoices}
            inventory={inventory}
            onNavigate={navigateTo}
            detectedQrData={detectedQrData}
            onPasteQrText={handlePasteQrText}
            onUpdateCompanyProfile={handleUpdateCompanyProfile}
            onImageChange={handleImageSelected}
            onExtractBill={handleExtractBill}
            onLoadMarutiCaseStudy={handleLoadMarutiCaseStudy}
            onLoadHindiSample={handleLoadHindiSample}
            onGoManual={() => navigateTo('manual')}
            onOpenTour={isIndividual ? () => setShowTour(true) : undefined}
            extracting={extracting}
            extractStepMessage={stepMessages[extractStepIndex]}
            extractError={extractError}
          />
        )}

        {view === 'review' && reviewResult && (
          <ReviewView
            result={reviewResult}
            session={session}
            t={t}
            imageDataUrl={imageDataUrl}
            duplicateMatch={duplicateMatch}
            committing={committing}
            commitError={commitError}
            onUpdateHeader={handleUpdateReviewHeader}
            onUpdateLine={handleUpdateReviewLine}
            onAddLine={handleAddReviewLine}
            onDeleteLine={handleDeleteReviewLine}
            onStripFabricatedGst={handleStripFabricatedGst}
            onMatchGrandTotalToComputed={handleMatchGrandTotalToComputed}
            onApplySection170RoundOff={handleApplySection170RoundOff}
            onCommit={handleCommitReview}
            onBack={() => navigateBack('scan')}
          />
        )}

        {view === 'confirmation' && (
          <ConfirmationView
            outcome={commitOutcome}
            items={committedItems}
            vendorName={committedVendor}
            t={t}
            onScanAnother={() => navigateTo('scan')}
            onViewInventory={() => navigateTo('inventory')}
            onViewHistory={() => navigateTo('history')}
            onViewCompanyStatus={() => navigateTo('team')}
          />
        )}

        {view === 'inventory' && (
          <InventoryView
            items={inventory}
            accountType={session.accountType}
            gstScheme={session.company?.gstScheme}
            businessName={activeBusinessName}
            t={t}
            loading={loadingData}
            canDelete={canDeleteAndManagePayments}
            onAdjustQty={handleAdjustInventoryQty}
            onUpdateThreshold={handleUpdateThreshold}
            onDeleteItem={handleDeleteInventory}
            onGoScan={() => navigateTo('scan')}
            onGoManual={() => navigateTo('manual')}
          />
        )}

        {view === 'history' && (
          <HistoryView
            invoices={invoices}
            inventory={inventory}
            accountType={session.accountType}
            gstScheme={session.company?.gstScheme}
            businessName={activeBusinessName}
            language={targetLanguage}
            t={t}
            loading={loadingData}
            canTogglePayment={canDeleteAndManagePayments}
            onLoadLineItems={(invoiceId) => fetchInvoiceLineItems(user, session, invoiceId)}
            onRecordPayment={handleRecordPayment}
            onResetPayments={handleResetPayments}
            onAdjustInventoryQty={handleAdjustInventoryQty}
            onGoScan={() => navigateTo('scan')}
            onGoManual={() => navigateTo('manual')}
          />
        )}

        {view === 'manual' && (
          <ManualEntryView
            accountType={session.accountType}
            gstScheme={session.company?.gstScheme}
            saving={committing}
            requiresAdminApproval={requiresAdminApproval}
            t={t}
            onSaveManual={handleSaveManual}
            onBack={() => navigateBack('scan')}
          />
        )}

        {view === 'team' && (
          <TeamWorkflowView
            session={session}
            t={t}
            members={members}
            invoices={invoices}
            vendorRules={vendorRules}
            auditLogs={auditLogs}
            pinRecord={activePinRecord}
            onSavePin={handleSaveWorkspacePin}
            onRemovePin={handleRemoveWorkspacePin}
            onLockNow={handleLockWorkspaceNow}
            busyActionId={busyActionId}
            onNavigate={navigateTo}
            onApproveInvoice={handleApproveInvoice}
            onRejectInvoice={handleRejectInvoice}
            onUpdateCompanySettings={handleUpdateCompanyProfile}
            onRotateInviteCode={handleRotateInviteCode}
            onUpdateIndividualProfile={handleUpdateIndividualProfile}
            onOpenIndividualTour={() => setShowTour(true)}
            onCreateEmployee={handleCreateEmployee}
            onUpdateEmployee={handleUpdateEmployee}
            onDeleteEmployee={handleDeleteEmployee}
            onToggleMemberStatus={handleToggleMemberStatus}
            onDeleteVendorRule={handleDeleteVendorRule}
            onSignOutSession={handleExitWorkspace}
          />
        )}

        {view === 'help' && (
          <HelpView
            session={session}
            onGoScan={() => navigateTo('scan')}
            onOpenTour={isIndividual ? () => setShowTour(true) : undefined}
          />
        )}
      </main>

        {!isMobileBottom && (
          <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4 px-6 text-center text-xs text-slate-500 dark:text-slate-400 transition-colors">
            {isIndividual
              ? 'SnapLedger · Personal bill translation, receipt math & Party Khata ledger'
              : t.footerTagline}
          </footer>
        )}
      </div>

      {/* Fixed 5-Slot Thumb-First Mobile Bottom Bar (4 Primary + More Sheet) */}
      {isMobileBottom && (
        <nav
          aria-label="Mobile bottom navigation"
          className="fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center px-1 transition-colors"
        >
          {mobileBottomItems.map((item) => {
            const Icon = mobileBottomIconMap[item.id];
            const isActive = item.id === 'more' ? menuSheetOpen || activeMobileTab === 'more' : activeMobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive && item.id !== 'more' ? 'page' : undefined}
                aria-expanded={item.id === 'more' ? menuSheetOpen : undefined}
                onClick={() => {
                  if (item.id === 'more') {
                    setMenuSheetOpen(true);
                  } else {
                    setMenuSheetOpen(false);
                    navigateTo(item.id);
                  }
                }}
                className={`relative min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors ${
                  isActive
                    ? 'text-[#0E7C7B] dark:text-teal-300 bg-teal-50/80 dark:bg-teal-950/60 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <div className="relative">
                  <Icon className="h-[19px] w-[19px]" />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 px-1 min-w-[16px] h-4 flex items-center justify-center text-[10px] font-mono font-bold bg-amber-500 text-white rounded-full">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-tight whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <MobileMoreSheet
        open={menuSheetOpen}
        session={session}
        t={t}
        language={targetLanguage}
        theme={theme}
        displayProfile={displayProfile}
        pendingApprovalCount={pendingApprovalCount}
        hasPinLock={Boolean(activePinRecord)}
        onLockWorkspace={handleLockWorkspaceNow}
        onClose={() => setMenuSheetOpen(false)}
        onNavigate={navigateTo}
        onLanguageChange={handleLanguageChange}
        onToggleTheme={toggleTheme}
        onChangeDisplayOverride={setDisplayOverride}
        onOpenTour={isIndividual ? () => setShowTour(true) : undefined}
        onSignOut={handleExitWorkspace}
      />

      {isIndividual && (
        <IndividualTourModal
          open={showTour}
          userName={session.displayName}
          onClose={handleCloseTour}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SnapToStockApp />
    </ErrorBoundary>
  );
}
