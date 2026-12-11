import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  Flame,
  HeartPulse,
  RefreshCw,
  Trash2,
  TrendingUp,
  Trophy,
  Upload,
} from 'lucide-react';
import { useGym } from '../context/GymContext';
import { TrainingCalendar } from './TrainingCalendar';
import {
  computeExercisePRs,
  downloadTextFile,
  exportSessionToTcx,
  formatWeight,
  getExerciseProgressSeries,
  matchGarminActivitiesToSessions,
} from '../lib/gymLogic';

export const ProgressView: React.FC = () => {
  const {
    state,
    garminActivities,
    syncStatus,
    syncError,
    lastSyncedAt,
    syncNow,
    deleteSession,
    importStateJson,
  } = useGym();

  const exMap = useMemo(
    () => new Map(state.exercises.map((e) => [e.id, e])),
    [state.exercises],
  );

  const garminMatches = useMemo(
    () => matchGarminActivitiesToSessions(state.sessions, garminActivities),
    [state.sessions, garminActivities],
  );

  const totalTrainingsCount =
    state.sessions.length +
    garminActivities.filter((a) => !garminMatches.matchedActivityIds.has(a.activityId)).length;

  const prs = useMemo(() => computeExercisePRs(state.sessions), [state.sessions]);
  const prList = useMemo(
    () =>
      Object.values(prs).sort((a, b) => b.best1RM - a.best1RM),
    [prs],
  );

  const trainedExerciseIds = useMemo(
    () => Array.from(new Set(state.sessions.flatMap((s) => s.sets.map((x) => x.exerciseId)))),
    [state.sessions],
  );

  const [selectedExId, setSelectedExId] = useState<string>(
    () => trainedExerciseIds[0] ?? 'barbell_squat',
  );
  const [metric, setMetric] = useState<'maxWeightKg' | 'best1RM' | 'totalVolumeKg'>('maxWeightKg');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeExId =
    trainedExerciseIds.includes(selectedExId)
      ? selectedExId
      : trainedExerciseIds[0] ?? selectedExId;

  const series = useMemo(
    () => getExerciseProgressSeries(state.sessions, activeExId),
    [state.sessions, activeExId],
  );

  const totalVolume = useMemo(
    () => state.sessions.reduce((acc, s) => acc + s.totalVolumeKg, 0),
    [state.sessions],
  );

  // Simple responsive SVG chart math
  const chartPoints = useMemo(() => {
    if (series.length === 0) return null;
    const values = series.map((p) => p[metric]);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = maxVal - minVal || 1;
    const w = 320;
    const h = 130;
    const padX = 18;
    const padY = 16;

    const coords = series.map((p, i) => {
      const x =
        series.length === 1
          ? w / 2
          : padX + (i / (series.length - 1)) * (w - padX * 2);
      const y = h - padY - ((p[metric] - minVal) / range) * (h - padY * 2);
      return { x, y, val: p[metric], label: p.label };
    });

    const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
    return { w, h, coords, polyline, minVal, maxVal };
  }, [series, metric]);

  const handleExportBackup = () => {
    downloadTextFile(
      `volleyforge_backup_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      'application/json',
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importStateJson(text);
    setImportMsg(res.ok ? 'Backup erfolgreich importiert!' : res.error ?? 'Fehler');
    e.target.value = '';
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-surface border border-border p-3.5 text-center shadow-xs">
          <div className="text-xl font-bold text-main">
            {totalTrainingsCount}
          </div>
          <div className="text-[11px] text-muted">Trainings gesamt</div>
        </div>
        <div className="rounded-2xl bg-surface border border-border p-3.5 text-center shadow-xs">
          <div className="text-xl font-bold text-main">{prList.length}</div>
          <div className="text-[11px] text-muted">PRs erfasst</div>
        </div>
        <div className="rounded-2xl bg-surface border border-border p-3.5 text-center shadow-xs">
          <div className="text-xl font-bold text-main">
            {totalVolume >= 1000
              ? `${(totalVolume / 1000).toFixed(1)}t`
              : `${Math.round(totalVolume)} kg`}
          </div>
          <div className="text-[11px] text-muted">Gym-Volumen</div>
        </div>
      </div>

      {/* Private Training Calendar (Gym + Garmin Activities) */}
      <TrainingCalendar
        sessions={state.sessions}
        garminActivities={garminActivities}
      />

      {/* Exercise Progress Chart */}
      <section className="rounded-2xl bg-surface border border-border p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-sm text-main flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-brand-primary" />
            Fortschritt
          </h2>
          <div className="flex gap-1">
            {(
              [
                ['maxWeightKg', 'Gewicht'],
                ['best1RM', 'Est. 1RM'],
                ['totalVolumeKg', 'Volumen'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMetric(k)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                  metric === k
                    ? 'bg-brand-primary text-white'
                    : 'bg-surface-alt text-muted'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {trainedExerciseIds.length > 0 ? (
          <>
            <select
              value={activeExId}
              onChange={(e) => setSelectedExId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-surface-alt border border-border text-sm font-medium text-main"
            >
              {trainedExerciseIds.map((id) => (
                <option key={id} value={id}>
                  {exMap.get(id)?.name ?? id}
                </option>
              ))}
            </select>

            {chartPoints && (
              <div className="rounded-xl bg-surface-alt/70 border border-border/60 p-3">
                <svg
                  viewBox={`0 0 ${chartPoints.w} ${chartPoints.h}`}
                  className="w-full h-36 overflow-visible"
                >
                  {chartPoints.coords.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-brand-primary"
                      points={chartPoints.polyline}
                    />
                  )}
                  {chartPoints.coords.map((c, idx) => (
                    <g key={idx}>
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r="4"
                        className="fill-brand-primary stroke-surface"
                        strokeWidth="2"
                      />
                      <text
                        x={c.x}
                        y={c.y - 8}
                        textAnchor="middle"
                        className="fill-current text-main text-[9px] font-bold"
                      >
                        {formatWeight(c.val)}
                      </text>
                      <text
                        x={c.x}
                        y={chartPoints.h - 2}
                        textAnchor="middle"
                        className="fill-current text-muted text-[8px]"
                      >
                        {c.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            )}
          </>
        ) : (
          <p className="text-xs text-muted py-4 text-center">
            Schließe dein erstes Workout ab, um hier deinen Kraftverlauf zu sehen.
          </p>
        )}
      </section>

      {/* Personal Records */}
      {prList.length > 0 && (
        <section className="rounded-2xl bg-surface border border-border p-4 shadow-xs space-y-2.5">
          <h2 className="font-bold text-sm text-main flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-500" />
            Bestleistungen (PRs)
          </h2>
          <div className="divide-y divide-border/60">
            {prList.slice(0, 8).map((pr) => (
              <div
                key={pr.exerciseId}
                className="py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-semibold text-main truncate">
                  {exMap.get(pr.exerciseId)?.name ?? pr.exerciseId}
                </span>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="font-bold text-brand-primary">
                    {formatWeight(pr.maxWeightKg)} kg
                  </span>
                  <span className="text-muted">
                    (1RM ~{formatWeight(pr.best1RM)} kg)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Workout History */}
      <section className="space-y-2.5">
        <h2 className="font-bold text-sm text-main">Verlauf ({state.sessions.length})</h2>
        {state.sessions.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-border p-5 text-center text-xs text-muted">
            Noch keine abgeschlossenen Workouts vorhanden.
          </div>
        ) : (
          <div className="space-y-2">
            {state.sessions.map((session) => {
              const expanded = expandedSessionId === session.id;
              const dateStr = new Date(session.date).toLocaleDateString('de-DE', {
                weekday: 'short',
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              });
              const mins = Math.max(1, Math.round(session.durationSeconds / 60));
              const garminMatch = garminMatches.bySessionId.get(session.id);

              return (
                <div
                  key={session.id}
                  className="rounded-2xl bg-surface border border-border overflow-hidden shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSessionId(expanded ? null : session.id)
                    }
                    className="w-full p-3.5 flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-main truncate">
                        {session.templateName}
                      </div>
                      <div className="text-[11px] text-muted mt-0.5">
                        {dateStr} · {mins} min · {session.sets.length} Sätze ·{' '}
                        {Math.round(session.totalVolumeKg)} kg
                      </div>
                      {garminMatch && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {garminMatch.avgHr ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 text-[10px] font-semibold">
                              <HeartPulse className="w-3 h-3" />
                              Ø {garminMatch.avgHr} bpm
                            </span>
                          ) : null}
                          {garminMatch.calories > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 text-[10px] font-semibold">
                              <Flame className="w-3 h-3" />
                              {garminMatch.calories} kcal
                            </span>
                          ) : null}
                          {garminMatch.trainingLoad ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 text-[10px] font-semibold">
                              Load {Math.round(garminMatch.trainingLoad)}
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>
                    {expanded ? (
                      <ChevronUp className="w-4 h-4 text-muted flex-shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-muted flex-shrink-0" />
                    )}
                  </button>

                  {expanded && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-border/60 space-y-2">
                      {Array.from(
                        new Set(session.sets.map((s) => s.exerciseId)),
                      ).map((exId) => {
                        const sets = session.sets.filter((s) => s.exerciseId === exId);
                        return (
                          <div key={exId} className="text-xs">
                            <div className="font-semibold text-main">
                              {exMap.get(exId)?.name ?? exId}
                            </div>
                            <div className="text-muted flex flex-wrap gap-x-2">
                              {sets.map((s) => (
                                <span key={s.id}>
                                  {formatWeight(s.weightKg)}kg×{s.reps}
                                  {s.rpe ? ` (R${s.rpe})` : ''}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                      {session.notes && (
                        <p className="text-xs italic text-muted pt-1">
                          „{session.notes}“
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              `workout_${session.date.slice(0, 10)}.tcx`,
                              exportSessionToTcx(session),
                            )
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Garmin TCX
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Workout aus dem Verlauf löschen?')) {
                              deleteSession(session.id);
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Löschen
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Cloud Sync & JSON Backup */}
      <section className="rounded-2xl bg-surface border border-border p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-brand-primary" />
            <div>
              <h2 className="font-bold text-sm text-main">Cloud-Sync & Backup</h2>
              <p className="text-[11px] text-muted">
                {syncStatus === 'synced' && lastSyncedAt
                  ? `Synchronisiert (${new Date(lastSyncedAt).toLocaleTimeString('de-DE')})`
                  : syncStatus === 'syncing'
                    ? 'Synchronisiere...'
                    : syncStatus === 'error'
                      ? `Fehler: ${syncError ?? 'Sync fehlgeschlagen'}`
                      : 'Lokal gespeichert'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncStatus === 'syncing'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-alt border border-border text-xs font-semibold text-main hover:bg-border/50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
            />
            Sync
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="flex-1 py-2 px-3 rounded-xl bg-surface-alt border border-border text-xs font-semibold text-main flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            JSON Export
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 py-2 px-3 rounded-xl bg-surface-alt border border-border text-xs font-semibold text-main flex items-center justify-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            JSON Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
        </div>
        {importMsg && (
          <p className="text-xs text-brand-primary font-medium">{importMsg}</p>
        )}
      </section>
    </div>
  );
};
