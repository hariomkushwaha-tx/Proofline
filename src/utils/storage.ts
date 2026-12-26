import type { ForensicDossier } from '../types';

const ARCHIVE_KEY = 'proofline_case_archive_v1';
const DRILL_STATS_KEY = 'proofline_drill_stats_v1';

export interface DrillStats {
  answered: number;
  correct: number;
  streak: number;
  bestStreak: number;
}

export function loadArchive(): ForensicDossier[] {
  try {
    const raw = window.localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ForensicDossier[]) : [];
  } catch {
    return [];
  }
}

export function saveDossierToArchive(dossier: ForensicDossier): ForensicDossier[] {
  const existing = loadArchive().filter((item) => item.id !== dossier.id);
  const updated = [dossier, ...existing].slice(0, 40);
  try {
    window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return updated;
}

export function removeDossierFromArchive(id: string): ForensicDossier[] {
  const updated = loadArchive().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

export function clearArchive(): void {
  try {
    window.localStorage.removeItem(ARCHIVE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadDrillStats(): DrillStats {
  try {
    const raw = window.localStorage.getItem(DRILL_STATS_KEY);
    if (!raw) return { answered: 0, correct: 0, streak: 0, bestStreak: 0 };
    const parsed = JSON.parse(raw) as Partial<DrillStats>;
    return {
      answered: Number(parsed.answered) || 0,
      correct: Number(parsed.correct) || 0,
      streak: Number(parsed.streak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
    };
  } catch {
    return { answered: 0, correct: 0, streak: 0, bestStreak: 0 };
  }
}

export function saveDrillStats(stats: DrillStats): void {
  try {
    window.localStorage.setItem(DRILL_STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}

export function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
