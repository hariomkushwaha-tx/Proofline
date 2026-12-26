import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Printer,
  ShieldAlert,
  ShieldCheck,
  SearchCheck,
} from 'lucide-react';
import type { ForensicDossier, VerdictLevel } from '../types';
import { downloadTextFile, isSafeExternalUrl } from '../utils/storage';
import HighlightedEvidence from './HighlightedEvidence';

interface DossierViewProps {
  dossier: ForensicDossier;
  onBack: () => void;
  onInspectUrl: (url: string) => void;
}

type ActionTab = 'checklist' | 'family' | 'reply' | 'report';

function getVerdictStyle(verdict: VerdictLevel) {
  switch (verdict) {
    case 'likely_scam':
      return {
        bg: 'bg-red-50',
        border: 'border-red-200',
        text: 'text-red-900',
        accent: 'text-red-700',
        Icon: ShieldAlert,
      };
    case 'suspicious':
      return {
        bg: 'bg-amber-50',
        border: 'border-amber-200',
        text: 'text-amber-950',
        accent: 'text-amber-700',
        Icon: AlertTriangle,
      };
    case 'appears_legitimate':
      return {
        bg: 'bg-emerald-50',
        border: 'border-emerald-200',
        text: 'text-emerald-950',
        accent: 'text-emerald-700',
        Icon: ShieldCheck,
      };
    default:
      return {
        bg: 'bg-blue-50',
        border: 'border-blue-200',
        text: 'text-blue-950',
        accent: 'text-blue-700',
        Icon: SearchCheck,
      };
  }
}

