import React, { useMemo, useState } from 'react';
import { Check, Heart, Loader2, Play, Save, Sparkles, X } from 'lucide-react';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { useGym } from '../context/GymContext';
import { getExerciseLocations } from '../data/defaultData';
import { getStretchMedia } from '../data/exerciseMedia';
import { ExercisePreviewButton } from './ExercisePreviewButton';
import type {
  DailyStretchRoutine,
  TemplateExercise,
  TrainingLocation,
  WorkoutTemplate,
} from '../types';

export type AiCoachMode = 'workout' | 'daily_stretch';

interface AiCoachModalProps {
  initialMode?: AiCoachMode;
  onClose: () => void;
  onStartGenerated: (template: WorkoutTemplate) => void;
}

const WORKOUT_GOAL_PRESETS = [
  'Sprungkraft & Ganzkörper',
  'Oberkörper & Schulter-Schutz',
  'Beine & Knie-Prehab',
  'Schnelles 30-Min Workout',
  'Regeneration & Mobility',
];

const STRETCH_GOAL_PRESETS = [
  'Volleyball & Gesund (Ganzkörper)',
  'Schulter, Nacken & Rücken',
  'Hüfte, Knie & Waden',
  'Morgens locker wach werden',
  'Abends entspannen',
];

const LOCATION_OPTIONS: Array<{
  key: TrainingLocation;
  label: string;
  shortDesc: string;
  equipmentPrompt: string;
}> = [
  {
    key: 'gym',
    label: 'Fitnessstudio',
    shortDesc: 'Langhantel, Kabelzug, Maschinen, Bank',
    equipmentPrompt:
      'Fitnessstudio (Langhantel, Multipresse, Kurzhanteln, Kabelzug, Maschinen, Bank, Box)',
  },
  {
    key: 'home',
    label: 'Zuhause',
    shortDesc: 'Kurzhanteln, Bettkante & Boden (keine Bank)',
    equipmentPrompt:
      'Zuhause (Kurzhanteln + Bettkante zum Abstützen/Anlehnen + Boden/Matte – KEINE Hantelbank!)',
  },
  {
    key: 'bodyweight',
    label: 'Überall',
    shortDesc: 'Nur Eigengewicht, ohne Geräte',
    equipmentPrompt: 'Überall ohne Geräte (nur Eigengewicht)',
  },
];

const FEELING_OPTIONS = [
  { key: 'fit', label: 'Topfit' },
  { key: 'normal', label: 'Normal' },
  { key: 'tired', label: 'Etwas müde' },
  { key: 'exhausted', label: 'K.O. / Locker' },
] as const;

