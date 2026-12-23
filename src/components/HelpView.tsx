import { useMemo, useState } from 'react';
import {
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronUp,
  Compass,
  HelpCircle,
  Scale,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  filterHelpTopics,
  HELP_CATEGORIES,
  HELP_TOPICS,
  SECURITY_TIERS,
  type HelpCategory,
  type SecurityTierSpec,
} from '../lib/helpContent';
import type { AuthSession } from '../lib/types';

interface HelpViewProps {
  session: AuthSession;
  onGoScan: () => void;
  onOpenTour?: () => void;
}

const TIER_TONE_CLASSES: Record<SecurityTierSpec['tone'], string> = {
  slate: 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50',
  teal: 'border-teal-200 dark:border-teal-800/80 bg-teal-50/60 dark:bg-teal-950/30',
  indigo: 'border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/60 dark:bg-indigo-950/30',
  amber: 'border-amber-200 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/30',
};

const TIER_LABEL_CLASSES: Record<SecurityTierSpec['tone'], string> = {
  slate: 'text-slate-700 dark:text-slate-300',
  teal: 'text-[#0E7C7B] dark:text-teal-300',
  indigo: 'text-indigo-700 dark:text-indigo-300',
  amber: 'text-amber-700 dark:text-amber-300',
};

const CATEGORY_ICON_MAP = {
  app: BookOpen,
  govt: Scale,
  math: Calculator,
  security: ShieldCheck,
} as const;

export function HelpView({ session, onGoScan, onOpenTour }: HelpViewProps) {
  const [category, setCategory] = useState<HelpCategory>('all');
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    'app-individual-vs-company': true,
    'govt-gst-schemes': true,
    'math-line-tax': true,
  });

  const activeTierId = useMemo(() => {
    if (session.mode === 'local') return 'tier-local';
    if (session.accountType === 'individual') return 'tier-individual-cloud';
    return 'tier-company-rbac';
  }, [session.mode, session.accountType]);

  const activeTier = SECURITY_TIERS.find((tier) => tier.id === activeTierId) ?? SECURITY_TIERS[0];

  const filteredTopics = useMemo(
    () => filterHelpTopics(HELP_TOPICS, query, category),
    [query, category],
  );

  const showSecurityMatrix =
    (category === 'all' || category === 'security') &&
    (!query.trim() ||
      SECURITY_TIERS.some((tier) =>
        `${tier.title} ${tier.useCase} ${tier.storageAndAuth} ${tier.keyGuarantees.join(' ')}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ));

  function toggleTopic(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <section className="max-w-5xl mx-auto py-6 md:py-8 px-4 md:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <HelpCircle className="h-6 w-6 text-[#0E7C7B] dark:text-teal-400 shrink-0" />
            <span>Help, Govt Rules &amp; Math Guide</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Plain-language FAQs covering app workflows, Indian GST &amp; MSME laws, invoice math, and workspace security levels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {session.accountType === 'individual' && onOpenTour && (
            <button
              type="button"
              onClick={onOpenTour}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0E7C7B] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg transition-colors"
            >
              <Compass className="h-4 w-4" />
              Open App Tour
            </button>
          )}
          <button
            type="button"
            onClick={onGoScan}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E7C7B] hover:bg-[#0b6665] dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors"
          >
            Go to Scan Bill
          </button>
        </div>
      </div>

      {/* Active Workspace Security Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#0E7C7B] dark:text-teal-400 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4" />
            <span>Your Current Security Level · {activeTier.levelLabel}</span>
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {activeTier.title}
            {session.accountType === 'company' ? ` (${session.role.toUpperCase()})` : ''}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">{activeTier.useCase}</p>
        </div>
        <button
          type="button"
          onClick={() => setCategory('security')}
          className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors shrink-0 self-start sm:self-center"
        >
          Compare All 4 Levels
        </button>
      </div>

      {/* Search + Category Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search topics (e.g. GSTIN, 43B(h), WAC, TDS, Bank CSV, Employee permissions)…"
            aria-label="Search help topics"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0E7C7B] dark:focus:border-teal-400"
          />
        </div>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Help categories">
          {HELP_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#0E7C7B] dark:bg-teal-600 text-white border-[#0E7C7B] dark:border-teal-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Security Levels & Use Cases Matrix */}
      {showSecurityMatrix && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <span>Security Levels &amp; Real-World Use Cases</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              4 Isolation Tiers
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {SECURITY_TIERS.map((tier) => {
              const isCurrent = tier.id === activeTierId;
              return (
                <div
                  key={tier.id}
                  className={`rounded-xl border p-4 space-y-2.5 transition-colors ${TIER_TONE_CLASSES[tier.tone]} ${
                    isCurrent ? 'ring-2 ring-[#0E7C7B] dark:ring-teal-400' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold uppercase tracking-wide ${TIER_LABEL_CLASSES[tier.tone]}`}>
                      {tier.levelLabel}
                    </span>
                    {isCurrent && (
                      <span className="text-[11px] font-bold text-[#0E7C7B] dark:text-teal-300">
                        Active Now
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tier.title}
                  </h3>
                  <div className="text-xs space-y-1 text-slate-700 dark:text-slate-300">
                    <p>
                      <span className="font-semibold">Storage &amp; Auth:</span> {tier.storageAndAuth}
                    </p>
                    <p>
                      <span className="font-semibold">Access Scope:</span> {tier.whoCanAccess}
                    </p>
                    <p>
                      <span className="font-semibold">Best Use Case:</span> {tier.useCase}
                    </p>
                  </div>
                  <ul className="space-y-1 pt-1 border-t border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                    {tier.keyGuarantees.map((g, idx) => (
                      <li key={idx}>{g}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Searchable Topic & FAQ Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Topics, Laws &amp; Formulas
          </h2>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {filteredTopics.length} {filteredTopics.length === 1 ? 'topic' : 'topics'}
          </span>
        </div>

        {filteredTopics.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No help topics matched "{query}"
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
              className="text-xs font-semibold text-[#0E7C7B] dark:text-teal-400 hover:underline"
            >
              Reset search &amp; show all topics
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTopics.map((topic) => {
              const Icon = CATEGORY_ICON_MAP[topic.category];
              const isOpen = Boolean(query.trim()) || Boolean(expandedIds[topic.id]);
              return (
                <article
                  key={topic.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleTopic(topic.id)}
                    className="w-full text-left p-4 sm:p-5 flex items-start justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Icon className="h-5 w-5 text-[#0E7C7B] dark:text-teal-400 mt-0.5 shrink-0" />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <span className="uppercase tracking-wide">
                            {topic.category === 'app'
                              ? 'App Guide'
                              : topic.category === 'govt'
                                ? 'Govt Rule'
                                : topic.category === 'math'
                                  ? 'Math & Logic'
                                  : 'Security'}
                          </span>
                          <span>·</span>
                          <span>For {topic.audience}</span>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                          {topic.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                          {topic.summary}
                        </p>
                      </div>
                    </div>
                    <span className="p-1 text-slate-400 dark:text-slate-500 shrink-0">
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      {topic.formulaOrRule && (
                        <div className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 text-xs font-mono text-slate-800 dark:text-teal-300 overflow-x-auto">
                          {topic.formulaOrRule}
                        </div>
                      )}

                      <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                        {topic.details.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>

                      {topic.example && (
                        <div className="bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 rounded-lg px-3.5 py-2 text-xs text-teal-900 dark:text-teal-200">
                          <span className="font-semibold">Example:</span> {topic.example}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
