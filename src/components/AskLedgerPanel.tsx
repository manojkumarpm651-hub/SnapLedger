import { useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Loader2, Send, Sparkles } from 'lucide-react';
import { postProtectedApiJson } from '../lib/apiSession';
import { retrieveLedgerContext } from '../lib/rag';
import type {
  AccountType,
  CompanyGstScheme,
  ExtractionResult,
  InventoryItem,
  TargetLanguage,
} from '../lib/types';

interface AskLedgerPanelProps {
  invoices: ExtractionResult[];
  inventory: InventoryItem[];
  accountType: AccountType;
  gstScheme: CompanyGstScheme;
  language: TargetLanguage;
}

interface AskLedgerReply {
  answer: string;
  citedInvoices: string[];
  citedItems: string[];
  groundedBillCount: number;
  groundedSkuCount: number;
}

export function AskLedgerPanel({
  invoices,
  inventory,
  accountType,
  gstScheme,
  language,
}: AskLedgerPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<AskLedgerReply | null>(null);

  const starterPrompts =
    accountType === 'individual' || gstScheme === 'unregistered'
      ? [
          'Which bills are overdue or due soon?',
          'Which items are low on stock right now?',
          'How much total unpaid balance do I owe suppliers?',
        ]
      : [
          'Which bills are overdue or have MSME risk?',
          'What is my total GST and TDS deducted so far?',
          'Which stock items are below threshold?',
        ];

  async function submitQuestion(rawQuestion: string) {
    const trimmed = rawQuestion.trim();
    if (trimmed.length < 2) {
      setError('Please enter at least 2 characters.');
      return;
    }

    setExpanded(true);
    setLoading(true);
    setError(null);

    try {
      const context = retrieveLedgerContext({
        question: trimmed,
        invoices,
        inventory,
        accountType,
        gstScheme,
      });

      const { response, payload } = await postProtectedApiJson('/api/ask-ledger', {
        question: trimmed,
        language,
        summary: context.summary,
        matchedBills: context.matchedBills,
        matchedInventory: context.matchedInventory,
      });
      if (!response.ok || !payload?.ok) {
        throw new Error(
          (typeof payload?.error === 'string' && payload.error) ||
            `Ledger Q&A failed (${response.status})`,
        );
      }

      const data = payload.data as {
        answer: string;
        citedInvoices?: string[];
        citedItems?: string[];
      };
      setReply({
        answer: data.answer,
        citedInvoices: data.citedInvoices ?? [],
        citedItems: data.citedItems ?? [],
        groundedBillCount: context.matchedBills.length,
        groundedSkuCount: context.matchedInventory.length,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to answer right now. Check connection and try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-colors">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
            <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Ask My Ledger (AI + Retrieval)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Ask plain-language questions grounded in your retrieved bills, Khata, and inventory
            </p>
          </div>
        </div>
        <span className="p-1 text-slate-400 dark:text-slate-500 shrink-0">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {starterPrompts.map((promptText) => (
              <button
                key={promptText}
                type="button"
                disabled={loading}
                onClick={() => {
                  setQuestion(promptText);
                  void submitQuestion(promptText);
                }}
                className="min-h-[34px] px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg transition-colors disabled:opacity-50"
              >
                {promptText}
              </button>
            ))}
          </div>

          <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about overdue bills, supplier Khata, stock levels, or GST/TDS…"
              aria-label="Ask a question about your ledger"
              className="flex-1 min-h-[44px] px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
            />
            <button
              type="submit"
              disabled={loading || question.trim().length < 2}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 rounded-lg transition-colors disabled:opacity-40 shrink-0"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking…
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Ask Ledger
                </>
              )}
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200"
            >
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {reply && (
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 space-y-2.5">
              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                {reply.answer}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  Retrieved {reply.groundedBillCount} {reply.groundedBillCount === 1 ? 'bill' : 'bills'} &amp;{' '}
                  {reply.groundedSkuCount} {reply.groundedSkuCount === 1 ? 'SKU' : 'SKUs'}
                </span>
                {reply.citedInvoices.length > 0 && (
                  <span>
                    · Bills: <strong className="text-slate-700 dark:text-slate-200">{reply.citedInvoices.join(', ')}</strong>
                  </span>
                )}
                {reply.citedItems.length > 0 && (
                  <span>
                    · SKUs: <strong className="text-slate-700 dark:text-slate-200">{reply.citedItems.join(', ')}</strong>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
