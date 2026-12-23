import { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Camera,
  Compass,
  FileCheck2,
  FileSpreadsheet,
  Languages,
  Loader2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  computePaymentSummary,
  formatInr,
  getInvoicePayableTotal,
  INDIAN_STATE_CODES,
  isGstComplianceEnabled,
  isRegularGstScheme,
  validateGstin,
} from '../lib/guardrails';
import type { UiCopy } from '../lib/i18n';
import type {
  AuthSession,
  CompanyGstScheme,
  CompanyProfile,
  ExtractionResult,
  GstQrParsedData,
  InventoryItem,
} from '../lib/types';
import type { AppView } from './TopBar';
import sampleVendorBillUrl from '../assets/images/sample_vendor_bill_1797936999231.jpg';

interface CaptureViewProps {
  imageDataUrl: string | null;
  t: UiCopy;
  session: AuthSession;
  invoices?: ExtractionResult[];
  inventory?: InventoryItem[];
  onNavigate?: (view: AppView) => void;
  detectedQrData: GstQrParsedData | null;
  onPasteQrText: (rawText: string) => boolean;
  onUpdateCompanyProfile: (
    patch: Pick<CompanyProfile, 'name' | 'gstin' | 'homeStateCode' | 'requireEmployeeApproval'> & {
      gstScheme?: CompanyGstScheme;
    },
  ) => Promise<void>;
  onImageChange: (dataUrl: string | null) => void;
  onExtractBill: () => void;
  onLoadMarutiCaseStudy: () => void;
  onLoadHindiSample: () => void;
  onGoManual: () => void;
  onOpenTour?: () => void;
  extracting: boolean;
  extractStepMessage: string;
  extractError: string | null;
}

