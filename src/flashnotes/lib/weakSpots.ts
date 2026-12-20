import type { FlashcardRecord } from '../types/models';

export interface WeakCardScore {
  card: FlashcardRecord;
  weaknessScore: number;
  reason: string;
}

export interface DocumentMasteryStat {
  documentId: string;
  total: number;
  mastered: number;
  weak: number;
  masteryPct: number;
}

/**
 * Ranks active flashcards by weakness (lapses, high FSRS difficulty, low stability)
 * so learners can jump directly into their hardest cards before an exam.
 */
export function rankWeakCards(cards: FlashcardRecord[], limit = 20): WeakCardScore[] {
  const scored: WeakCardScore[] = [];

  for (const card of cards) {
    if (card.suspended) continue;
    if (card.reps === 0 && card.lapses === 0) continue; // unseen cards are not "weak" yet

    const lapseWeight = card.lapses * 3.0;
    const diffWeight = Math.max(0, (card.difficulty - 5) * 0.9);
    const stabWeight = card.stability < 3 ? (3 - card.stability) * 1.2 : 0;
    const weaknessScore = Math.round((lapseWeight + diffWeight + stabWeight) * 100) / 100;

    if (weaknessScore <= 0.5) continue;

    let reason = 'Niedrige Stabilität';
    if (card.lapses >= 2) reason = `${card.lapses}× vergessen`;
    else if (card.lapses === 1) reason = '1× vergessen';
    else if (card.difficulty >= 7.5) reason = `Hohe Schwierigkeit (${card.difficulty.toFixed(1)})`;

    scored.push({ card, weaknessScore, reason });
  }

  scored.sort((a, b) => b.weaknessScore - a.weaknessScore);
  return scored.slice(0, Math.max(0, limit));
}

/**
 * Aggregates mastery & weakness statistics per documentId (chapter).
 */
export function computeDocumentWeakSpots(cards: FlashcardRecord[]): DocumentMasteryStat[] {
  const byDoc = new Map<string, FlashcardRecord[]>();
  for (const c of cards) {
    if (c.suspended) continue;
    const arr = byDoc.get(c.documentId) ?? [];
    arr.push(c);
    byDoc.set(c.documentId, arr);
  }

  const stats: DocumentMasteryStat[] = [];
  for (const [documentId, list] of byDoc.entries()) {
    const total = list.length;
    const mastered = list.filter((c) => c.reps >= 2 && c.stability >= 5 && c.lapses <= 1).length;
    const weak = list.filter((c) => c.lapses >= 1 || (c.reps >= 1 && c.difficulty >= 7.5)).length;
    stats.push({
      documentId,
      total,
      mastered,
      weak,
      masteryPct: total === 0 ? 100 : Math.round((mastered / total) * 100),
    });
  }

  stats.sort((a, b) => a.masteryPct - b.masteryPct || b.weak - a.weak);
  return stats;
}
