import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { STARTER_DRILLS } from '../data/samples';
import type { DrillScenario, SupportedLanguage } from '../types';
import { loadDrillStats, saveDrillStats, type DrillStats } from '../utils/storage';

const DRILL_IMAGE_SRC = '/src/assets/images/drill_editorial_card_1798280684812.jpg';

const DIFFICULTIES: Array<{ value: 'everyday' | 'workplace' | 'advanced'; label: string }> = [
  { value: 'everyday', label: 'Everyday' },
  { value: 'workplace', label: 'Workplace' },
  { value: 'advanced', label: 'Advanced' },
];

export default function DrillView() {
  const [difficulty, setDifficulty] = useState<'everyday' | 'workplace' | 'advanced'>('everyday');
  const [language, setLanguage] = useState<SupportedLanguage>('English');
  const [starterIndex, setStarterIndex] = useState(0);
  const [scenario, setScenario] = useState<DrillScenario>(STARTER_DRILLS[0]);
  const [seenCategories, setSeenCategories] = useState<string[]>([STARTER_DRILLS[0].category]);

  const [selectedVerdict, setSelectedVerdict] = useState<'scam' | 'legit' | null>(null);
  const [selectedClues, setSelectedClues] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<DrillStats>(() => loadDrillStats());
  const [imgFailed, setImgFailed] = useState(false);

  const toggleClue = (id: string) => {
    if (submitted) return;
    setSelectedClues((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resetRound = (nextScenario: DrillScenario) => {
    setScenario(nextScenario);
    setSelectedVerdict(null);
    setSelectedClues([]);
    setSubmitted(false);
    setError(null);
    setSeenCategories((prev) => [nextScenario.category, ...prev].slice(0, 8));
  };

  const handleSubmitGuess = () => {
    if (!selectedVerdict || submitted) return;
    const isCorrect =
      (selectedVerdict === 'scam' && scenario.isScam) ||
      (selectedVerdict === 'legit' && !scenario.isScam);

    setSubmitted(true);
    const nextStreak = isCorrect ? stats.streak + 1 : 0;
    const nextStats: DrillStats = {
      answered: stats.answered + 1,
      correct: stats.correct + (isCorrect ? 1 : 0),
      streak: nextStreak,
      bestStreak: Math.max(stats.bestStreak, nextStreak),
    };
    setStats(nextStats);
    saveDrillStats(nextStats);
  };

  const handleNextStarter = () => {
    const nextIdx = (starterIndex + 1) % STARTER_DRILLS.length;
    setStarterIndex(nextIdx);
    resetRound(STARTER_DRILLS[nextIdx]);
  };

  const handleGenerateFresh = async () => {
    setGenerating(true);
    setError(null);
    try {
      const response = await fetch('/api/drill/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          difficulty,
          language,
          recentCategories: seenCategories,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        scenario?: DrillScenario;
        error?: string;
      };
      if (!response.ok || !data.scenario) {
        throw new Error(data.error || 'Could not generate a fresh scenario.');
      }
      resetRound(data.scenario);
    } catch (err) {
      setError((err as Error).message || 'Could not generate a fresh scenario.');
    } finally {
      setGenerating(false);
    }
  };

  const verdictCorrect =
    submitted &&
    ((selectedVerdict === 'scam' && scenario.isScam) ||
      (selectedVerdict === 'legit' && !scenario.isScam));

  const accuracy =
    stats.answered > 0 ? Math.round((stats.correct / stats.answered) * 100) : 0;

  return (
    <div className="space-y-8 animate-settle">
      {/* Header Row with Editorial Image */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-8 flex flex-col justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500 tracking-wide">
              Interactive Defense Training
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900">
              Spot the Threat Drill
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Inspect realistic messages, decide whether each is a scam or legitimate, and identify the exact manipulation cues. Generate fresh scenarios anytime.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-4 border-t border-slate-200 text-sm tabular-nums">
            <div>
              <p className="text-xs text-slate-500">Practiced</p>
              <p className="font-display text-2xl font-semibold text-slate-900">
                {stats.answered}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Accuracy</p>
              <p className="font-display text-2xl font-semibold text-slate-900">
                {stats.answered > 0 ? `${accuracy}%` : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Current Streak</p>
              <p className="font-display text-2xl font-semibold text-slate-900">
                {stats.streak}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Best Streak</p>
              <p className="font-display text-2xl font-semibold text-slate-900">
                {stats.bestStreak}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 hidden lg:block">
          <div className="h-full min-h-[180px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            {!imgFailed ? (
              <img
                src={DRILL_IMAGE_SRC}
                alt="Smartphone beside folded ivory envelope on pale stone surface"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-100 to-blue-50" />
            )}
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {DIFFICULTIES.map((diff) => (
            <button
              key={diff.value}
              type="button"
              onClick={() => setDifficulty(diff.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                difficulty === diff.value
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {diff.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-700"
            aria-label="Scenario language"
          >
            {(['English', 'Hindi', 'Hinglish', 'Spanish', 'French'] as SupportedLanguage[]).map(
              (lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              )
            )}
          </select>

          <button
            type="button"
            onClick={handleGenerateFresh}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                Generate Fresh Scenario
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-lg border border-red-200 bg-red-50 text-sm text-red-900">
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Scenario Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">{scenario.channelLabel}</span>
            <span className="capitalize">{scenario.difficulty} level</span>
          </div>

          <div className="p-6 space-y-4">
            <div className="space-y-1 text-sm pb-4 border-b border-slate-100">
              <p className="text-slate-500">
                From:{' '}
                <span className="font-mono text-xs text-slate-900 break-all">
                  {scenario.senderDisplay}
                </span>
              </p>
              {scenario.subjectLine && (
                <p className="text-slate-500">
                  Subject:{' '}
                  <span className="font-semibold text-slate-900">
                    {scenario.subjectLine}
                  </span>
                </p>
              )}
            </div>

            <p className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-wrap">
              {scenario.body}
            </p>
          </div>
        </div>

        {/* Decision & Clue Selection */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              1. Is this message a scam or legitimate?
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitted}
                onClick={() => setSelectedVerdict('scam')}
                className={`flex items-center justify-center gap-2 py-3 px-4 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                  selectedVerdict === 'scam'
                    ? 'bg-red-50 border-red-600 text-red-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <ShieldAlert className="w-4 h-4" />
                Scam
              </button>
              <button
                type="button"
                disabled={submitted}
                onClick={() => setSelectedVerdict('legit')}
                className={`flex items-center justify-center gap-2 py-3 px-4 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                  selectedVerdict === 'legit'
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Legitimate
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              2. Select any true red flags you spotted
            </p>
            <div className="space-y-2">
              {scenario.options.map((opt) => {
                const isSelected = selectedClues.includes(opt.id);
                let resultStyle = 'bg-white border-slate-200 hover:border-slate-300';
                if (submitted) {
                  if (opt.isActualRedFlag) {
                    resultStyle = 'bg-red-50 border-red-300 text-red-950';
                  } else if (isSelected) {
                    resultStyle = 'bg-amber-50 border-amber-300 text-amber-950';
                  } else {
                    resultStyle = 'bg-slate-50 border-slate-200 text-slate-500';
                  }
                } else if (isSelected) {
                  resultStyle = 'bg-blue-50 border-blue-700 text-slate-900';
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={submitted}
                    onClick={() => toggleClue(opt.id)}
                    className={`w-full text-left p-3.5 rounded-lg border transition-colors flex items-start gap-3 cursor-pointer ${resultStyle}`}
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                    <span className="text-sm leading-snug">
                      {opt.label}
                      {submitted && opt.isActualRedFlag && (
                        <span className="block text-xs font-semibold text-red-700 mt-1">
                          Actual red flag
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {!submitted ? (
            <button
              type="button"
              disabled={!selectedVerdict}
              onClick={handleSubmitGuess}
              className="w-full py-3 px-4 rounded-lg text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Check Answer
            </button>
          ) : (
            <div
              className={`p-5 rounded-lg border space-y-3 animate-settle ${
                verdictCorrect
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-amber-50 border-amber-200'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                {verdictCorrect ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                    <span className="text-emerald-950">Correct read</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-amber-700" />
                    <span className="text-amber-950">
                      This message is {scenario.isScam ? 'a scam' : 'legitimate'}
                    </span>
                  </>
                )}
              </div>

              <p className="text-sm text-slate-800 leading-relaxed">
                {scenario.explanation}
              </p>

              <p className="text-xs text-slate-700 pt-2 border-t border-slate-200/70">
                <span className="font-semibold">Rule to remember: </span>
                {scenario.takeaway}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleGenerateFresh}
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
                >
                  New AI Scenario
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNextStarter}
                  className="text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                >
                  Next starter case
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
