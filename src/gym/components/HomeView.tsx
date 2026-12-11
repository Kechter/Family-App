import React, { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  ChevronRight,
  Download,
  Dumbbell,
  Flame,
  Heart,
  HeartPulse,
  Play,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
  Watch,
} from 'lucide-react';
import { useGym } from '../context/GymContext';
import { getStretchMedia } from '../data/exerciseMedia';
import { AiCoachModal, type AiCoachMode } from './AiCoachModal';
import { ExercisePreviewButton } from './ExercisePreviewButton';
import {
  adaptTemplateForReadiness,
  downloadTextFile,
  exportTemplateToTcx,
  getReadinessMeta,
  isReadinessFresh,
  matchGarminActivitiesToSessions,
} from '../lib/gymLogic';
import type { GarminReadinessData, WorkoutTemplate } from '../types';

interface HomeViewProps {
  onOpenActiveWorkout: () => void;
}

const WEEK_GROUPS: Array<{ key: WorkoutTemplate['weekGroup']; label: string }> = [
  { key: 'inseason', label: 'In-Season (2× Ganzkörper)' },
  { key: 'weekA', label: 'Woche A (Split)' },
  { key: 'weekB', label: 'Woche B (Split)' },
  { key: 'custom', label: 'Eigene Pläne' },
];

