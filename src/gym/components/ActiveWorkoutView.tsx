import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Minus,
  Plus,
  Search,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useGym } from '../context/GymContext';
import { ExercisePreviewButton } from './ExercisePreviewButton';
import {
  computeExercisePRs,
  computeProgression,
  downloadTextFile,
  exportSessionToTcx,
  formatWeight,
  getLastSessionSetsForExercise,
  getPlateLoadingCue,
  nextValidWeight,
  previousValidWeight,
} from '../lib/gymLogic';
import type { WorkoutSession } from '../types';

interface ActiveWorkoutViewProps {
  onClose: () => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const ActiveWorkoutView: React.FC<ActiveWorkoutViewProps> = ({ onClose }) => {
  const {
    state,
    restSecondsLeft,
    startRestTimer,
    adjustRestTimer,
    stopRestTimer,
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
    updatePreferences,
  } = useGym();

  const [showMobility, setShowMobility] = useState(false);
  const [showAddExercise, setShowAddExercise] = useState(false);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [completedSummary, setCompletedSummary] = useState<{
    session: WorkoutSession;
    newPrNames: string[];
  } | null>(null);

  const workout = state.activeWorkout;
  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises],
  );

  const filteredAddExercises = useMemo(() => {
    const q = exerciseSearch.trim().toLowerCase();
    return state.exercises.filter(
      (e) =>
        e.category !== 'mobility' &&
        (!q || e.name.toLowerCase().includes(q)),
    );
  }, [state.exercises, exerciseSearch]);

  if (completedSummary) {
    const { session, newPrNames } = completedSummary;
    const mins = Math.max(1, Math.round(session.durationSeconds / 60));
    return (
      <div className="h-full flex flex-col items-center justify-center p-5 bg-canvas">
        <div className="w-full max-w-md rounded-3xl bg-surface border border-border p-6 shadow-md space-y-5 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
            <Trophy className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-main">Workout abgeschlossen!</h2>
            <p className="text-sm text-muted mt-1">{session.templateName}</p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-surface-alt p-3 border border-border/60">
              <div className="text-lg font-bold text-main">{mins} min</div>
              <div className="text-[11px] text-muted">Dauer</div>
            </div>
            <div className="rounded-xl bg-surface-alt p-3 border border-border/60">
              <div className="text-lg font-bold text-main">{session.sets.length}</div>
              <div className="text-[11px] text-muted">Sätze</div>
            </div>
            <div className="rounded-xl bg-surface-alt p-3 border border-border/60">
              <div className="text-lg font-bold text-main">
                {Math.round(session.totalVolumeKg)} kg
              </div>
              <div className="text-[11px] text-muted">Volumen</div>
            </div>
          </div>

          {newPrNames.length > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-left">
              <div className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Neue Bestleistungen (PR):
              </div>
              <ul className="text-xs text-main mt-1 space-y-0.5">
                {newPrNames.map((n) => (
                  <li key={n}>• {n}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                const tcx = exportSessionToTcx(session);
                downloadTextFile(`workout_${session.date.slice(0, 10)}.tcx`, tcx);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-surface-alt hover:bg-border/50 border border-border text-main font-semibold text-sm flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Garmin Activity (.tcx) laden
            </button>
            <button
              type="button"
              onClick={() => {
                setCompletedSummary(null);
                onClose();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-brand-primary text-white font-semibold text-sm"
            >
              Fertig
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!workout) {
    return null;
  }

  const allMobilityIds = Array.from(
    new Set([...workout.warmUpMobilityIds, ...workout.cooldownMobilityIds]),
  );

  const handleFinish = () => {
    const prevPrs = computeExercisePRs(state.sessions);
    const session = finishActiveWorkout();
    if (!session) {
      onClose();
      return;
    }
    const newPrNames: string[] = [];
    const checked = new Set<string>();
    for (const set of session.sets) {
      if (checked.has(set.exerciseId)) continue;
      const oldMax = prevPrs[set.exerciseId]?.maxWeightKg ?? 0;
      const sessionMax = Math.max(
        ...session.sets
          .filter((s) => s.exerciseId === set.exerciseId)
          .map((s) => s.weightKg),
      );
      if (sessionMax > oldMax && sessionMax > 0) {
        checked.add(set.exerciseId);
        newPrNames.push(exMap.get(set.exerciseId)?.name ?? set.exerciseId);
      }
    }
    setCompletedSummary({ session, newPrNames });
  };

  const handleDiscard = () => {
    if (window.confirm('Aktives Workout wirklich abbrechen und verwerfen?')) {
      discardActiveWorkout();
      onClose();
    }
  };

  const totalSets = workout.exercises.reduce((acc, e) => acc + e.sets.length, 0);
  const doneSets = workout.exercises.reduce(
    (acc, e) => acc + e.sets.filter((s) => s.completed).length,
    0,
  );

  return (
    <div className="h-full w-full flex flex-col bg-canvas overflow-hidden">
      {/* Top Bar */}
      <div className="pt-safe md:pt-0 flex-shrink-0 bg-surface/95 backdrop-blur-md border-b border-border px-3 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold text-muted hover:text-main hover:bg-surface-alt"
        >
          Minimieren
        </button>
        <div className="min-w-0 text-center flex-1">
          <div className="font-bold text-sm text-main truncate">
            {workout.templateName}
          </div>
          <div className="text-[11px] text-muted">
            {doneSets} / {totalSets} Sätze erledigt
          </div>
        </div>
        <button
          type="button"
          onClick={handleFinish}
          className="px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
        >
          Beenden
        </button>
      </div>

      {/* Sticky Rest Timer Bar */}
      {restSecondsLeft > 0 ? (
        <div className="flex-shrink-0 bg-brand-primary text-white px-4 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Timer className="w-4 h-4 animate-pulse" />
            <span>Pause: {formatTimer(restSecondsLeft)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => adjustRestTimer(-15)}
              className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
            >
              -15s
            </button>
            <button
              type="button"
              onClick={() => adjustRestTimer(30)}
              className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
            >
              +30s
            </button>
            <button
              type="button"
              onClick={stopRestTimer}
              className="p-1 rounded-lg bg-white/15 hover:bg-white/25"
              title="Timer stoppen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-shrink-0 bg-surface-alt/70 border-b border-border/60 px-4 py-1.5 flex items-center justify-between text-xs text-muted">
          <button
            type="button"
            onClick={() => startRestTimer()}
            className="inline-flex items-center gap-1.5 font-medium hover:text-main"
          >
            <Timer className="w-3.5 h-3.5" />
            Pausentimer ({state.preferences.defaultRestSeconds}s)
          </button>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={state.preferences.showRpe}
              onChange={(e) => updatePreferences({ showRpe: e.target.checked })}
              className="accent-brand-primary"
            />
            <span>RPE anzeigen</span>
          </label>
        </div>
      )}

      {/* Scrollable Workout Body */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-safe space-y-4 max-w-3xl w-full mx-auto">
        {/* Optional Collapsible Mobility */}
        {allMobilityIds.length > 0 && (
          <div className="rounded-2xl bg-surface border border-border overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMobility((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-main"
            >
              <span>
                Warm-Up & Cool-Down Mobility ({workout.completedMobilityIds.length}/
                {allMobilityIds.length})
              </span>
              {showMobility ? (
                <ChevronUp className="w-4 h-4 text-muted" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted" />
              )}
            </button>
            {showMobility && (
              <div className="px-4 pb-3 space-y-1.5 border-t border-border/60 pt-2">
                {allMobilityIds.map((id) => {
                  const ex = exMap.get(id);
                  const checked = workout.completedMobilityIds.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleMobilityItem(id)}
                      className="w-full flex items-center gap-2.5 py-1.5 text-left text-xs"
                    >
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border flex-shrink-0 ${
                          checked
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-border bg-surface-alt'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span className={checked ? 'line-through text-muted' : 'text-main'}>
                        {ex?.name ?? id}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Exercise Cards */}
        {workout.exercises.map((entry, exIdx) => {
          const ex = exMap.get(entry.exerciseId);
          const lastSets = getLastSessionSetsForExercise(state.sessions, entry.exerciseId);
          const rec = computeProgression({
            currentWeightKg: entry.sets[0]?.weightKg ?? 0,
            lastSessionSets: lastSets,
            targetRepsMin: entry.targetRepsMin,
            targetRepsMax: entry.targetRepsMax,
            targetSets: entry.targetSets,
            category: ex?.category ?? 'strength',
            readinessZone: workout.readinessZone,
          });
          const plateCue = ex?.requiresDumbbell
            ? getPlateLoadingCue(entry.sets[0]?.weightKg ?? 0)
            : '';

          return (
            <div
              key={`${entry.exerciseId}_${exIdx}`}
              className="rounded-2xl bg-surface border border-border p-4 shadow-xs space-y-3"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <ExercisePreviewButton exercise={ex} fallbackName={entry.exerciseId} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="font-bold text-sm text-main">
                        {ex?.name ?? entry.exerciseId}
                      </h3>
                      {entry.supersetGroupHint && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand-primary/10 text-brand-primary">
                          Supersatz
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted mt-0.5">
                      Ziel: {entry.targetSets}× {entry.targetRepsMin}–{entry.targetRepsMax} Reps
                      {plateCue ? ` · ${plateCue}` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeExerciseFromActiveWorkout(exIdx)}
                  className="p-1.5 rounded-lg text-muted hover:text-rose-600 hover:bg-surface-alt"
                  title="Übung entfernen"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Compact Auto-Progression Pill */}
              {lastSets.length > 0 && (
                <div className="text-[11px] px-2.5 py-1.5 rounded-xl bg-surface-alt border border-border/60 text-muted flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-brand-primary flex-shrink-0" />
                  <span>{rec.reasoning}</span>
                </div>
              )}

              {/* Sets Table */}
              <div className="space-y-2">
                {entry.sets.map((set) => (
                  <div
                    key={set.id}
                    className={`rounded-xl p-2 border flex items-center gap-2 transition-colors ${
                      set.completed
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-surface-alt/60 border-border/70'
                    }`}
                  >
                    <span className="w-6 text-center text-xs font-bold text-muted flex-shrink-0">
                      {set.setNumber}
                    </span>

                    {/* Weight Stepper */}
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateSet(exIdx, set.id, {
                            weightKg: previousValidWeight(set.weightKg),
                          })
                        }
                        className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-main active:scale-95"
                        aria-label="Gewicht verringern"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex-1 text-center">
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={500}
                          value={set.weightKg}
                          onChange={(e) =>
                            updateSet(exIdx, set.id, {
                              weightKg: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full text-center font-bold text-sm bg-transparent text-main focus:outline-none"
                        />
                        <div className="text-[10px] text-muted -mt-0.5">
                          {formatWeight(set.weightKg)} kg
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateSet(exIdx, set.id, {
                            weightKg: nextValidWeight(set.weightKg),
                          })
                        }
                        className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-main active:scale-95"
                        aria-label="Gewicht erhöhen"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Reps Stepper */}
                    <div className="flex items-center gap-1 w-24 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateSet(exIdx, set.id, {
                            reps: Math.max(1, set.reps - 1),
                          })
                        }
                        className="w-7 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-main active:scale-95"
                        aria-label="Reps verringern"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <div className="flex-1 text-center">
                        <div className="font-bold text-sm text-main">{set.reps}</div>
                        <div className="text-[10px] text-muted -mt-0.5">Reps</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateSet(exIdx, set.id, { reps: set.reps + 1 })
                        }
                        className="w-7 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-main active:scale-95"
                        aria-label="Reps erhöhen"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Optional compact RPE select */}
                    {state.preferences.showRpe && (
                      <select
                        value={set.rpe ?? 8}
                        onChange={(e) =>
                          updateSet(exIdx, set.id, { rpe: Number(e.target.value) })
                        }
                        className="w-12 h-8 rounded-lg bg-surface border border-border text-xs font-semibold text-center text-main"
                        title="RPE"
                      >
                        {[6, 7, 8, 9, 10].map((r) => (
                          <option key={r} value={r}>
                            R{r}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Complete Check Button */}
                    <button
                      type="button"
                      onClick={() => toggleSetCompleted(exIdx, set.id)}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-all active:scale-95 ${
                        set.completed
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-surface border border-border text-muted hover:text-main'
                      }`}
                      aria-label="Satz abhaken"
                    >
                      <Check className="w-5 h-5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => addSetToExercise(exIdx)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Satz hinzufügen
                </button>
                {entry.sets.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      removeSetFromExercise(
                        exIdx,
                        entry.sets[entry.sets.length - 1].id,
                      )
                    }
                    className="text-xs text-muted hover:text-rose-600"
                  >
                    Letzten Satz entfernen
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* Add Exercise & Notes */}
        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={() => setShowAddExercise(true)}
            className="w-full py-3 rounded-2xl border border-dashed border-border bg-surface hover:bg-surface-alt text-sm font-semibold text-main flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Übung hinzufügen
          </button>

          <textarea
            rows={2}
            placeholder="Notizen zum Workout (optional)..."
            value={workout.notes}
            onChange={(e) => updateActiveWorkoutNotes(e.target.value)}
            className="w-full rounded-2xl bg-surface border border-border p-3 text-sm text-main placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
          />

          <button
            type="button"
            onClick={handleDiscard}
            className="w-full py-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-500/10 transition-colors"
          >
            Workout abbrechen
          </button>
        </div>
      </div>

      {/* Add Exercise Modal */}
      {showAddExercise && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md max-h-[80vh] rounded-3xl bg-surface border border-border flex flex-col overflow-hidden shadow-xl">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h3 className="font-bold text-sm text-main">Übung hinzufügen</h3>
              <button
                type="button"
                onClick={() => setShowAddExercise(false)}
                className="p-1 rounded-lg text-muted hover:text-main"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 border-b border-border">
              <div className="relative">
                <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Übung suchen..."
                  value={exerciseSearch}
                  onChange={(e) => setExerciseSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-border/60">
              {filteredAddExercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    addExerciseToActiveWorkout(ex.id);
                    setShowAddExercise(false);
                    setExerciseSearch('');
                  }}
                  className="w-full px-4 py-3 text-left hover:bg-surface-alt flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-sm text-main">{ex.name}</div>
                    <div className="text-[11px] text-muted line-clamp-1">{ex.notes}</div>
                  </div>
                  <Plus className="w-4 h-4 text-brand-primary flex-shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
