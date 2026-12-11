import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useFamily } from '../../family/FamilyContext';
import { DEFAULT_EXERCISES } from '../data/defaultData';
import {
  adaptTemplateForReadiness,
  computeProgression,
  getLastSessionSetsForExercise,
  getReadinessZone,
  isReadinessFresh,
  playTimerChime,
} from '../lib/gymLogic';
import {
  loadLocalGymState,
  pullCloudGymState,
  pullGarminSyncSnapshot,
  pushCloudGymState,
  saveLocalGymState,
} from '../lib/storage';
import type {
  ActiveExerciseEntry,
  ActiveWorkout,
  DailyStretchRoutine,
  Exercise,
  GarminActivity,
  GarminReadinessData,
  GymPreferences,
  GymState,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../types';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface GymContextValue {
  state: GymState;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  garminActivities: GarminActivity[];
  garminSyncedAt: string | null;
  refreshGarminSync: () => Promise<void>;
  restSecondsLeft: number;
  restTimerTotal: number;
  startRestTimer: (seconds?: number) => void;
  adjustRestTimer: (deltaSeconds: number) => void;
  stopRestTimer: () => void;
  setReadiness: (data: Omit<GarminReadinessData, 'updatedAt'>) => void;
  clearReadiness: () => void;
  startWorkoutFromTemplate: (template: WorkoutTemplate, useReadinessAdapt?: boolean) => void;
  startFreeWorkout: (name?: string) => void;
  toggleMobilityItem: (exerciseId: string) => void;
  updateSet: (exerciseIdx: number, setId: string, patch: Partial<WorkoutSet>) => void;
  toggleSetCompleted: (exerciseIdx: number, setId: string) => void;
  addSetToExercise: (exerciseIdx: number) => void;
  removeSetFromExercise: (exerciseIdx: number, setId: string) => void;
  addExerciseToActiveWorkout: (exerciseId: string) => void;
  removeExerciseFromActiveWorkout: (exerciseIdx: number) => void;
  updateActiveWorkoutNotes: (notes: string) => void;
  finishActiveWorkout: () => WorkoutSession | null;
  discardActiveWorkout: () => void;
  saveTemplate: (template: WorkoutTemplate) => void;
  deleteTemplate: (templateId: string) => void;
  saveExercise: (exercise: Exercise) => void;
  deleteExercise: (exerciseId: string) => void;
  restoreDefaultExercises: () => void;
  deleteSession: (sessionId: string) => void;
  setDailyStretch: (routine: DailyStretchRoutine) => void;
  toggleDailyStretchItem: (itemId: string) => void;
  toggleLikeStretch: (stretchName: string) => void;
  updatePreferences: (patch: Partial<GymPreferences>) => void;
  syncNow: () => Promise<void>;
  importStateJson: (jsonText: string) => { ok: boolean; error?: string };
}

