import { PLATE_LOADING_CUES_DE, VALID_WEIGHTS } from '../data/defaultData';
import type {
  Exercise,
  ExerciseCategory,
  GarminActivity,
  GarminReadinessData,
  ProgressionRecommendation,
  ReadinessZone,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../types';

// ─── WEIGHT CALCULATOR ───────────────────────────────────────────────────────

export function formatWeight(weightKg: number): string {
  if (Number.isInteger(weightKg)) return String(weightKg);
  const rounded = Math.round(weightKg * 10) / 10;
  return String(rounded).replace('.', ',');
}

export function nextValidWeight(currentKg: number): number {
  if (currentKg < 20) {
    const idx = VALID_WEIGHTS.indexOf(currentKg);
    if (idx !== -1 && idx < VALID_WEIGHTS.length - 1) {
      return VALID_WEIGHTS[idx + 1];
    }
  }
  const stepped = Math.round((currentKg + 2.5) * 2) / 2;
  return Math.min(500, stepped);
}

export function previousValidWeight(currentKg: number): number {
  if (currentKg <= 0) return 0;
  if (currentKg <= 20) {
    const idx = VALID_WEIGHTS.indexOf(currentKg);
    if (idx > 0) {
      return VALID_WEIGHTS[idx - 1];
    }
  }
  const stepped = Math.round((currentKg - 2.5) * 2) / 2;
  return Math.max(0, stepped);
}

export function getPlateLoadingCue(weightKg: number): string {
  return PLATE_LOADING_CUES_DE[weightKg] ?? '';
}

// ─── GARMIN READINESS ────────────────────────────────────────────────────────

export function getReadinessZone(score: number): ReadinessZone {
  if (score >= 80) return 'peak';
  if (score >= 60) return 'ready';
  if (score >= 40) return 'moderate';
  if (score >= 20) return 'low';
  return 'rest';
}

export interface ReadinessZoneMeta {
  zone: ReadinessZone;
  label: string;
  shortAdvice: string;
  badgeClass: string;
  ringColor: string;
}

export function getReadinessMeta(score: number): ReadinessZoneMeta {
  const zone = getReadinessZone(score);
  switch (zone) {
    case 'peak':
      return {
        zone,
        label: 'Peak (Topform)',
        shortAdvice: 'Volle Intensität & aggressive Progression freigeschaltet.',
        badgeClass: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
        ringColor: '#10b981',
      };
    case 'ready':
      return {
        zone,
        label: 'Ready (Bereit)',
        shortAdvice: 'Standard-Workout & normale Progression.',
        badgeClass: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
        ringColor: '#0ea5e9',
      };
    case 'moderate':
      return {
        zone,
        label: 'Moderat',
        shortAdvice: 'Volumen −1 Satz je Übung, keine Gewichtserhöhung.',
        badgeClass: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
        ringColor: '#f59e0b',
      };
    case 'low':
      return {
        zone,
        label: 'Niedrig',
        shortAdvice: '60 % Sätze, Gewicht 1 Stufe runter + extra Mobility.',
        badgeClass: 'bg-orange-500/15 text-orange-700 border-orange-500/30',
        ringColor: '#f97316',
      };
    case 'rest':
      return {
        zone,
        label: 'Erholung',
        shortAdvice: 'Krafttraining pausieren – Fokus auf Mobility & Regeneration.',
        badgeClass: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
        ringColor: '#f43f5e',
      };
  }
}

export function isReadinessFresh(readiness: GarminReadinessData | null): boolean {
  if (!readiness) return false;
  const ageMs = Date.now() - new Date(readiness.updatedAt).getTime();
  return ageMs >= 0 && ageMs < 24 * 60 * 60 * 1000;
}

export function adaptTemplateForReadiness(
  template: WorkoutTemplate,
  readiness: GarminReadinessData | null,
): WorkoutTemplate {
  if (!readiness || !isReadinessFresh(readiness)) return template;
  const zone = getReadinessZone(readiness.score);

  if (zone === 'peak' || zone === 'ready') {
    return template;
  }

  if (zone === 'moderate') {
    return {
      ...template,
      exercises: template.exercises.map((ex) => ({
        ...ex,
        targetSets: Math.max(2, ex.targetSets - 1),
      })),
    };
  }

  if (zone === 'low') {
    const extraMobility = Array.from(
      new Set([
        ...template.warmUpMobilityIds,
        '90_90_hip_stretch',
        't_spine_rotation',
      ]),
    );
    return {
      ...template,
      warmUpMobilityIds: extraMobility,
      exercises: template.exercises.map((ex) => ({
        ...ex,
        targetSets: Math.max(2, Math.ceil(ex.targetSets * 0.6)),
        startingWeightKg: previousValidWeight(ex.startingWeightKg),
      })),
    };
  }

  // zone === 'rest': light mobility focus (keep 2 sets at reduced weight if user still trains)
  return {
    ...template,
    warmUpMobilityIds: Array.from(
      new Set([
        ...template.warmUpMobilityIds,
        ...template.cooldownMobilityIds,
        '90_90_hip_stretch',
        'couch_stretch',
        't_spine_rotation',
      ]),
    ),
    exercises: template.exercises.slice(0, 3).map((ex) => ({
      ...ex,
      targetSets: 2,
      startingWeightKg: previousValidWeight(ex.startingWeightKg),
    })),
  };
}

// ─── AUTO-PROGRESSION ENGINE ─────────────────────────────────────────────────

export interface ProgressionInput {
  currentWeightKg: number;
  lastSessionSets: Array<{ reps: number; rpe?: number; weightKg: number }>;
  targetRepsMin: number;
  targetRepsMax: number;
  targetSets: number;
  category: ExerciseCategory;
  readinessZone?: ReadinessZone;
}

export function computeProgression(input: ProgressionInput): ProgressionRecommendation {
  const {
    currentWeightKg,
    lastSessionSets,
    targetRepsMin,
    targetRepsMax,
    targetSets,
    category,
    readinessZone,
  } = input;

  if (readinessZone === 'rest') {
    return {
      action: 'maintainCurrent',
      prescribedWeightKg: currentWeightKg,
      prescribedReps: targetRepsMin,
      prescribedSets: targetSets,
      reasoning: 'Readiness im Erholungsbereich – heute nur locker halten.',
    };
  }

  if (lastSessionSets.length === 0) {
    return {
      action: 'maintainCurrent',
      prescribedWeightKg: currentWeightKg,
      prescribedReps: targetRepsMin,
      prescribedSets: targetSets,
      reasoning: 'Erste Einheit – Startgewicht & Basis-Wiederholungen.',
    };
  }

  const lastWeight = Math.max(...lastSessionSets.map((s) => s.weightKg));
  const avgReps =
    lastSessionSets.reduce((acc, s) => acc + s.reps, 0) / lastSessionSets.length;
  const rpeSets = lastSessionSets.filter((s) => typeof s.rpe === 'number');
  const avgRpe =
    rpeSets.length > 0
      ? rpeSets.reduce((acc, s) => acc + (s.rpe ?? 7.5), 0) / rpeSets.length
      : 7.5;

  const allAtMax = lastSessionSets.every((s) => s.reps >= targetRepsMax);
  const isJointArmor = category === 'jointArmor';
  const readinessBonus = readinessZone === 'peak' ? 0.5 : 0;
  const comfortableRpe = (isJointArmor ? 7.0 : 8.0) + readinessBonus;

  // Deload check
  if (avgRpe >= 9.5 && avgReps < targetRepsMin) {
    const prev = previousValidWeight(lastWeight);
    return {
      action: 'decreaseWeight',
      prescribedWeightKg: prev,
      prescribedReps: targetRepsMax,
      prescribedSets: targetSets,
      reasoning: `Hohe Belastung (RPE ${avgRpe.toFixed(1)}) unter Ziel-Reps – Deload auf ${formatWeight(prev)} kg.`,
    };
  }

  // Weight increase when all sets hit max reps comfortably
  if (allAtMax && avgRpe <= comfortableRpe) {
    if (readinessZone === 'moderate' || readinessZone === 'low') {
      return {
        action: 'maintainCurrent',
        prescribedWeightKg: lastWeight,
        prescribedReps: targetRepsMax,
        prescribedSets: targetSets,
        reasoning: `Ziel-Reps erreicht, aber Readiness ${readinessZone === 'moderate' ? 'moderat' : 'niedrig'} – Gewicht halten.`,
      };
    }
    const nextKg = nextValidWeight(lastWeight);
    return {
      action: 'increaseWeight',
      prescribedWeightKg: nextKg,
      prescribedReps: targetRepsMin,
      prescribedSets: targetSets,
      reasoning: `Alle Sätze am Maximum (${targetRepsMax} Reps) – steigern auf ${formatWeight(nextKg)} kg!`,
    };
  }

  // Rep progression
  if (avgReps < targetRepsMax && avgRpe <= comfortableRpe) {
    const nextReps = Math.min(Math.floor(avgReps) + 1, targetRepsMax);
    return {
      action: 'increaseReps',
      prescribedWeightKg: lastWeight,
      prescribedReps: nextReps,
      prescribedSets: targetSets,
      reasoning: `Gute Kontrolle – Ziel heute: ${nextReps} Reps bei ${formatWeight(lastWeight)} kg.`,
    };
  }

  return {
    action: 'maintainCurrent',
    prescribedWeightKg: lastWeight,
    prescribedReps: Math.max(targetRepsMin, Math.round(avgReps)),
    prescribedSets: targetSets,
    reasoning: `Gewicht (${formatWeight(lastWeight)} kg) festigen & Technik sauber halten.`,
  };
}

// ─── PR & PROGRESS ANALYTICS ─────────────────────────────────────────────────

export function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export interface ExercisePR {
  exerciseId: string;
  maxWeightKg: number;
  best1RM: number;
  maxVolumeSetKg: number;
  achievedAt: string;
}

export function computeExercisePRs(sessions: WorkoutSession[]): Record<string, ExercisePR> {
  const map: Record<string, ExercisePR> = {};
  for (const session of sessions) {
    for (const set of session.sets) {
      if (!set.completed || set.reps <= 0) continue;
      const e1rm = estimate1RM(set.weightKg, set.reps);
      const setVol = set.weightKg * set.reps;
      const existing = map[set.exerciseId];
      if (!existing) {
        map[set.exerciseId] = {
          exerciseId: set.exerciseId,
          maxWeightKg: set.weightKg,
          best1RM: e1rm,
          maxVolumeSetKg: setVol,
          achievedAt: session.date,
        };
      } else {
        if (set.weightKg > existing.maxWeightKg) {
          existing.maxWeightKg = set.weightKg;
          existing.achievedAt = session.date;
        }
        if (e1rm > existing.best1RM) {
          existing.best1RM = e1rm;
        }
        if (setVol > existing.maxVolumeSetKg) {
          existing.maxVolumeSetKg = setVol;
        }
      }
    }
  }
  return map;
}

export interface ExerciseProgressPoint {
  date: string;
  label: string;
  maxWeightKg: number;
  best1RM: number;
  totalVolumeKg: number;
}

export function getExerciseProgressSeries(
  sessions: WorkoutSession[],
  exerciseId: string,
): ExerciseProgressPoint[] {
  const sorted = [...sessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );
  const points: ExerciseProgressPoint[] = [];

  for (const session of sorted) {
    const sets = session.sets.filter(
      (s) => s.exerciseId === exerciseId && s.completed && s.reps > 0,
    );
    if (sets.length === 0) continue;
    const maxWeightKg = Math.max(...sets.map((s) => s.weightKg));
    const best1RM = Math.max(...sets.map((s) => estimate1RM(s.weightKg, s.reps)));
    const totalVolumeKg = Math.round(
      sets.reduce((acc, s) => acc + s.weightKg * s.reps, 0),
    );
    const d = new Date(session.date);
    const label = `${d.getDate()}.${d.getMonth() + 1}.`;
    points.push({ date: session.date, label, maxWeightKg, best1RM, totalVolumeKg });
  }
  return points;
}

export function getLastSessionSetsForExercise(
  sessions: WorkoutSession[],
  exerciseId: string,
): WorkoutSet[] {
  const sorted = [...sessions].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
  for (const session of sorted) {
    const matches = session.sets.filter(
      (s) => s.exerciseId === exerciseId && s.completed,
    );
    if (matches.length > 0) return matches;
  }
  return [];
}

// ─── GARMIN TCX EXPORT ───────────────────────────────────────────────────────

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportTemplateToTcx(
  template: WorkoutTemplate,
  exercises: Exercise[],
): string {
  const exMap = new Map(exercises.map((e) => [e.id, e.name]));
  const isoDate = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">',
    '  <Workouts>',
    '    <Workout Sport="Strength">',
    `      <Name>${escapeXml(template.name)}</Name>`,
    '      <StepList>',
  ];

  let stepId = 1;
  lines.push(
    '        <Step>',
    `          <StepId>${stepId++}</StepId>`,
    '          <Name>Warm-Up &amp; Mobility</Name>',
    '          <Intensity>Warmup</Intensity>',
    '          <Duration TimeSeconds="300"/>',
    '        </Step>',
  );

  for (const ex of template.exercises) {
    const exName = exMap.get(ex.exerciseId) ?? ex.exerciseId;
    for (let s = 1; s <= ex.targetSets; s++) {
      lines.push(
        '        <Step>',
        `          <StepId>${stepId++}</StepId>`,
        `          <Name>${escapeXml(exName)} Satz ${s}</Name>`,
        '          <Intensity>Active</Intensity>',
        `          <Reps>${ex.targetRepsMax}</Reps>`,
        `          <WeightKg>${ex.startingWeightKg}</WeightKg>`,
        '        </Step>',
        '        <Step>',
        `          <StepId>${stepId++}</StepId>`,
        '          <Name>Pause</Name>',
        '          <Intensity>Rest</Intensity>',
        '          <Duration TimeSeconds="90"/>',
        '        </Step>',
      );
    }
  }

  lines.push(
    '        <Step>',
    `          <StepId>${stepId++}</StepId>`,
    '          <Name>Cool-Down &amp; Mobility</Name>',
    '          <Intensity>Cooldown</Intensity>',
    '          <Duration TimeSeconds="300"/>',
    '        </Step>',
    '      </StepList>',
    `      <ScheduledOn>${isoDate}</ScheduledOn>`,
    '    </Workout>',
    '  </Workouts>',
    '</TrainingCenterDatabase>',
  );

  return lines.join('\n');
}

