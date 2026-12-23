import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  buildDigitalInvoiceContract,
  formatInr,
  isGstComplianceEnabled,
  isRegularGstScheme,
  validateGstin,
} from '../lib/guardrails';
import type { CompanyGstScheme, ExtractionResult } from '../lib/types';

interface DigitalInvoicePanelProps {
  invoice: ExtractionResult;
  gstScheme?: CompanyGstScheme;
}

export function DigitalInvoicePanel({ invoice, gstScheme = 'regular' }: DigitalInvoicePanelProps) {
  const [copied, setCopied] = useState(false);
  const mode = invoice.workspaceMode ?? 'company';
  const taxCompliance = isGstComplianceEnabled(mode, gstScheme);
  const regularGst = isRegularGstScheme(mode, gstScheme);
  const contract = buildDigitalInvoiceContract(invoice);
  const jsonText = JSON.stringify(contract, null, 2);

  const supplierCheck = taxCompliance && invoice.supplierGstin ? validateGstin(invoice.supplierGstin) : null;
  const buyerCheck = taxCompliance && invoice.buyerGstin ? validateGstin(invoice.buyerGstin) : null;

  function handleCopy() {
    navigator.clipboard.writeText(jsonText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadJson() {
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `digital-invoice-${(invoice.billNumber || invoice.invoiceId).replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Formatted Digital Receipt / Tax Invoice Document (7 cols) */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs font-semibold text-[#0E7C7B] dark:text-teal-400">
              {!taxCompliance ? 'Digital Receipt' : `Digital ${invoice.billType}`} ·{' '}
              {contract.financialSummary.mathReconciled ? 'Reconciled' : 'Unreconciled'} ·{' '}
              {invoice.expenseCategory || 'General Stock'}
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {invoice.vendorName || (!taxCompliance ? 'Shop Receipt' : 'Vendor Bill')}
            </h2>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-2">
              <span>Bill No: {invoice.billNumber || '—'}</span>
              <span aria-hidden="true">·</span>
              <span>Date: {invoice.billDate || '—'}</span>
              {regularGst && invoice.poNumber && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">PO {invoice.poNumber}</span>
                </>
              )}
              {invoice.detectedLanguage && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {invoice.detectedLanguage} → {invoice.targetLanguage || 'English'}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="text-right text-xs space-y-0.5">
            <div className="text-slate-500 dark:text-slate-400">
              {!regularGst ? 'Total Paid / Due' : 'Net Payable'}
            </div>
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {formatInr(!regularGst ? invoice.computedTotal : contract.financialSummary.netPayable)}
            </div>
            {taxCompliance && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Invoice Total {formatInr(invoice.computedTotal)} ·{' '}
                {invoice.ewayBillRequired ? 'e-Way > ₹50k' : '≤ ₹50k'}
              </div>
            )}
          </div>
        </div>

        {/* Company B2B GSTIN & Compliance Grid (Hidden when Non-GST) */}
        {taxCompliance && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-4">
              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  Supplier GSTIN &amp; Place of Supply
                </div>
                <div className="font-mono text-slate-900 dark:text-slate-100">
                  {invoice.supplierGstin || 'Not printed'}
                </div>
                {supplierCheck && (
                  <div
                    className={
                      supplierCheck.valid
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }
                  >
                    {supplierCheck.valid
                      ? `Mod-36 Valid · ${supplierCheck.stateName} (${supplierCheck.stateCode})`
                      : supplierCheck.reason}
                  </div>
                )}
                <div className="text-slate-500 dark:text-slate-400">
                  Place of Supply: {invoice.placeOfSupply || '—'}
                </div>
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  Buyer GSTIN &amp; Supply Type
                </div>
                <div className="font-mono text-slate-900 dark:text-slate-100">
                  {invoice.buyerGstin || 'Not printed'}
                </div>
                {buyerCheck && (
                  <div
                    className={
                      buyerCheck.valid
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }
                  >
                    {buyerCheck.valid
                      ? `Mod-36 Valid · ${buyerCheck.stateName} (${buyerCheck.stateCode})`
                      : buyerCheck.reason}
                  </div>
                )}
                <div className="text-slate-500 dark:text-slate-400">
                  Tax Mode:{' '}
                  {invoice.taxSupplyType === 'inter'
                    ? 'Inter-state (IGST)'
                    : invoice.taxSupplyType === 'intra'
                      ? 'Intra-state (CGST + SGST)'
                      : 'Unspecified'}{' '}
                  {invoice.reverseCharge ? '· Reverse Charge (RCM)' : ''}
                </div>
              </div>
            </div>

            {invoice.irn && (
              <div className="text-xs bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3.5 py-2 text-emerald-900 dark:text-emerald-200 font-mono truncate">
                IRN: {invoice.irn}
              </div>
            )}
          </>
        )}

        {/* Line Items & Ledger Mapping Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-3 font-semibold">Item (Translated &amp; Source)</th>
                {taxCompliance && <th className="py-2.5 px-2 font-semibold">HSN</th>}
                <th className="py-2.5 px-2 text-right font-semibold">Stock +</th>
                <th className="py-2.5 px-2 text-right font-semibold">{!taxCompliance ? 'Base' : 'Taxable'}</th>
                <th className="py-2.5 px-2 text-right font-semibold">{!taxCompliance ? 'Tax' : 'GST'}</th>
                <th className="py-2.5 px-3 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {invoice.lineItems.map((line) => (
                <tr key={line.id}>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{line.itemName}</div>
                    {line.originalItemName && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Source: {line.originalItemName}
                      </div>
                    )}
                    <div className="text-[11px] text-[#0E7C7B] dark:text-teal-400 mt-0.5">
                      {line.mergeWithId ? 'Ledger: Merge into existing SKU' : 'Ledger: Create new SKU'}
                    </div>
                  </td>
                  {taxCompliance && (
                    <td className="py-2.5 px-2 font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {line.hsnCode || '—'}
                    </td>
                  )}
                  <td className="py-2.5 px-2 font-mono text-right text-slate-800 dark:text-slate-200 tabular-nums">
                    <div>
                      +{Number((line.quantity * line.packMultiplier).toFixed(2))}{' '}
                      {line.packMultiplier > 1 ? 'PCS' : line.unit || 'PCS'}
                    </div>
                    {line.packMultiplier > 1 && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        ({line.quantity} {line.unit || 'BOX'} × {line.packMultiplier})
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-right text-slate-700 dark:text-slate-300 tabular-nums">
                    {formatInr(line.taxableValue ?? 0)}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-right text-slate-700 dark:text-slate-300 tabular-nums">
                    {line.gstPercent != null ? `${line.gstPercent}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatInr(line.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Summary Ledger Footer */}
        {!taxCompliance ? (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Items Subtotal:</span>{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatInr(contract.financialSummary.taxableSubtotal)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Tax Printed:</span>{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatInr(invoice.totalGst ?? 0)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Delivery / Extra Disc:</span>{' '}
              <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                +{formatInr(invoice.freightCharges)} / -{formatInr(invoice.additionalDiscount)}
              </span>
            </div>
          </div>
        ) : (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Taxable Subtotal:</span>{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatInr(contract.financialSummary.taxableSubtotal)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">CGST + SGST:</span>{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatInr(contract.financialSummary.cgstTotal + contract.financialSummary.sgstTotal)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">IGST:</span>{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatInr(contract.financialSummary.igstTotal)}
              </span>
            </div>
            {regularGst && (
              <>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">TDS ({invoice.tdsPercent}%):</span>{' '}
                  <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                    -{formatInr(contract.financialSummary.tdsDeducted)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">TCS / Advance:</span>{' '}
                  <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                    +{formatInr(contract.financialSummary.tcsCollected)} / -{formatInr(contract.financialSummary.advancePaid)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Sec 170 Round-Off:</span>{' '}
                  <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                    {invoice.roundOff >= 0 ? '+' : ''}
                    {formatInr(invoice.roundOff)}
                  </span>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Right: Standardized Digital Receipt / Invoice JSON Contract (5 cols) */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
              {!taxCompliance ? 'Receipt JSON Output' : 'ERP / Ledger JSON Output'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {!taxCompliance ? 'Clean shop digital receipt' : 'Standardized v2.1 digital invoice payload'}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              aria-label="Download digital invoice JSON"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 rounded-md transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </button>
          </div>
        </div>

        <pre className="p-4 text-[11px] font-mono text-slate-800 dark:text-slate-200 bg-slate-50/40 dark:bg-slate-950/70 overflow-auto max-h-[600px] leading-relaxed whitespace-pre-wrap break-words">
          {jsonText}
        </pre>
      </div>
    </div>
  );
}
