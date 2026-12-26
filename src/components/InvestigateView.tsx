import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Globe,
  ImagePlus,
  Loader2,
  ScanSearch,
  Trash2,
} from 'lucide-react';
import { SAMPLE_CASES } from '../data/samples';
import type {
  ForensicDossier,
  SupportedLanguage,
  ThreatChannel,
} from '../types';

const HERO_IMAGE_SRC = '/src/assets/images/hero_forensic_desk_1798280682487.jpg';

const LANGUAGES: SupportedLanguage[] = [
  'English',
  'Hindi',
  'Hinglish',
  'Spanish',
  'French',
  'Arabic',
];

const CHANNELS: Array<{ value: ThreatChannel; label: string }> = [
  { value: 'sms', label: 'SMS / Text' },
  { value: 'email', label: 'Email' },
  { value: 'whatsapp', label: 'Chat / WhatsApp' },
  { value: 'job_offer', label: 'Job / Internship' },
  { value: 'invoice', label: 'Invoice / Payment' },
  { value: 'screenshot', label: 'Screenshot' },
  { value: 'url', label: 'Link / URL' },
];

interface InvestigateViewProps {
  onDossierReady: (dossier: ForensicDossier) => void;
  recentCount: number;
  onOpenArchive: () => void;
  initialText?: string;
  initialChannel?: ThreatChannel;
}

interface ProgressState {
  active: boolean;
  step: 'idle' | 'ocr' | 'grounding' | 'synthesis';
  message: string;
  sourceCount: number;
  completedSteps: string[];
}

