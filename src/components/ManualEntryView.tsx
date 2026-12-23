import { useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import {
  computeLineBreakdown,
  computeNetPayableSummary,
  EXPENSE_CATEGORIES,
  formatInr,
  isGstComplianceEnabled,
  isRegularGstScheme,
  validateGstin,
} from '../lib/guardrails';
import type { UiCopy } from '../lib/i18n';
import type {
  AccountType,
  BillType,
  CompanyGstScheme,
  ExtractionResult,
  ParsedLineItem,
} from '../lib/types';

interface ManualRow {
  itemName: string;
  hsnCode: string;
  quantity: string;
  rate: string;
  gstPercent: string;
}

const createEmptyRow = (): ManualRow => ({
  itemName: '',
  hsnCode: '',
  quantity: '1',
  rate: '',
  gstPercent: '',
});

interface ManualEntryViewProps {
  accountType: AccountType;
  gstScheme?: CompanyGstScheme;
  saving: boolean;
  requiresAdminApproval: boolean;
  t: UiCopy;
  onSaveManual: (invoice: ExtractionResult) => Promise<void>;
  onBack: () => void;
}

const fieldCls =
  'w-full min-h-[44px] sm:min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400';

const monoFieldCls =
  'w-full min-h-[44px] sm:min-h-[42px] px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400';

export function ManualEntryView({
  accountType,
  gstScheme = 'regular',
  saving,
  requiresAdminApproval,
  t,
  onSaveManual,
  onBack,
}: ManualEntryViewProps) {
  const isIndividual = accountType === 'individual';
  const taxCompliance = isGstComplianceEnabled(accountType, gstScheme);
  const regularGst = isRegularGstScheme(accountType, gstScheme);

  const [vendorName, setVendorName] = useState('');
  const [supplierGstin, setSupplierGstin] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billType, setBillType] = useState<BillType>(
    !taxCompliance
      ? 'Quotation / Cash Memo'
      : gstScheme === 'composition'
        ? 'Bill of Supply'
        : 'Tax Invoice',
  );
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
  const [creditDays, setCreditDays] = useState('30');
  const [expenseCategory, setExpenseCategory] = useState<string>('General Stock');
  const [poNumber, setPoNumber] = useState('');
  const [tdsPercent, setTdsPercent] = useState('0');
  const [vendorIsMsme, setVendorIsMsme] = useState(false);
  const [rows, setRows] = useState<ManualRow[]>([createEmptyRow()]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const gstinCheck = taxCompliance && supplierGstin.trim() ? validateGstin(supplierGstin) : null;

  function updateRow(idx: number, patch: Partial<ManualRow>) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
    if (errorMsg) setErrorMsg(null);
  }

  const summary = useMemo(() => {
    let subtotal = 0;
    let total = 0;
    for (const r of rows) {
      const qty = Number(r.quantity) || 0;
      const rate = Number(r.rate) || 0;
      const gst = r.gstPercent === '' ? null : Number(r.gstPercent);
      const b = computeLineBreakdown(qty, rate, 0, gst, 'amount', 'exclusive');
      subtotal += b.taxableValue;
      total += b.lineTotal;
    }
    return computeNetPayableSummary({
      taxableSubtotal: subtotal,
      computedTotal: total,
      tdsPercent: regularGst ? Number(tdsPercent) || 0 : 0,
    });
  }, [rows, tdsPercent, regularGst]);

  const grandTotal = useMemo(() => {
    return rows.reduce((sum, r) => {
      const qty = Number(r.quantity) || 0;
      const rate = Number(r.rate) || 0;
      const gst = r.gstPercent === '' ? null : Number(r.gstPercent);
      return sum + computeLineBreakdown(qty, rate, 0, gst, 'amount', 'exclusive').lineTotal;
    }, 0);
  }, [rows]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const validRows = rows.filter((r) => r.itemName.trim() !== '' && Number(r.quantity) > 0);
    if (validRows.length === 0) {
      setErrorMsg('Enter at least one item with a name and a quantity greater than 0.');
      return;
    }

    const hasNegative = validRows.some(
      (r) => Number(r.rate) < 0 || (r.gstPercent !== '' && Number(r.gstPercent) < 0),
    );
    if (hasNegative) {
      setErrorMsg('Rate and Tax % cannot be negative.');
      return;
    }

    if (taxCompliance && billType === 'Bill of Supply' && validRows.some((r) => Number(r.gstPercent) > 0)) {
      setErrorMsg('Composition Bills of Supply cannot charge GST (Section 10). Clear GST % or switch to Tax Invoice.');
      return;
    }

    let computedSubtotal = 0;
    let computedTax = 0;

    const lineItems: ParsedLineItem[] = validRows.map((r, idx) => {
      const qty = Number(r.quantity);
      const rate = Number(r.rate) || 0;
      const gstPercent = r.gstPercent === '' ? null : Number(r.gstPercent);
      const breakdown = computeLineBreakdown(qty, rate, 0, gstPercent, 'amount', 'exclusive');
      computedSubtotal += breakdown.taxableValue;
      computedTax += breakdown.taxAmount;
      return {
        id: `manual-${idx + 1}`,
        itemName: r.itemName.trim(),
        originalItemName: null,
        hsnCode: taxCompliance ? r.hsnCode.trim() || null : null,
        quantity: qty,
        packMultiplier: 1,
        unit: 'PCS',
        rate,
        discount: 0,
        discountType: 'amount',
        taxMode: 'exclusive',
        gstPercent,
        cgstPercent: taxCompliance && gstPercent != null ? Number((gstPercent / 2).toFixed(2)) : null,
        sgstPercent: taxCompliance && gstPercent != null ? Number((gstPercent / 2).toFixed(2)) : null,
        igstPercent: null,
        lineTotal: breakdown.lineTotal,
        taxableValue: breakdown.taxableValue,
        taxAmount: breakdown.taxAmount,
        confidence: 1,
        guardrailFlag: 'None',
      };
    });

    const computedTotal = Number(
      lineItems.reduce((sum, l) => sum + l.lineTotal, 0).toFixed(2),
    );
    const netSummary = computeNetPayableSummary({
      taxableSubtotal: computedSubtotal,
      computedTotal,
      tdsPercent: regularGst ? Number(tdsPercent) || 0 : 0,
    });

    const invoice: ExtractionResult = {
      invoiceId:
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `man-${Date.now()}`,
      workspaceMode: accountType,
      vendorName: vendorName.trim() || 'Manual Entry',
      supplierGstin: taxCompliance ? supplierGstin.trim().toUpperCase() || null : null,
      buyerGstin: null,
      placeOfSupply: taxCompliance ? gstinCheck?.stateName ?? null : null,
      billNumber: billNumber.trim() || null,
      billDate: billDate || null,
      billType: !taxCompliance ? 'Quotation / Cash Memo' : billType,
      expenseCategory,
      poNumber: regularGst ? poNumber.trim() || null : null,
      irn: null,
      reverseCharge: false,
      ewayBillRequired: taxCompliance ? computedTotal > 50000 : false,
      subtotal: Number(computedSubtotal.toFixed(2)),
      totalGst: Number(computedTax.toFixed(2)),
      freightCharges: 0,
      additionalDiscount: 0,
      roundOff: 0,
      tdsPercent: netSummary.tdsPercent,
      tdsAmount: netSummary.tdsAmount,
      tcsAmount: 0,
      advancePaid: 0,
      netPayable: !regularGst ? computedTotal : netSummary.netPayable,
      grandTotal: computedTotal,
      computedTotal,
      computedSubtotal: Number(computedSubtotal.toFixed(2)),
      computedTax: Number(computedTax.toFixed(2)),
      taxSupplyType: !taxCompliance ? 'none' : 'intra',
      supplierGstinValid: taxCompliance && gstinCheck ? gstinCheck.valid : null,
      buyerGstinValid: null,
      mathMismatch: false,
      status: !isIndividual && requiresAdminApproval ? 'Pending Review' : 'Confirmed',
      source: 'manual',
      detectedLanguage: 'Manual',
      targetLanguage: 'English',
      paymentStatus: 'Unpaid',
      vendorIsMsme: regularGst ? vendorIsMsme : false,
      creditDays: Math.max(0, Math.min(365, Number(creditDays) || 30)),
      extractionNotes: 'Entered manually by user.',
      lineItems,
    };

    try {
      await onSaveManual(invoice);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save manual bill.');
    }
  }

  return (
    <section className="max-w-3xl mx-auto py-6 md:py-8 px-4 md:px-6 space-y-6">
      <div className="space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-2 -mx-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white min-h-[44px]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t.backToScan}
        </button>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">{t.manualTitle}</h1>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {!taxCompliance
            ? 'Enter purchased items quickly with simple totals and shop stock updates.'
            : !regularGst
              ? 'Add purchased items with optional Supplier GSTIN, HSN & Bill of Supply details.'
              : t.manualSubtitle}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div className={`grid grid-cols-1 ${!taxCompliance ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-4`}>
          <div className={!taxCompliance ? '' : 'sm:col-span-2'}>
            <label
              htmlFor="manual-vendor"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              {!taxCompliance ? 'Shop / Vendor Name (optional)' : 'Vendor Name (optional)'}
            </label>
            <input
              id="manual-vendor"
              type="text"
              placeholder={!taxCompliance ? 'e.g. Sharma Kirana Store' : 'e.g. Balaji Hardware Suppliers'}
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              className={fieldCls}
            />
          </div>
          {!taxCompliance ? (
            <div>
              <label
                htmlFor="manual-category"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Category
              </label>
              <select
                id="manual-category"
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value)}
                className={fieldCls}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label
                htmlFor="manual-bill-type"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Bill Type
              </label>
              <select
                id="manual-bill-type"
                value={billType}
                onChange={(e) => setBillType(e.target.value as BillType)}
                className={fieldCls}
              >
                <option value="Tax Invoice">Tax Invoice</option>
                <option value="Bill of Supply">Bill of Supply</option>
                <option value="Quotation / Cash Memo">Quotation / Cash Memo</option>
              </select>
            </div>
          )}
        </div>

        <div className={`grid grid-cols-1 ${!taxCompliance ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-4`}>
          {taxCompliance && (
            <div>
              <label
                htmlFor="manual-gstin"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Supplier GSTIN (optional)
              </label>
              <input
                id="manual-gstin"
                type="text"
                maxLength={15}
                placeholder="15-char GSTIN"
                value={supplierGstin}
                onChange={(e) => setSupplierGstin(e.target.value.toUpperCase())}
                className={`${monoFieldCls} uppercase`}
              />
              {gstinCheck && (
                <div
                  className={`text-[10px] mt-1 ${
                    gstinCheck.valid
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {gstinCheck.valid ? `Valid · ${gstinCheck.stateName}` : gstinCheck.reason}
                </div>
              )}
            </div>
          )}
          <div>
            <label
              htmlFor="manual-bill-no"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              {!taxCompliance ? 'Receipt / Bill Number' : 'Bill Number'}
            </label>
            <input
              id="manual-bill-no"
              type="text"
              placeholder="e.g. INV/2026/108"
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              className={monoFieldCls}
            />
          </div>
          <div>
            <label
              htmlFor="manual-date"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Bill Date
            </label>
            <input
              id="manual-date"
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              className={monoFieldCls}
            />
          </div>
          <div>
            <label
              htmlFor="manual-credit-days"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Credit Terms (Days)
            </label>
            <select
              id="manual-credit-days"
              value={creditDays}
              onChange={(e) => setCreditDays(e.target.value)}
              className={monoFieldCls}
            >
              <option value="0">Immediate (0d)</option>
              <option value="7">Net 7 days</option>
              <option value="15">Net 15 days</option>
              <option value="30">Net 30 days</option>
              <option value="45">Net 45 days (MSME)</option>
            </select>
          </div>
        </div>

        {taxCompliance && !regularGst && (
          <div>
            <label
              htmlFor="manual-category"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Expense Category
            </label>
            <select
              id="manual-category"
              value={expenseCategory}
              onChange={(e) => setExpenseCategory(e.target.value)}
              className={monoFieldCls}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

        {regularGst && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="manual-category"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Expense Category
                </label>
                <select
                  id="manual-category"
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  className={monoFieldCls}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="manual-po"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  PO Number (optional)
                </label>
                <input
                  id="manual-po"
                  type="text"
                  placeholder="PO-2026-..."
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  className={monoFieldCls}
                />
              </div>
              <div>
                <label
                  htmlFor="manual-tds"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  TDS % (optional)
                </label>
                <input
                  id="manual-tds"
                  type="number"
                  step="0.1"
                  min="0"
                  max="30"
                  value={tdsPercent}
                  onChange={(e) => setTdsPercent(e.target.value)}
                  className={monoFieldCls}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={vendorIsMsme}
                onChange={(e) => setVendorIsMsme(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-[#0E7C7B]"
              />
              Supplier is Udyam MSME registered (track 45-day Sec 43B(h) payment deadline)
            </label>
          </>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-xs text-red-800 dark:text-red-200"
          >
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          {rows.map((row, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-3"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label={`Row ${idx + 1} item name`}
                  placeholder={!taxCompliance ? 'Item name (e.g. Basmati Rice 5kg)' : 'Item name (e.g. Finolex FR Copper Wire Coil)'}
                  value={row.itemName}
                  onChange={(e) => updateRow(idx, { itemName: e.target.value })}
                  className="flex-1 min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0E7C7B]"
                />
                {rows.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove row ${idx + 1}`}
                    onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className={`grid grid-cols-2 ${!taxCompliance ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-3`}>
                {taxCompliance && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      HSN
                    </label>
                    <input
                      type="text"
                      aria-label={`Row ${idx + 1} HSN`}
                      placeholder="Optional"
                      value={row.hsnCode}
                      onChange={(e) => updateRow(idx, { hsnCode: e.target.value })}
                      className={monoFieldCls}
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Qty
                  </label>
                  <input
                    type="number"
                    aria-label={`Row ${idx + 1} quantity`}
                    placeholder="1"
                    value={row.quantity}
                    onChange={(e) => updateRow(idx, { quantity: e.target.value })}
                    className={monoFieldCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Rate (₹)
                  </label>
                  <input
                    type="number"
                    aria-label={`Row ${idx + 1} rate`}
                    placeholder="0"
                    value={row.rate}
                    onChange={(e) => updateRow(idx, { rate: e.target.value })}
                    className={monoFieldCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    {!taxCompliance ? 'Tax % (opt)' : 'GST %'}
                  </label>
                  <input
                    type="number"
                    aria-label={`Row ${idx + 1} GST percent`}
                    placeholder="Optional"
                    value={row.gstPercent}
                    onChange={(e) => updateRow(idx, { gstPercent: e.target.value })}
                    className={monoFieldCls}
                  />
                </div>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() => setRows((prev) => [...prev, createEmptyRow()])}
            className="w-full min-h-[44px] py-2.5 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-[#0E7C7B] dark:hover:border-teal-400 hover:text-[#0E7C7B] dark:hover:text-teal-400 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add another item
          </button>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {regularGst && summary.tdsAmount > 0
                ? `Net Payable (after TDS -${formatInr(summary.tdsAmount)})`
                : 'Calculated Total'}
            </div>
            <div className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {formatInr(regularGst && summary.tdsAmount > 0 ? summary.netPayable : grandTotal)}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-40"
          >
            {saving
              ? 'Saving…'
              : !isIndividual && requiresAdminApproval
                ? t.submitForApprovalBtn
                : t.manualSaveBtn}
          </button>
        </div>
      </form>
    </section>
  );
}
