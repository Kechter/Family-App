import React, { useMemo, useState } from 'react';
import { Loader2, Play, Save, Sparkles, X } from 'lucide-react';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { useGym } from '../context/GymContext';
import type { TemplateExercise, WorkoutTemplate } from '../types';

interface AiCoachModalProps {
  onClose: () => void;
  onStartGenerated: (template: WorkoutTemplate) => void;
}

const GOAL_PRESETS = [
  'Sprungkraft & Ganzkörper',
  'Oberkörper & Schulter-Schutz',
  'Beine & Knie-Prehab',
  'Schnelles 30-Min Workout',
  'Regeneration & Mobility',
];

export const AiCoachModal: React.FC<AiCoachModalProps> = ({
  onClose,
  onStartGenerated,
}) => {
  const { state, garminActivities, saveTemplate } = useGym();
  const [goal, setGoal] = useState(GOAL_PRESETS[0]);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [equipment, setEquipment] = useState('Gym (Langhantel, Kurzhanteln, Kabelzug, Maschinen)');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    coachSummary: string;
    template: WorkoutTemplate;
  } | null>(null);

  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises],
  );

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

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

      const availableExercises = state.exercises.map((ex) => ({
        id: ex.id,
        name: ex.name,
        category: ex.category,
        muscles: ex.primaryMuscles,
      }));

      const { data, error: fnErr } = await client.functions.invoke('gym-ai-coach', {
        body: {
          goal,
          durationMinutes,
          equipment,
          notes,
          readiness: state.readiness,
          recentGarminActivities: garminActivities.slice(0, 8),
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

      setResult({
        coachSummary: String(data.coachSummary || 'Dein Plan ist bereit.'),
        template,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unbekannter Fehler.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-lg max-h-[88vh] rounded-3xl bg-surface border border-border flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-brand-primary/15 text-brand-primary flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-main">KI-Trainingsplan</h3>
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!result ? (
            <form id="ai-coach-form" onSubmit={(e) => void handleGenerate(e)} className="space-y-3.5">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-main">Fokus heute</span>
                <div className="flex flex-wrap gap-1.5">
                  {GOAL_PRESETS.map((preset) => (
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

              <div className="grid grid-cols-2 gap-2.5">
                <label className="text-xs text-muted space-y-1">
                  <span className="font-semibold text-main">Dauer (Minuten)</span>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
                  >
                    <option value={30}>30 Min (Kurz)</option>
                    <option value={45}>45 Min (Standard)</option>
                    <option value={60}>60 Min (Ausführlich)</option>
                    <option value={75}>75 Min (Lang)</option>
                  </select>
                </label>

                <label className="text-xs text-muted space-y-1">
                  <span className="font-semibold text-main">Equipment</span>
                  <select
                    value={equipment}
                    onChange={(e) => setEquipment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-surface-alt border border-border text-sm text-main"
                  >
                    <option value="Gym (Langhantel, Kurzhanteln, Kabelzug, Maschinen)">
                      Fitnessstudio
                    </option>
                    <option value="Zuhause (Kurzhanteln bis 20 kg, Körpergewicht)">
                      Zuhause (Kurzhanteln)
                    </option>
                    <option value="Nur Körpergewicht & Matte">
                      Nur Körpergewicht
                    </option>
                  </select>
                </label>
              </div>

              <label className="block text-xs text-muted space-y-1">
                <span className="font-semibold text-main">
                  Hinweis für den Coach (optional)
                </span>
                <textarea
                  rows={2}
                  placeholder="z. B. Morgen Volleyball-Spiel, Knie leicht müde, Fokus auf Explosivität..."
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
                <div>
                  • Letzte Garmin-Aktivitäten: {garminActivities.length} geladen
                </div>
                <div>• Letzte Gym-Sessions: {state.sessions.length} gespeichert</div>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-700 leading-relaxed">
                  {error}
                </div>
              )}
            </form>
          ) : (
            <div className="space-y-3.5">
              <div className="rounded-2xl bg-brand-primary/10 border border-brand-primary/20 p-3.5 text-xs text-main leading-relaxed">
                <div className="font-bold text-brand-primary mb-1 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Coach-Einschätzung
                </div>
                {result.coachSummary}
              </div>

              <div>
                <h4 className="font-bold text-sm text-main">{result.template.name}</h4>
                <p className="text-xs text-muted mt-0.5">{result.template.description}</p>
              </div>

              <div className="space-y-1.5">
                {result.template.exercises.map((te, idx) => (
                  <div
                    key={`${te.exerciseId}_${idx}`}
                    className="rounded-xl bg-surface-alt border border-border/70 px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-main">
                      {exMap.get(te.exerciseId)?.name ?? te.exerciseId}
                    </span>
                    <span className="text-muted flex-shrink-0">
                      {te.targetSets}× {te.targetRepsMin}–{te.targetRepsMax} ·{' '}
                      {te.startingWeightKg} kg
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border flex items-center justify-end gap-2">
          {!result ? (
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
                    Plan erstellen
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-muted"
              >
                Neu anpassen
              </button>
              <button
                type="button"
                onClick={() => {
                  saveTemplate(result.template);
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
                  saveTemplate(result.template);
                  onStartGenerated(result.template);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Sofort starten
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