export default function InvestigateView({
  onDossierReady,
  recentCount,
  onOpenArchive,
  initialText = '',
  initialChannel = 'sms',
}: InvestigateViewProps) {
  const [text, setText] = useState(initialText);
  const [channel, setChannel] = useState<ThreatChannel>(initialChannel);
  const [language, setLanguage] = useState<SupportedLanguage>('English');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('');
  const [imageName, setImageName] = useState<string>('');
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [progress, setProgress] = useState<ProgressState>({
    active: false,
    step: 'idle',
    message: '',
    sourceCount: 0,
    completedSteps: [],
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workbenchRef = useRef<HTMLElement | null>(null);

  const handleImageFile = (file: File) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setError('Please upload a PNG, JPEG, WebP, or GIF screenshot.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Screenshot size must be under 8 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreview(reader.result);
        setImageMimeType(file.type);
        setImageName(file.name);
        if (!text.trim()) {
          setChannel('screenshot');
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setImagePreview(null);
    setImageMimeType('');
    setImageName('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSelectSample = (sampleId: string) => {
    const sample = SAMPLE_CASES.find((c) => c.id === sampleId);
    if (!sample) return;
    setText(sample.content);
    setChannel(sample.channel);
    setError(null);
    workbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim() && !imagePreview) {
      setError('Paste a suspicious message, link, or upload a screenshot first.');
      return;
    }

    setError(null);
    setProgress({
      active: true,
      step: 'grounding',
      message: imagePreview
        ? 'Reading screenshot and cross-checking claims on the live web...'
        : 'Starting live web verification...',
      sourceCount: 0,
      completedSteps: [],
    });

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text.trim(),
          channel,
          language,
          imageData: imagePreview || undefined,
          imageMimeType: imageMimeType || undefined,
        }),
      });

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || `Request failed (${response.status}).`);
      }

      if (!response.body) {
        throw new Error('Streaming response unavailable from server.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalDossier: ForensicDossier | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let evt: {
            type: string;
            step?: 'ocr' | 'grounding' | 'synthesis';
            message?: string;
            sourceCount?: number;
            dossier?: ForensicDossier;
            error?: string;
          };
          try {
            evt = JSON.parse(trimmed);
          } catch {
            continue;
          }

          if (evt.type === 'status' && evt.step) {
            setProgress((prev) => {
              const nextCompleted = [...prev.completedSteps];
              if (prev.step !== 'idle' && prev.step !== evt.step && !nextCompleted.includes(prev.step)) {
                nextCompleted.push(prev.step);
              }
              return {
                ...prev,
                active: true,
                step: evt.step!,
                message: evt.message || prev.message,
                completedSteps: nextCompleted,
              };
            });
          } else if (evt.type === 'grounding') {
            setProgress((prev) => ({
              ...prev,
              sourceCount: evt.sourceCount ?? prev.sourceCount,
            }));
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'Analysis failed.');
          } else if (evt.type === 'complete' && evt.dossier) {
            finalDossier = evt.dossier;
          }
        }
      }

      if (!finalDossier) {
        throw new Error('Analysis finished without returning a dossier. Please retry.');
      }

      setProgress({
        active: false,
        step: 'idle',
        message: '',
        sourceCount: 0,
        completedSteps: [],
      });
      onDossierReady(finalDossier);
    } catch (err) {
      setProgress({
        active: false,
        step: 'idle',
        message: '',
        sourceCount: 0,
        completedSteps: [],
      });
      setError((err as Error).message || 'Could not complete analysis. Please try again.');
    }
  };

  return (
    <div className="space-y-12">
      {/* Editorial 2-Column Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch pt-2">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
          <p className="text-xs font-medium text-slate-500 tracking-wide">
            Digital Forensics · Live Web Grounding · Multilingual Alerts
          </p>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-tight text-slate-900 leading-[1.08]">
            See the proof behind every suspicious message.
          </h1>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
            Paste a text, email, job offer, or upload a screenshot. Proofline highlights manipulation tactics, checks claims against live web sources, and drafts plain-language warnings in six languages.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => workbenchRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Start Investigation
              <ArrowRight className="w-4 h-4" />
            </button>

            {recentCount > 0 && (
              <button
                type="button"
                onClick={onOpenArchive}
                className="text-sm font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
              >
                Open {recentCount} saved case{recentCount === 1 ? '' : 's'}
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="relative h-64 sm:h-80 lg:h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            {!heroImgFailed ? (
              <img
                src={HERO_IMAGE_SRC}
                alt="Editorial magnifying lens over clean grid paper and dark fountain pen"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-blue-50">
                <ScanSearch className="w-10 h-10 text-blue-700 mb-3" />
                <p className="font-display text-lg text-slate-900">Forensic Desk</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Forensic Submission Workbench */}
      <section ref={workbenchRef} id="workbench" className="scroll-mt-24">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <h2 className="font-display text-2xl font-semibold text-slate-900">
                Submit Evidence
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Suspicious links are inspected as text and never visited directly by our servers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <span>Source</span>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as ThreatChannel)}
                  disabled={progress.active}
                  className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  {CHANNELS.map((ch) => (
                    <option key={ch.value} value={ch.value}>
                      {ch.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <Globe className="w-3.5 h-3.5 text-slate-500" />
                <span>Language</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                  disabled={progress.active}
                  className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="evidence-input" className="sr-only">
                Paste suspicious message or link
              </label>
              <textarea
                id="evidence-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                disabled={progress.active}
                rows={6}
                placeholder="Paste a suspicious SMS, email, WhatsApp forward, job offer, invoice, or URL here..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white p-4 font-mono text-[13px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700 transition-colors resize-y"
              />
            </div>

            {/* Screenshot Dropzone */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {!imagePreview ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleImageFile(file);
                  }}
                  className={`flex-1 flex items-center gap-4 px-4 py-3.5 rounded-lg border border-dashed transition-colors ${
                    dragActive
                      ? 'border-blue-700 bg-blue-50/60'
                      : 'border-slate-300 bg-slate-50/40 hover:border-slate-400'
                  }`}
                >
                  <ImagePlus className="w-5 h-5 text-slate-500 shrink-0" />
                  <div className="text-sm text-slate-600 min-w-0">
                    <button
                      type="button"
                      disabled={progress.active}
                      onClick={() => fileInputRef.current?.click()}
                      className="font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      Attach a screenshot
                    </button>{' '}
                    <span className="hidden sm:inline">or drag &amp; drop PNG, JPEG, or WebP (max 8 MB)</span>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImageFile(file);
                    }}
                  />
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-between gap-4 p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={imagePreview}
                      alt="Uploaded screenshot preview"
                      className="w-12 h-12 rounded object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{imageName}</p>
                      <p className="text-xs text-slate-500">Screenshot attached for visual inspection</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={progress.active}
                    onClick={clearImage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={progress.active}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {progress.active ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <ScanSearch className="w-4 h-4" />
                    Run Investigation
                  </>
                )}
              </button>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 p-4 rounded-lg border border-red-200 bg-red-50 text-sm text-red-900">
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Live Pipeline Progress */}
            {progress.active && (
              <div className="p-5 rounded-lg border border-slate-200 bg-slate-50 space-y-3 animate-settle">
                <div className="flex items-center gap-2.5 text-sm font-medium text-slate-900">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-700 shrink-0" />
                  <span>{progress.message}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {(
                    [
                      {
                        key: 'grounding',
                        label: imagePreview
                          ? progress.sourceCount > 0
                            ? `Screenshot + Web Check (${progress.sourceCount} sources)`
                            : 'Screenshot + Live Web Check'
                          : progress.sourceCount > 0
                            ? `Web Check (${progress.sourceCount} sources)`
                            : 'Live Web Check',
                      },
                      { key: 'synthesis', label: `Forensic Dossier (${language})` },
                    ] as Array<{ key: string; label: string }>
                  ).map((stage) => {
                    const isDone = progress.completedSteps.includes(stage.key);
                    const isCurrent = progress.step === stage.key;
                    return (
                      <div
                        key={stage.key}
                        className={`flex items-center gap-2 py-2 px-3 rounded border ${
                          isDone
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : isCurrent
                              ? 'bg-white border-blue-700 text-blue-900 font-medium'
                              : 'bg-white border-slate-200 text-slate-500'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                        )}
                        <span className="truncate">{stage.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </form>
        </div>
      </section>

      {/* 1-Click Sample Cases */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Try a Realistic Sample
          </h2>
          <span className="text-xs text-slate-500">
            Includes phishing, fake internship fees, and a benign receipt comparison
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {SAMPLE_CASES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => handleSelectSample(sample.id)}
              disabled={progress.active}
              className="group text-left p-5 bg-white border border-slate-200 hover:border-blue-700 rounded-lg transition-colors cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <p className="text-xs text-slate-500">{sample.subtitle}</p>
                <p className="font-display text-lg font-semibold text-slate-900 group-hover:text-blue-800 transition-colors">
                  {sample.title}
                </p>
              </div>
              <span className="text-xs font-medium text-blue-700 inline-flex items-center gap-1">
                Load sample
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Calm Value Strip */}
      <section className="pt-8 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            01. Manipulation X-Ray
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Pinpoints the exact sentences applying urgency, secrecy, or authority pressure and explains why each phrase is used.
          </p>
        </div>
        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            02. Grounded Web Checks
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Cross-references mentioned brands, domains, and scam templates against live search results with clickable citations.
          </p>
        </div>
        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            03. Ready to Protect &amp; Report
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Produces a shareable family warning in six languages, a calm safe reply, and an exportable cybercrime report draft.
          </p>
        </div>
      </section>
    </div>
  );
}