const GymContext = createContext<GymContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const GymProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isDemoMode } = useFamily();
  const [state, setState] = useState<GymState>(() => loadLocalGymState());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(isDemoMode ? 'offline' : 'idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [garminActivities, setGarminActivities] = useState<GarminActivity[]>([]);
  const [garminSyncedAt, setGarminSyncedAt] = useState<string | null>(null);

  // Rest timer state
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [restTimerTotal, setRestTimerTotal] = useState(90);

  const pushTimeoutRef = useRef<number | null>(null);
  const didInitialPullRef = useRef(false);

  const commitState = useCallback((updater: (prev: GymState) => GymState) => {
    setState((prev) => {
      const next: GymState = {
        ...updater(prev),
        updatedAt: new Date().toISOString(),
      };
      saveLocalGymState(next);
      return next;
    });
  }, []);

  const applyGarminSnapshot = useCallback(
    async (userId: string) => {
      const snap = await pullGarminSyncSnapshot(userId);
      if (!snap) return;
      setGarminActivities(snap.recentActivities);
      setGarminSyncedAt(snap.syncedAt);
      if (snap.readiness) {
        const garminReadiness = snap.readiness;
        setState((local) => {
          const localTime = local.readiness
            ? new Date(local.readiness.updatedAt).getTime()
            : 0;
          const garminTime = new Date(garminReadiness.updatedAt).getTime();
          if (garminTime >= localTime || local.readiness?.source === 'garmin') {
            const next = { ...local, readiness: garminReadiness };
            saveLocalGymState(next);
            return next;
          }
          return local;
        });
      }
    },
    [],
  );

  const refreshGarminSync = useCallback(async () => {
    if (isDemoMode || !currentUser) return;
    await applyGarminSnapshot(currentUser.id);
  }, [isDemoMode, currentUser, applyGarminSnapshot]);

  // Initial cloud pull on mount (when Supabase is connected & user is admin)
  useEffect(() => {
    if (isDemoMode || !currentUser || didInitialPullRef.current) return;
    didInitialPullRef.current = true;
    let cancelled = false;

    const run = async () => {
      setSyncStatus('syncing');
      const [remote] = await Promise.all([
        pullCloudGymState(currentUser.id),
        applyGarminSnapshot(currentUser.id),
      ]);
      if (cancelled) return;
      if (remote) {
        setState((local) => {
          const localTime = new Date(local.updatedAt).getTime();
          const remoteTime = new Date(remote.updatedAt).getTime();
          const useRemote =
            remoteTime > localTime ||
            (local.sessions.length === 0 && remote.sessions.length > 0);
          if (useRemote) {
            // Preserve fresher Garmin readiness if already applied
            const mergedReadiness =
              local.readiness?.source === 'garmin' &&
              (!remote.readiness ||
                new Date(local.readiness.updatedAt).getTime() >
                  new Date(remote.readiness.updatedAt).getTime())
                ? local.readiness
                : remote.readiness;
            const merged = { ...remote, readiness: mergedReadiness };
            saveLocalGymState(merged);
            return merged;
          }
          return local;
        });
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      } else {
        setSyncStatus('idle');
      }
    };
    void run();

    return () => {
      cancelled = true;
    };
  }, [currentUser, isDemoMode, applyGarminSnapshot]);

  // Debounced auto-push on state changes
  useEffect(() => {
    if (isDemoMode || !currentUser || !didInitialPullRef.current) return;
    if (pushTimeoutRef.current) window.clearTimeout(pushTimeoutRef.current);

    pushTimeoutRef.current = window.setTimeout(async () => {
      setSyncStatus('syncing');
      const res = await pushCloudGymState(currentUser.id, state);
      if (res.ok) {
        setSyncStatus('synced');
        setSyncError(null);
        setLastSyncedAt(new Date().toISOString());
      } else {
        setSyncStatus('error');
        setSyncError(res.error ?? 'Sync fehlgeschlagen');
      }
    }, 1500);

    return () => {
      if (pushTimeoutRef.current) window.clearTimeout(pushTimeoutRef.current);
    };
  }, [state, currentUser, isDemoMode]);

  // Rest timer countdown
  useEffect(() => {
    if (restSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setRestSecondsLeft((prev) => {
        if (prev <= 1) {
          if (state.preferences.soundEnabled) {
            playTimerChime();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restSecondsLeft, state.preferences.soundEnabled]);

  const startRestTimer = useCallback(
    (seconds?: number) => {
      const dur = seconds ?? state.preferences.defaultRestSeconds;
      setRestTimerTotal(dur);
      setRestSecondsLeft(dur);
    },
    [state.preferences.defaultRestSeconds],
  );

  const adjustRestTimer = useCallback((deltaSeconds: number) => {
    setRestSecondsLeft((prev) => Math.max(0, prev + deltaSeconds));
  }, []);

  const stopRestTimer = useCallback(() => {
    setRestSecondsLeft(0);
  }, []);

  const setReadiness = useCallback(
    (data: Omit<GarminReadinessData, 'updatedAt'>) => {
      commitState((prev) => ({
        ...prev,
        readiness: {
          ...data,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [commitState],
  );

  const clearReadiness = useCallback(() => {
    commitState((prev) => ({ ...prev, readiness: null }));
  }, [commitState]);

  const startWorkoutFromTemplate = useCallback(
    (template: WorkoutTemplate, useReadinessAdapt = true) => {
      const freshReadiness = isReadinessFresh(state.readiness) ? state.readiness : null;
      const effectiveTemplate = useReadinessAdapt
        ? adaptTemplateForReadiness(template, freshReadiness)
        : template;
      const zone = freshReadiness ? getReadinessZone(freshReadiness.score) : undefined;
      const exMap = new Map(state.exercises.map((e) => [e.id, e]));

      const entries: ActiveExerciseEntry[] = effectiveTemplate.exercises.map((te) => {
        const ex = exMap.get(te.exerciseId);
        const lastSets = getLastSessionSetsForExercise(state.sessions, te.exerciseId);
        const rec = computeProgression({
          currentWeightKg: te.startingWeightKg,
          lastSessionSets: lastSets,
          targetRepsMin: te.targetRepsMin,
          targetRepsMax: te.targetRepsMax,
          targetSets: te.targetSets,
          category: ex?.category ?? 'strength',
          readinessZone: zone,
        });

        const sets: WorkoutSet[] = Array.from({ length: te.targetSets }, (_, i) => ({
          id: makeId('set'),
          exerciseId: te.exerciseId,
          setNumber: i + 1,
          weightKg: rec.prescribedWeightKg,
          reps: rec.prescribedReps,
          completed: false,
        }));

        return {
          exerciseId: te.exerciseId,
          targetSets: te.targetSets,
          targetRepsMin: te.targetRepsMin,
          targetRepsMax: te.targetRepsMax,
          tempoCode: te.tempoCode,
          supersetGroupHint: te.supersetGroupHint,
          sets,
        };
      });

      const active: ActiveWorkout = {
        id: makeId('wo'),
        templateId: template.id,
        templateName: template.name,
        startedAt: new Date().toISOString(),
        readinessZone: zone,
        warmUpMobilityIds: effectiveTemplate.warmUpMobilityIds,
        cooldownMobilityIds: effectiveTemplate.cooldownMobilityIds,
        completedMobilityIds: [],
        exercises: entries,
        notes: '',
      };

      commitState((prev) => ({ ...prev, activeWorkout: active }));
    },
    [state.exercises, state.readiness, state.sessions, commitState],
  );

  const startFreeWorkout = useCallback(
    (name = 'Freies Workout') => {
      const freshReadiness = isReadinessFresh(state.readiness) ? state.readiness : null;
      const active: ActiveWorkout = {
        id: makeId('wo'),
        templateName: name,
        startedAt: new Date().toISOString(),
        readinessZone: freshReadiness ? getReadinessZone(freshReadiness.score) : undefined,
        warmUpMobilityIds: [],
        cooldownMobilityIds: [],
        completedMobilityIds: [],
        exercises: [],
        notes: '',
      };
      commitState((prev) => ({ ...prev, activeWorkout: active }));
    },
    [state.readiness, commitState],
  );

  const toggleMobilityItem = useCallback(
    (exerciseId: string) => {
      commitState((prev) => {
        if (!prev.activeWorkout) return prev;
        const exists = prev.activeWorkout.completedMobilityIds.includes(exerciseId);
        const completedMobilityIds = exists
          ? prev.activeWorkout.completedMobilityIds.filter((id) => id !== exerciseId)
          : [...prev.activeWorkout.completedMobilityIds, exerciseId];
        return {
          ...prev,
          activeWorkout: { ...prev.activeWorkout, completedMobilityIds },
        };
      });
    },
    [commitState],
  );

  const updateSet = useCallback(
    (exerciseIdx: number, setId: string, patch: Partial<WorkoutSet>) => {
      commitState((prev) => {
        if (!prev.activeWorkout) return prev;
        const exercises = prev.activeWorkout.exercises.map((entry, idx) => {
          if (idx !== exerciseIdx) return entry;
          return {
            ...entry,
            sets: entry.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
          };
        });
        return { ...prev, activeWorkout: { ...prev.activeWorkout, exercises } };
      });
    },
    [commitState],
  );

  const toggleSetCompleted = useCallback(
    (exerciseIdx: number, setId: string) => {
      let becameCompleted = false;
      commitState((prev) => {
        if (!prev.activeWorkout) return prev;
        const exercises = prev.activeWorkout.exercises.map((entry, idx) => {
          if (idx !== exerciseIdx) return entry;
          return {
            ...entry,
            sets: entry.sets.map((s) => {
              if (s.id !== setId) return s;
              const nextCompleted = !s.completed;
              becameCompleted = nextCompleted;
              return {
                ...s,
                completed: nextCompleted,
                completedAt: nextCompleted ? new Date().toISOString() : undefined,
              };
            }),
          };
        });
        return { ...prev, activeWorkout: { ...prev.activeWorkout, exercises } };
      });
      if (becameCompleted) {
        startRestTimer();
      }
    },
    [commitState, startRestTimer],
  );

  const addSetToExercise = useCallback(
    (exerciseIdx: number) => {
      commitState((prev) => {
        if (!prev.activeWorkout) return prev;
        const exercises = prev.activeWorkout.exercises.map((entry, idx) => {
          if (idx !== exerciseIdx) return entry;
          const last = entry.sets[entry.sets.length - 1];
          const nextSet: WorkoutSet = {
            id: makeId('set'),
            exerciseId: entry.exerciseId,
            setNumber: entry.sets.length + 1,
            weightKg: last?.weightKg ?? 0,
            reps: last?.reps ?? entry.targetRepsMin,
            completed: false,
          };
          return { ...entry, sets: [...entry.sets, nextSet] };
        });
        return { ...prev, activeWorkout: { ...prev.activeWorkout, exercises } };
      });
    },
    [commitState],
  );

  const removeSetFromExercise = useCallback(
    (exerciseIdx: number, setId: string) => {
      commitState((prev) => {
        if (!prev.activeWorkout) return prev;
        const exercises = prev.activeWorkout.exercises.map((entry, idx) => {
          if (idx !== exerciseIdx) return entry;
          const remaining = entry.sets
            .filter((s) => s.id !== setId)
            .map((s, i) => ({ ...s, setNumber: i + 1 }));
          return { ...entry, sets: remaining };
        });
        return { ...prev, activeWorkout: { ...prev.activeWorkout, exercises } };
      });
    },
    [commitState],
  );

  const addExerciseToActiveWorkout = useCallback(
    (exerciseId: string) => {
      commitState((prev) => {
        if (!prev.activeWorkout) return prev;
        const lastSets = getLastSessionSetsForExercise(prev.sessions, exerciseId);
        const startWeight = lastSets[0]?.weightKg ?? 10;
        const startReps = lastSets[0]?.reps ?? 10;
        const entry: ActiveExerciseEntry = {
          exerciseId,
          targetSets: 3,
          targetRepsMin: 8,
          targetRepsMax: 12,
          sets: Array.from({ length: 3 }, (_, i) => ({
            id: makeId('set'),
            exerciseId,
            setNumber: i + 1,
            weightKg: startWeight,
            reps: startReps,
            completed: false,
          })),
        };
        return {
          ...prev,
          activeWorkout: {
            ...prev.activeWorkout,
            exercises: [...prev.activeWorkout.exercises, entry],
          },
        };
      });
    },
    [commitState],
  );

  const removeExerciseFromActiveWorkout = useCallback(
    (exerciseIdx: number) => {
      commitState((prev) => {
        if (!prev.activeWorkout) return prev;
        return {
          ...prev,
          activeWorkout: {
            ...prev.activeWorkout,
            exercises: prev.activeWorkout.exercises.filter((_, i) => i !== exerciseIdx),
          },
        };
      });
    },
    [commitState],
  );

  const updateActiveWorkoutNotes = useCallback(
    (notes: string) => {
      commitState((prev) => {
        if (!prev.activeWorkout) return prev;
        return { ...prev, activeWorkout: { ...prev.activeWorkout, notes } };
      });
    },
    [commitState],
  );

  const finishActiveWorkout = useCallback((): WorkoutSession | null => {
    const active = state.activeWorkout;
    if (!active) return null;

    const completedSets = active.exercises.flatMap((e) =>
      e.sets.filter((s) => s.completed),
    );
    const durationSeconds = Math.max(
      60,
      Math.round((Date.now() - new Date(active.startedAt).getTime()) / 1000),
    );
    const totalVolumeKg = completedSets.reduce(
      (acc, s) => acc + s.weightKg * s.reps,
      0,
    );

    const session: WorkoutSession = {
      id: makeId('sess'),
      templateId: active.templateId,
      templateName: active.templateName,
      date: new Date().toISOString(),
      durationSeconds,
      readinessScore: isReadinessFresh(state.readiness)
        ? state.readiness?.score
        : undefined,
      readinessZone: active.readinessZone,
      sets: completedSets,
      notes: active.notes,
      totalVolumeKg: Math.round(totalVolumeKg),
    };

    stopRestTimer();
    commitState((prev) => ({
      ...prev,
      activeWorkout: null,
      sessions: [session, ...prev.sessions],
    }));
    return session;
  }, [state.activeWorkout, state.readiness, commitState, stopRestTimer]);

  const discardActiveWorkout = useCallback(() => {
    stopRestTimer();
    commitState((prev) => ({ ...prev, activeWorkout: null }));
  }, [commitState, stopRestTimer]);

  const saveTemplate = useCallback(
    (template: WorkoutTemplate) => {
      commitState((prev) => {
        const exists = prev.templates.some((t) => t.id === template.id);
        const templates = exists
          ? prev.templates.map((t) => (t.id === template.id ? template : t))
          : [template, ...prev.templates];
        return { ...prev, templates };
      });
    },
    [commitState],
  );

  const deleteTemplate = useCallback(
    (templateId: string) => {
      commitState((prev) => ({
        ...prev,
        templates: prev.templates.filter((t) => t.id !== templateId),
      }));
    },
    [commitState],
  );

  const saveExercise = useCallback(
    (exercise: Exercise) => {
      commitState((prev) => {
        const exists = prev.exercises.some((e) => e.id === exercise.id);
        const exercises = exists
          ? prev.exercises.map((e) => (e.id === exercise.id ? exercise : e))
          : [exercise, ...prev.exercises];
        return { ...prev, exercises };
      });
    },
    [commitState],
  );

  const deleteExercise = useCallback(
    (exerciseId: string) => {
      commitState((prev) => ({
        ...prev,
        exercises: prev.exercises.filter((e) => e.id !== exerciseId),
      }));
    },
    [commitState],
  );

  const restoreDefaultExercises = useCallback(() => {
    commitState((prev) => {
      const existingIds = new Set(prev.exercises.map((e) => e.id));
      const missing = DEFAULT_EXERCISES.filter((e) => !existingIds.has(e.id));
      if (missing.length === 0) return prev;
      return {
        ...prev,
        exercises: [...prev.exercises, ...missing],
      };
    });
  }, [commitState]);

  const deleteSession = useCallback(
    (sessionId: string) => {
      commitState((prev) => ({
        ...prev,
        sessions: prev.sessions.filter((s) => s.id !== sessionId),
      }));
    },
    [commitState],
  );

  const setDailyStretch = useCallback(
    (routine: DailyStretchRoutine) => {
      commitState((prev) => ({ ...prev, dailyStretch: routine }));
    },
    [commitState],
  );

  const toggleDailyStretchItem = useCallback(
    (itemId: string) => {
      commitState((prev) => {
        if (!prev.dailyStretch) return prev;
        const exists = prev.dailyStretch.completedIds.includes(itemId);
        const completedIds = exists
          ? prev.dailyStretch.completedIds.filter((id) => id !== itemId)
          : [...prev.dailyStretch.completedIds, itemId];
        const allDone =
          prev.dailyStretch.items.length > 0 &&
          completedIds.length >= prev.dailyStretch.items.length;
        const dateKey = prev.dailyStretch.date;
        const stretchCompletedDates = allDone
          ? Array.from(new Set([dateKey, ...prev.stretchCompletedDates]))
          : prev.stretchCompletedDates;
        return {
          ...prev,
          dailyStretch: { ...prev.dailyStretch, completedIds },
          stretchCompletedDates,
        };
      });
    },
    [commitState],
  );

  const toggleLikeStretch = useCallback(
    (stretchName: string) => {
      const clean = stretchName.trim();
      if (!clean) return;
      commitState((prev) => {
        const exists = prev.likedStretches.includes(clean);
        const likedStretches = exists
          ? prev.likedStretches.filter((s) => s !== clean)
          : [clean, ...prev.likedStretches];
        return { ...prev, likedStretches };
      });
    },
    [commitState],
  );

  const updatePreferences = useCallback(
    (patch: Partial<GymPreferences>) => {
      commitState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...patch },
      }));
    },
    [commitState],
  );

  const syncNow = useCallback(async () => {
    if (isDemoMode || !currentUser) {
      setSyncStatus('offline');
      return;
    }
    setSyncStatus('syncing');
    const res = await pushCloudGymState(currentUser.id, state);
    if (res.ok) {
      setSyncStatus('synced');
      setSyncError(null);
      setLastSyncedAt(new Date().toISOString());
    } else {
      setSyncStatus('error');
      setSyncError(res.error ?? 'Sync fehlgeschlagen');
    }
  }, [currentUser, isDemoMode, state]);

  const importStateJson = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<GymState>;
        if (!Array.isArray(parsed.sessions) && !Array.isArray(parsed.templates)) {
          return { ok: false, error: 'Ungültiges Backup-Format.' };
        }
        commitState((prev) => ({
          ...prev,
          exercises:
            Array.isArray(parsed.exercises) && parsed.exercises.length > 0
              ? parsed.exercises
              : prev.exercises,
          templates:
            Array.isArray(parsed.templates) && parsed.templates.length > 0
              ? parsed.templates
              : prev.templates,
          sessions: Array.isArray(parsed.sessions) ? parsed.sessions : prev.sessions,
          readiness: parsed.readiness ?? prev.readiness,
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'JSON konnte nicht gelesen werden.' };
      }
    },
    [commitState],
  );

  const value = useMemo<GymContextValue>(
    () => ({
      state,
      syncStatus,
      syncError,
      lastSyncedAt,
      garminActivities,
      garminSyncedAt,
      refreshGarminSync,
      restSecondsLeft,
      restTimerTotal,
      startRestTimer,
      adjustRestTimer,
      stopRestTimer,
      setReadiness,
      clearReadiness,
      startWorkoutFromTemplate,
      startFreeWorkout,
      toggleMobilityItem,
      updateSet,
      toggleSetCompleted,
      addSetToExercise,
      removeSetFromExercise,
      addExerciseToActiveWorkout,
      removeExerciseFromActiveWorkout,
      updateActiveWorkoutNotes,
      finishActiveWorkout,
      discardActiveWorkout,
      saveTemplate,
      deleteTemplate,
      saveExercise,
      deleteExercise,
      restoreDefaultExercises,
      deleteSession,
      setDailyStretch,
      toggleDailyStretchItem,
      toggleLikeStretch,
      updatePreferences,
      syncNow,
      importStateJson,
    }),
    [
      state,
      syncStatus,
      syncError,
      lastSyncedAt,
      garminActivities,
      garminSyncedAt,
      refreshGarminSync,
      restSecondsLeft,
      restTimerTotal,
      startRestTimer,
      adjustRestTimer,
      stopRestTimer,
      setReadiness,
      clearReadiness,
      startWorkoutFromTemplate,
      startFreeWorkout,
      toggleMobilityItem,
      updateSet,
      toggleSetCompleted,
      addSetToExercise,
      removeSetFromExercise,
      addExerciseToActiveWorkout,
      removeExerciseFromActiveWorkout,
      updateActiveWorkoutNotes,
      finishActiveWorkout,
      discardActiveWorkout,
      saveTemplate,
      deleteTemplate,
      saveExercise,
      deleteExercise,
      restoreDefaultExercises,
      deleteSession,
      setDailyStretch,
      toggleDailyStretchItem,
      toggleLikeStretch,
      updatePreferences,
      syncNow,
      importStateJson,
    ],
  );

  return <GymContext.Provider value={value}>{children}</GymContext.Provider>;
};

export function useGym(): GymContextValue {
  const ctx = useContext(GymContext);
  if (!ctx) throw new Error('useGym must be used within GymProvider');
  return ctx;
}
