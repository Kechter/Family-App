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
    <div className="h-full flex flex-col bg-canvas text-main overflow-hidden">
      {/* Compact Gym Header */}
      <header className="flex-shrink-0 bg-surface border-b border-border px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {onBackToFamily && (
            <button
              type="button"
              onClick={onBackToFamily}
              className="md:hidden p-2 -ml-1 rounded-xl text-muted hover:text-main hover:bg-surface-alt"
              title="Zurück zur Familien-App"
            >
              <ArrowLeft className="w-5 h-5" />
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
        <nav className="hidden sm:flex items-center gap-1 bg-surface-alt p-1 rounded-xl border border-border">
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
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 pt-4">
          {tab === 'home' && (
            <HomeView onOpenActiveWorkout={() => setShowActiveWorkout(true)} />
          )}
          {tab === 'plans' && (
            <PlansAndExercisesView onStartTemplate={handleStartTemplate} />
          )}
          {tab === 'progress' && <ProgressView />}
        </div>
      </div>

      {/* Mobile Bottom Navigation (3 clean tabs) */}
      <nav className="sm:hidden flex-shrink-0 bg-surface border-t border-border px-2 py-1.5 grid grid-cols-3 gap-1">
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
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
                active ? 'text-brand-primary bg-brand-primary/10' : 'text-muted'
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
