import React, { useState } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  Cloud,
  CloudOff,
  Dumbbell,
  TrendingUp,
} from 'lucide-react';
import { GymProvider, useGym } from './context/GymContext';
import { ActiveWorkoutView } from './components/ActiveWorkoutView';
import { HomeView } from './components/HomeView';
import { PlansAndExercisesView } from './components/PlansAndExercisesView';
import { ProgressView } from './components/ProgressView';
import type { WorkoutTemplate } from './types';

type GymTab = 'home' | 'plans' | 'progress';

interface GymAppProps {
  onBackToFamily?: () => void;
}

const GymShell: React.FC<GymAppProps> = ({ onBackToFamily }) => {
  const { state, syncStatus, startWorkoutFromTemplate } = useGym();
  const [tab, setTab] = useState<GymTab>('home');
  const [showActiveWorkout, setShowActiveWorkout] = useState(
    () => Boolean(state.activeWorkout),
  );

  const handleStartTemplate = (template: WorkoutTemplate) => {
    startWorkoutFromTemplate(template, true);
    setShowActiveWorkout(true);
  };

  if (showActiveWorkout && state.activeWorkout) {
    return <ActiveWorkoutView onClose={() => setShowActiveWorkout(false)} />;
  }

  return (
    <div className="h-full w-full flex flex-col bg-canvas text-main overflow-hidden">
      {/* Compact Gym Header */}
      <header className="pt-safe md:pt-0 flex-shrink-0 bg-surface/95 backdrop-blur-md border-b border-border px-3 sm:px-4 min-h-[3.5rem] py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {onBackToFamily && (
            <button
              type="button"
              onClick={onBackToFamily}
              className="md:hidden inline-flex items-center gap-1 h-9 px-2.5 rounded-xl bg-surface-alt border border-border text-xs font-semibold text-main active:scale-95 transition-transform flex-shrink-0"
              title="Zurück zur Familien-App"
              aria-label="Zurück zur Familien-App"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Family</span>
            </button>
          )}
          <div className="w-8 h-8 rounded-xl bg-brand-primary/15 text-brand-primary flex items-center justify-center flex-shrink-0">
            <Dumbbell className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display font-bold text-sm sm:text-base leading-tight truncate">
              VolleyForge Gym
            </h1>
            <p className="text-[11px] text-muted leading-tight">
              Privat · Training & Garmin
            </p>
          </div>
        </div>

        {/* Desktop Sub-Nav Tabs */}
        <nav className="hidden md:flex items-center gap-1 bg-surface-alt p-1 rounded-xl border border-border">
          {(
            [
              ['home', 'Training', Dumbbell],
              ['plans', 'Pläne & Übungen', ClipboardList],
              ['progress', 'Fortschritt', TrendingUp],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                tab === key
                  ? 'bg-surface text-main shadow-xs'
                  : 'text-muted hover:text-main'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </nav>

        {/* Sync Badge */}
        <div
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-surface-alt border border-border text-muted flex-shrink-0"
          title="Cloud-Sync Status"
        >
          {syncStatus === 'offline' || syncStatus === 'error' ? (
            <CloudOff className="w-3.5 h-3.5 text-amber-600" />
          ) : (
            <Cloud
              className={`w-3.5 h-3.5 ${
                syncStatus === 'synced'
                  ? 'text-emerald-600'
                  : syncStatus === 'syncing'
                    ? 'text-brand-primary animate-pulse'
                    : 'text-muted'
              }`}
            />
          )}
          <span className="hidden xs:inline">
            {syncStatus === 'synced'
              ? 'Sync'
              : syncStatus === 'syncing'
                ? 'Lädt...'
                : syncStatus === 'error'
                  ? 'Fehler'
                  : 'Lokal'}
          </span>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 pt-4 pb-6">
          {tab === 'home' && (
            <HomeView onOpenActiveWorkout={() => setShowActiveWorkout(true)} />
          )}
          {tab === 'plans' && (
            <PlansAndExercisesView onStartTemplate={handleStartTemplate} />
          )}
          {tab === 'progress' && <ProgressView />}
        </div>
      </div>

      {/* Mobile Bottom Navigation (always pinned inside fixed viewport) */}
      <nav className="md:hidden pb-safe flex-shrink-0 bg-surface/95 backdrop-blur-md border-t border-border px-2 pt-1.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] grid grid-cols-3 gap-1">
        {(
          [
            ['home', 'Training', Dumbbell],
            ['plans', 'Pläne', ClipboardList],
            ['progress', 'Fortschritt', TrendingUp],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`min-h-[52px] flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold transition-colors active:scale-95 ${
                active ? 'text-brand-primary bg-brand-primary/10 font-bold' : 'text-muted'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export const GymApp: React.FC<GymAppProps> = ({ onBackToFamily }) => {
  return (
    <GymProvider>
      <GymShell onBackToFamily={onBackToFamily} />
    </GymProvider>
  );
};

export default GymApp;
