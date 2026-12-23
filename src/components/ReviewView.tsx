import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Languages,
  Plus,
  RotateCcw,
  Trash2,
  TrendingDown,
  TrendingUp,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CONFIDENCE_THRESHOLD,
  detectLinePriceVariance,
  EXPENSE_CATEGORIES,
  formatInr,
  isGstComplianceEnabled,
  isRegularGstScheme,
  validateGstin,
} from '../lib/guardrails';
import type { UiCopy } from '../lib/i18n';
import type {
  AuthSession,
  BillType,
  DiscountType,
  ExtractionResult,
  ParsedLineItem,
  TaxMode,
} from '../lib/types';
import { DigitalInvoicePanel } from './DigitalInvoicePanel';

interface ReviewViewProps {
  result: ExtractionResult;
  session: AuthSession;
  t: UiCopy;
  imageDataUrl: string | null;
  duplicateMatch: ExtractionResult | null;
  committing: boolean;
  commitError: string | null;
  onUpdateHeader: (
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
  ) => void;
  onUpdateLine: (index: number, patch: Partial<ParsedLineItem>) => void;
  onAddLine: () => void;
  onDeleteLine: (index: number) => void;
  onStripFabricatedGst: () => void;
  onMatchGrandTotalToComputed: () => void;
  onApplySection170RoundOff: () => void;
  onCommit: () => void;
  onBack: () => void;
}

const inputDarkCls =
  'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400';