export default function DossierView({ dossier, onBack, onInspectUrl }: DossierViewProps) {
  const [activeFlagId, setActiveFlagId] = useState<string | null>(
    dossier.redFlags[0]?.id ?? null
  );
  const [actionTab, setActionTab] = useState<ActionTab>('checklist');
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const verdictStyle = getVerdictStyle(dossier.verdict);
  const VerdictIcon = verdictStyle.Icon;

  const activeFlag =
    dossier.redFlags.find((rf) => rf.id === activeFlagId) ?? dossier.redFlags[0] ?? null;

  const primaryEvidence = dossier.originalText || dossier.extractedImageText || '';
  const hasSeparateOcr =
    Boolean(dossier.extractedImageText) && Boolean(dossier.originalText);

  const formattedDate = new Date(dossier.createdAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard API may be blocked in restricted contexts
    }
  };

  const handleDownloadReport = () => {
    const sections = [
      `PROOFLINE FORENSIC DOSSIER`,
      `Title: ${dossier.title}`,
      `Date: ${formattedDate}`,
      `Verdict: ${dossier.verdictLabel} (${dossier.threatCategory})`,
      `Language: ${dossier.language}`,
      ``,
      `SUMMARY`,
      dossier.summary,
      ``,
      `IDENTIFIED RED FLAGS`,
      ...dossier.redFlags.map(
        (rf, i) =>
          `${i + 1}. [${rf.severity.toUpperCase()}] ${rf.tactic}\n   Quote: "${rf.quote}"\n   Note: ${rf.explanation}`
      ),
      ``,
      `EXTRACTED INDICATORS`,
      ...dossier.indicators.map(
        (ind) => `- ${ind.type}: ${ind.value} (${ind.risk}) — ${ind.note}`
      ),
      ``,
      `INCIDENT REPORT DRAFT`,
      dossier.incidentReportDraft,
      ``,
      `VERIFIED WEB SOURCES`,
      ...dossier.groundedSources.map((s) => `- ${s.title}: ${s.url}`),
    ];
    downloadTextFile(
      `proofline-dossier-${dossier.id.slice(0, 8)}.txt`,
      sections.join('\n')
    );
  };

  const toggleStep = (index: number) => {
    setCheckedSteps((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  return (
    <div className="print-container animate-settle space-y-8">
      {/* Top Utility Row */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Investigator
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadReport}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export Report
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            Print Dossier
          </button>
        </div>
      </div>

      {/* Verdict Summary Header */}
      <section className={`rounded-xl border ${verdictStyle.border} ${verdictStyle.bg} p-6 sm:p-8`}>
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className={`inline-flex items-center gap-2 text-sm font-semibold ${verdictStyle.accent}`}>
              <VerdictIcon className="w-5 h-5 shrink-0" />
              <span>{dossier.verdictLabel}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="text-slate-700 font-medium">{dossier.threatCategory}</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 leading-tight">
              {dossier.title}
            </h1>

            <p className="text-base text-slate-700 leading-relaxed max-w-2xl">
              {dossier.summary}
            </p>
          </div>

          <div className="flex flex-col gap-2 text-xs text-slate-600 lg:text-right shrink-0 tabular-nums">
            <span>{formattedDate}</span>
            <span>Output language: {dossier.language}</span>
            {dossier.senderImpersonated && (
              <span>Referenced entity: {dossier.senderImpersonated}</span>
            )}
            <span>
              {dossier.redFlags.length} red flag{dossier.redFlags.length === 1 ? '' : 's'}
              {' · '}
              {dossier.groundedSources.length} web source{dossier.groundedSources.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
      </section>

      {/* Main Two-Column Forensic Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Highlighted Evidence + Grounding */}
        <div className="lg:col-span-7 space-y-8">
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold text-slate-900">
                01. Message X-Ray
              </h2>
              <span className="text-xs text-slate-500">
                Click any highlighted phrase to inspect the tactic
              </span>
            </div>

            <HighlightedEvidence
              text={primaryEvidence}
              redFlags={dossier.redFlags}
              activeFlagId={activeFlag?.id ?? null}
              onSelectFlag={setActiveFlagId}
            />

            {hasSeparateOcr && (
              <div className="pt-4 space-y-2">
                <h3 className="font-sans text-sm font-semibold text-slate-800">
                  Screenshot Transcript
                </h3>
                <HighlightedEvidence
                  text={dossier.extractedImageText!}
                  redFlags={dossier.redFlags}
                  activeFlagId={activeFlag?.id ?? null}
                  onSelectFlag={setActiveFlagId}
                />
              </div>
            )}
          </section>

          {/* Live Web Verification */}
          <section className="pt-6 border-t border-slate-200 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              02. Live Web Verification
            </h2>

            {dossier.verificationNotes.length > 0 && (
              <div className="divide-y divide-slate-200 border-y border-slate-200">
                {dossier.verificationNotes.map((note, idx) => (
                  <div key={idx} className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4">
                    <div className="sm:col-span-4 space-y-1">
                      <p className="text-sm font-semibold text-slate-900">{note.claim}</p>
                      <p
                        className={`text-xs font-medium ${
                          note.status === 'contradicted'
                            ? 'text-red-700'
                            : note.status === 'corroborated'
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {note.status === 'contradicted'
                          ? 'Contradicted by web sources'
                          : note.status === 'corroborated'
                            ? 'Corroborated'
                            : 'Unverified externally'}
                      </p>
                    </div>
                    <p className="sm:col-span-8 text-sm text-slate-700 leading-relaxed">
                      {note.finding}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {dossier.groundedSources.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Reference sources consulted during verification
                </p>
                <ul className="space-y-2">
                  {dossier.groundedSources.map((source) => {
                    if (!isSafeExternalUrl(source.url)) return null;
                    let hostname = source.url;
                    try {
                      hostname = new URL(source.url).hostname.replace(/^www\./, '');
                    } catch {
                      hostname = source.url;
                    }
                    return (
                      <li key={source.url} className="flex items-start justify-between gap-4 py-2 border-b border-slate-100 last:border-b-0">
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-medium text-blue-700 hover:text-blue-900 hover:underline inline-flex items-center gap-1.5 break-words"
                        >
                          <span>{source.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                        <span className="text-xs font-mono text-slate-500 shrink-0 hidden sm:inline">
                          {hostname}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                No external web citations were attached to this check. Rely on the extracted indicators and contact any named organization strictly through its official app or website.
              </p>
            )}
          </section>

          {/* Technical Indicators */}
          {dossier.indicators.length > 0 && (
            <section className="pt-6 border-t border-slate-200 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold text-slate-900">
                  03. Extracted Indicators
                </h2>
                <span className="text-xs text-slate-500">
                  Defanged as plain text so links cannot be clicked accidentally
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Indicator</th>
                      <th className="py-3 px-4">Assessment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {dossier.indicators.map((ind, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap align-top capitalize">
                          {ind.type.replace('_', ' ')}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="font-mono text-xs text-slate-900 break-all">
                              {ind.value}
                            </code>
                            {(ind.type === 'url' || ind.type === 'domain') && (
                              <button
                                type="button"
                                onClick={() => onInspectUrl(ind.value)}
                                className="no-print text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Dissect URL
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top text-slate-700">
                          <span
                            className={`text-xs font-semibold mr-2 ${
                              ind.risk === 'high'
                                ? 'text-red-700'
                                : ind.risk === 'medium'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {ind.risk === 'high' ? 'High risk' : ind.risk === 'medium' ? 'Caution' : 'Low risk'}
                          </span>
                          <span className="text-xs text-slate-600">{ind.note}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Red-Flag Annotation Inspector & Key Lesson */}
        <aside className="lg:col-span-5 space-y-6">
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Red-Flag Breakdown
            </h2>

            {dossier.redFlags.length === 0 ? (
              <div className="p-5 bg-white border border-slate-200 rounded-lg text-sm text-slate-600">
                No significant manipulation phrases were flagged in this submission. Always verify sender identity independently before sharing sensitive details.
              </div>
            ) : (
              <div className="space-y-3">
                {dossier.redFlags.map((rf, index) => {
                  const isActive = activeFlag?.id === rf.id;
                  return (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => setActiveFlagId(rf.id)}
                      className={`w-full text-left p-5 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white border-blue-700 ring-1 ring-blue-700/20'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1.5">
                        <span className="font-semibold text-slate-900">
                          {index + 1}. {rf.tactic}
                        </span>
                        <span
                          className={`font-medium shrink-0 ${
                            rf.severity === 'high'
                              ? 'text-red-700'
                              : rf.severity === 'medium'
                                ? 'text-amber-700'
                                : 'text-blue-700'
                          }`}
                        >
                          {rf.severity === 'high'
                            ? 'High risk'
                            : rf.severity === 'medium'
                              ? 'Medium'
                              : 'Note'}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-slate-600 mb-2 break-words">
                        &ldquo;{rf.quote}&rdquo;
                      </p>
                      <p className="text-sm text-slate-700 leading-relaxed">{rf.explanation}</p>
                      {isActive && rf.lesson && (
                        <p className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
                          <span className="font-semibold text-slate-900">How to spot it next time: </span>
                          {rf.lesson}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {dossier.keyLesson && (
            <section className="p-6 bg-slate-900 text-slate-50 rounded-lg space-y-2">
              <p className="text-xs font-medium text-slate-300 tracking-wide">
                Core Defense Lesson
              </p>
              <p className="font-display text-xl leading-snug text-white">
                {dossier.keyLesson}
              </p>
            </section>
          )}

          {dossier.reasoningSteps.length > 0 && (
            <section className="pt-4 border-t border-slate-200 space-y-2.5">
              <h3 className="font-sans text-xs font-semibold text-slate-500">
                Verification Steps Performed
              </h3>
              <ol className="space-y-2 text-xs text-slate-600 leading-relaxed list-decimal list-inside">
                {dossier.reasoningSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </section>
          )}
        </aside>
      </div>

      {/* Actionable Response Kit */}
      <section className="pt-8 border-t border-slate-200 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              04. Protection & Response Kit
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Ready-to-use checklists, multilingual warnings, and an official complaint draft.
            </p>
          </div>

          <div
            className="no-print flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="tablist"
            aria-label="Response kit tabs"
          >
            {(
              [
                { id: 'checklist', label: 'Checklist' },
                { id: 'family', label: 'Family Alert' },
                { id: 'reply', label: 'Safe Reply' },
                { id: 'report', label: 'Official Report' },
              ] as Array<{ id: ActionTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={actionTab === tab.id}
                onClick={() => setActionTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  actionTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6">
          {actionTab === 'checklist' && (
            <ul className="divide-y divide-slate-100">
              {dossier.safetyChecklist.map((step, idx) => {
                const done = Boolean(checkedSteps[idx]);
                return (
                  <li key={idx} className="py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => toggleStep(idx)}
                      className="w-full flex items-start gap-3 text-left cursor-pointer group"
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          done
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'border-slate-300 group-hover:border-blue-700 bg-white'
                        }`}
                      >
                        {done && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span
                        className={`text-sm leading-relaxed ${
                          done ? 'text-slate-400 line-through' : 'text-slate-800'
                        }`}
                      >
                        {step}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {actionTab === 'family' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Plain-language warning in {dossier.language}, written to share directly with family members or a community chat.
              </p>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                {dossier.familyAlertMessage}
              </div>
              <button
                type="button"
                onClick={() => handleCopy('family', dossier.familyAlertMessage)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
              >
                {copiedKey === 'family' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Copied Alert
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy Family Alert
                  </>
                )}
              </button>
            </div>
          )}

          {actionTab === 'reply' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Use only when you must acknowledge a sender without confirming sensitive details.
              </p>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                {dossier.safeReplyScript}
              </div>
              <button
                type="button"
                onClick={() => handleCopy('reply', dossier.safeReplyScript)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
              >
                {copiedKey === 'reply' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Copied Reply
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy Safe Reply
                  </>
                )}
              </button>
            </div>
          )}

          {actionTab === 'report' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Structured draft ready to submit to a bank fraud desk, workplace security team, or national cybercrime portal.
              </p>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md font-mono text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                {dossier.incidentReportDraft}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleCopy('report', dossier.incidentReportDraft)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
                >
                  {copiedKey === 'report' ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Copied Draft
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Report Draft
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadReport}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download .txt
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