export const HomeView: React.FC<HomeViewProps> = ({ onOpenActiveWorkout }) => {
  const {
    state,
    garminActivities,
    garminSyncedAt,
    refreshGarminSync,
    setReadiness,
    clearReadiness,
    toggleDailyStretchItem,
    toggleLikeStretch,
    startWorkoutFromTemplate,
    startFreeWorkout,
  } = useGym();

  const [selectedGroup, setSelectedGroup] = useState<WorkoutTemplate['weekGroup']>('inseason');
  const [editingReadiness, setEditingReadiness] = useState(false);
  const [aiCoachMode, setAiCoachMode] = useState<AiCoachMode | null>(null);
  const [refreshingGarmin, setRefreshingGarmin] = useState(false);

  const freshReadiness = isReadinessFresh(state.readiness) ? state.readiness : null;
  const [draftScore, setDraftScore] = useState<number>(freshReadiness?.score ?? 75);
  const [draftBattery, setDraftBattery] = useState<string>(
    freshReadiness?.bodyBattery !== undefined ? String(freshReadiness.bodyBattery) : '',
  );
  const [draftSleep, setDraftSleep] = useState<string>(
    freshReadiness?.sleepScore !== undefined ? String(freshReadiness.sleepScore) : '',
  );
  const [draftHrv, setDraftHrv] = useState<NonNullable<GarminReadinessData['hrvStatus']>>(
    freshReadiness?.hrvStatus ?? 'balanced',
  );

  const readinessMeta = useMemo(
    () => (freshReadiness ? getReadinessMeta(freshReadiness.score) : null),
    [freshReadiness],
  );

  const filteredTemplates = useMemo(
    () => state.templates.filter((t) => t.weekGroup === selectedGroup),
    [state.templates, selectedGroup],
  );

  const workoutsThisWeek = useMemo(() => {
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const { matchedActivityIds } = matchGarminActivitiesToSessions(
      state.sessions,
      garminActivities,
    );
    const gymCount = state.sessions.filter(
      (s) => now - new Date(s.date).getTime() <= sevenDaysMs,
    ).length;
    const garminCount = garminActivities.filter((a) => {
      if (matchedActivityIds.has(a.activityId)) return false;
      const t = new Date(a.startTime.replace(' ', 'T')).getTime();
      return !Number.isNaN(t) && now - t <= sevenDaysMs;
    }).length;
    return { gymCount, garminCount, total: gymCount + garminCount };
  }, [state.sessions, garminActivities]);

  const handleSaveReadiness = () => {
    setReadiness({
      score: draftScore,
      bodyBattery: draftBattery ? Number(draftBattery) : undefined,
      sleepScore: draftSleep ? Number(draftSleep) : undefined,
      hrvStatus: draftHrv,
    });
    setEditingReadiness(false);
  };

  const handleStartTemplate = (template: WorkoutTemplate) => {
    startWorkoutFromTemplate(template, true);
    onOpenActiveWorkout();
  };

  const handleStartFree = () => {
    startFreeWorkout();
    onOpenActiveWorkout();
  };

  const handleExportTcx = (e: React.MouseEvent, template: WorkoutTemplate) => {
    e.stopPropagation();
    const adapted = adaptTemplateForReadiness(template, freshReadiness);
    const tcx = exportTemplateToTcx(adapted, state.exercises);
    const safeName = template.id.replace(/[^a-z0-9_-]/gi, '_');
    downloadTextFile(`${safeName}.tcx`, tcx);
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Resume Active Workout Banner */}
      {state.activeWorkout && (
        <button
          type="button"
          onClick={onOpenActiveWorkout}
          className="w-full text-left rounded-2xl bg-brand-primary text-white p-4 shadow-md flex items-center justify-between gap-3 active:scale-[0.99] transition-transform"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/80">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              Laufendes Workout
            </div>
            <div className="font-bold text-base truncate mt-0.5">
              {state.activeWorkout.templateName}
            </div>
            <div className="text-xs text-white/80 mt-0.5">
              {state.activeWorkout.exercises.reduce(
                (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
                0,
              )}{' '}
              Sätze erledigt · Tippen zum Fortsetzen
            </div>
          </div>
          <ChevronRight className="w-5 h-5 flex-shrink-0" />
        </button>
      )}

      {/* Compact Stats + Garmin Readiness Card */}
      <section className="rounded-2xl bg-surface border border-border p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm text-main">Garmin Readiness</h2>
              <p className="text-xs text-muted">
                {workoutsThisWeek.total} Trainings in 7 Tagen
                {workoutsThisWeek.garminCount > 0
                  ? ` (${workoutsThisWeek.garminCount} Garmin, ${workoutsThisWeek.gymCount} Gym)`
                  : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={async () => {
                setRefreshingGarmin(true);
                await refreshGarminSync();
                setRefreshingGarmin(false);
              }}
              title="Garmin-Daten aus Cloud neu laden"
              className="p-1.5 rounded-xl bg-surface-alt hover:bg-border/50 text-muted hover:text-main border border-border transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingGarmin ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setEditingReadiness((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-alt hover:bg-border/50 text-main border border-border transition-colors"
            >
              <Sliders className="w-3.5 h-3.5" />
              {editingReadiness ? 'Schließen' : freshReadiness ? 'Ändern' : 'Eintragen'}
            </button>
          </div>
        </div>

        {freshReadiness && readinessMeta && !editingReadiness && (
          <div className="flex items-center gap-3 pt-1">
            <div
              className="w-14 h-14 rounded-2xl flex flex-col items-center justify-center font-bold text-lg border-2 flex-shrink-0 bg-surface-alt"
              style={{ borderColor: readinessMeta.ringColor }}
            >
              <span>{freshReadiness.score}</span>
              <span className="text-[9px] font-medium text-muted -mt-1">/ 100</span>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${readinessMeta.badgeClass}`}
                >
                  {readinessMeta.label}
                </span>
                {freshReadiness.bodyBattery !== undefined && (
                  <span className="text-[11px] text-muted">
                    Battery {freshReadiness.bodyBattery}
                  </span>
                )}
                {freshReadiness.sleepScore !== undefined && (
                  <span className="text-[11px] text-muted">
                    · Schlaf {freshReadiness.sleepScore}
                  </span>
                )}
                {freshReadiness.restingHr !== undefined && (
                  <span className="text-[11px] text-muted">
                    · RHR {freshReadiness.restingHr}
                  </span>
                )}
                {freshReadiness.source === 'garmin' && garminSyncedAt && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-500/10 px-1.5 py-0.5 rounded-full font-semibold">
                    <Watch className="w-2.5 h-2.5" />
                    Auto-Sync
                  </span>
                )}
              </div>
              <p className="text-xs text-muted leading-snug">
                {readinessMeta.shortAdvice}
              </p>
            </div>
          </div>
        )}

        {!freshReadiness && !editingReadiness && (
          <p className="text-xs text-muted">
            Trag kurz deinen Garmin Training Readiness Score ein, damit Sätze &
            Auto-Progression automatisch an deine Tagesform angepasst werden.
          </p>
        )}

        {editingReadiness && (
          <div className="pt-2 border-t border-border space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                <span>Readiness Score</span>
                <span className="text-brand-primary font-bold">
                  {draftScore} · {getReadinessMeta(draftScore).label}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={draftScore}
                onChange={(e) => setDraftScore(Number(e.target.value))}
                className="w-full accent-brand-primary"
              />
              <p className="text-[11px] text-muted mt-0.5">
                {getReadinessMeta(draftScore).shortAdvice}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-muted space-y-1">
                <span>Body Battery</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="z.B. 78"
                  value={draftBattery}
                  onChange={(e) => setDraftBattery(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-alt border border-border text-sm text-main"
                />
              </label>
              <label className="text-[11px] text-muted space-y-1">
                <span>Schlaf-Score</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="z.B. 82"
                  value={draftSleep}
                  onChange={(e) => setDraftSleep(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-alt border border-border text-sm text-main"
                />
              </label>
              <label className="text-[11px] text-muted space-y-1">
                <span>HRV-Status</span>
                <select
                  value={draftHrv}
                  onChange={(e) =>
                    setDraftHrv(e.target.value as NonNullable<GarminReadinessData['hrvStatus']>)
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-surface-alt border border-border text-sm text-main"
                >
                  <option value="balanced">Balanced</option>
                  <option value="unbalanced">Unbalanced</option>
                  <option value="low">Niedrig</option>
                  <option value="poor">Schlecht</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2">
              {freshReadiness && (
                <button
                  type="button"
                  onClick={() => {
                    clearReadiness();
                    setEditingReadiness(false);
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium text-muted hover:text-main"
                >
                  Zurücksetzen
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveReadiness}
                className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand-primary text-white shadow-xs"
              >
                Speichern
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Recent Garmin Activities Strip (when auto-sync has data) */}
      {garminActivities.length > 0 && (
        <section className="rounded-2xl bg-surface border border-border p-3.5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-main flex items-center gap-1.5">
              <Watch className="w-3.5 h-3.5 text-brand-primary" />
              Letzte Garmin-Aktivitäten
            </span>
            {garminSyncedAt && (
              <span className="text-[11px] text-muted">
                Sync: {new Date(garminSyncedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {garminActivities.slice(0, 5).map((act) => (
              <div
                key={act.activityId}
                className="min-w-[145px] rounded-xl bg-surface-alt border border-border/70 px-3 py-2 flex-shrink-0"
              >
                <div className="text-xs font-semibold text-main truncate">{act.name}</div>
                <div className="text-[11px] text-muted mt-0.5">
                  {act.durationMinutes} min
                  {act.avgHr ? ` · ${act.avgHr} bpm` : ''}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Daily AI Stretching Card */}
      {(() => {
        const todayKey = new Date().toISOString().slice(0, 10);
        const todayStretch =
          state.dailyStretch && state.dailyStretch.date === todayKey
            ? state.dailyStretch
            : null;
        const doneCount = todayStretch?.completedIds.length ?? 0;
        const totalCount = todayStretch?.items.length ?? 0;
        const allDone = totalCount > 0 && doneCount >= totalCount;

        return (
          <section className="rounded-2xl bg-surface border border-border p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center flex-shrink-0">
                  <HeartPulse className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-bold text-sm text-main truncate">
                      Tägliches Dehnen
                    </h2>
                    {state.stretchCompletedDates.length > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700">
                        {state.stretchCompletedDates.length} Tage
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted truncate">
                    {todayStretch
                      ? `${todayStretch.title} · ${doneCount}/${totalCount} erledigt`
                      : 'Jeden Tag frisch & gesund für Volleyball + Alltag'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAiCoachMode('daily_stretch')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/25 transition-colors flex-shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {todayStretch ? 'Neu' : 'Erstellen'}
              </button>
            </div>

            {todayStretch && (
              <div className="space-y-2 pt-1">
                {todayStretch.coachNote && (
                  <p className="text-xs text-muted bg-surface-alt/80 border border-border/60 rounded-xl px-3 py-2 leading-snug">
                    {todayStretch.coachNote}
                  </p>
                )}
                <div className="space-y-1.5">
                  {todayStretch.items.map((item) => {
                    const checked = todayStretch.completedIds.includes(item.id);
                    const liked = state.likedStretches.includes(item.name);
                    return (
                      <div
                        key={item.id}
                        className={`w-full rounded-xl p-2.5 border flex items-start gap-2.5 transition-colors ${
                          checked
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : 'bg-surface-alt/60 border-border/70'
                        }`}
                      >
                        <ExercisePreviewButton
                          fallbackName={item.name}
                          overrideMedia={getStretchMedia(item.name, item.focusArea)}
                          overrideNotes={item.howTo}
                          overrideBadge={`${item.focusArea} · ${item.durationSeconds}s${item.perSide ? '/Seite' : ''}`}
                          size="sm"
                        />
                        <button
                          type="button"
                          onClick={() => toggleDailyStretchItem(item.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`font-semibold ${
                                checked ? 'line-through text-muted' : 'text-main'
                              }`}
                            >
                              {item.name}
                            </span>
                            <span className="text-[10px] font-semibold text-muted flex-shrink-0">
                              {item.durationSeconds}s{item.perSide ? '/Seite' : ''}
                            </span>
                          </div>
                          {!checked && item.howTo && (
                            <p className="text-[11px] text-muted mt-0.5 leading-snug">
                              {item.howTo}
                            </p>
                          )}
                        </button>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleLikeStretch(item.name)}
                            title={liked ? 'Aus Favoriten entfernen' : 'Als Lieblings-Dehnung merken'}
                            className={`p-1.5 rounded-lg transition-colors ${
                              liked
                                ? 'text-rose-600 bg-rose-500/10'
                                : 'text-muted hover:text-rose-600'
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleDailyStretchItem(item.id)}
                            aria-label="Dehnung abhaken"
                            className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                              checked
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-surface border-border text-muted'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {allDone && (
                  <div className="text-xs font-bold text-emerald-700 text-center pt-1">
                    Stark! Heutige Dehn-Routine komplett erledigt.
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })()}

      {/* Workout Quick-Start Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-bold text-base text-main flex items-center gap-2">
            <Flame className="w-4 h-4 text-brand-primary" />
            Workout starten
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAiCoachMode('workout')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-brand-primary/15 text-brand-primary hover:bg-brand-primary/25 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              KI-Plan
            </button>
            <button
              type="button"
              onClick={handleStartFree}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface border border-border text-main hover:bg-surface-alt transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Frei
            </button>
          </div>
        </div>

        {/* Clean Group Filter Pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {WEEK_GROUPS.map((g) => {
            const count = state.templates.filter((t) => t.weekGroup === g.key).length;
            if (g.key === 'custom' && count === 0) return null;
            const active = selectedGroup === g.key;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => setSelectedGroup(g.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors border ${
                  active
                    ? 'bg-brand-primary text-white border-brand-primary'
                    : 'bg-surface text-muted border-border hover:text-main'
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>

        {/* Template Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredTemplates.map((template) => {
            const adapted = adaptTemplateForReadiness(template, freshReadiness);
            const totalSets = adapted.exercises.reduce((sum, e) => sum + e.targetSets, 0);
            const wasAdapted =
              freshReadiness !== null &&
              (readinessMeta?.zone === 'moderate' ||
                readinessMeta?.zone === 'low' ||
                readinessMeta?.zone === 'rest');

            return (
              <div
                key={template.id}
                className="rounded-2xl bg-surface border border-border p-4 shadow-xs flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-sm text-main leading-snug">
                      {template.name}
                    </h3>
                    <button
                      type="button"
                      onClick={(e) => handleExportTcx(e, template)}
                      title="Als Garmin TCX exportieren"
                      className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-surface-alt transition-colors flex-shrink-0"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-muted line-clamp-2">{template.description}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-alt border border-border/60">
                      <Dumbbell className="w-3 h-3" />
                      {adapted.exercises.length} Übungen · {totalSets} Sätze
                    </span>
                    {wasAdapted && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 border border-amber-500/20 font-medium">
                        <Sparkles className="w-3 h-3" />
                        Readiness angepasst
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleStartTemplate(template)}
                  className="w-full py-2.5 px-4 rounded-xl bg-brand-primary hover:opacity-95 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Starten
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {aiCoachMode && (
        <AiCoachModal
          initialMode={aiCoachMode}
          onClose={() => setAiCoachMode(null)}
          onStartGenerated={(tpl) => {
            startWorkoutFromTemplate(tpl, false);
            onOpenActiveWorkout();
          }}
        />
      )}
    </div>
  );
};
