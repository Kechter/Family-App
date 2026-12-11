import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Dumbbell, Watch } from 'lucide-react';
import { matchGarminActivitiesToSessions } from '../lib/gymLogic';
import type { GarminActivity, WorkoutSession } from '../types';

interface TrainingCalendarProps {
  sessions: WorkoutSession[];
  garminActivities: GarminActivity[];
}

interface DayEntry {
  id: string;
  kind: 'gym' | 'garmin';
  title: string;
  subtitle: string;
  details?: string[];
}

const WEEKDAYS_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function toDateKey(raw: string): string {
  // Works for both ISO ("2026-12-10T17:00:00Z") and Garmin ("2026-12-10 18:30:00")
  if (!raw) return '';
  return raw.slice(0, 10);
}

export const TrainingCalendar: React.FC<TrainingCalendarProps> = ({
  sessions,
  garminActivities,
}) => {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0..11
  const [selectedKey, setSelectedKey] = useState<string>(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
  );

  const entriesByDate = useMemo(() => {
    const map: Record<string, DayEntry[]> = {};
    const add = (key: string, entry: DayEntry) => {
      if (!key) return;
      if (!map[key]) map[key] = [];
      map[key].push(entry);
    };

    const { bySessionId, matchedActivityIds } = matchGarminActivitiesToSessions(
      sessions,
      garminActivities,
    );

    for (const s of sessions) {
      const mins = Math.max(1, Math.round(s.durationSeconds / 60));
      const garmin = bySessionId.get(s.id);
      const hrPart = garmin?.avgHr ? ` · Ø ${garmin.avgHr} bpm` : '';
      const kcalPart = garmin?.calories ? ` · ${garmin.calories} kcal` : '';
      add(toDateKey(s.date), {
        id: s.id,
        kind: 'gym',
        title: s.templateName,
        subtitle: `${mins} min · ${s.sets.length} Sätze · ${Math.round(s.totalVolumeKg)} kg${hrPart}${kcalPart}`,
      });
    }

    for (const a of garminActivities) {
      if (matchedActivityIds.has(a.activityId)) continue;
      let details: string[] | undefined;
      if (a.exerciseSets && a.exerciseSets.length > 0) {
        const grouped = new Map<string, string[]>();
        for (const s of a.exerciseSets) {
          const list = grouped.get(s.exerciseName) ?? [];
          list.push(`${s.weightKg}kg×${s.reps}`);
          grouped.set(s.exerciseName, list);
        }
        details = Array.from(grouped.entries()).map(
          ([name, sets]) => `${name}: ${sets.join(', ')}`,
        );
      }
      add(toDateKey(a.startTime), {
        id: `garmin_${a.activityId}`,
        kind: 'garmin',
        title: a.name,
        subtitle: `${a.durationMinutes} min${a.avgHr ? ` · Ø ${a.avgHr} bpm` : ''}${a.calories ? ` · ${a.calories} kcal` : ''}`,
        details,
      });
    }
    return map;
  }, [sessions, garminActivities]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('de-DE', {
    month: 'long',
    year: 'numeric',
  });

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Monday = 0, Sunday = 6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const result: Array<{ day: number | null; key: string }> = [];
    for (let i = 0; i < startOffset; i++) {
      result.push({ day: null, key: `empty_${i}` });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      result.push({ day: d, key });
    }
    return result;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedEntries = entriesByDate[selectedKey] ?? [];
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return (
    <section className="rounded-2xl bg-surface border border-border p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-sm text-main flex items-center gap-1.5">
          <CalendarIcon className="w-4 h-4 text-brand-primary" />
          Trainings-Kalender
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={prevMonth}
            className="p-1.5 rounded-lg bg-surface-alt border border-border text-muted hover:text-main"
            aria-label="Vorheriger Monat"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold text-main min-w-[110px] text-center capitalize">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={nextMonth}
            className="p-1.5 rounded-lg bg-surface-alt border border-border text-muted hover:text-main"
            aria-label="Nächster Monat"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-muted">
        {WEEKDAYS_DE.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell) => {
          if (cell.day === null) {
            return <div key={cell.key} className="h-10" />;
          }
          const items = entriesByDate[cell.key] ?? [];
          const hasGym = items.some((i) => i.kind === 'gym');
          const hasGarmin = items.some((i) => i.kind === 'garmin');
          const isSelected = cell.key === selectedKey;
          const isToday = cell.key === todayKey;

          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => setSelectedKey(cell.key)}
              className={`h-10 rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors border ${
                isSelected
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : isToday
                    ? 'bg-brand-primary/10 text-brand-primary border-brand-primary/30'
                    : items.length > 0
                      ? 'bg-surface-alt text-main border-border/80'
                      : 'bg-transparent text-muted border-transparent hover:bg-surface-alt/60'
              }`}
            >
              <span>{cell.day}</span>
              {(hasGym || hasGarmin) && (
                <div className="flex items-center gap-0.5">
                  {hasGym && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-white' : 'bg-brand-primary'
                      }`}
                    />
                  )}
                  {hasGarmin && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-emerald-200' : 'bg-emerald-500'
                      }`}
                    />
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-[11px] text-muted pt-0.5">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-brand-primary" />
          Gym-Workout
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          Garmin (Volleyball, etc.)
        </span>
      </div>

      {/* Selected Day Details */}
      <div className="pt-2 border-t border-border/70 space-y-1.5">
        <div className="text-xs font-bold text-main">
          {new Date(`${selectedKey}T12:00:00`).toLocaleDateString('de-DE', {
            weekday: 'long',
            day: '2-digit',
            month: 'long',
          })}
        </div>
        {selectedEntries.length === 0 ? (
          <p className="text-xs text-muted">Keine Trainings an diesem Tag.</p>
        ) : (
          <div className="space-y-1.5">
            {selectedEntries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl bg-surface-alt border border-border/70 px-3 py-2 flex items-center gap-2.5"
              >
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    entry.kind === 'gym'
                      ? 'bg-brand-primary/15 text-brand-primary'
                      : 'bg-emerald-500/15 text-emerald-700'
                  }`}
                >
                  {entry.kind === 'gym' ? (
                    <Dumbbell className="w-3.5 h-3.5" />
                  ) : (
                    <Watch className="w-3.5 h-3.5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-main truncate">
                    {entry.title}
                  </div>
                  <div className="text-[11px] text-muted">{entry.subtitle}</div>
                  {entry.details && entry.details.length > 0 && (
                    <div className="mt-1.5 space-y-0.5 text-[11px] text-muted border-t border-border/50 pt-1">
                      {entry.details.map((line, i) => (
                        <div key={i} className="truncate">
                          • {line}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
