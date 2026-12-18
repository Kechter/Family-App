import { describe, expect, it } from 'vitest';
import {
  calculateGermanGrade,
  computeDailyStudyPlan,
  computeDaysUntilExam,
  countReviewsToday,
} from '../examReadiness';
import type { FlashcardRecord, ReviewLog } from '../../types/models';

function makeCard(overrides: Partial<FlashcardRecord> = {}): FlashcardRecord {
  return {
    id: overrides.id ?? 'c1',
    documentId: 'doc1',
    nodeId: 'n1',
    cardKey: 'forward',
    dueAt: overrides.dueAt ?? '2026-12-18T10:00:00.000Z',
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    learningSteps: 0,
    reps: overrides.reps ?? 0,
    lapses: 0,
    state: overrides.state ?? 0,
    lastReview: null,
    suspended: overrides.suspended ?? false,
    createdAt: '2026-12-18T10:00:00.000Z',
    updatedAt: '2026-12-18T10:00:00.000Z',
  };
}

describe('examReadiness', () => {
  it('computes days until exam accurately', () => {
    const now = new Date('2026-12-18T12:00:00');
    expect(computeDaysUntilExam('2027-01-07', now)).toBe(20);
    expect(computeDaysUntilExam('2026-12-10', now)).toBe(0);
  });

  it('maps percentages to the German university grading scale', () => {
    expect(calculateGermanGrade(96)).toBe('1,0');
    expect(calculateGermanGrade(90)).toBe('1,3');
    expect(calculateGermanGrade(80)).toBe('2,0');
    expect(calculateGermanGrade(65)).toBe('3,0');
    expect(calculateGermanGrade(50)).toBe('4,0');
    expect(calculateGermanGrade(49)).toBe('5,0');
  });

  it('counts only today reviews for allowed cards', () => {
    const now = new Date('2026-12-18T15:00:00');
    const logs: ReviewLog[] = [
      {
        id: 'r1',
        cardId: 'c1',
        rating: 3,
        studyMode: 'due_ordered',
        stateBefore: 0,
        reviewedAt: '2026-12-18T09:30:00',
        elapsedDays: 0,
        scheduledDays: 1,
      },
      {
        id: 'r2',
        cardId: 'c2',
        rating: 3,
        studyMode: 'due_ordered',
        stateBefore: 0,
        reviewedAt: '2026-12-18T10:00:00',
        elapsedDays: 0,
        scheduledDays: 1,
      },
      {
        id: 'r3',
        cardId: 'c1',
        rating: 3,
        studyMode: 'due_ordered',
        stateBefore: 0,
        reviewedAt: '2026-12-17T22:00:00',
        elapsedDays: 0,
        scheduledDays: 1,
      },
    ];
    expect(countReviewsToday(logs, new Set(['c1']), now)).toBe(1);
    expect(countReviewsToday(logs, undefined, now)).toBe(2);
  });

  it('computes daily study pacing plan with 2-day buffer', () => {
    const now = new Date('2026-12-18T12:00:00');
    const cards = Array.from({ length: 157 }, (_, i) =>
      makeCard({ id: `c${i}`, reps: i < 10 ? 2 : 0 }),
    );
    const logs: ReviewLog[] = Array.from({ length: 10 }, (_, i) => ({
      id: `l${i}`,
      cardId: `c${i}`,
      rating: 3,
      studyMode: 'due_ordered',
      stateBefore: 0,
      reviewedAt: '2026-12-18T11:00:00',
      elapsedDays: 0,
      scheduledDays: 1,
    }));

    const plan = computeDailyStudyPlan(cards, logs, '2027-01-07', now);
    expect(plan.daysUntilExam).toBe(20);
    expect(plan.remainingNew).toBe(147);
    // 147 / (20 - 2) = 8.16 -> 9 new cards/day
    expect(plan.recommendedNewPerDay).toBe(9);
    expect(plan.reviewsToday).toBe(10);
    expect(plan.recommendedTotalPerDay).toBeGreaterThanOrEqual(15);
    expect(plan.onTrack).toBe(true);
  });
});
