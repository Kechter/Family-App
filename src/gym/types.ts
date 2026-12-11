export type ExerciseCategory = 'strength' | 'jointArmor' | 'mobility';

export type TrainingLocation = 'gym' | 'home' | 'bodyweight';

export type MuscleGroup =
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'ankle'
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'core'
  | 'fullBody';

export type ReadinessZone = 'peak' | 'ready' | 'moderate' | 'low' | 'rest';

export type ProgressionAction =
  | 'increaseWeight'
  | 'increaseReps'
  | 'maintainCurrent'
  | 'decreaseWeight';

export interface Exercise {
  id: string;
  name: string;
  category: ExerciseCategory;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  isUnilateral: boolean;
  requiresDumbbell: boolean;
  locations?: TrainingLocation[];
  notes: string;
  mobilityPairIds?: string[];
  isDefault: boolean;
}

export interface TemplateExercise {
  exerciseId: string;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number;
  startingWeightKg: number;
  tempoCode?: string;
  orderIndex: number;
  supersetGroupHint?: string;
  lastPerformance?: string;
  progressionNote?: string;
}

export type TemplateFocusArea = 'fullbody' | 'jump' | 'shoulder' | 'knee' | 'custom';

export interface WorkoutTemplate {
  id: string;
  name: string;
  description: string;
  focusArea: TemplateFocusArea;
  weekGroup: 'inseason' | 'weekA' | 'weekB' | 'custom';
  isDefault: boolean;
  warmUpMobilityIds: string[];
  cooldownMobilityIds: string[];
  exercises: TemplateExercise[];
}

export interface WorkoutSet {
  id: string;
  exerciseId: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  rpe?: number;
  completed: boolean;
  completedAt?: string;
}

export interface ActiveExerciseEntry {
  exerciseId: string;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number;
  tempoCode?: string;
  supersetGroupHint?: string;
  sets: WorkoutSet[];
}

export interface ActiveWorkout {
  id: string;
  templateId?: string;
  templateName: string;
  startedAt: string;
  readinessZone?: ReadinessZone;
  warmUpMobilityIds: string[];
  cooldownMobilityIds: string[];
  completedMobilityIds: string[];
  exercises: ActiveExerciseEntry[];
  notes: string;
}

export interface WorkoutSession {
  id: string;
  templateId?: string;
  templateName: string;
  date: string;
  durationSeconds: number;
  readinessScore?: number;
  readinessZone?: ReadinessZone;
  sets: WorkoutSet[];
  notes: string;
  totalVolumeKg: number;
}

export interface GarminExerciseSet {
  exerciseName: string;
  category: string;
  reps: number;
  weightKg: number;
}

export interface GarminActivity {
  activityId: string;
  name: string;
  type: string;
  startTime: string;
  durationMinutes: number;
  calories: number;
  avgHr?: number | null;
  trainingLoad?: number | null;
  exerciseSets?: GarminExerciseSet[];
}

export interface GarminReadinessData {
  score: number; // 0..100
  bodyBattery?: number; // 0..100
  bodyBatteryHigh?: number;
  bodyBatteryLow?: number;
  sleepScore?: number; // 0..100
  sleepHours?: number;
  restingHr?: number;
  hrvStatus?: 'balanced' | 'unbalanced' | 'low' | 'poor';
  hrvLastNight?: number;
  source?: 'manual' | 'garmin';
  updatedAt: string;
}

export interface GarminSyncSnapshot {
  readiness: GarminReadinessData | null;
  recentActivities: GarminActivity[];
  syncedAt: string;
}

export interface ProgressionRecommendation {
  action: ProgressionAction;
  prescribedWeightKg: number;
  prescribedReps: number;
  prescribedSets: number;
  reasoning: string;
}

export interface GymPreferences {
  defaultRestSeconds: number;
  soundEnabled: boolean;
  showRpe: boolean;
}

export interface DailyStretchItem {
  id: string;
  name: string;
  focusArea: string;
  durationSeconds: number;
  perSide: boolean;
  howTo: string;
}

export interface DailyStretchRoutine {
  date: string; // YYYY-MM-DD
  title: string;
  coachNote: string;
  totalMinutes: number;
  items: DailyStretchItem[];
  completedIds: string[];
}

export interface GymState {
  version: number;
  updatedAt: string;
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  activeWorkout: ActiveWorkout | null;
  readiness: GarminReadinessData | null;
  dailyStretch: DailyStretchRoutine | null;
  stretchCompletedDates: string[];
  likedStretches: string[];
  preferences: GymPreferences;
}
