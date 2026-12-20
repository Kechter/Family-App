import { describe, expect, it } from 'vitest';
import type { FlashcardRecord } from '../../types/models';
import { computeDocumentWeakSpots, rankWeakCards } from '../weakSpots';

function makeCard(overrides: Partial<FlashcardRecord>): FlashcardRecord {
  return {
    id: 'c1',
    documentId: 'doc1',
    remId: 'r1',
    front: 'Q',
    back: 'A',
    type: 'basic',
    dueAt: new Date().toISOString(),
    stability: 10,
    difficulty: 5,
    reps: 3,
    lapses: 0,
    state: 'review',
    suspended: false,
    ...overrides,
  } as FlashcardRecord;
}

describe('weakSpots', () => {
  it('ranks cards with lapses and low stability highest and skips unseen/suspended cards', () => {
    const cards = [
      makeCard({ id: 'easy', reps: 4, lapses: 0, difficulty: 4, stability: 15 }),
      makeCard({ id: 'hard', reps: 3, lapses: 3, difficulty: 8.5, stability: 1.2 }),
      makeCard({ id: 'unseen', reps: 0, lapses: 0, difficulty: 5, stability: 0 }),
      makeCard({ id: 'susp', reps: 2, lapses: 5, suspended: true }),
    ];
    const ranked = rankWeakCards(cards, 10);
    expect(ranked.map((r) => r.card.id)).toEqual(['hard']);
    expect(ranked[0].reason).toContain('3× vergessen');
  });

  it('sorts documents by lowest mastery percentage first', () => {
    const cards = [
      makeCard({ id: 'a', documentId: 'strong', reps: 3, stability: 12, lapses: 0 }),
      makeCard({ id: 'b', documentId: 'weakDoc', reps: 1, stability: 1, lapses: 2 }),
      makeCard({ id: 'c', documentId: 'weakDoc', reps: 0, stability: 0, lapses: 0 }),
    ];
    const stats = computeDocumentWeakSpots(cards);
    expect(stats[0].documentId).toBe('weakDoc');
    expect(stats[0].masteryPct).toBe(0);
    expect(stats[1].documentId).toBe('strong');
    expect(stats[1].masteryPct).toBe(100);
  });
});
