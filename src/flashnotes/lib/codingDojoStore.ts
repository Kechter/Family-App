import {
  CODING_SKILLS,
  STARTER_CODING_CHALLENGES,
  type CodingChallenge,
  type CodingLanguage,
  type CodingSkillId,
} from '../data/codingChallenges';

export const CODING_DOJO_STORAGE_KEY = 'flashnotes_coding_dojo_v1';

export interface CodingReviewResult {
  passed: boolean;
  scorePct: number;
  verdict: string;
  timeComplexity: string;
  spaceComplexity: string;
  summary: string;
  strengths: string[];
  bugsOrIssues: string[];
  weaknessTags: string[];
  improvedSnippet: string;
  nextConceptTip: string;
}

export interface ChallengeProgress {
  challengeId: string;
  attempts: number;
  passedCount: number;
  lastScore: number;
  bestScore: number;
  intervalDays: number;
  nextDueAt: string | null; // ISO timestamp
  lastReviewedAt: string | null;
  lastCodeByLang: Partial<Record<CodingLanguage, string>>;
  lastWeaknessTags: string[];
}

export interface CodingDojoState {
  version: 1;
  language: CodingLanguage;
  xp: number;
  streakDays: number;
  lastPracticeDate: string | null; // YYYY-MM-DD
  progress: Record<string, ChallengeProgress>;
  weaknessCounts: Record<string, number>;
  customChallenges: CodingChallenge[];
}

export function createDefaultDojoState(): CodingDojoState {
  return {
    version: 1,
    language: 'typescript',
    xp: 0,
    streakDays: 0,
    lastPracticeDate: null,
    progress: {},
    weaknessCounts: {},
    customChallenges: [],
  };
}

export function loadDojoState(): CodingDojoState {
  if (typeof window === 'undefined') return createDefaultDojoState();
  try {
    const raw = window.localStorage.getItem(CODING_DOJO_STORAGE_KEY);
    if (!raw) return createDefaultDojoState();
    const parsed = JSON.parse(raw) as Partial<CodingDojoState>;
    return {
      version: 1,
      language:
        parsed.language === 'python' || parsed.language === 'csharp'
          ? parsed.language
          : 'typescript',
      xp: Number(parsed.xp) || 0,
      streakDays: Number(parsed.streakDays) || 0,
      lastPracticeDate: parsed.lastPracticeDate ?? null,
      progress: parsed.progress ?? {},
      weaknessCounts: parsed.weaknessCounts ?? {},
      customChallenges: Array.isArray(parsed.customChallenges)
        ? parsed.customChallenges
        : [],
    };
  } catch {
    return createDefaultDojoState();
  }
}

export function saveDojoState(state: CodingDojoState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CODING_DOJO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function getAllChallenges(state: CodingDojoState): CodingChallenge[] {
  return [...STARTER_CODING_CHALLENGES, ...state.customChallenges];
}

export function isChallengeDue(
  progress: ChallengeProgress | undefined,
  now = new Date(),
): boolean {
  if (!progress || !progress.nextDueAt) return false;
  return new Date(progress.nextDueAt).getTime() <= now.getTime();
}

export function getTopWeaknesses(
  state: CodingDojoState,
  limit = 5,
): Array<{ tag: string; count: number }> {
  return Object.entries(state.weaknessCounts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag, count]) => ({ tag, count }));
}

export function getSkillMasteryPct(
  state: CodingDojoState,
  skillId: CodingSkillId,
): { mastered: number; total: number; dueCount: number; pct: number } {
  const all = getAllChallenges(state).filter((c) => c.skillId === skillId);
  if (all.length === 0) return { mastered: 0, total: 0, dueCount: 0, pct: 0 };
  let mastered = 0;
  let dueCount = 0;
  for (const ch of all) {
    const p = state.progress[ch.id];
    if (p && p.bestScore >= 75) mastered += 1;
    if (isChallengeDue(p)) dueCount += 1;
  }
  return {
    mastered,
    total: all.length,
    dueCount,
    pct: Math.round((mastered / all.length) * 100),
  };
}

/**
 * Duolingo + Spaced Repetition recommendation:
 * 1) Due review challenges (lowest lastScore first)
 * 2) Previously attempted but weak (< 75%)
 * 3) Next unattempted challenge along the skill path
 */