export function exportSessionToTcx(session: WorkoutSession): string {
  const isoStart = new Date(session.date).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const durationSec = session.durationSeconds > 0 ? session.durationSeconds : 3600;
  const estimatedCalories = Math.round((durationSec / 60) * 6.5);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">',
    '  <Activities>',
    '    <Activity Sport="Strength_Training">',
    `      <Id>${isoStart}</Id>`,
    `      <Lap StartTime="${isoStart}">`,
    `        <TotalTimeSeconds>${durationSec}</TotalTimeSeconds>`,
    '        <DistanceMeters>0.0</DistanceMeters>',
    `        <Calories>${estimatedCalories}</Calories>`,
    '        <Intensity>Active</Intensity>',
    '        <TriggerMethod>Manual</TriggerMethod>',
    `        <Notes>VolleyForge: ${escapeXml(session.templateName)} (${Math.round(session.totalVolumeKg)} kg Volumen)</Notes>`,
    '      </Lap>',
    '      <Creator>',
    '        <Name>VolleyForge Gym</Name>',
    '      </Creator>',
    '    </Activity>',
    '  </Activities>',
    '</TrainingCenterDatabase>',
  ].join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'application/xml'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── REST TIMER CHIME ────────────────────────────────────────────────────────

export function playTimerChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.15, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.26);
    });
  } catch {
    // Ignore audio errors on restricted devices
  }
}

