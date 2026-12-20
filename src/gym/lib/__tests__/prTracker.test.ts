import { describe, expect, it } from 'vitest';
import type { WorkoutSession } from '../../types';
import { computeExercisePRs, estimate1RmKg } from '../prTracker';

describe('prTracker', () => {
  it('computes Epley 1RM accurately', () => {
    expect(estimate1RmKg(100, 1)).toBe(100);
    expect(estimate1RmKg(100, 6)).toBe(120);
    expect(estimate1RmKg(0, 10)).toBe(0);
  });

  it('tracks max weight, best est 1RM, and best set volume across completed sets only', () => {
    const sessions = [
      {
        id: 's1',
        date: '2026-12-10',
        sets: [
          { exerciseId: 'squat', weightKg: 80, reps: 8, completed: true },
          { exerciseId: 'squat', weightKg: 120, reps: 5, completed: false },
        ],
      },
      {
        id: 's2',
        date: '2026-12-18',
        sets: [{ exerciseId: 'squat', weightKg: 95, reps: 5, completed: true }],
      },
    ] as unknown as WorkoutSession[];

    const prs = computeExercisePRs(sessions);
    const squat = prs.get('squat');
    expect(squat).toBeDefined();
    expect(squat!.maxWeightKg).toBe(95);
    expect(squat!.bestEst1RmKg).toBe(estimate1RmKg(95, 5));
    expect(squat!.bestSetVolumeKg).toBe(640); // 80 * 8
    expect(squat!.achievedAt).toBe('2026-12-18');
  });
});