export function CaptureView({
  imageDataUrl,
  t,
  session,
  invoices = [],
  inventory = [],
  onNavigate,
  detectedQrData,
  onPasteQrText,
  onUpdateCompanyProfile,
  onImageChange,
  onExtractBill,
  onLoadMarutiCaseStudy,
  onLoadHindiSample,
  onGoManual,
  onOpenTour,
  extracting,
  extractStepMessage,
  extractError,
}: CaptureViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const isIndividual = session.accountType === 'individual';
  const company = session.company;
  const taxCompliance = isGstComplianceEnabled(session.accountType, company?.gstScheme);
  const regularGst = isRegularGstScheme(session.accountType, company?.gstScheme);
  const gstSchemeLabel =
    company?.gstScheme === 'unregistered'
      ? 'Non-GST Local Shop'
      : company?.gstScheme === 'composition'
        ? 'Composition (Sec 10)'
        : 'Regular GST';

  const [dragging, setDragging] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [showQrInput, setShowQrInput] = useState(false);
  const [qrInputText, setQrInputText] = useState('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [showProfileEdit, setShowProfileEdit] = useState(false);

  const [draftGstin, setDraftGstin] = useState(company?.gstin || '');
  const [draftState, setDraftState] = useState(company?.homeStateCode || '29');

  const profileGstinCheck = draftGstin ? validateGstin(draftGstin) : null;

  function handleFile(file: File) {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImageChange(String(reader.result));
    };
    reader.readAsDataURL(file);
  }

  async function handleLoadSampleImage() {
    setLoadingSample(true);
    try {
      const response = await fetch(sampleVendorBillUrl);
      const blob = await response.blob();
      const reader = new FileReader();
      reader.onload = () => {
        onImageChange(String(reader.result));
        setLoadingSample(false);
      };
      reader.onerror = () => setLoadingSample(false);
      reader.readAsDataURL(blob);
    } catch {
      setLoadingSample(false);
    }
  }

  function handleApplyQr() {
    const ok = onPasteQrText(qrInputText);
    if (!ok) {
      setQrError('Could not parse a valid GST e-Invoice JWT or JSON payload.');
      return;
    }
    setQrError(null);
    setShowQrInput(false);
  }

  async function handleSaveInlineCompanyGstin() {
    if (!company) return;
    await onUpdateCompanyProfile({
      name: company.name,
      gstin: draftGstin.toUpperCase(),
      homeStateCode: profileGstinCheck?.stateCode || draftState,
      requireEmployeeApproval: company.requireEmployeeApproval,
    });
    setShowProfileEdit(false);
  }

  if (extracting) {
    return (
      <section className="max-w-2xl mx-auto py-16 px-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-[#0E7C7B] dark:text-teal-400 flex items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{t.extractingTitle}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">{extractStepMessage}</p>
        </div>
      </section>
    );
  }

  const stateLabel = company
    ? INDIAN_STATE_CODES[company.homeStateCode] || company.homeStateCode
    : '';

  const unpaidBills = invoices
    .map((inv) => ({
      inv,
      summary: computePaymentSummary(
        getInvoicePayableTotal(inv),
        inv.paymentEntries,
        inv.paymentStatus,
        inv.paidAmount,
      ),
    }))
    .filter(({ inv, summary }) => inv.approvalStatus !== 'Rejected' && summary.balanceDue > 0);
  const unpaidTotal = unpaidBills.reduce((sum, { summary }) => sum + summary.balanceDue, 0);
  const lowStockCount = inventory.filter(
    (item) => item.currentQty <= item.lowStockThreshold,
  ).length;
  const pendingApprovalCount = !isIndividual
    ? invoices.filter((inv) => inv.approvalStatus === 'Pending Approval').length
    : 0;

  return (
    <section className="max-w-6xl mx-auto py-4 sm:py-6 md:py-8 px-3 sm:px-4 md:px-6 space-y-4 sm:space-y-5">
      {/* Compact Shop Counter Summary Strip with semantic color variation */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate?.('history')}
          className="min-h-[76px] text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500/70 rounded-xl px-2.5 sm:px-3.5 py-2.5 sm:py-3 transition-colors flex flex-col justify-between"
        >
          <div className="text-[10px] sm:text-[11px] font-medium text-amber-700 dark:text-amber-400 leading-tight truncate w-full">
            Supplier Udhar
          </div>
          <div className="text-xs sm:text-lg font-bold font-mono text-slate-900 dark:text-slate-100 mt-1 tabular-nums truncate w-full">
            {formatInr(unpaidTotal)}
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#0E7C7B] dark:text-teal-400 font-medium leading-tight mt-0.5 truncate w-full">
            {unpaidBills.length} pending →
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('inventory')}
          className="min-h-[76px] text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-500/70 rounded-xl px-2.5 sm:px-3.5 py-2.5 sm:py-3 transition-colors flex flex-col justify-between"
        >
          <div className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight truncate w-full">
            Low Stock
          </div>
          <div
            className={`text-xs sm:text-lg font-bold font-mono mt-1 tabular-nums ${
              lowStockCount > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {lowStockCount}
          </div>
          <div className="text-[10px] sm:text-[11px] text-emerald-700 dark:text-emerald-400 font-medium leading-tight mt-0.5 truncate w-full">
            {lowStockCount > 0 ? 'Reorder →' : 'Healthy →'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.(!isIndividual && session.role === 'admin' ? 'team' : 'history')}
          className="min-h-[76px] text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500/70 rounded-xl px-2.5 sm:px-3.5 py-2.5 sm:py-3 transition-colors flex flex-col justify-between"
        >
          <div className="text-[10px] sm:text-[11px] font-medium text-indigo-700 dark:text-indigo-400 leading-tight truncate w-full">
            {!isIndividual && (session.role === 'admin' || pendingApprovalCount > 0)
              ? 'Approvals'
              : 'Bills & Bank'}
          </div>
          <div
            className={`text-xs sm:text-lg font-bold font-mono mt-1 tabular-nums ${
              !isIndividual && pendingApprovalCount > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {!isIndividual && (session.role === 'admin' || pendingApprovalCount > 0)
              ? pendingApprovalCount
              : invoices.length}
          </div>
          <div className="text-[10px] sm:text-[11px] text-indigo-700 dark:text-indigo-400 font-medium leading-tight mt-0.5 truncate w-full">
            {!isIndividual && (session.role === 'admin' || pendingApprovalCount > 0)
              ? 'Review →'
              : 'Ledger →'}
          </div>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left: Camera/Upload Dropzone & Primary Actions (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col justify-between space-y-4 sm:space-y-5 transition-colors">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#0E7C7B] dark:text-teal-400">
                {isIndividual ? (
                  <span>
                    {session.workspaceLabel || 'Personal & Shop Stock Ledger'} · {session.displayName}
                  </span>
                ) : (
                  <>
                    {company?.name} · {gstSchemeLabel} · {session.role === 'admin' ? 'Owner Admin' : 'Counter Staff'}
                    {session.role === 'employee' && company?.requireEmployeeApproval
                      ? ' · Owner approval on'
                      : ''}
                  </>
                )}
              </div>
              {isIndividual && onOpenTour && (
                <button
                  type="button"
                  onClick={onOpenTour}
                  className="min-h-[44px] inline-flex items-center gap-1 px-2 -mx-2 text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:underline"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Take Guided Tour
                </button>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isIndividual ? t.individualHeroTitle : t.heroTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {isIndividual
                ? t.individualHeroSubtitle
                : !taxCompliance
                  ? 'Capture regional bills by camera or gallery. Items are translated, Qty × Rate checked without GSTIN/TDS overhead, and routed to shop stock.'
                  : t.heroSubtitle}
            </p>
          </div>

          {extractError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-4 flex items-start gap-3 text-sm text-red-900 dark:text-red-200"
            >
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-2">
                <div className="font-semibold">We couldn&apos;t read that bill automatically</div>
                <p className="text-xs text-red-800 dark:text-red-300">{extractError}</p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-md hover:bg-red-100 dark:hover:bg-red-950 transition-colors"
                  >
                    Try another photo
                  </button>
                  <button
                    type="button"
                    onClick={onGoManual}
                    className="min-h-[44px] px-3.5 py-2 text-xs font-semibold bg-red-700 text-white rounded-md hover:bg-red-800 transition-colors"
                  >
                    {t.manualLink}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
            className={`relative rounded-xl border-2 border-dashed transition-colors min-h-[200px] sm:min-h-[260px] flex flex-col items-center justify-center overflow-hidden ${
              dragging
                ? 'border-[#0E7C7B] dark:border-teal-400 bg-teal-50/40 dark:bg-teal-950/30'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
            }`}
          >
            <span className="pointer-events-none absolute top-3 left-3 h-5 w-5 border-l-2 border-t-2 border-[#0E7C7B] dark:border-teal-400" />
            <span className="pointer-events-none absolute top-3 right-3 h-5 w-5 border-r-2 border-t-2 border-[#0E7C7B] dark:border-teal-400" />
            <span className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 border-l-2 border-b-2 border-[#0E7C7B] dark:border-teal-400" />
            <span className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 border-r-2 border-b-2 border-[#0E7C7B] dark:border-teal-400" />

            {imageDataUrl ? (
              <div className="relative w-full h-[280px] flex items-center justify-center p-4">
                <img
                  src={imageDataUrl}
                  alt="Uploaded vendor bill preview"
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain rounded-md"
                />
                <button
                  type="button"
                  onClick={() => onImageChange(null)}
                  className="absolute bottom-3 right-3 min-h-[38px] px-3 py-1.5 text-xs font-medium bg-white/95 dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {t.clearPhoto}
                </button>
              </div>
            ) : (
              <div className="text-center px-4 sm:px-6 py-6 space-y-3.5">
                <div className="mx-auto h-11 w-11 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[#0E7C7B] dark:text-teal-400">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t.dropTitle}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.dropSubtitle}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors"
                  >
                    <Camera className="h-4 w-4" />
                    {t.takePhotoBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    <Upload className="h-4 w-4" />
                    {t.choosePhoto}
                  </button>
                </div>
              </div>
            )}

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              aria-label="Capture bill using rear camera"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-label="Upload vendor bill image"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
          </div>

          {/* Detected QR Banner (GST-registered Company modes only) */}
          {taxCompliance && detectedQrData && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 p-3 flex items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-2 min-w-0">
                <QrCode className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span className="truncate">
                  GST e-Invoice QR locked ·{' '}
                  <strong className="font-mono">{detectedQrData.supplierGstin || 'GSTIN'}</strong>
                  {detectedQrData.docNumber ? ` · ${detectedQrData.docNumber}` : ''}
                </span>
              </div>
              <span className="font-mono font-semibold shrink-0">
                {detectedQrData.irn ? `IRN ${detectedQrData.irn.slice(0, 8)}…` : 'Verified'}
              </span>
            </div>
          )}

          {/* Primary Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onExtractBill}
              disabled={!imageDataUrl}
              className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed text-center leading-snug"
            >
              <Camera className="h-4 w-4 shrink-0" />
              <span>{t.extractBtn}</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSampleImage}
              disabled={loadingSample}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              {loadingSample ? t.loadingSample : t.sampleBtn}
            </button>
          </div>

          {/* Company GSTIN / State & e-Invoice QR Bar */}
          {!isIndividual && company && (
            taxCompliance ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                    <span>
                      {t.buyerStateLabel}:{' '}
                      <span className="font-mono text-slate-700 dark:text-slate-200">
                        {company.gstin
                          ? `${company.gstin} · ${stateLabel}`
                          : `${stateLabel} (${company.homeStateCode})`}
                      </span>
                    </span>
                    {session.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => setShowProfileEdit((v) => !v)}
                        className="min-h-[44px] inline-flex items-center px-2 font-semibold text-[#0E7C7B] dark:text-teal-400 hover:underline shrink-0"
                      >
                        {showProfileEdit ? t.done : t.configureGstin}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowQrInput((v) => !v)}
                    className="min-h-[44px] inline-flex items-center gap-1 px-2 -mr-2 font-semibold text-indigo-700 dark:text-indigo-400 hover:underline shrink-0"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    {showQrInput ? t.hideQr : t.pasteQr}
                  </button>
                </div>

                {showProfileEdit && session.role === 'admin' && (
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="buyer-gstin-input"
                          className="block font-medium text-slate-600 dark:text-slate-300 mb-1"
                        >
                          Company GSTIN (for CGST/SGST vs IGST check)
                        </label>
                        <input
                          id="buyer-gstin-input"
                          type="text"
                          maxLength={15}
                          placeholder="e.g. 29AABCA1234K1ZU"
                          value={draftGstin}
                          onChange={(e) => setDraftGstin(e.target.value.toUpperCase())}
                          className="w-full min-h-[40px] px-2.5 py-1.5 font-mono uppercase border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B]"
                        />
                        {draftGstin && profileGstinCheck && (
                          <div
                            className={`mt-1 text-[11px] ${
                              profileGstinCheck.valid
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {profileGstinCheck.valid
                              ? `Valid GSTIN · ${profileGstinCheck.stateName}`
                              : profileGstinCheck.reason}
                          </div>
                        )}
                      </div>
                      <div>
                        <label
                          htmlFor="buyer-state-select"
                          className="block font-medium text-slate-600 dark:text-slate-300 mb-1"
                        >
                          Home State
                        </label>
                        <select
                          id="buyer-state-select"
                          value={profileGstinCheck?.stateCode || draftState}
                          onChange={(e) => setDraftState(e.target.value)}
                          className="w-full min-h-[40px] px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B]"
                        >
                          {Object.entries(INDIAN_STATE_CODES).map(([code, name]) => (
                            <option key={code} value={code}>
                              {code} · {name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveInlineCompanyGstin}
                      className="px-3.5 py-1.5 font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-md"
                    >
                      Save Company GSTIN
                    </button>
                  </div>
                )}

                {showQrInput && (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                    <label htmlFor="paste-qr-text" className="block font-medium text-slate-700 dark:text-slate-300">
                      Paste signed GST e-Invoice QR string (JWT or JSON)
                    </label>
                    <textarea
                      id="paste-qr-text"
                      rows={2}
                      value={qrInputText}
                      onChange={(e) => setQrInputText(e.target.value)}
                      placeholder="eyJhbGciOiJSUzI1NiJ9..."
                      className="w-full px-2.5 py-1.5 font-mono text-[11px] border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B]"
                    />
                    {qrError && <div className="text-red-700 dark:text-red-400">{qrError}</div>}
                    <button
                      type="button"
                      onClick={handleApplyQr}
                      className="px-3 py-1.5 font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 rounded-md"
                    >
                      Decode QR Metadata
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
                <span>
                  Non-GST Local Shop Mode · {stateLabel} ({company.homeStateCode}) — GSTIN, HSN &amp; TDS hidden
                </span>
                {session.role === 'admin' && onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('team')}
                    className="min-h-[44px] inline-flex items-center px-2 font-semibold text-[#0E7C7B] dark:text-teal-400 hover:underline shrink-0"
                  >
                    Tax settings
                  </button>
                )}
              </div>
            )
          )}
        </div>

        {/* Right: Focused Mode-Specific Summary & Samples (5 cols) */}
        <aside className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col justify-between space-y-4 transition-colors">
          {isIndividual ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.individualComplianceTitle}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.individualComplianceSubtitle}
                </p>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                <div className="py-3 flex items-start gap-3">
                  <Languages className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.individualBulletLangTitle}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {t.individualBulletLangDesc}
                    </p>
                  </div>
                </div>

                <div className="py-3 flex items-start gap-3">
                  <Calculator className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.individualBulletMathTitle}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {t.individualBulletMathDesc}
                    </p>
                  </div>
                </div>

                <div className="py-3 flex items-start gap-3">
                  <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.individualBulletKhataTitle}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {t.individualBulletKhataDesc}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : !taxCompliance ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Small-Shop Checks Before Stock Updates
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Clean Qty × Rate receipt checks paired with Vendor Memory &amp; staff approvals—no GSTIN or TDS clutter.
                </p>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                <div className="py-3 flex items-start gap-3">
                  <Languages className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.bulletMultilingualTitle}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Translates regional supplier slips into your chosen language and remembers pack sizes per vendor.
                    </p>
                  </div>
                </div>

                <div className="py-3 flex items-start gap-3">
                  <Calculator className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Clean Total &amp; Duplicate Bill Guard
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Checks Qty × Rate − Discount against the printed bill and warns before logging duplicate slips.
                    </p>
                  </div>
                </div>

                <div className="py-3 flex items-start gap-3">
                  <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Staff Approvals, Bank Recon &amp; Udhar
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Routes counter-staff bills for owner sign-off, matches Bank/UPI CSVs, and tracks unpaid Udhar automatically.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.complianceTitle}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.complianceSubtitle}
                </p>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
                <div className="py-3 flex items-start gap-3">
                  <Languages className="h-4 w-4 text-[#0E7C7B] dark:text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.bulletMultilingualTitle}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {t.bulletMultilingualDesc}
                    </p>
                  </div>
                </div>

                <div className="py-3 flex items-start gap-3">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.bulletGstTitle}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {t.bulletGstDesc}
                    </p>
                  </div>
                </div>

                <div className="py-3 flex items-start gap-3">
                  <FileCheck2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.bulletLedgerTitle}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {t.bulletLedgerDesc}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 space-y-3 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs text-slate-600 dark:text-slate-400">{t.casesPrompt}</div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onLoadHindiSample}
                className="min-h-[42px] px-3.5 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap"
              >
                {t.localShopCaseBtn}
              </button>
              {!isIndividual && regularGst && (
                <button
                  type="button"
                  onClick={onLoadMarutiCaseStudy}
                  className="min-h-[42px] px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {t.marutiCaseBtn}
                </button>
              )}
              <button
                type="button"
                onClick={onGoManual}
                className="min-h-[42px] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap"
              >
                {t.manualLink}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