// ─── GARMIN ↔ APP SESSION MERGING ────────────────────────────────────────────

export function isGarminStrengthActivity(activity: GarminActivity): boolean {
  const t = (activity.type || '').toLowerCase();
  const n = (activity.name || '').toLowerCase();
  if (
    t.includes('volleyball') ||
    t.includes('running') ||
    t.includes('cycling') ||
    t.includes('walking') ||
    t.includes('hiking') ||
    t.includes('swimming')
  ) {
    return false;
  }
  return (
    t.includes('strength') ||
    t.includes('fitness_equipment') ||
    t.includes('training') ||
    t.includes('gym') ||
    n.includes('kraft') ||
    n.includes('strength') ||
    n.includes('gym') ||
    n.includes('workout')
  );
}

function parseActivityTimeMs(raw: string): number {
  if (!raw) return 0;
  // Normalize Garmin "YYYY-MM-DD HH:MM:SS" to ISO-like string
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Matches each App WorkoutSession to the closest same-day Garmin strength
 * activity (1-to-1) so HR, calories, and training load appear directly on
 * the App workout card without double-counting the workout.
 */
export function matchGarminActivitiesToSessions(
  sessions: WorkoutSession[],
  garminActivities: GarminActivity[],
): {
  bySessionId: Map<string, GarminActivity>;
  matchedActivityIds: Set<string>;
} {
  const bySessionId = new Map<string, GarminActivity>();
  const matchedActivityIds = new Set<string>();
  const strengthActivities = garminActivities.filter(isGarminStrengthActivity);

  for (const session of sessions) {
    const sessionDay = session.date.slice(0, 10);
    if (!sessionDay) continue;
    const sessionMs = parseActivityTimeMs(session.date);

    let best: GarminActivity | null = null;
    let bestDiff = Infinity;

    for (const act of strengthActivities) {
      if (matchedActivityIds.has(act.activityId)) continue;
      if (act.startTime.slice(0, 10) !== sessionDay) continue;
      const diff = Math.abs(parseActivityTimeMs(act.startTime) - sessionMs);
      if (diff < bestDiff) {
        best = act;
        bestDiff = diff;
      }
    }

    if (best) {
      bySessionId.set(session.id, best);
      matchedActivityIds.add(best.activityId);
    }
  }

  return { bySessionId, matchedActivityIds };
}
