import type { FlashcardRecord, ReviewLog } from '../types/models';

export interface DailyStudyPlan {
  daysUntilExam: number;
  remainingNew: number;
  remainingMastery: number;
  recommendedNewPerDay: number;
  recommendedTotalPerDay: number;
  reviewsToday: number;
  dailyGoalProgressPct: number;
  onTrack: boolean;
}

/**
 * Computes how many calendar days remain until the target exam morning (09:00 local).
 */
export function computeDaysUntilExam(isoDate: string, now: Date = new Date()): number {
  const target = new Date(`${isoDate}T09:00:00`).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.max(0, Math.ceil((target - now.getTime()) / (24 * 60 * 60 * 1000)));
}

/**
 * Counts how many review log entries were recorded on the same local calendar day as `now`.
 * If `allowedCardIds` is provided, only reviews for those cards are counted.
 */
export function countReviewsToday(
  reviewLogs: ReviewLog[],
  allowedCardIds?: Set<string>,
  now: Date = new Date(),
): number {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  let count = 0;
  for (const log of reviewLogs) {
    if (allowedCardIds && !allowedCardIds.has(log.cardId)) continue;
    const dt = new Date(log.reviewedAt);
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) {
      count += 1;
    }
  }
  return count;
}

/**
 * Calculates a realistic daily study pacing plan so the learner reaches full mastery
 * with a 2-day buffer before the exam date (when >= 4 days remain).
 */
export function computeDailyStudyPlan(
  cards: FlashcardRecord[],
  reviewLogs: ReviewLog[],
  examIsoDate: string,
  now: Date = new Date(),
): DailyStudyPlan {
  const active = cards.filter((c) => !c.suspended);
  const activeIds = new Set(active.map((c) => c.id));
  const daysUntilExam = computeDaysUntilExam(examIsoDate, now);

  const remainingNew = active.filter((c) => c.reps === 0).length;
  const remainingMastery = active.filter((c) => c.reps < 2).length;
  const dueNow = active.filter((c) => new Date(c.dueAt).getTime() <= now.getTime()).length;
  const reviewsToday = countReviewsToday(reviewLogs, activeIds, now);

  // Reserve 2 final review days when enough time remains
  const learningDays = daysUntilExam >= 4 ? daysUntilExam - 2 : Math.max(1, daysUntilExam);
  const recommendedNewPerDay =
    remainingNew === 0 ? 0 : Math.max(1, Math.ceil(remainingNew / learningDays));

  // Total daily target = new cards + spaced-repetition reviews (at least enough to finish mastery on time)
  const masteryPace =
    remainingMastery === 0 ? 0 : Math.ceil((remainingMastery * 2) / Math.max(1, daysUntilExam));
  const recommendedTotalPerDay =
    active.length === 0
      ? 0
      : Math.max(
          recommendedNewPerDay,
          masteryPace,
          Math.min(dueNow, Math.max(15, recommendedNewPerDay * 2)),
        );

  const dailyGoalProgressPct =
    recommendedTotalPerDay === 0
      ? 100
      : Math.min(100, Math.round((reviewsToday / recommendedTotalPerDay) * 100));

  const onTrack =
    remainingMastery === 0 ||
    reviewsToday >= recommendedTotalPerDay ||
    (daysUntilExam > 0 && recommendedNewPerDay <= 20);

  return {
    daysUntilExam,
    remainingNew,
    remainingMastery,
    recommendedNewPerDay,
    recommendedTotalPerDay,
    reviewsToday,
    dailyGoalProgressPct,
    onTrack,
  };
}

/**
 * Standard German university exam grading scale (1,0 to 5,0).
 */
export function calculateGermanGrade(percentage: number): string {
  if (percentage >= 95) return '1,0';
  if (percentage >= 90) return '1,3';
  if (percentage >= 85) return '1,7';
  if (percentage >= 80) return '2,0';
  if (percentage >= 75) return '2,3';
  if (percentage >= 70) return '2,7';
  if (percentage >= 65) return '3,0';
  if (percentage >= 60) return '3,3';
  if (percentage >= 55) return '3,7';
  if (percentage >= 50) return '4,0';
  return '5,0';
}
