import { useMemo, useState } from 'react';
import { Bell, Check, ClipboardList, Download, Minus, Plus, Search, Trash2 } from 'lucide-react';
import {
  buildReorderMessage,
  formatInr,
  inventoryToCsv,
  isGstComplianceEnabled,
} from '../lib/guardrails';
import type { UiCopy } from '../lib/i18n';
import type { AccountType, CompanyGstScheme, InventoryItem } from '../lib/types';

interface InventoryViewProps {
  items: InventoryItem[];
  accountType: AccountType;
  gstScheme?: CompanyGstScheme;
  businessName?: string;
  t: UiCopy;
  loading: boolean;
  canDelete: boolean;
  onAdjustQty: (item: InventoryItem, delta: number) => void;
  onUpdateThreshold: (item: InventoryItem, nextThreshold: number) => void;
  onDeleteItem: (itemId: string) => void;
  onGoScan: () => void;
  onGoManual?: () => void;
}

export function InventoryView({
  items,
  accountType,
  gstScheme = 'regular',
  businessName,
  t,
  loading,
  canDelete,
  onAdjustQty,
  onUpdateThreshold,
  onDeleteItem,
  onGoScan,
  onGoManual,
}: InventoryViewProps) {
  const isIndividual = accountType === 'individual';
  const taxCompliance = isGstComplianceEnabled(accountType, gstScheme);
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all');
  const [editingThresholdId, setEditingThresholdId] = useState<string | null>(null);
  const [draftThreshold, setDraftThreshold] = useState('2');
  const [copiedReorder, setCopiedReorder] = useState(false);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesQuery =
        !q ||
        item.itemName.toLowerCase().includes(q) ||
        (taxCompliance && (item.hsnCode || '').toLowerCase().includes(q));
      const matchesFilter =
        stockFilter === 'all' || item.currentQty <= item.lowStockThreshold;
      return matchesQuery && matchesFilter;
    });
  }, [items, searchQuery, stockFilter, taxCompliance]);

  const totalUnits = useMemo(
    () => items.reduce((sum, item) => sum + item.currentQty, 0),
    [items],
  );
  const totalValue = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + item.currentQty * (item.avgCost ?? item.lastRate),
        0,
      ),
    [items],
  );
  const lowStockCount = useMemo(
    () => items.filter((item) => item.currentQty <= item.lowStockThreshold).length,
    [items],
  );

  function handleExportCsv() {
    const csv = inventoryToCsv(filteredItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `snapledger-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function startThresholdEdit(item: InventoryItem) {
    setEditingThresholdId(item.id);
    setDraftThreshold(String(item.lowStockThreshold ?? 2));
  }

  function commitThresholdEdit(item: InventoryItem) {
    const parsed = Math.max(0, Math.round(Number(draftThreshold) || 0));
    onUpdateThreshold(item, parsed);
    setEditingThresholdId(null);
  }

  async function handleCopyReorderList() {
    const text = buildReorderMessage(items, businessName || 'Our Shop');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback ignored if blocked
    }
    setCopiedReorder(true);
    setTimeout(() => setCopiedReorder(false), 2000);
  }

  return (
    <section className="max-w-7xl mx-auto py-6 md:py-8 px-4 md:px-6 space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            {isIndividual ? t.individualInventoryTitle : t.inventoryTitle}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {isIndividual
              ? t.individualInventorySubtitle
              : !taxCompliance
                ? 'Stock quantities, average purchase cost, latest rates & 1-tap reorder thresholds.'
                : t.inventorySubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {lowStockCount > 0 && (
            <button
              type="button"
              onClick={handleCopyReorderList}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedReorder ? <Check className="h-4 w-4" /> : <ClipboardList className="h-4 w-4" />}
              {copiedReorder ? 'Reorder List Copied' : `${t.reorderListBtn} (${lowStockCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredItems.length === 0}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            {t.exportCsv}
          </button>
        </div>
      </div>

      {/* KPI Summary Strip with Color Variation */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-sky-700 dark:text-sky-400">
            {isIndividual ? 'Tracked Items' : t.trackedSkus}
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {items.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-indigo-700 dark:text-indigo-400">{t.unitsOnHand}</div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {totalUnits}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {isIndividual ? 'Estimated Stock Value' : t.wacValuation}
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {formatInr(totalValue)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400">{t.lowStockAlerts}</div>
          <div
            className={`text-xl sm:text-2xl font-bold font-mono mt-1 tabular-nums ${
              lowStockCount > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {lowStockCount}
          </div>
        </div>
      </div>

      {/* Search & Segmented Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label={!taxCompliance ? 'Search stock by item name' : 'Search inventory by item name or HSN'}
              placeholder={!taxCompliance ? 'Search items by name…' : t.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
            />
          </div>

          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setStockFilter('all')}
              className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                stockFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.allSkus} ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setStockFilter('low')}
              className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                stockFilter === 'low'
                  ? 'bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.lowStock} ({lowStockCount})
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-10 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 sm:p-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {items.length === 0
                ? 'No inventory items yet'
                : 'No matching items for this filter'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {items.length === 0
                ? 'Scan your first bill or enter stock manually to populate your stock ledger.'
                : 'Clear the search term or switch back to All.'}
            </p>
            {items.length === 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onGoScan}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors"
                >
                  Scan First Bill
                </button>
                {onGoManual && (
                  <button
                    type="button"
                    onClick={onGoManual}
                    className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    {t.navManual}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {filteredItems.map((item) => {
                const isLow = item.currentQty <= item.lowStockThreshold;
                const avg = item.avgCost ?? item.lastRate;
                const isEditingThreshold = editingThresholdId === item.id;
                return (
                  <div key={item.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.itemName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                          {taxCompliance && (
                            <>
                              <span className="font-mono">HSN {item.hsnCode || '—'}</span>
                              <span>·</span>
                            </>
                          )}
                          <span>{item.unit || 'PCS'}</span>
                          {item.gstPercent != null && (
                            <>
                              <span>·</span>
                              <span className="font-mono">
                                {!taxCompliance ? `Tax ${item.gstPercent}%` : `GST ${item.gstPercent}%`}
                              </span>
                            </>
                          )}
                          {isLow && (
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">· Low stock</span>
                          )}
                        </div>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          aria-label={`Delete ${item.itemName}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center -mr-2 -mt-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="text-xs flex items-center gap-2">
                        <span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {isIndividual ? 'Avg: ' : 'WAC: '}
                          </span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {formatInr(avg)}
                          </span>
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        {isEditingThreshold ? (
                          <span className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              aria-label={`Low stock alert threshold for ${item.itemName}`}
                              value={draftThreshold}
                              onChange={(e) => setDraftThreshold(e.target.value)}
                              className="w-14 min-h-[40px] px-2 py-1 text-xs font-mono border border-[#0E7C7B] dark:border-teal-400 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => commitThresholdEdit(item)}
                              aria-label="Save low stock alert"
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white bg-[#0E7C7B] dark:bg-teal-600 rounded"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startThresholdEdit(item)}
                            className="min-h-[44px] inline-flex items-center gap-1 px-2 -mx-2 text-[11px] text-[#0E7C7B] dark:text-teal-400 font-medium hover:underline"
                          >
                            <Bell className="h-3.5 w-3.5" />
                            Alert ≤ {item.lowStockThreshold}
                          </button>
                        )}
                      </div>

                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onAdjustQty(item, -1)}
                          disabled={item.currentQty <= 0}
                          aria-label={`Decrease quantity for ${item.itemName}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg disabled:opacity-30"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span
                          className={`font-mono font-bold w-10 text-center tabular-nums ${
                            isLow
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {item.currentQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onAdjustQty(item, 1)}
                          aria-label={`Increase quantity for ${item.itemName}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4">Item Name</th>
                    {taxCompliance && <th className="py-3 px-4">HSN</th>}
                    <th className="py-3 px-4 text-right">{!taxCompliance ? 'Avg Price' : 'Avg Cost (WAC)'}</th>
                    <th className="py-3 px-4 text-right">Last Rate</th>
                    {taxCompliance && <th className="py-3 px-4 text-right">GST %</th>}
                    <th className="py-3 px-4 text-right">Reorder Alert</th>
                    <th className="py-3 px-4 text-right">Stock Qty</th>
                    {canDelete && <th className="py-3 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredItems.map((item) => {
                    const isLow = item.currentQty <= item.lowStockThreshold;
                    const avg = item.avgCost ?? item.lastRate;
                    const isEditingThreshold = editingThresholdId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">{item.itemName}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {isLow ? (
                              <span className="text-amber-700 dark:text-amber-400 font-medium">
                                Low stock (threshold {item.lowStockThreshold})
                              </span>
                            ) : (
                              <span>
                                In stock · {item.unit || 'PCS'} · Value {formatInr(item.currentQty * avg)}
                              </span>
                            )}
                          </div>
                        </td>
                        {taxCompliance && (
                          <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                            {item.hsnCode || '—'}
                          </td>
                        )}
                        <td className="py-3 px-4 font-mono text-right text-slate-900 dark:text-slate-100 font-semibold tabular-nums">
                          {formatInr(avg)}
                        </td>
                        <td className="py-3 px-4 font-mono text-right text-slate-600 dark:text-slate-400 tabular-nums">
                          {formatInr(item.lastRate)}
                        </td>
                        {taxCompliance && (
                          <td className="py-3 px-4 font-mono text-right text-slate-700 dark:text-slate-300 tabular-nums">
                            {item.gstPercent != null ? `${item.gstPercent}%` : '—'}
                          </td>
                        )}
                        <td className="py-3 px-4 text-right">
                          {isEditingThreshold ? (
                            <span className="inline-flex items-center justify-end gap-1">
                              <input
                                type="number"
                                min="0"
                                aria-label={`Low stock alert threshold for ${item.itemName}`}
                                value={draftThreshold}
                                onChange={(e) => setDraftThreshold(e.target.value)}
                                className="w-14 px-2 py-1 text-xs font-mono border border-[#0E7C7B] dark:border-teal-400 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-right"
                              />
                              <button
                                type="button"
                                onClick={() => commitThresholdEdit(item)}
                                aria-label={`Save alert threshold for ${item.itemName}`}
                                className="p-1 text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startThresholdEdit(item)}
                              aria-label={`Edit reorder alert for ${item.itemName}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-mono text-slate-600 dark:text-slate-400 hover:text-[#0E7C7B] dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded transition-colors"
                            >
                              <Bell className="h-3 w-3" />
                              <span>≤ {item.lowStockThreshold}</span>
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onAdjustQty(item, -1)}
                              disabled={item.currentQty <= 0}
                              aria-label={`Decrease quantity for ${item.itemName}`}
                              className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 rounded disabled:opacity-30"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span
                              className={`font-mono font-semibold w-10 text-center tabular-nums ${
                                isLow
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {item.currentQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => onAdjustQty(item, 1)}
                              aria-label={`Increase quantity for ${item.itemName}`}
                              className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                        {canDelete && (
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id)}
                              aria-label={`Delete ${item.itemName}`}
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
