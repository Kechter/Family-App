import { describe, expect, it } from 'vitest';
import {
  createDefaultDojoState,
  getTopWeaknesses,
  mergeDojoStates,
  pickNextRecommendedChallenge,
  recordCodingAttempt,
  type CodingReviewResult,
} from '../codingDojoStore';
import { STARTER_CODING_CHALLENGES } from '../../data/codingChallenges';

function makeReview(overrides: Partial<CodingReviewResult> = {}): CodingReviewResult {
  return {
    passed: overrides.passed ?? true,
    scorePct: overrides.scorePct ?? 90,
    verdict: 'Good',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    summary: 'Clean solution',
    strengths: ['Readable'],
    bugsOrIssues: [],
    guidedSteps: [],
    weaknessTags: overrides.weaknessTags ?? [],
    improvedSnippet: '',
    solutionWalkthrough: '',
    nextConceptTip: '',
  };
}

describe('codingDojoStore', () => {
  it('records attempts, updates XP, streak, weaknesses and spaced repetition interval', () => {
    const initial = createDefaultDojoState();
    const challengeId = STARTER_CODING_CHALLENGES[0].id;

    const afterFail = recordCodingAttempt(
      initial,
      challengeId,
      'typescript',
      'function solve() {}',
      makeReview({ passed: false, scorePct: 40, weaknessTags: ['edge-cases'] }),
    );
    expect(afterFail.xp).toBe(10);
    expect(afterFail.streakDays).toBe(1);
    expect(afterFail.progress[challengeId].intervalDays).toBe(1);
    expect(afterFail.weaknessCounts['edge-cases']).toBe(1);

    const afterMastery = recordCodingAttempt(
      afterFail,
      challengeId,
      'typescript',
      'function solve() { return true; }',
      makeReview({ passed: true, scorePct: 95, weaknessTags: [] }),
    );
    expect(afterMastery.xp).toBe(45);
    expect(afterMastery.progress[challengeId].attempts).toBe(2);
    expect(afterMastery.progress[challengeId].passedCount).toBe(1);
    expect(afterMastery.progress[challengeId].bestScore).toBe(95);
    expect(afterMastery.progress[challengeId].intervalDays).toBe(5);
    expect(afterMastery.weaknessCounts['edge-cases']).toBe(0);
  });

  it('merges local and remote dojo states keeping max XP/streak and higher attempt counts', () => {
    const chId = STARTER_CODING_CHALLENGES[0].id;
    const local = {
      ...createDefaultDojoState(),
      updatedAt: '2026-12-18T10:00:00.000Z',
      xp: 120,
      streakDays: 4,
      progress: {
        [chId]: {
          challengeId: chId,
          attempts: 3,
          passedCount: 2,
          lastScore: 90,
          bestScore: 90,
          intervalDays: 5,
          nextDueAt: '2026-12-23T10:00:00.000Z',
          lastReviewedAt: '2026-12-18T10:00:00.000Z',
          lastCodeByLang: { typescript: 'const a = 1;' },
          lastWeaknessTags: [],
        },
      },
    };

    const remote = {
      ...createDefaultDojoState(),
      updatedAt: '2026-12-18T12:00:00.000Z',
      language: 'python' as const,
      xp: 80,
      streakDays: 6,
      progress: {
        [chId]: {
          challengeId: chId,
          attempts: 1,
          passedCount: 1,
          lastScore: 80,
          bestScore: 80,
          intervalDays: 2,
          nextDueAt: '2026-12-20T12:00:00.000Z',
          lastReviewedAt: '2026-12-18T12:00:00.000Z',
          lastCodeByLang: { python: 'a = 1' },
          lastWeaknessTags: [],
        },
      },
    };

    const merged = mergeDojoStates(local, remote);
    expect(merged.xp).toBe(120);
    expect(merged.streakDays).toBe(6);
    expect(merged.language).toBe('python');
    // Local had more attempts (3 > 1) so it must not be overwritten by older attempt count
    expect(merged.progress[chId].attempts).toBe(3);
  });

  it('prioritizes due challenges, then weak challenges, then unseen challenges', () => {
    const ch0 = STARTER_CODING_CHALLENGES[0];
    const state = createDefaultDojoState();

    // Unseen first
    const recUnseen = pickNextRecommendedChallenge(state);
    expect(recUnseen?.challenge).toBeDefined();

    // Due challenge takes top priority
    const dueState = {
      ...state,
      progress: {
        [ch0.id]: {
          challengeId: ch0.id,
          attempts: 1,
          passedCount: 1,
          lastScore: 80,
          bestScore: 80,
          intervalDays: 1,
          nextDueAt: '2020-01-01T00:00:00.000Z',
          lastReviewedAt: '2019-12-31T00:00:00.000Z',
          lastCodeByLang: {},
          lastWeaknessTags: [],
        },
      },
    };
    const recDue = pickNextRecommendedChallenge(dueState);
    expect(recDue?.challenge.id).toBe(ch0.id);
    expect(recDue?.reason).toContain('Spaced Repetition');

    // Top weaknesses sorted descending
    const weakState = { ...state, weaknessCounts: { loops: 1, recursion: 4, empty: 0 } };
    expect(getTopWeaknesses(weakState)).toEqual([
      { tag: 'recursion', count: 4 },
      { tag: 'loops', count: 1 },
    ]);
  });
});
