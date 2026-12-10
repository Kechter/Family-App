import { describe, expect, it } from 'vitest';
import {
  buildStudyQueue,
  calculateStudyStreak,
  computeEffectiveMaxInterval,
  previewCardRatings,
  rateCard,
} from '../fsrsEngine';
import { buildDocumentFromMarkdown } from '../remnoteParser';
import type { StudyConfig, UserSettings } from '../../types/models';

const DEFAULT_SETTINGS: UserSettings = {
  requestRetention: 0.9,
  maximumInterval: 365,
  enableFuzz: false,
  theme: 'dark',
};

describe('fsrsEngine', () => {
  it('progresses card stability and intervals with ts-fsrs ratings', () => {
    const md = `- Kap 1\n  - Frage A >> Antwort A\n  - Frage B >> Antwort B`;
    const built = buildDocumentFromMarkdown(md, {
      title: 'Test',
      nowIso: '2026-12-01T08:00:00.000Z',
    });

    const card = built.cards[0];
    const now = new Date('2026-12-01T09:00:00.000Z');
    const previews = previewCardRatings(card, DEFAULT_SETTINGS, now);
    expect(previews).toHaveLength(4);
    expect(previews.map((p) => p.label)).toEqual([
      'Nochmal',
      'Schwer',
      'Gut',
      'Einfach',
    ]);

    const first = rateCard(card, 3, DEFAULT_SETTINGS, 'due_ordered', now);
    expect(first.updatedCard.reps).toBe(1);
    expect(first.updatedCard.state).toBeGreaterThan(0);

    // Rate Easy later -> interval grows substantially
    const later = new Date(first.updatedCard.dueAt);
    const second = rateCard(
      first.updatedCard,
      4,
      DEFAULT_SETTINGS,
      'due_ordered',
      later,
    );
    expect(second.updatedCard.reps).toBe(2);
    expect(second.updatedCard.stability).toBeGreaterThan(
      first.updatedCard.stability,
    );
  });

  it('caps maximum interval to exam date when enabled', () => {
    const now = new Date('2026-12-10T10:00:00.000Z');
    const maxIvl = computeEffectiveMaxInterval(
      DEFAULT_SETTINGS,
      '2026-12-15',
      true,
      now,
    );
    expect(maxIvl).toBeLessThanOrEqual(5);
    expect(maxIvl).toBeGreaterThanOrEqual(1);
  });

  it('builds strictly ordered queues across chapters and supports chapter scoping', () => {
    const md = [
      '- Kap 1',
      '  - F1 >> A1',
      '  - F2 >> A2',
      '- Kap 2',
      '  - F3 >> A3',
    ].join('\n');
    const built = buildDocumentFromMarkdown(md, {
      title: 'OrderTest',
      nowIso: '2026-12-01T08:00:00.000Z',
    });

    // Make F1 not due yet, F2 and F3 due
    const futureCard = {
      ...built.cards[0],
      dueAt: '2026-12-30T08:00:00.000Z',
      reps: 1,
      state: 2 as const,
    };
    const allCards = [futureCard, built.cards[1], built.cards[2]];
    const now = new Date('2026-12-10T10:00:00.000Z');

    // all_ordered includes ALL 3 cards strictly in document order (F1, F2, F3)
    const allOrderedConfig: StudyConfig = {
      documentId: built.document.id,
      scopeNodeId: null,
      mode: 'all_ordered',
      updateFsrs: true,
      capToExamDate: true,
      excludeSuspended: true,
    };
    const allQueue = buildStudyQueue(
      [built.document],
      built.nodes,
      allCards,
      allOrderedConfig,
      now,
    );
    expect(allQueue.map((q) => q.front)).toEqual(['F1', 'F2', 'F3']);

    // due_ordered skips futureCard and keeps F2 -> F3 order
    const dueQueue = buildStudyQueue(
      [built.document],
      built.nodes,
      allCards,
      { ...allOrderedConfig, mode: 'due_ordered' },
      now,
    );
    expect(dueQueue.map((q) => q.front)).toEqual(['F2', 'F3']);

    // Chapter scope: only Kap 2
    const kap2Node = built.nodes.find((n) => n.content === 'Kap 2')!;
    const kap2Queue = buildStudyQueue(
      [built.document],
      built.nodes,
      allCards,
      { ...allOrderedConfig, scopeNodeId: kap2Node.id },
      now,
    );
    expect(kap2Queue.map((q) => q.front)).toEqual(['F3']);
  });

  it('calculates study streak accurately across consecutive days', () => {
    const now = new Date('2026-12-10T12:00:00.000Z');
    const streak = calculateStudyStreak(
      [
        {
          id: '1',
          cardId: 'c1',
          rating: 3,
          studyMode: 'due_ordered',
          stateBefore: 0,
          scheduledDays: 1,
          elapsedDays: 0,
          reviewedAt: '2026-12-10T09:00:00.000Z',
        },
        {
          id: '2',
          cardId: 'c1',
          rating: 3,
          studyMode: 'due_ordered',
          stateBefore: 1,
          scheduledDays: 1,
          elapsedDays: 1,
          reviewedAt: '2026-12-09T18:00:00.000Z',
        },
        {
          id: '3',
          cardId: 'c1',
          rating: 3,
          studyMode: 'due_ordered',
          stateBefore: 2,
          scheduledDays: 3,
          elapsedDays: 1,
          reviewedAt: '2026-12-08T10:00:00.000Z',
        },
      ],
      now,
    );
    expect(streak).toBe(3);
  });
});
