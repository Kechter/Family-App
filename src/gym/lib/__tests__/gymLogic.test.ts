import { describe, expect, it } from 'vitest';
import { DEFAULT_EXERCISES, DEFAULT_TEMPLATES } from '../../data/defaultData';
import {
  adaptTemplateForReadiness,
  computeExercisePRs,
  computeProgression,
  estimate1RM,
  exportSessionToTcx,
  exportTemplateToTcx,
  matchGarminActivitiesToSessions,
  nextValidWeight,
  previousValidWeight,
} from '../gymLogic';
import type { WorkoutSession } from '../../types';

describe('gymLogic', () => {
  it('steps dumbbell and gym weights accurately', () => {
    expect(nextValidWeight(10)).toBe(11);
    expect(nextValidWeight(60)).toBe(62.5);
    expect(previousValidWeight(11)).toBe(10);
    expect(previousValidWeight(0)).toBe(0);
  });

  it('adapts templates for moderate and low readiness', () => {
    const base = DEFAULT_TEMPLATES[0];
    const moderate = adaptTemplateForReadiness(base, {
      score: 50,
      updatedAt: new Date().toISOString(),
    });
    expect(moderate.exercises[0].targetSets).toBe(Math.max(2, base.exercises[0].targetSets - 1));

    const low = adaptTemplateForReadiness(base, {
      score: 25,
      updatedAt: new Date().toISOString(),
    });
    expect(low.exercises[2].startingWeightKg).toBeLessThan(base.exercises[2].startingWeightKg);
  });

  it('computes auto-progression and respects readiness gates', () => {
    const recUp = computeProgression({
      currentWeightKg: 60,
      lastSessionSets: [
        { reps: 8, rpe: 7, weightKg: 60 },
        { reps: 8, rpe: 7, weightKg: 60 },
      ],
      targetRepsMin: 6,
      targetRepsMax: 8,
      targetSets: 3,
      category: 'strength',
      readinessZone: 'ready',
    });
    expect(recUp.action).toBe('increaseWeight');
    expect(recUp.prescribedWeightKg).toBe(62.5);

    const recBlocked = computeProgression({
      currentWeightKg: 60,
      lastSessionSets: [
        { reps: 8, rpe: 7, weightKg: 60 },
        { reps: 8, rpe: 7, weightKg: 60 },
      ],
      targetRepsMin: 6,
      targetRepsMax: 8,
      targetSets: 3,
      category: 'strength',
      readinessZone: 'moderate',
    });
    expect(recBlocked.action).toBe('maintainCurrent');
    expect(recBlocked.prescribedWeightKg).toBe(60);
  });

  it('calculates 1RM, PRs, and Garmin TCX XML exports', () => {
    expect(estimate1RM(100, 1)).toBe(100);
    expect(estimate1RM(60, 10)).toBe(80);

    const session: WorkoutSession = {
      id: 's1',
      templateName: 'Test Workout',
      date: '2026-12-10T10:00:00.000Z',
      durationSeconds: 2400,
      sets: [
        {
          id: 'set1',
          exerciseId: 'barbell_squat',
          setNumber: 1,
          weightKg: 80,
          reps: 6,
          completed: true,
        },
      ],
      notes: '',
      totalVolumeKg: 480,
    };

    const prs = computeExercisePRs([session]);
    expect(prs.barbell_squat.maxWeightKg).toBe(80);

    const tplTcx = exportTemplateToTcx(DEFAULT_TEMPLATES[0], DEFAULT_EXERCISES);
    expect(tplTcx).toContain('<TrainingCenterDatabase');
    expect(tplTcx).toContain('<Workout Sport="Strength">');

    const sessTcx = exportSessionToTcx(session);
    expect(sessTcx).toContain('<Activity Sport="Strength_Training">');
  });

  it('merges same-day Garmin strength activities onto App sessions without matching volleyball', () => {
    const session: WorkoutSession = {
      id: 's_today',
      templateName: 'KI-Plan Home',
      date: '2026-12-11T17:30:00.000Z',
      durationSeconds: 2700,
      sets: [],
      notes: '',
      totalVolumeKg: 2400,
    };

    const { bySessionId, matchedActivityIds } = matchGarminActivitiesToSessions(
      [session],
      [
        {
          activityId: 'g_vb',
          name: 'Volleyball',
          type: 'volleyball',
          startTime: '2026-12-11 19:30:00',
          durationMinutes: 90,
          calories: 650,
          avgHr: 145,
        },
        {
          activityId: 'g_str',
          name: 'Krafttraining',
          type: 'strength_training',
          startTime: '2026-12-11 17:32:00',
          durationMinutes: 46,
          calories: 320,
          avgHr: 128,
          trainingLoad: 42,
        },
      ],
    );

    expect(bySessionId.get('s_today')?.activityId).toBe('g_str');
    expect(bySessionId.get('s_today')?.avgHr).toBe(128);
    expect(matchedActivityIds.has('g_str')).toBe(true);
    expect(matchedActivityIds.has('g_vb')).toBe(false);
  });
});