export function pickNextRecommendedChallenge(
  state: CodingDojoState,
): { challenge: CodingChallenge; reason: string } | null {
  const all = getAllChallenges(state);
  if (all.length === 0) return null;

  // 1. Due for Spaced Repetition
  const due = all
    .filter((c) => isChallengeDue(state.progress[c.id]))
    .sort(
      (a, b) =>
        (state.progress[a.id]?.lastScore ?? 0) -
        (state.progress[b.id]?.lastScore ?? 0),
    );
  if (due.length > 0) {
    return {
      challenge: due[0],
      reason: 'Fällige Wiederholung (Spaced Repetition)',
    };
  }

  // 2. Weak attempted challenge
  const weak = all
    .filter((c) => {
      const p = state.progress[c.id];
      return p && p.attempts > 0 && p.lastScore < 75;
    })
    .sort(
      (a, b) =>
        (state.progress[a.id]?.lastScore ?? 0) -
        (state.progress[b.id]?.lastScore ?? 0),
    );
  if (weak.length > 0) {
    return {
      challenge: weak[0],
      reason: `Schwäche gezielt trainieren (letzter Score: ${state.progress[weak[0].id]?.lastScore}%)`,
    };
  }

  // 3. Next unseen challenge in skill order
  const skillOrder = new Map(CODING_SKILLS.map((s) => [s.id, s.order]));
  const unseen = all
    .filter((c) => !state.progress[c.id] || state.progress[c.id].attempts === 0)
    .sort(
      (a, b) =>
        (skillOrder.get(a.skillId) ?? 99) - (skillOrder.get(b.skillId) ?? 99),
    );
  if (unseen.length > 0) {
    return {
      challenge: unseen[0],
      reason: 'Neues Konzept im Lernpfad',
    };
  }

  // Fallback: oldest reviewed challenge
  const oldest = [...all].sort((a, b) => {
    const da = state.progress[a.id]?.lastReviewedAt ?? '';
    const db = state.progress[b.id]?.lastReviewedAt ?? '';
    return da.localeCompare(db);
  });
  return {
    challenge: oldest[0],
    reason: 'Auffrischung (alles gemeistert!)',
  };
}

function todayIsoDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function computeNextStreak(
  prevDate: string | null,
  prevStreak: number,
  now = new Date(),
): number {
  const today = todayIsoDate(now);
  if (prevDate === today) return Math.max(1, prevStreak);
  if (!prevDate) return 1;
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return prevDate === yesterday ? prevStreak + 1 : 1;
}

export function recordCodingAttempt(
  state: CodingDojoState,
  challengeId: string,
  language: CodingLanguage,
  userCode: string,
  review: CodingReviewResult,
): CodingDojoState {
  const now = new Date();
  const prev = state.progress[challengeId] ?? {
    challengeId,
    attempts: 0,
    passedCount: 0,
    lastScore: 0,
    bestScore: 0,
    intervalDays: 0,
    nextDueAt: null,
    lastReviewedAt: null,
    lastCodeByLang: {},
    lastWeaknessTags: [],
  };

  // Spaced Repetition interval update (Duolingo/Anki-style)
  let nextIntervalDays: number;
  if (!review.passed || review.scorePct < 60) {
    nextIntervalDays = 1; // retry tomorrow
  } else if (review.scorePct < 80) {
    nextIntervalDays = Math.max(2, Math.round((prev.intervalDays || 1) * 1.5));
  } else {
    if (prev.intervalDays === 0) nextIntervalDays = 2;
    else if (prev.intervalDays <= 2) nextIntervalDays = 5;
    else nextIntervalDays = Math.min(30, Math.round(prev.intervalDays * 2.2));
  }

  const nextDue = new Date(
    now.getTime() + nextIntervalDays * 24 * 60 * 60 * 1000,
  ).toISOString();

  const updatedWeaknesses = { ...state.weaknessCounts };
  // Increment newly spotted weakness tags
  for (const rawTag of review.weaknessTags) {
    const tag = rawTag.trim();
    if (!tag) continue;
    updatedWeaknesses[tag] = (updatedWeaknesses[tag] ?? 0) + 1;
  }
  // Reward mastery: reduce previous weakness tags for this challenge when cleanly solved
  if (review.passed && review.scorePct >= 85) {
    for (const oldTag of prev.lastWeaknessTags) {
      if (updatedWeaknesses[oldTag] && updatedWeaknesses[oldTag] > 0) {
        updatedWeaknesses[oldTag] = Math.max(0, updatedWeaknesses[oldTag] - 1);
      }
    }
  }

  const xpGain = review.passed
    ? review.scorePct >= 90
      ? 35
      : 25
    : 10;

  return {
    ...state,
    xp: state.xp + xpGain,
    streakDays: computeNextStreak(state.lastPracticeDate, state.streakDays, now),
    lastPracticeDate: todayIsoDate(now),
    weaknessCounts: updatedWeaknesses,
    progress: {
      ...state.progress,
      [challengeId]: {
        challengeId,
        attempts: prev.attempts + 1,
        passedCount: prev.passedCount + (review.passed ? 1 : 0),
        lastScore: review.scorePct,
        bestScore: Math.max(prev.bestScore, review.scorePct),
        intervalDays: nextIntervalDays,
        nextDueAt: nextDue,
        lastReviewedAt: now.toISOString(),
        lastCodeByLang: {
          ...prev.lastCodeByLang,
          [language]: userCode,
        },
        lastWeaknessTags: review.weaknessTags,
      },
    },
  };
}