export function ReviewView({
  result,
  session,
  t,
  imageDataUrl,
  duplicateMatch,
  committing,
  commitError,
  onUpdateHeader,
  onUpdateLine,
  onAddLine,
  onDeleteLine,
  onStripFabricatedGst,
  onMatchGrandTotalToComputed,
  onApplySection170RoundOff,
  onCommit,
  onBack,
}: ReviewViewProps) {
  const isIndividual = session.accountType === 'individual';
  const taxCompliance = isGstComplianceEnabled(session.accountType, session.company?.gstScheme);
  const regularGst = isRegularGstScheme(session.accountType, session.company?.gstScheme);
  const [zoom, setZoom] = useState(1);
  const [activeTab, setActiveTab] = useState<'verify' | 'digital'>('verify');
  const [overrideDuplicate, setOverrideDuplicate] = useState(false);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(Boolean(imageDataUrl));
  const [expandedLines, setExpandedLines] = useState<Record<string, boolean>>({});

  const hasActiveAdjustments = !taxCompliance
    ? result.freightCharges !== 0 || result.additionalDiscount !== 0 || Boolean(result.vendorUpiId)
    : !regularGst
      ? result.freightCharges !== 0 || result.additionalDiscount !== 0 || Boolean(result.vendorUpiId)
      : result.freightCharges !== 0 ||
        result.additionalDiscount !== 0 ||
        result.roundOff !== 0 ||
        result.tdsPercent !== 0 ||
        result.tcsAmount !== 0 ||
        result.advancePaid !== 0 ||
        Boolean(result.poNumber) ||
        Boolean(result.vendorUpiId) ||
        result.vendorIsMsme ||
        result.reverseCharge;
  const [showAdjustments, setShowAdjustments] = useState(hasActiveAdjustments);

  const requiresAdminApproval =
    !isIndividual &&
    session.role === 'employee' &&
    Boolean(session.company?.requireEmployeeApproval);
  const lowConfCount = result.lineItems.filter((l) => l.confidence < CONFIDENCE_THRESHOLD).length;
  const hasFabricatedGst = result.lineItems.some((l) => l.guardrailFlag === 'GST fabricated');
  const supplierGstinCheck =
    taxCompliance && result.supplierGstin ? validateGstin(result.supplierGstin) : null;
  const isDuplicateBlocked = Boolean(duplicateMatch && !overrideDuplicate);
  const blocked = result.mathMismatch || result.lineItems.length === 0 || isDuplicateBlocked;

  const diagnostics = result.fieldDiagnostics ?? [];
  const gstinDiag = taxCompliance ? diagnostics.find((d) => d.field === 'supplierGstin') : undefined;
  const dateDiag = taxCompliance ? diagnostics.find((d) => d.field === 'billDate') : undefined;
  const grandTotalDiag = diagnostics.find((d) => d.field === 'grandTotal');
  const tdsDiag = regularGst ? diagnostics.find((d) => d.field === 'tds') : undefined;
  const priceVarianceCount = result.lineItems.filter((l) => detectLinePriceVariance(l) !== null).length;

  function isLineAutoExpanded(line: ParsedLineItem): boolean {
    const needsReview = line.confidence < CONFIDENCE_THRESHOLD;
    const hasBlockingFlag = line.guardrailFlag !== 'None' && line.guardrailFlag !== 'Duplicate-SKU';
    const hasVariance = detectLinePriceVariance(line) !== null;
    return result.lineItems.length <= 2 || needsReview || hasBlockingFlag || hasVariance;
  }

  function isLineExpanded(line: ParsedLineItem): boolean {
    return expandedLines[line.id] ?? isLineAutoExpanded(line);
  }

  const allExpanded =
    result.lineItems.length > 0 && result.lineItems.every((l) => isLineExpanded(l));

  function handleToggleExpandAll() {
    const nextState: Record<string, boolean> = {};
    const expandAll = !allExpanded;
    for (const line of result.lineItems) {
      nextState[line.id] = expandAll ? true : isLineAutoExpanded(line);
    }
    setExpandedLines(nextState);
  }

  return (
    <section className="max-w-7xl mx-auto py-5 md:py-6 px-4 md:px-6 space-y-5">
      {/* Top context strip */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2 -mx-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white min-h-[44px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.backToScan}
          </button>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
            {t.reviewTitle} {result.vendorName ? `· ${result.vendorName}` : ''}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{!taxCompliance ? result.expenseCategory || 'Shop Receipt' : result.billType}</span>
            <span aria-hidden="true">·</span>
            <span>{result.billDate || 'No bill date'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{result.lineItems.length} line items</span>
            {result.detectedLanguage && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[#0E7C7B] dark:text-teal-400 font-medium">
                  <Languages className="h-3.5 w-3.5" />
                  {result.detectedLanguage} → {result.targetLanguage || 'English'}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span
              className={
                lowConfCount > 0
                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                  : 'text-emerald-700 dark:text-emerald-400 font-medium'
              }
            >
              {lowConfCount > 0 ? `${lowConfCount} low-confidence (< 0.85)` : 'All lines >= 0.85 confidence'}
            </span>
            {priceVarianceCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                  {priceVarianceCount} rate alert{priceVarianceCount === 1 ? '' : 's'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 shrink-0">
          {/* Segmented sub-view switch */}
          <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('verify')}
              className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'verify'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.tabVerify}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('digital')}
              className={`min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'digital'
                  ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              {!taxCompliance ? 'Digital Receipt' : t.tabDigital}
            </button>
          </div>

          <button
            type="button"
            onClick={onCommit}
            disabled={blocked || committing}
            className="min-h-[46px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {committing
              ? t.committingBtn
              : requiresAdminApproval
                ? t.submitForApprovalBtn
                : t.commitBtn}
          </button>
        </div>
      </div>

      {/* Vendor Memory Applied Notice (Company Mode only) */}
      {!isIndividual && (result.vendorRulesAppliedCount ?? 0) > 0 && (
        <div className="bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-indigo-900 dark:text-indigo-200">
          <Brain className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span>
            Vendor Memory auto-applied{' '}
            <strong>
              {result.vendorRulesAppliedCount}{' '}
              {result.vendorRulesAppliedCount === 1 ? 'rule' : 'rules'}
            </strong>{' '}
            (SKU mapping, HSN, pack size &amp; category) from past confirmed bills for{' '}
            {result.vendorName}.
          </span>
        </div>
      )}

      {/* Duplicate Bill Blocker */}
      {duplicateMatch && (
        <div
          role="alert"
          className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 text-xs text-amber-900 dark:text-amber-200">
              <div className="text-sm font-semibold">
                Duplicate bill warning: Bill {duplicateMatch.billNumber} already recorded
              </div>
              <p>
                A bill from <strong>{duplicateMatch.vendorName}</strong> dated{' '}
                <span className="font-mono">{duplicateMatch.billDate}</span> for{' '}
                <strong className="font-mono">
                  {formatInr(duplicateMatch.grandTotal ?? duplicateMatch.computedTotal)}
                </strong>{' '}
                is already in Bill History.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200 shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={overrideDuplicate}
              onChange={(e) => setOverrideDuplicate(e.target.checked)}
              className="rounded border-amber-400 text-[#0E7C7B] focus:ring-[#0E7C7B]"
            />
            Allow separate commit anyway
          </label>
        </div>
      )}

      {/* Math Mismatch / Guardrail Resolution Banner */}
      {result.mathMismatch && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-semibold text-red-900 dark:text-red-200">
                Commit blocked: math mismatch detected (tolerance ±₹2.00)
              </div>
              <p className="text-xs text-red-800 dark:text-red-300">
                {grandTotalDiag?.message ||
                  `Computed total is ${formatInr(result.computedTotal)} vs. printed grand total ${formatInr(result.grandTotal)}.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasFabricatedGst && (
              <button
                type="button"
                onClick={onStripFabricatedGst}
                className="min-h-[44px] px-3.5 py-2 text-xs font-semibold bg-red-700 text-white rounded-md hover:bg-red-800 transition-colors whitespace-nowrap"
              >
                Remove unprinted tax
              </button>
            )}
            <button
              type="button"
              onClick={onMatchGrandTotalToComputed}
              className="min-h-[44px] px-3.5 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 rounded-md hover:bg-red-100 dark:hover:bg-red-950 transition-colors whitespace-nowrap"
            >
              Accept computed total
            </button>
          </div>
        </div>
      )}

      {commitError && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg p-3 text-xs text-red-800 dark:text-red-200"
        >
          {commitError}
        </div>
      )}

      {activeTab === 'digital' ? (
        <DigitalInvoicePanel invoice={result} gstScheme={session.company?.gstScheme} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Collapsible on Mobile, Sticky on Desktop Source Bill Photo (5 cols) */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden lg:sticky lg:top-20">
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/70">
              <button
                type="button"
                onClick={() => setMobilePreviewOpen((o) => !o)}
                className="lg:pointer-events-none min-h-[44px] flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <span>{t.sourceDoc}</span>
                <span className="lg:hidden text-slate-400">
                  {mobilePreviewOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  aria-label="Zoom out bill image"
                  className="min-h-[44px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="text-xs font-mono text-slate-600 dark:text-slate-300 w-10 text-center tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  aria-label="Zoom in bill image"
                  className="min-h-[44px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  aria-label="Reset zoom"
                  className="min-h-[44px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div
              className={`${
                mobilePreviewOpen ? 'flex' : 'hidden lg:flex'
              } h-[340px] sm:h-[420px] lg:h-[600px] bg-slate-100 dark:bg-slate-950/70 overflow-auto p-4 items-start justify-center`}
            >
              {imageDataUrl ? (
                <img
                  src={imageDataUrl}
                  alt="Scanned vendor bill"
                  referrerPolicy="no-referrer"
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                  className="max-w-full rounded transition-transform"
                />
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 w-full text-xs space-y-3.5">
                  <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {result.detectedLanguage ? `Source Script (${result.detectedLanguage})` : 'Case Reference'}
                    </div>
                    <div className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {result.vendorName || 'Vendor Receipt'}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Bill: {result.billNumber || 'N/A'} · Date: {result.billDate || 'N/A'}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {result.lineItems.map((item, idx) => (
                      <div key={item.id} className="flex justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="min-w-0">
                          <div className="text-slate-800 dark:text-slate-200 font-medium">
                            {idx + 1}. {item.originalItemName || item.itemName} (x{item.quantity} {item.unit || 'PCS'})
                          </div>
                          {item.originalItemName && (
                            <div className="text-[11px] text-[#0E7C7B] dark:text-teal-400">
                              Translated → {item.itemName}
                            </div>
                          )}
                        </div>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                          {formatInr(item.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 flex justify-between font-semibold text-slate-900 dark:text-slate-100">
                    <span>Printed Grand Total</span>
                    <span className="font-mono text-slate-900 dark:text-slate-100">{formatInr(result.grandTotal)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Header, Adjustments & Line Items (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
              <div className={`grid grid-cols-1 ${!taxCompliance ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                <div className={!taxCompliance ? '' : 'sm:col-span-2'}>
                  <label htmlFor="review-vendor" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {!taxCompliance ? 'Shop / Seller Name' : t.vendorName}
                  </label>
                  <input
                    id="review-vendor"
                    type="text"
                    value={result.vendorName ?? ''}
                    onChange={(e) => onUpdateHeader({ vendorName: e.target.value || null })}
                    placeholder={!taxCompliance ? 'e.g. Sharma Kirana Store' : 'Distributor name'}
                    className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 text-sm border rounded-lg ${inputDarkCls}`}
                  />
                </div>
                {!taxCompliance ? (
                  <div>
                    <label htmlFor="review-category-top" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Category
                    </label>
                    <select
                      id="review-category-top"
                      value={result.expenseCategory || 'General Stock'}
                      onChange={(e) => onUpdateHeader({ expenseCategory: e.target.value })}
                      className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 text-sm border rounded-lg ${inputDarkCls}`}
                    >
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="review-bill-type" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.billType}
                    </label>
                    <select
                      id="review-bill-type"
                      value={result.billType}
                      onChange={(e) => onUpdateHeader({ billType: e.target.value as BillType })}
                      className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 text-sm border rounded-lg ${inputDarkCls}`}
                    >
                      <option value="Tax Invoice">Tax Invoice</option>
                      <option value="Bill of Supply">Bill of Supply (Comp.)</option>
                      <option value="Quotation / Cash Memo">Quotation / Cash Memo</option>
                    </select>
                  </div>
                )}
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-2 ${!taxCompliance ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-3`}>
                <div>
                  <label htmlFor="review-bill-no" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.billNumber}
                  </label>
                  <input
                    id="review-bill-no"
                    type="text"
                    value={result.billNumber ?? ''}
                    onChange={(e) => onUpdateHeader({ billNumber: e.target.value || null })}
                    placeholder="e.g. INV/2026/041"
                    className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 text-xs font-mono border rounded-lg ${inputDarkCls}`}
                  />
                </div>
                <div>
                  <label htmlFor="review-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.billDate}
                  </label>
                  <input
                    id="review-date"
                    type="date"
                    value={result.billDate ?? ''}
                    onChange={(e) => onUpdateHeader({ billDate: e.target.value || null })}
                    className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 text-xs font-mono border rounded-lg ${inputDarkCls}`}
                  />
                  {dateDiag && (
                    <div className="text-[10px] text-[#0E7C7B] dark:text-teal-400 mt-0.5 leading-snug">
                      {dateDiag.message}
                    </div>
                  )}
                </div>
                {taxCompliance && (
                  <div>
                    <label htmlFor="review-supplier-gstin" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.supplierGstin}
                    </label>
                    <input
                      id="review-supplier-gstin"
                      type="text"
                      maxLength={15}
                      placeholder="15-char GSTIN"
                      value={result.supplierGstin ?? ''}
                      onChange={(e) =>
                        onUpdateHeader({ supplierGstin: e.target.value.toUpperCase() || null })
                      }
                      className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 text-xs font-mono uppercase border rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0E7C7B] ${
                        supplierGstinCheck && !supplierGstinCheck.valid
                          ? 'border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/40'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                    {gstinDiag ? (
                      <div className="text-[10px] mt-0.5 text-red-700 dark:text-red-400 leading-snug">
                        {gstinDiag.message}
                      </div>
                    ) : (
                      supplierGstinCheck && (
                        <div className="text-[10px] mt-0.5 text-emerald-700 dark:text-emerald-400">
                          Valid · {supplierGstinCheck.stateName}
                        </div>
                      )
                    )}
                  </div>
                )}
                <div>
                  <label htmlFor="review-grand-total" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.printedTotal}
                  </label>
                  <input
                    id="review-grand-total"
                    type="number"
                    step="0.01"
                    value={result.grandTotal ?? ''}
                    onChange={(e) =>
                      onUpdateHeader({
                        grandTotal: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 text-xs font-mono border rounded-lg ${inputDarkCls}`}
                  />
                </div>
              </div>

              {/* Adjustments: Delivery/Discount/Terms for Non-GST vs Full Corporate TDS/TCS/MSME/RoundOff */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">
                    {!regularGst
                      ? 'Delivery, Extra Discount, Credit Terms & UPI'
                      : 'TDS, TCS, Advance, Category, Terms & Freight'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAdjustments((v) => !v)}
                    className="min-h-[44px] inline-flex items-center px-2 -mr-2 font-semibold text-[#0E7C7B] dark:text-teal-400 hover:underline"
                  >
                    {showAdjustments
                      ? 'Hide'
                      : !regularGst
                        ? 'Edit terms & delivery'
                        : 'Edit adjustments & TDS'}
                  </button>
                </div>

                {showAdjustments && (
                  !regularGst ? (
                    <div className={`grid grid-cols-1 ${taxCompliance ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-3 pt-3`}>
                      {taxCompliance && (
                        <div>
                          <label htmlFor="review-category" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                            Expense Category
                          </label>
                          <select
                            id="review-category"
                            value={result.expenseCategory || 'General Stock'}
                            onChange={(e) => onUpdateHeader({ expenseCategory: e.target.value })}
                            className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs border rounded-md ${inputDarkCls}`}
                          >
                            {EXPENSE_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div>
                        <label htmlFor="review-freight" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Delivery / Tempo (₹)
                        </label>
                        <input
                          id="review-freight"
                          type="number"
                          step="0.01"
                          value={result.freightCharges}
                          onChange={(e) => onUpdateHeader({ freightCharges: Number(e.target.value) || 0 })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>
                      <div>
                        <label htmlFor="review-extra-disc" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Extra Discount (₹)
                        </label>
                        <input
                          id="review-extra-disc"
                          type="number"
                          step="0.01"
                          value={result.additionalDiscount}
                          onChange={(e) =>
                            onUpdateHeader({ additionalDiscount: Number(e.target.value) || 0 })
                          }
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>
                      <div>
                        <label htmlFor="review-credit-days" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Credit Terms (Days)
                        </label>
                        <select
                          id="review-credit-days"
                          value={String(result.creditDays ?? 30)}
                          onChange={(e) => onUpdateHeader({ creditDays: Number(e.target.value) || 0 })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        >
                          <option value="0">Immediate (0d)</option>
                          <option value="7">Net 7d</option>
                          <option value="15">Net 15d</option>
                          <option value="30">Net 30d</option>
                          <option value="45">Net 45d</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="review-upi" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Supplier UPI ID
                        </label>
                        <input
                          id="review-upi"
                          type="text"
                          placeholder="mahavir@okicici"
                          value={result.vendorUpiId ?? ''}
                          onChange={(e) => onUpdateHeader({ vendorUpiId: e.target.value.trim() || null })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
                      <div className="col-span-2 sm:col-span-1">
                        <label htmlFor="review-category" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Expense Category
                        </label>
                        <select
                          id="review-category"
                          value={result.expenseCategory || 'General Stock'}
                          onChange={(e) => onUpdateHeader({ expenseCategory: e.target.value })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs border rounded-md ${inputDarkCls}`}
                        >
                          {EXPENSE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="review-credit-days" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Credit Terms
                        </label>
                        <select
                          id="review-credit-days"
                          value={String(result.creditDays ?? 45)}
                          onChange={(e) => onUpdateHeader({ creditDays: Number(e.target.value) || 0 })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        >
                          <option value="0">0d</option>
                          <option value="7">7d</option>
                          <option value="15">15d</option>
                          <option value="30">30d</option>
                          <option value="45">45d (MSME)</option>
                        </select>
                      </div>
                      <div className="col-span-1">
                        <label htmlFor="review-po" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          PO Number (optional)
                        </label>
                        <input
                          id="review-po"
                          type="text"
                          placeholder="e.g. PO-2026-88"
                          value={result.poNumber ?? ''}
                          onChange={(e) => onUpdateHeader({ poNumber: e.target.value || null })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>
                      <div className="col-span-1">
                        <label htmlFor="review-upi" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Supplier UPI ID
                        </label>
                        <input
                          id="review-upi"
                          type="text"
                          placeholder="vpa@bank"
                          value={result.vendorUpiId ?? ''}
                          onChange={(e) => onUpdateHeader({ vendorUpiId: e.target.value.trim() || null })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>

                      <div>
                        <label htmlFor="review-tds" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          TDS % (Sec 194C/194Q)
                        </label>
                        <input
                          id="review-tds"
                          type="number"
                          step="0.1"
                          min="0"
                          max="30"
                          value={result.tdsPercent}
                          onChange={(e) => onUpdateHeader({ tdsPercent: Number(e.target.value) || 0 })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>
                      <div>
                        <label htmlFor="review-tcs" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          TCS Collected (₹)
                        </label>
                        <input
                          id="review-tcs"
                          type="number"
                          step="0.01"
                          min="0"
                          value={result.tcsAmount}
                          onChange={(e) => onUpdateHeader({ tcsAmount: Number(e.target.value) || 0 })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>
                      <div>
                        <label htmlFor="review-advance" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Advance Paid (₹)
                        </label>
                        <input
                          id="review-advance"
                          type="number"
                          step="0.01"
                          min="0"
                          value={result.advancePaid}
                          onChange={(e) => onUpdateHeader({ advancePaid: Number(e.target.value) || 0 })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>
                      <div>
                        <label htmlFor="review-freight" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Freight / Packing (₹)
                        </label>
                        <input
                          id="review-freight"
                          type="number"
                          step="0.01"
                          value={result.freightCharges}
                          onChange={(e) => onUpdateHeader({ freightCharges: Number(e.target.value) || 0 })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>

                      <div>
                        <label htmlFor="review-extra-disc" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Bill Discount (₹)
                        </label>
                        <input
                          id="review-extra-disc"
                          type="number"
                          step="0.01"
                          value={result.additionalDiscount}
                          onChange={(e) =>
                            onUpdateHeader({ additionalDiscount: Number(e.target.value) || 0 })
                          }
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="review-roundoff" className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Round-Off (₹)
                          </label>
                          <button
                            type="button"
                            onClick={onApplySection170RoundOff}
                            className="min-h-[28px] px-2 py-0.5 rounded border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/60 text-[10px] font-semibold text-[#0E7C7B] dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                          >
                            Sec 170
                          </button>
                        </div>
                        <input
                          id="review-roundoff"
                          type="number"
                          step="0.01"
                          value={result.roundOff}
                          onChange={(e) => onUpdateHeader({ roundOff: Number(e.target.value) || 0 })}
                          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                        />
                      </div>
                      <div className="col-span-2 flex flex-wrap items-center gap-4 pt-4 text-xs">
                        <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={result.vendorIsMsme}
                            onChange={(e) => onUpdateHeader({ vendorIsMsme: e.target.checked })}
                            className="rounded border-slate-300 dark:border-slate-600 text-[#0E7C7B]"
                          />
                          MSME Vendor (45d)
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={result.reverseCharge}
                            onChange={(e) => onUpdateHeader({ reverseCharge: e.target.checked })}
                            className="rounded border-slate-300 dark:border-slate-600 text-[#0E7C7B]"
                          />
                          Reverse Charge
                        </label>
                      </div>
                    </div>
                  )
                )}

                {tdsDiag && (
                  <div className="mt-2 text-[11px] text-[#0E7C7B] dark:text-teal-400 font-medium">
                    {tdsDiag.message}
                  </div>
                )}
              </div>

              <div className={`grid grid-cols-2 ${!taxCompliance ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs`}>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Printed Bill Total</div>
                  <div className="text-base font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                    {result.grandTotal !== null ? formatInr(result.grandTotal) : 'Not printed'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {!regularGst ? 'Calculated Total' : 'Computed / Net Payable'}
                  </div>
                  <div className="text-base font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                    {formatInr(!regularGst ? result.computedTotal : result.netPayable ?? result.computedTotal)}
                  </div>
                  {regularGst && result.netPayable !== result.computedTotal && (
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                      Inv {formatInr(result.computedTotal)}
                    </div>
                  )}
                </div>
                {taxCompliance && (
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Tax Supply &amp; Rule 138</div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1">
                      {result.billType === 'Bill of Supply'
                        ? 'Composition Sec 10'
                        : result.taxSupplyType === 'inter'
                          ? 'Inter-state IGST'
                          : result.taxSupplyType === 'intra'
                            ? 'Intra CGST+SGST'
                            : 'Tax unspecified'}
                      {result.ewayBillRequired ? ' · e-Way > ₹50k' : ''}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Reconciliation</div>
                  <div className="mt-1 flex items-center gap-1.5 font-semibold">
                    {result.mathMismatch ? (
                      <>
                        <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
                        <span className="text-red-700 dark:text-red-400">Math mismatch</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-emerald-700 dark:text-emerald-400">Reconciled</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {result.extractionNotes && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <label htmlFor="review-notes" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Extraction &amp; Translation Notes
                  </label>
                  <textarea
                    id="review-notes"
                    rows={3}
                    value={result.extractionNotes}
                    onChange={(e) => onUpdateHeader({ extractionNotes: e.target.value })}
                    className="w-full px-3 py-2 text-xs text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-[#0E7C7B]"
                  />
                </div>
              )}
            </div>

            {/* Line Items Editor */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t.lineItemsTitle}</h2>
                  {result.lineItems.length > 2 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Verified lines collapse automatically; flagged or rate-alert items stay expanded.
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {result.lineItems.length > 2 && (
                    <button
                      type="button"
                      onClick={handleToggleExpandAll}
                      className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
                    >
                      {allExpanded ? 'Collapse clean' : 'Expand all'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onAddLine}
                    className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0E7C7B] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t.addLine}
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {result.lineItems.map((line, index) => {
                  const needsReview = line.confidence < CONFIDENCE_THRESHOLD;
                  const hasFlag = line.guardrailFlag !== 'None';
                  const variance = detectLinePriceVariance(line);
                  const expanded = isLineExpanded(line);
                  const stockAdded = Number((line.quantity * line.packMultiplier).toFixed(2));
                  const lineDiagnostics = diagnostics.filter((d) => d.lineIndex === index);

                  if (!expanded) {
                    return (
                      <div
                        key={line.id}
                        className="py-2 first:pt-1 last:pb-1 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLines((prev) => ({ ...prev, [line.id]: true }))
                          }
                          className="flex-1 min-w-0 min-h-[48px] text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 py-1.5 px-1 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              <span className="font-mono text-xs text-slate-400 mr-1.5">#{index + 1}</span>
                              {line.itemName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                Verified · {line.confidence.toFixed(2)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {line.quantity} {line.unit || 'PCS'} × {formatInr(line.rate)}
                              </span>
                              {line.gstPercent != null && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono">{line.gstPercent}% tax</span>
                                </>
                              )}
                              {line.mergeWithId && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#0E7C7B] dark:text-teal-400 font-medium">
                                    Merges +{stockAdded}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                              {formatInr(line.lineTotal)}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C7B] dark:text-teal-400">
                              Edit
                              <ChevronDown className="h-3.5 w-3.5" />
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteLine(index)}
                          aria-label={`Remove ${line.itemName}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md transition-colors shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div key={line.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-slate-400">#{index + 1}</span>
                            <span
                              className={`font-medium ${
                                needsReview
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {needsReview ? 'Needs review' : 'Verified'} ·{' '}
                              <span className="font-mono">{line.confidence.toFixed(2)}</span>
                            </span>
                            {!isIndividual && line.learnedRuleApplied && (
                              <span className="text-indigo-700 dark:text-indigo-400 font-medium">
                                · Vendor Memory
                              </span>
                            )}
                            {hasFlag && (
                              <>
                                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                                  ·
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold ${
                                    line.guardrailFlag === 'HSN incomplete'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : line.guardrailFlag === 'Duplicate-SKU'
                                        ? 'text-[#0E7C7B] dark:text-teal-400'
                                        : 'text-red-700 dark:text-red-400'
                                  }`}
                                >
                                  {line.guardrailFlag !== 'Duplicate-SKU' && (
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                  )}
                                  {line.guardrailFlag}
                                </span>
                              </>
                            )}
                            {variance && (
                              <>
                                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                                  ·
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold ${
                                    variance.direction === 'hike'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-[#0E7C7B] dark:text-teal-400'
                                  }`}
                                >
                                  {variance.direction === 'hike' ? (
                                    <TrendingUp className="h-3.5 w-3.5" />
                                  ) : (
                                    <TrendingDown className="h-3.5 w-3.5" />
                                  )}
                                  {variance.direction === 'hike'
                                    ? `Rate +${variance.deltaPercent}%`
                                    : `Rate ${variance.deltaPercent}%`}
                                </span>
                              </>
                            )}
                          </div>
                          <input
                            type="text"
                            aria-label={`Item ${index + 1} name`}
                            value={line.itemName}
                            onChange={(e) => onUpdateLine(index, { itemName: e.target.value })}
                            className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 text-sm font-medium rounded-lg border focus:outline-none focus:border-[#0E7C7B] ${
                              needsReview
                                ? 'border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/30 text-slate-900 dark:text-slate-100'
                                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                            }`}
                          />
                          {line.originalItemName && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Original bill text: <span className="text-slate-700 dark:text-slate-200">{line.originalItemName}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 mt-5 shrink-0">
                          {result.lineItems.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedLines((prev) => ({ ...prev, [line.id]: false }))
                              }
                              aria-label={`Collapse ${line.itemName}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                            >
                              <ChevronUp className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteLine(index)}
                            aria-label={`Remove ${line.itemName}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className={`grid grid-cols-2 ${!taxCompliance ? 'sm:grid-cols-5' : 'sm:grid-cols-6'} gap-2.5`}>
                        {taxCompliance && (
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                              HSN
                            </label>
                            <input
                              type="text"
                              aria-label={`Item ${index + 1} HSN`}
                              placeholder="4–8 digits"
                              value={line.hsnCode ?? ''}
                              onChange={(e) => onUpdateLine(index, { hsnCode: e.target.value || null })}
                              className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                            />
                          </div>
                        )}
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                            Qty ({line.unit || 'PCS'})
                          </label>
                          <input
                            type="number"
                            aria-label={`Item ${index + 1} quantity`}
                            value={line.quantity}
                            onChange={(e) => onUpdateLine(index, { quantity: Number(e.target.value) })}
                            className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                            Pack × (+{stockAdded})
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0.01"
                            aria-label={`Item ${index + 1} pack multiplier`}
                            value={line.packMultiplier}
                            onChange={(e) =>
                              onUpdateLine(index, {
                                packMultiplier: Math.max(0.01, Number(e.target.value) || 1),
                              })
                            }
                            className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                            Rate (₹)
                          </label>
                          <input
                            type="number"
                            aria-label={`Item ${index + 1} rate`}
                            value={line.rate}
                            onChange={(e) => onUpdateLine(index, { rate: Number(e.target.value) })}
                            className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Disc</label>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateLine(index, {
                                  discountType: (line.discountType === 'percent' ? 'amount' : 'percent') as DiscountType,
                                })
                              }
                              className="min-h-[28px] px-2 py-0.5 rounded border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/60 text-[10px] font-mono font-semibold text-[#0E7C7B] dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                            >
                              {line.discountType === 'percent' ? '%' : '₹'}
                            </button>
                          </div>
                          <input
                            type="number"
                            aria-label={`Item ${index + 1} discount`}
                            value={line.discount}
                            onChange={(e) => onUpdateLine(index, { discount: Number(e.target.value) })}
                            className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md ${inputDarkCls}`}
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {!taxCompliance ? 'Tax %' : 'GST %'}
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateLine(index, {
                                  taxMode: (line.taxMode === 'inclusive' ? 'exclusive' : 'inclusive') as TaxMode,
                                })
                              }
                              className="min-h-[28px] px-2 py-0.5 rounded border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/60 text-[10px] font-semibold text-[#0E7C7B] dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                            >
                              {line.taxMode === 'inclusive' ? 'Incl' : 'Excl'}
                            </button>
                          </div>
                          <input
                            type="number"
                            aria-label={`Item ${index + 1} GST percent`}
                            placeholder="—"
                            value={line.gstPercent ?? ''}
                            onChange={(e) =>
                              onUpdateLine(index, {
                                gstPercent: e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                            className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-xs font-mono border rounded-md focus:outline-none focus:border-[#0E7C7B] ${
                              line.guardrailFlag === 'GST fabricated' ||
                              line.guardrailFlag === 'Slab invalid' ||
                              line.guardrailFlag === 'Composition tax invalid' ||
                              line.guardrailFlag === 'Tax split mismatch'
                                ? 'border-red-300 dark:border-red-800 bg-red-50/60 dark:bg-red-950/40 text-slate-900 dark:text-slate-100'
                                : inputDarkCls
                            }`}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-800/50 px-3 py-1.5 rounded-md">
                        <span>
                          {!taxCompliance ? 'Base' : 'Taxable'}:{' '}
                          <strong className="font-mono text-slate-800 dark:text-slate-100">
                            {formatInr(line.taxableValue ?? 0)}
                          </strong>
                          {line.gstPercent != null && (
                            <>
                              {' '}·{' '}
                              {!taxCompliance
                                ? `Tax ${line.gstPercent}%`
                                : line.igstPercent != null
                                  ? `IGST ${line.igstPercent}%`
                                  : `CGST ${line.cgstPercent ?? 0}% + SGST ${line.sgstPercent ?? 0}%`}
                            </>
                          )}
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          Line Total: {formatInr(line.lineTotal)}
                        </span>
                      </div>

                      {/* Inline Arithmetic, Price Variance & Compliance Explanation */}
                      {lineDiagnostics.map((diag, dIdx) => (
                        <div
                          key={dIdx}
                          className={`text-[11px] px-2.5 py-1.5 rounded flex items-center gap-1.5 ${
                            diag.field === 'priceVariance'
                              ? diag.severity === 'warning'
                                ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-medium'
                                : 'bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 font-medium'
                              : diag.severity === 'error'
                                ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                                : diag.severity === 'warning'
                                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                                  : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {diag.field === 'priceVariance' && (
                            diag.severity === 'warning' ? (
                              <TrendingUp className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                            ) : (
                              <TrendingDown className="h-3.5 w-3.5 text-[#0E7C7B] dark:text-teal-400 shrink-0" />
                            )
                          )}
                          <span>{diag.message}</span>
                        </div>
                      ))}

                      {/* Duplicate-SKU resolution */}
                      {line.matchCandidates && line.matchCandidates.length > 0 && (
                        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                          <div className="text-slate-700 dark:text-slate-300">
                            Matches existing stock:{' '}
                            <strong className="text-slate-900 dark:text-slate-100">
                              {line.matchCandidates[0].itemName}
                            </strong>{' '}
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              ({line.matchCandidates[0].currentQty} {line.matchCandidates[0].unit || 'PCS'} on hand · +{stockAdded} on commit)
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onUpdateLine(index, { mergeWithId: line.matchCandidates![0].id })}
                              className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-md font-semibold transition-colors ${
                                line.mergeWithId
                                  ? 'bg-[#0E7C7B] dark:bg-teal-600 text-white'
                                  : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              Merge Stock
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateLine(index, { mergeWithId: null })}
                              className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-md font-semibold transition-colors ${
                                !line.mergeWithId
                                  ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                  : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              Create New
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {result.lineItems.length === 0 && (
                  <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                    No line items remaining. Add a line item to commit this bill.
                  </p>
                )}
              </div>

              {/* Bottom-of-card Primary Commit Action */}
              {result.lineItems.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {!regularGst ? 'Calculated Total' : 'Net Payable'}:{' '}
                    <strong className="text-sm font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatInr(!regularGst ? result.computedTotal : result.netPayable ?? result.computedTotal)}
                    </strong>
                    {priceVarianceCount > 0 && (
                      <span className="ml-2 text-amber-700 dark:text-amber-400 font-medium">
                        · {priceVarianceCount} rate alert{priceVarianceCount === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onCommit}
                    disabled={blocked || committing}
                    className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {committing
                      ? t.committingBtn
                      : requiresAdminApproval
                        ? t.submitForApprovalBtn
                        : t.commitBtn}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
