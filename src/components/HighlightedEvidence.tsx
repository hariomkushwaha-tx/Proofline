import { useMemo } from 'react';
import type { RedFlag } from '../types';

interface HighlightedEvidenceProps {
  text: string;
  redFlags: RedFlag[];
  activeFlagId: string | null;
  onSelectFlag: (id: string) => void;
}

interface TextSegment {
  text: string;
  flag?: RedFlag;
}

function buildSegments(text: string, redFlags: RedFlag[]): TextSegment[] {
  if (!text) return [];
  const matches: Array<{ start: number; end: number; flag: RedFlag }> = [];
  const lowerText = text.toLowerCase();

  for (const flag of redFlags) {
    const q = flag.quote.trim();
    if (q.length < 3) continue;
    const idx = lowerText.indexOf(q.toLowerCase());
    if (idx === -1) continue;
    const end = idx + q.length;
    const overlaps = matches.some((m) => idx < m.end && end > m.start);
    if (!overlaps) {
      matches.push({ start: idx, end, flag });
    }
  }

  matches.sort((a, b) => a.start - b.start);

  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start > cursor) {
      segments.push({ text: text.slice(cursor, match.start) });
    }
    segments.push({ text: text.slice(match.start, match.end), flag: match.flag });
    cursor = match.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }
  return segments;
}

export default function HighlightedEvidence({
  text,
  redFlags,
  activeFlagId,
  onSelectFlag,
}: HighlightedEvidenceProps) {
  const segments = useMemo(() => buildSegments(text, redFlags), [text, redFlags]);

  if (!text) {
    return <p className="text-sm text-slate-500 italic">No text submitted.</p>;
  }

  return (
    <div className="font-mono text-[13px] leading-7 text-slate-800 whitespace-pre-wrap break-words bg-slate-50 border border-slate-200 rounded-lg p-5">
      {segments.map((segment, index) => {
        if (!segment.flag) {
          return <span key={index}>{segment.text}</span>;
        }
        const isActive = segment.flag.id === activeFlagId;
        const severityStyle =
          segment.flag.severity === 'high'
            ? isActive
              ? 'bg-red-200 text-red-950 ring-2 ring-red-600'
              : 'bg-red-100 text-red-900 hover:bg-red-200/80'
            : segment.flag.severity === 'medium'
              ? isActive
                ? 'bg-amber-200 text-amber-950 ring-2 ring-amber-600'
                : 'bg-amber-100 text-amber-900 hover:bg-amber-200/80'
              : isActive
                ? 'bg-blue-200 text-blue-950 ring-2 ring-blue-600'
                : 'bg-blue-100 text-blue-900 hover:bg-blue-200/80';

        return (
          <mark
            key={index}
            role="button"
            tabIndex={0}
            onClick={() => onSelectFlag(segment.flag!.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectFlag(segment.flag!.id);
              }
            }}
            title={`${segment.flag.tactic} (${segment.flag.severity})`}
            className={`cursor-pointer rounded px-1 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${severityStyle}`}
          >
            {segment.text}
          </mark>
        );
      })}
    </div>
  );
}
