import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Search,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { ForensicDossier, VerdictLevel } from '../types';

interface ArchiveViewProps {
  items: ForensicDossier[];
  onOpenDossier: (dossier: ForensicDossier) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onStartNew: () => void;
}

type FilterKey = 'all' | VerdictLevel;

function VerdictInline({ verdict, label }: { verdict: VerdictLevel; label: string }) {
  if (verdict === 'likely_scam') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5" />
        {label}
      </span>
    );
  }
  if (verdict === 'suspicious') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5" />
        {label}
      </span>
    );
  }
  if (verdict === 'appears_legitimate') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <ShieldCheck className="w-3.5 h-3.5" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 whitespace-nowrap">
      <SearchCheck className="w-3.5 h-3.5" />
      {label}
    </span>
  );
}

export default function ArchiveView({
  items,
  onOpenDossier,
  onDelete,
  onClearAll,
  onStartNew,
}: ArchiveViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && item.verdict !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.threatCategory.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.originalText.toLowerCase().includes(q)
      );
    });
  }, [items, query, filter]);

  return (
    <div className="space-y-8 animate-settle">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500 tracking-wide">
            Saved Locally in Your Browser
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900">
            Case Archive
          </h1>
          <p className="text-base text-slate-600">
            Reopen past forensic dossiers, review extracted indicators, or export incident drafts.
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer whitespace-nowrap"
                >
                  Confirm Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-red-700 border border-slate-200 hover:border-red-200 bg-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                Clear Archive
              </button>
            )}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            No investigations saved yet
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Every completed Proofline report is saved privately in this browser so you can compare scams, copy family warnings, or export formal drafts anytime.
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
          >
            Run First Investigation
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, category, or snippet..."
                className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'likely_scam', label: 'Likely Scam' },
                  { id: 'suspicious', label: 'Suspicious' },
                  { id: 'appears_legitimate', label: 'Legitimate' },
                ] as Array<{ id: FilterKey; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Case</th>
                  <th className="py-3 px-4">Verdict</th>
                  <th className="py-3 px-4">Language</th>
                  <th className="py-3 px-4 text-right">Date</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 px-5 text-center text-slate-500">
                      No saved cases match your current search or filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50 transition-colors group"
                    >
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          onClick={() => onOpenDossier(item)}
                          className="text-left cursor-pointer"
                        >
                          <p className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {item.threatCategory} · {item.redFlags.length} flag
                            {item.redFlags.length === 1 ? '' : 's'}
                          </p>
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <VerdictInline verdict={item.verdict} label={item.verdictLabel} />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {item.language}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 text-right whitespace-nowrap tabular-nums">
                        {new Date(item.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="p-2 text-slate-400 hover:text-red-700 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