export const AiCoachModal: React.FC<AiCoachModalProps> = ({
  initialMode = 'workout',
  onClose,
  onStartGenerated,
}) => {
  const { state, garminActivities, saveTemplate, setDailyStretch, toggleLikeStretch } = useGym();
  const [mode, setMode] = useState<AiCoachMode>(initialMode);
  const [goal, setGoal] = useState(
    initialMode === 'daily_stretch' ? STRETCH_GOAL_PRESETS[0] : WORKOUT_GOAL_PRESETS[0],
  );
  const [durationMinutes, setDurationMinutes] = useState(
    initialMode === 'daily_stretch' ? 10 : 45,
  );
  const [location, setLocation] = useState<TrainingLocation>('gym');
  const [userFeeling, setUserFeeling] = useState<string>('normal');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workoutResult, setWorkoutResult] = useState<{
    coachSummary: string;
    template: WorkoutTemplate;
  } | null>(null);
  const [stretchResult, setStretchResult] = useState<DailyStretchRoutine | null>(null);

  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises],
  );

  const locationExercises = useMemo(
    () => state.exercises.filter((ex) => getExerciseLocations(ex).includes(location)),
    [state.exercises, location],
  );

  const switchMode = (nextMode: AiCoachMode) => {
    setMode(nextMode);
    setError(null);
    setWorkoutResult(null);
    setStretchResult(null);
    if (nextMode === 'daily_stretch') {
      setGoal(STRETCH_GOAL_PRESETS[0]);
      setDurationMinutes(10);
    } else {
      setGoal(WORKOUT_GOAL_PRESETS[0]);
      setDurationMinutes(45);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setWorkoutResult(null);
    setStretchResult(null);

    try {
      const client = getSupabaseClient();
      if (!client) {
        setError('Supabase ist nicht verbunden (Demo-Modus).');
        setLoading(false);
        return;
      }

      const recentSessions = state.sessions.slice(0, 5).map((s) => ({
        date: s.date.slice(0, 10),
        name: s.templateName,
        totalVolumeKg: s.totalVolumeKg,
        setsCount: s.sets.length,
      }));

      const locationMeta =
        LOCATION_OPTIONS.find((o) => o.key === location) ?? LOCATION_OPTIONS[0];

      const pool = locationExercises.length > 0 ? locationExercises : state.exercises;
      const availableExercises = pool.map((ex) => ({
        id: ex.id,
        name: ex.name,
        category: ex.category,
        muscles: ex.primaryMuscles,
      }));

      // Per-exercise last performance from logged app sessions
      const exerciseHistory: Array<{
        exerciseId: string;
        name: string;
        lastDate: string;
        setsCount: number;
        repsPerSet: number[];
        weightKg: number;
        summary: string;
      }> = [];

      for (const ex of pool) {
        for (const sess of state.sessions) {
          const matchingSets = sess.sets.filter(
            (s) => s.exerciseId === ex.id && s.completed,
          );
          if (matchingSets.length > 0) {
            const repsPerSet = matchingSets.map((s) => s.reps);
            const maxWeight = Math.max(...matchingSets.map((s) => s.weightKg));
            const dateStr = sess.date.slice(0, 10);
            const weightLabel = maxWeight > 0 ? ` @ ${maxWeight} kg` : ' (Eigengewicht)';
            exerciseHistory.push({
              exerciseId: ex.id,
              name: ex.name,
              lastDate: dateStr,
              setsCount: matchingSets.length,
              repsPerSet,
              weightKg: maxWeight,
              summary: `${matchingSets.length} Sätze (${repsPerSet.join('/')} Wdh.)${weightLabel} am ${dateStr}`,
            });
            break;
          }
        }
      }

      const garminStrengthHistory = garminActivities
        .filter((a) => a.type === 'strength_training' && a.exerciseSets && a.exerciseSets.length > 0)
        .slice(0, 8)
        .map((a) => ({
          date: a.startTime.slice(0, 10),
          name: a.name,
          durationMinutes: a.durationMinutes,
          exerciseSets: a.exerciseSets,
        }));

      const stapleExerciseIds = Array.from(
        new Set(
          state.templates
            .filter((t) => t.weekGroup === 'inseason' || t.weekGroup === 'custom')
            .flatMap((t) => t.exercises.map((e) => e.exerciseId)),
        ),
      );

      const { data, error: fnErr } = await client.functions.invoke('gym-ai-coach', {
        body: {
          mode,
          goal,
          durationMinutes,
          location,
          equipment: locationMeta.equipmentPrompt,
          userFeeling,
          notes,
          readiness: state.readiness,
          recentGarminActivities: garminActivities.slice(0, 10),
          garminStrengthHistory,
          exerciseHistory,
          stapleExerciseIds,
          likedStretches: state.likedStretches,
          recentSessions,
          availableExercises,
        },
      });

      if (fnErr) {
        const ctxErr =
          typeof data === 'object' && data && 'error' in data
            ? String((data as { error: unknown }).error)
            : fnErr.message;
        setError(ctxErr || 'Fehler beim Aufruf des KI-Coaches.');
        setLoading(false);
        return;
      }

      if (data?.error) {
        setError(String(data.error));
        setLoading(false);
        return;
      }

      if (mode === 'daily_stretch') {
        const rawStretch = data?.dailyStretch as DailyStretchRoutine | undefined;
        if (!rawStretch || !Array.isArray(rawStretch.items) || rawStretch.items.length === 0) {
          setError('Die KI hat keine gültige Dehn-Routine zurückgegeben.');
          setLoading(false);
          return;
        }
        const normalized: DailyStretchRoutine = {
          date: rawStretch.date || new Date().toISOString().slice(0, 10),
          title: String(rawStretch.title || 'Tägliche Dehn-Routine'),
          coachNote: String(rawStretch.coachNote || ''),
          totalMinutes: Number(rawStretch.totalMinutes) || durationMinutes,
          items: rawStretch.items.map((it, idx) => ({
            id: String(it.id || `stretch_${idx + 1}`),
            name: String(it.name || `Dehnung ${idx + 1}`),
            focusArea: String(it.focusArea || 'Ganzkörper'),
            durationSeconds: Math.max(15, Number(it.durationSeconds) || 45),
            perSide: Boolean(it.perSide),
            howTo: String(it.howTo || ''),
          })),
          completedIds: [],
        };
        setStretchResult(normalized);
        setLoading(false);
        return;
      }

      const rawTpl = data?.template;
      if (!rawTpl || !Array.isArray(rawTpl.exercises)) {
        setError('Die KI hat keinen gültigen Plan zurückgegeben.');
        setLoading(false);
        return;
      }

      const validExercises: TemplateExercise[] = rawTpl.exercises
        .filter((ex: { exerciseId?: string }) => ex?.exerciseId && exMap.has(ex.exerciseId))
        .map(
          (
            ex: {
              exerciseId: string;
              targetSets?: number;
              targetRepsMin?: number;
              targetRepsMax?: number;
              startingWeightKg?: number;
              tempoCode?: string;
              lastPerformance?: string;
              progressionNote?: string;
            },
            idx: number,
          ) => ({
            exerciseId: ex.exerciseId,
            targetSets: Math.max(1, Number(ex.targetSets) || 3),
            targetRepsMin: Math.max(1, Number(ex.targetRepsMin) || 8),
            targetRepsMax: Math.max(1, Number(ex.targetRepsMax) || 12),
            startingWeightKg: Math.max(0, Number(ex.startingWeightKg) || 0),
            tempoCode: ex.tempoCode ?? '2-0-1-0',
            orderIndex: idx,
            lastPerformance: ex.lastPerformance ? String(ex.lastPerformance) : undefined,
            progressionNote: ex.progressionNote ? String(ex.progressionNote) : undefined,
          }),
        );

      const template: WorkoutTemplate = {
        id: `ai_${Date.now()}`,
        name: String(rawTpl.name || `KI-Plan: ${goal}`),
        description: String(rawTpl.description || ''),
        focusArea: 'custom',
        weekGroup: 'custom',
        isDefault: false,
        warmUpMobilityIds: Array.isArray(rawTpl.warmUpMobilityIds)
          ? rawTpl.warmUpMobilityIds.filter((id: string) => exMap.has(id))
          : ['ankle_dorsiflexion', '90_90_hip_stretch'],
        cooldownMobilityIds: Array.isArray(rawTpl.cooldownMobilityIds)
          ? rawTpl.cooldownMobilityIds.filter((id: string) => exMap.has(id))
          : ['t_spine_rotation'],
        exercises: validExercises,
      };

      setWorkoutResult({
        coachSummary: String(data.coachSummary || 'Dein Plan ist bereit.'),
        template,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unbekannter Fehler.');
    } finally {
      setLoading(false);
    }
  };

  const presets = mode === 'daily_stretch' ? STRETCH_GOAL_PRESETS : WORKOUT_GOAL_PRESETS;
  const hasResult = Boolean(workoutResult || stretchResult);

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-lg max-h-[88vh] rounded-3xl bg-surface border border-border flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-brand-primary/15 text-brand-primary flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-main">KI-Coach</h3>
                <p className="text-[11px] text-muted">
                  Nutzt Garmin-Energie, letzte Workouts & Volleyball-Load
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted hover:text-main"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-alt border border-border">
            <button
              type="button"
              onClick={() => switchMode('workout')}
              className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                mode === 'workout'
                  ? 'bg-surface text-main shadow-xs'
                  : 'text-muted hover:text-main'
              }`}
            >
              Trainingsplan
            </button>
            <button
              type="button"
              onClick={() => switchMode('daily_stretch')}
              className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                mode === 'daily_stretch'
                  ? 'bg-surface text-main shadow-xs'
                  : 'text-muted hover:text-main'
              }`}
            >
              Tägliches Dehnen
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!hasResult ? (
            <form
              id="ai-coach-form"
              onSubmit={(e) => void handleGenerate(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-main">
                  {mode === 'daily_stretch' ? 'Dehn-Fokus heute' : 'Trainings-Fokus heute'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setGoal(preset)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        goal === preset
                          ? 'bg-brand-primary text-white border-brand-primary'
                          : 'bg-surface-alt text-muted border-border hover:text-main'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'workout' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-main">
                      Wo trainierst du? (Equipment)
                    </span>
                    <span className="text-[11px] text-muted">
                      {locationExercises.length} Übungen im Pool
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {LOCATION_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setLocation(opt.key)}
                        className={`p-2 rounded-xl text-left border transition-colors ${
                          location === opt.key
                            ? 'bg-brand-primary/12 border-brand-primary text-main'
                            : 'bg-surface-alt border-border text-muted hover:text-main'
                        }`}
                      >
                        <div
                          className={`text-xs font-bold ${
                            location === opt.key ? 'text-brand-primary' : 'text-main'
                          }`}
                        >
                          {opt.label}
                        </div>
                        <div className="text-[10px] leading-tight mt-0.5 text-muted">
                          {opt.shortDesc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label className="block text-xs text-muted space-y-1">
                <span className="font-semibold text-main">Dauer (Minuten)</span>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
                >
                  {mode === 'daily_stretch' ? (
                    <>
                      <option value={5}>5 Min (Kurz & knackig)</option>
                      <option value={10}>10 Min (Ideal täglich)</option>
                      <option value={15}>15 Min (Ausführlich)</option>
                    </>
                  ) : (
                    <>
                      <option value={30}>30 Min (Kurz)</option>
                      <option value={45}>45 Min (Standard)</option>
                      <option value={60}>60 Min (Ausführlich)</option>
                      <option value={75}>75 Min (Lang)</option>
                    </>
                  )}
                </select>
              </label>

              <div className="space-y-1.5">
                <span className="text-xs font-bold text-main">
                  Wie fühlst du dich heute?
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {FEELING_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setUserFeeling(opt.key)}
                      className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                        userFeeling === opt.key
                          ? 'bg-brand-primary text-white border-brand-primary'
                          : 'bg-surface-alt text-muted border-border hover:text-main'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block text-xs text-muted space-y-1">
                <span className="font-semibold text-main">
                  Hinweis für den Coach (optional)
                </span>
                <textarea
                  rows={2}
                  placeholder={
                    mode === 'daily_stretch'
                      ? 'z. B. Rücken etwas verspannt vom Sitzen, gestern Volleyball...'
                      : 'z. B. Morgen Volleyball-Spiel, Knie leicht müde...'
                  }
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
                />
              </label>

              {/* Context Preview */}
              <div className="rounded-xl bg-surface-alt/80 border border-border/70 p-3 text-[11px] text-muted space-y-1">
                <div className="font-semibold text-main">Automatischer Kontext:</div>
                <div>
                  • Garmin Readiness:{' '}
                  {state.readiness
                    ? `${state.readiness.score}/100${state.readiness.bodyBattery !== undefined ? ` · Body Battery ${state.readiness.bodyBattery}` : ''}`
                    : 'nicht gesetzt'}
                </div>
                <div>• Letzte Garmin-Aktivitäten: {garminActivities.length} geladen</div>
                <div>• Letzte Gym-Sessions: {state.sessions.length} gespeichert</div>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-700 leading-relaxed">
                  {error}
                </div>
              )}
            </form>
          ) : workoutResult ? (
            <div className="space-y-3.5">
              <div className="rounded-2xl bg-brand-primary/10 border border-brand-primary/20 p-3.5 text-xs text-main leading-relaxed">
                <div className="font-bold text-brand-primary mb-1 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Coach-Einschätzung
                </div>
                {workoutResult.coachSummary}
              </div>

              <div>
                <h4 className="font-bold text-sm text-main">{workoutResult.template.name}</h4>
                <p className="text-xs text-muted mt-0.5">{workoutResult.template.description}</p>
              </div>

              <div className="space-y-2">
                {workoutResult.template.exercises.map((te, idx) => (
                  <div
                    key={`${te.exerciseId}_${idx}`}
                    className="rounded-xl bg-surface-alt border border-border/70 p-2.5 flex items-start gap-2.5 text-xs"
                  >
                    <ExercisePreviewButton
                      exercise={exMap.get(te.exerciseId)}
                      fallbackName={te.exerciseId}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-main truncate">
                          {exMap.get(te.exerciseId)?.name ?? te.exerciseId}
                        </span>
                        <span className="font-bold text-main flex-shrink-0">
                          {te.targetSets}× {te.targetRepsMin}–{te.targetRepsMax}
                          {te.startingWeightKg > 0 ? ` · ${te.startingWeightKg} kg` : ''}
                        </span>
                      </div>
                      {te.lastPerformance && (
                        <div className="text-[11px] text-muted">
                          Letztes Mal: {te.lastPerformance}
                        </div>
                      )}
                      {te.progressionNote && (
                        <div className="text-[11px] font-medium text-emerald-700">
                          Heute: {te.progressionNote}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : stretchResult ? (
            <div className="space-y-3.5">
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3.5 text-xs text-main leading-relaxed">
                <div className="font-bold text-emerald-700 mb-1 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {stretchResult.title} (~{stretchResult.totalMinutes} min)
                </div>
                {stretchResult.coachNote}
              </div>

              <div className="space-y-2">
                {stretchResult.items.map((item) => {
                  const liked = state.likedStretches.includes(item.name);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl bg-surface-alt border border-border/70 p-3 flex items-start gap-2.5"
                    >
                      <ExercisePreviewButton
                        fallbackName={item.name}
                        overrideMedia={getStretchMedia(item.name, item.focusArea)}
                        overrideNotes={item.howTo}
                        overrideBadge={`${item.focusArea} · ${item.durationSeconds}s${item.perSide ? '/Seite' : ''}`}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-main">{item.name}</span>
                          <span className="px-2 py-0.5 rounded-full bg-surface border border-border text-[11px] font-semibold text-muted flex-shrink-0">
                            {item.durationSeconds}s{item.perSide ? ' / Seite' : ''}
                          </span>
                        </div>
                        <div className="text-[11px] font-medium text-brand-primary">
                          {item.focusArea}
                        </div>
                        <p className="text-xs text-muted leading-snug">{item.howTo}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleLikeStretch(item.name)}
                        title={liked ? 'Aus Favoriten entfernen' : 'Als Favorit merken'}
                        className={`p-1.5 rounded-lg flex-shrink-0 transition-colors ${
                          liked
                            ? 'text-rose-600 bg-rose-500/10'
                            : 'text-muted hover:text-rose-600'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="p-4 pb-safe border-t border-border flex items-center justify-end gap-2">
          {!hasResult ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-muted"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                form="ai-coach-form"
                disabled={loading}
                className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Generiere...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    {mode === 'daily_stretch' ? 'Dehnung erstellen' : 'Plan erstellen'}
                  </>
                )}
              </button>
            </>
          ) : workoutResult ? (
            <>
              <button
                type="button"
                onClick={() => setWorkoutResult(null)}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-muted"
              >
                Neu anpassen
              </button>
              <button
                type="button"
                onClick={() => {
                  saveTemplate(workoutResult.template);
                  onClose();
                }}
                className="px-3.5 py-2 rounded-xl bg-surface-alt border border-border text-main text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                Speichern
              </button>
              <button
                type="button"
                onClick={() => {
                  saveTemplate(workoutResult.template);
                  onStartGenerated(workoutResult.template);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Sofort starten
              </button>
            </>
          ) : stretchResult ? (
            <>
              <button
                type="button"
                onClick={() => setStretchResult(null)}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-muted"
              >
                Neu generieren
              </button>
              <button
                type="button"
                onClick={() => {
                  setDailyStretch(stretchResult);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                Für heute übernehmen
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
