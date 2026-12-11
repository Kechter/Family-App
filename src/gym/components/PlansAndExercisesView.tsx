import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useGym } from '../context/GymContext';
import { ExercisePreviewButton } from './ExercisePreviewButton';
import {
  CATEGORY_LABELS_DE,
  DEFAULT_EXERCISES,
  getExerciseLocations,
  LOCATION_SHORT_DE,
  MUSCLE_LABELS_DE,
} from '../data/defaultData';
import { downloadTextFile, exportTemplateToTcx } from '../lib/gymLogic';
import type {
  Exercise,
  ExerciseCategory,
  MuscleGroup,
  TemplateExercise,
  TrainingLocation,
  WorkoutTemplate,
} from '../types';

interface PlansAndExercisesViewProps {
  onStartTemplate: (template: WorkoutTemplate) => void;
}

export const PlansAndExercisesView: React.FC<PlansAndExercisesViewProps> = ({
  onStartTemplate,
}) => {
  const {
    state,
    saveTemplate,
    deleteTemplate,
    saveExercise,
    deleteExercise,
    restoreDefaultExercises,
  } = useGym();
  const [subTab, setSubTab] = useState<'plans' | 'exercises'>('plans');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ExerciseCategory | 'all'>('all');
  const [locationFilter, setLocationFilter] = useState<TrainingLocation | 'all'>('all');

  // Template editor modal state
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);
  // Exercise editor modal state
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);

  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises],
  );

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.exercises.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (locationFilter !== 'all' && !getExerciseLocations(e).includes(locationFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.notes.toLowerCase().includes(q) ||
        e.primaryMuscles.some((m) => MUSCLE_LABELS_DE[m].toLowerCase().includes(q))
      );
    });
  }, [state.exercises, search, categoryFilter, locationFilter]);

  const missingDefaultsCount = useMemo(() => {
    const ids = new Set(state.exercises.map((e) => e.id));
    return DEFAULT_EXERCISES.filter((e) => !ids.has(e.id)).length;
  }, [state.exercises]);

  const openNewTemplate = () => {
    setEditingTemplate({
      id: `tpl_${Date.now()}`,
      name: '',
      description: '',
      focusArea: 'custom',
      weekGroup: 'custom',
      isDefault: false,
      warmUpMobilityIds: ['ankle_dorsiflexion', '90_90_hip_stretch'],
      cooldownMobilityIds: ['t_spine_rotation'],
      exercises: [],
    });
  };

  const duplicateTemplate = (tpl: WorkoutTemplate) => {
    saveTemplate({
      ...tpl,
      id: `tpl_${Date.now()}`,
      name: `${tpl.name} (Kopie)`,
      weekGroup: 'custom',
      isDefault: false,
      exercises: tpl.exercises.map((e) => ({ ...e })),
    });
  };

  const openNewExercise = () => {
    setEditingExercise({
      id: `ex_${Date.now()}`,
      name: '',
      category: 'strength',
      primaryMuscles: ['quads'],
      secondaryMuscles: [],
      isUnilateral: false,
      requiresDumbbell: false,
      locations: ['gym', 'home'],
      notes: '',
      isDefault: false,
    });
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate || !editingTemplate.name.trim()) return;
    saveTemplate({
      ...editingTemplate,
      name: editingTemplate.name.trim(),
      exercises: editingTemplate.exercises.map((ex, i) => ({ ...ex, orderIndex: i })),
    });
    setEditingTemplate(null);
  };

  const handleSaveExercise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExercise || !editingExercise.name.trim()) return;
    saveExercise({
      ...editingExercise,
      name: editingExercise.name.trim(),
    });
    setEditingExercise(null);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Segmented Control */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-surface-alt border border-border">
        <button
          type="button"
          onClick={() => setSubTab('plans')}
          className={`py-2 rounded-xl text-xs font-bold transition-colors ${
            subTab === 'plans'
              ? 'bg-surface text-main shadow-xs'
              : 'text-muted hover:text-main'
          }`}
        >
          Trainingspläne ({state.templates.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('exercises')}
          className={`py-2 rounded-xl text-xs font-bold transition-colors ${
            subTab === 'exercises'
              ? 'bg-surface text-main shadow-xs'
              : 'text-muted hover:text-main'
          }`}
        >
          Übungen ({state.exercises.length})
        </button>
      </div>

      {/* PLANS TAB */}
      {subTab === 'plans' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-main">Alle Pläne</h2>
            <button
              type="button"
              onClick={openNewTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-primary text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Neuer Plan
            </button>
          </div>

          <div className="space-y-2.5">
            {state.templates.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-2xl bg-surface border border-border p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-main">{tpl.name}</h3>
                    {tpl.description && (
                      <p className="text-xs text-muted mt-0.5">{tpl.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `${tpl.id}.tcx`,
                          exportTemplateToTcx(tpl, state.exercises),
                        )
                      }
                      title="Garmin TCX Export"
                      className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-surface-alt"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateTemplate(tpl)}
                      title="Duplizieren"
                      className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-surface-alt"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTemplate({
                          ...tpl,
                          exercises: tpl.exercises.map((e) => ({ ...e })),
                        })
                      }
                      title="Bearbeiten"
                      className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-surface-alt"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {!tpl.isDefault && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Plan "${tpl.name}" löschen?`)) {
                            deleteTemplate(tpl.id);
                          }
                        }}
                        title="Löschen"
                        className="p-1.5 rounded-lg text-muted hover:text-rose-600 hover:bg-surface-alt"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {tpl.exercises.map((te, idx) => (
                    <span
                      key={`${te.exerciseId}_${idx}`}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-surface-alt border border-border/60 text-muted"
                    >
                      {exMap.get(te.exerciseId)?.name ?? te.exerciseId} · {te.targetSets}×
                      {te.targetRepsMin}–{te.targetRepsMax}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onStartTemplate(tpl)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-primary/10 text-brand-primary hover:bg-brand-primary/20 text-xs font-bold transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Plan starten
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EXERCISES TAB */}
      {subTab === 'exercises' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Übung oder Muskelgruppe suchen..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface border border-border text-sm text-main"
              />
            </div>
            <button
              type="button"
              onClick={openNewExercise}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-brand-primary text-white text-xs font-semibold flex-shrink-0"
            >
              <Plus className="w-4 h-4" />
              Neu
            </button>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {(['all', 'strength', 'jointArmor', 'mobility'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-brand-primary text-white border-brand-primary'
                    : 'bg-surface text-muted border-border'
                }`}
              >
                {cat === 'all' ? 'Alle' : CATEGORY_LABELS_DE[cat]}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {(['all', 'gym', 'home', 'bodyweight'] as const).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocationFilter(loc)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                    locationFilter === loc
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-surface-alt text-muted border-border'
                  }`}
                >
                  {loc === 'all' ? 'Alle Orte' : LOCATION_SHORT_DE[loc]}
                </button>
              ))}
            </div>
            {missingDefaultsCount > 0 && (
              <button
                type="button"
                onClick={restoreDefaultExercises}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border border-border bg-surface text-muted hover:text-main"
              >
                <RotateCcw className="w-3 h-3" />
                +{missingDefaultsCount} Standard laden
              </button>
            )}
          </div>

          <div className="space-y-2">
            {filteredExercises.map((ex) => (
              <div
                key={ex.id}
                className="rounded-2xl bg-surface border border-border p-3.5 flex items-start justify-between gap-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <ExercisePreviewButton exercise={ex} />
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-sm text-main">{ex.name}</span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-surface-alt border border-border text-muted">
                        {CATEGORY_LABELS_DE[ex.category]}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {ex.primaryMuscles.map((m) => (
                        <span
                          key={m}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-brand-primary/10 text-brand-primary font-medium"
                        >
                          {MUSCLE_LABELS_DE[m]}
                        </span>
                      ))}
                      {getExerciseLocations(ex).map((loc) => (
                        <span
                          key={loc}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 font-medium"
                        >
                          {LOCATION_SHORT_DE[loc]}
                        </span>
                      ))}
                    </div>
                    {ex.notes && (
                      <p className="text-xs text-muted leading-snug">{ex.notes}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingExercise({
                        ...ex,
                        locations: getExerciseLocations(ex),
                      })
                    }
                    className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-surface-alt"
                    title="Bearbeiten"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Übung "${ex.name}" aus deinem Repertoire entfernen? Die KI wird sie dann nicht mehr vorschlagen.`
                        )
                      ) {
                        deleteExercise(ex.id);
                      }
                    }}
                    className="p-1.5 rounded-lg text-muted hover:text-rose-600 hover:bg-surface-alt"
                    title="Aus Repertoire löschen"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TEMPLATE EDITOR MODAL */}
      {editingTemplate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSaveTemplate}
            className="w-full max-w-lg max-h-[85vh] rounded-3xl bg-surface border border-border flex flex-col overflow-hidden shadow-xl"
          >
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h3 className="font-bold text-sm text-main">Trainingsplan bearbeiten</h3>
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="p-1 rounded-lg text-muted hover:text-main"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <input
                type="text"
                required
                placeholder="Name des Plans"
                value={editingTemplate.name}
                onChange={(e) =>
                  setEditingTemplate({ ...editingTemplate, name: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
              />
              <input
                type="text"
                placeholder="Kurze Beschreibung (optional)"
                value={editingTemplate.description}
                onChange={(e) =>
                  setEditingTemplate({
                    ...editingTemplate,
                    description: e.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
              />

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-main">
                    Übungen ({editingTemplate.exercises.length})
                  </span>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const nextEx: TemplateExercise = {
                        exerciseId: e.target.value,
                        targetSets: 3,
                        targetRepsMin: 8,
                        targetRepsMax: 12,
                        startingWeightKg: 10,
                        orderIndex: editingTemplate.exercises.length,
                      };
                      setEditingTemplate({
                        ...editingTemplate,
                        exercises: [...editingTemplate.exercises, nextEx],
                      });
                      e.target.value = '';
                    }}
                    className="px-2.5 py-1 rounded-lg bg-surface-alt border border-border text-xs text-main max-w-[200px]"
                  >
                    <option value="">+ Übung hinzufügen...</option>
                    {state.exercises
                      .filter((ex) => ex.category !== 'mobility')
                      .map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name}
                        </option>
                      ))}
                  </select>
                </div>

                {editingTemplate.exercises.map((te, idx) => (
                  <div
                    key={`${te.exerciseId}_${idx}`}
                    className="rounded-xl bg-surface-alt border border-border p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-main truncate">
                        {exMap.get(te.exerciseId)?.name ?? te.exerciseId}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTemplate({
                            ...editingTemplate,
                            exercises: editingTemplate.exercises.filter(
                              (_, i) => i !== idx,
                            ),
                          })
                        }
                        className="text-muted hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                      <label className="space-y-0.5">
                        <span className="text-muted">Sätze</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={te.targetSets}
                          onChange={(e) => {
                            const copy = [...editingTemplate.exercises];
                            copy[idx] = {
                              ...te,
                              targetSets: Math.max(1, Number(e.target.value) || 1),
                            };
                            setEditingTemplate({ ...editingTemplate, exercises: copy });
                          }}
                          className="w-full px-2 py-1 rounded-lg bg-surface border border-border text-xs text-main"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-muted">Min Reps</span>
                        <input
                          type="number"
                          min={1}
                          value={te.targetRepsMin}
                          onChange={(e) => {
                            const copy = [...editingTemplate.exercises];
                            copy[idx] = {
                              ...te,
                              targetRepsMin: Math.max(1, Number(e.target.value) || 1),
                            };
                            setEditingTemplate({ ...editingTemplate, exercises: copy });
                          }}
                          className="w-full px-2 py-1 rounded-lg bg-surface border border-border text-xs text-main"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-muted">Max Reps</span>
                        <input
                          type="number"
                          min={1}
                          value={te.targetRepsMax}
                          onChange={(e) => {
                            const copy = [...editingTemplate.exercises];
                            copy[idx] = {
                              ...te,
                              targetRepsMax: Math.max(1, Number(e.target.value) || 1),
                            };
                            setEditingTemplate({ ...editingTemplate, exercises: copy });
                          }}
                          className="w-full px-2 py-1 rounded-lg bg-surface border border-border text-xs text-main"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-muted">Start kg</span>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={te.startingWeightKg}
                          onChange={(e) => {
                            const copy = [...editingTemplate.exercises];
                            copy[idx] = {
                              ...te,
                              startingWeightKg: Math.max(0, Number(e.target.value) || 0),
                            };
                            setEditingTemplate({ ...editingTemplate, exercises: copy });
                          }}
                          className="w-full px-2 py-1 rounded-lg bg-surface border border-border text-xs text-main"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-4 border-t border-border flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-muted"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold"
              >
                Speichern
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EXERCISE EDITOR MODAL */}
      {editingExercise && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSaveExercise}
            className="w-full max-w-md rounded-3xl bg-surface border border-border overflow-hidden shadow-xl"
          >
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h3 className="font-bold text-sm text-main">Übung bearbeiten</h3>
              <button
                type="button"
                onClick={() => setEditingExercise(null)}
                className="p-1 rounded-lg text-muted hover:text-main"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <input
                type="text"
                required
                placeholder="Name der Übung"
                value={editingExercise.name}
                onChange={(e) =>
                  setEditingExercise({ ...editingExercise, name: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-muted space-y-1">
                  <span>Kategorie</span>
                  <select
                    value={editingExercise.category}
                    onChange={(e) =>
                      setEditingExercise({
                        ...editingExercise,
                        category: e.target.value as ExerciseCategory,
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
                  >
                    <option value="strength">Kraft</option>
                    <option value="jointArmor">Gelenk-Armor</option>
                    <option value="mobility">Mobility</option>
                  </select>
                </label>
                <label className="text-xs text-muted space-y-1">
                  <span>Hauptmuskel</span>
                  <select
                    value={editingExercise.primaryMuscles[0] ?? 'quads'}
                    onChange={(e) =>
                      setEditingExercise({
                        ...editingExercise,
                        primaryMuscles: [e.target.value as MuscleGroup],
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
                  >
                    {(Object.keys(MUSCLE_LABELS_DE) as MuscleGroup[]).map((m) => (
                      <option key={m} value={m}>
                        {MUSCLE_LABELS_DE[m]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="space-y-1.5">
                <span className="text-xs text-muted block">Wo ist diese Übung machbar?</span>
                <div className="flex flex-wrap gap-1.5">
                  {(['gym', 'home', 'bodyweight'] as const).map((loc) => {
                    const current = getExerciseLocations(editingExercise);
                    const active = current.includes(loc);
                    return (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? current.filter((l) => l !== loc)
                            : [...current, loc];
                          if (next.length === 0) return;
                          setEditingExercise({
                            ...editingExercise,
                            locations: next,
                          });
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700'
                            : 'bg-surface-alt border-border text-muted'
                        }`}
                      >
                        {LOCATION_SHORT_DE[loc]}
                      </button>
                    );
                  })}
                </div>
              </div>
              <textarea
                rows={3}
                placeholder="Technik-Hinweise / Notizen..."
                value={editingExercise.notes}
                onChange={(e) =>
                  setEditingExercise({ ...editingExercise, notes: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
              />
            </div>
            <div className="p-4 border-t border-border flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingExercise(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-muted"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold"
              >
                Speichern
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
