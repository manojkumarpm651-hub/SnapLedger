import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  Camera,
  PackageCheck,
  Sparkles,
  X,
} from 'lucide-react';

interface IndividualTourModalProps {
  open: boolean;
  userName: string;
  onClose: () => void;
}

const TOUR_STEPS = [
  {
    icon: Camera,
    accentClass: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800 text-[#0E7C7B] dark:text-teal-400',
    title: '1. Snap or Upload Any Language Bill',
    subtitle: 'Automatic translation without typing',
    description:
      'Take a photo of a paper receipt in Hindi, Tamil, Marathi, Bengali, Gujarati, or English. The scanner extracts each item, unit, quantity, and price in your selected UI language.',
    highlights: [
      'Works on rear phone camera or gallery images',
      'Keeps original bill wording alongside translated item names',
    ],
  },
  {
    icon: Calculator,
    accentClass: 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-600 dark:text-sky-400',
    title: '2. Simple Math & Duplicate Receipt Guard',
    subtitle: 'No corporate GSTIN, TDS, or complex tax rules',
    description:
      'Your Individual workspace automatically keeps things light: Qty × Rate − Discount (+ any printed tax) is checked against your receipt total, and duplicate bills are flagged before saving.',
    highlights: [
      'Catches overcharges, price hikes, or misread totals automatically',
      'Strips unprinted/fabricated tax lines in one tap',
    ],
  },
  {
    icon: PackageCheck,
    accentClass: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400',
    title: '3. Shop Stock & WhatsApp Reorder Alerts',
    subtitle: 'Track items & copy instant restock lists',
    description:
      'Repeat purchases merge cleanly into existing stock items with average cost tracking. Tap any item threshold in Stock to set alerts, and copy a ready-to-send WhatsApp Reorder List whenever stock runs low.',
    highlights: [
      'One-tap Merge Stock or Create New during review',
      'Editable low-stock thresholds & WhatsApp Reorder List',
    ],
  },
  {
    icon: BookOpen,
    accentClass: 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400',
    title: '4. Party Khata, UPI & Bank CSV Matching',
    subtitle: 'Track unpaid shop Udhar & auto-reconcile statements',
    description:
      'Open History to see Party Khata balances, Cashflow Aging, and spend insights, or paste a Bank/UPI CSV statement to settle matched bills in one tap.',
    highlights: [
      'Grouped unpaid totals per vendor / local shop with Pay via UPI',
      'Auto-match bank/UPI debit CSV rows & record return credit notes',
    ],
  },
];

export function IndividualTourModal({ open, userName, onClose }: IndividualTourModalProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const step = TOUR_STEPS[stepIndex];
  const Icon = step.icon;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="individual-tour-title"
        className="w-full sm:max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-800/60 shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0E7C7B] dark:text-teal-400 min-w-0 truncate">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span className="truncate">
              Welcome, {userName} · Tour ({stepIndex + 1}/{TOUR_STEPS.length})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close app tour"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center -mr-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-lg transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
          <div className="flex items-start gap-3.5">
            <div className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 ${step.accentClass}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <h2 id="individual-tour-title" className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {step.title}
              </h2>
              <p className="text-xs font-medium text-[#0E7C7B] dark:text-teal-400 mt-0.5">{step.subtitle}</p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{step.description}</p>

          <ul className="space-y-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-700 dark:text-slate-300">
            {step.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0E7C7B] dark:bg-teal-400 mt-1.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {/* Progress indicator with 44px touch targets */}
          <div className="flex items-center justify-center gap-1 pt-1">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Go to tour step ${idx + 1}`}
                onClick={() => setStepIndex(idx)}
                className="min-h-[44px] min-w-[36px] flex items-center justify-center"
              >
                <span
                  className={`h-2 rounded-full transition-all ${
                    idx === stepIndex
                      ? 'w-6 bg-[#0E7C7B] dark:bg-teal-400'
                      : 'w-2 bg-slate-300 dark:bg-slate-700'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 py-4 pb-6 sm:pb-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="min-h-[44px] inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
                }
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors"
            >
              <span>{isLast ? 'Start Scanning' : 'Next'}</span>
              {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
