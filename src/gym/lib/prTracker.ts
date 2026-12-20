import type { WorkoutSession } from '../types';

export interface ExercisePR {
  exerciseId: string;
  maxWeightKg: number;
  bestEst1RmKg: number;
  bestSetVolumeKg: number;
  achievedAt: string;
}

/**
 * Estimates 1-Rep Max using the Epley formula: weight * (1 + reps / 30).
 */
export function estimate1RmKg(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps <= 0) {
    return 0;
  }
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

/**
 * Computes all-time personal records per exercise across completed workout sessions.
 */
export function computeExercisePRs(sessions: WorkoutSession[]): Map<string, ExercisePR> {
  const prs = new Map<string, ExercisePR>();

  for (const session of sessions) {
    const date = session.date ?? '';
    for (const set of session.sets ?? []) {
      if (!set.completed) continue;
      const w = Number(set.weightKg) || 0;
      const r = Number(set.reps) || 0;
      if (w <= 0 || r <= 0) continue;

      const est1Rm = estimate1RmKg(w, r);
      const vol = Math.round(w * r * 10) / 10;
      const prev = prs.get(set.exerciseId);

      if (!prev) {
        prs.set(set.exerciseId, {
          exerciseId: set.exerciseId,
          maxWeightKg: w,
          bestEst1RmKg: est1Rm,
          bestSetVolumeKg: vol,
          achievedAt: date,
        });
      } else {
        if (w > prev.maxWeightKg) prev.maxWeightKg = w;
        if (est1Rm > prev.bestEst1RmKg) {
          prev.bestEst1RmKg = est1Rm;
          prev.achievedAt = date;
        }
        if (vol > prev.bestSetVolumeKg) prev.bestSetVolumeKg = vol;
      }
    }
  }

  return prs;
}
