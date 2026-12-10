import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  Database,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  Sliders,
  Sun,
  UploadCloud,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const SettingsView: React.FC = () => {
  const {
    state,
    updateSettings,
    authUser,
    syncStatus,
    syncError,
    lastSyncedAt,
    supabaseReady,
    signInWithEmail,
    signOutCloud,
    pushLocalToCloudNow,
    pullCloudToLocalNow,
  } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await signInWithEmail(email, password);
      setMessage({
        type: 'ok',
        text: 'Erfolgreich angemeldet und mit Family-App Supabase synchronisiert!',
      });
      setPassword('');
    } catch (err) {
      setMessage({
        type: 'err',
        text:
          err instanceof Error ? err.message : 'Authentifizierung fehlgeschlagen.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-24">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Einstellungen & Family-App Cloud-Sync
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Konfiguriere FSRS-Parameter, Erscheinungsbild und deine Synchronisation über die gemeinsame Family-App-Datenbank.
        </p>
      </div>

      {/* Theme & FSRS */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <Sliders className="h-4 w-4 text-indigo-500" />
            FSRS Algorithmus & Design
          </h2>
          <button
            type="button"
            onClick={() =>
              updateSettings({
                theme: state.settings.theme === 'dark' ? 'light' : 'dark',
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {state.settings.theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                Hell-Modus
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-indigo-500" />
                Dunkel-Modus
              </>
            )}
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Ziel-Erinnerungsquote (Retention)
              </span>
              <span className="font-mono font-semibold text-indigo-500">
                {Math.round(state.settings.requestRetention * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.8}
              max={0.97}
              step={0.01}
              value={state.settings.requestRetention}
              onChange={(e) =>
                updateSettings({ requestRetention: Number(e.target.value) })
              }
              className="w-full accent-indigo-500"
            />
            <p className="text-xs text-slate-500">
              Standard: 90%. Höher (93–95%) = häufiger wiederholen vor Klausuren.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Max. Intervall (Tage)
              </label>
              <input
                type="number"
                min={1}
                max={3650}
                value={state.settings.maximumInterval}
                onChange={(e) =>
                  updateSettings({
                    maximumInterval: Math.max(1, Number(e.target.value) || 365),
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-700">
              <div>
                <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  FSRS Fuzzing
                </div>
                <div className="text-xs text-slate-500">
                  Verteilt Fälligkeiten leicht
                </div>
              </div>
              <input
                type="checkbox"
                checked={state.settings.enableFuzz}
                onChange={(e) => updateSettings({ enableFuzz: e.target.checked })}
                className="h-4 w-4 accent-indigo-500"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Family-App Supabase Cloud Sync */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <Database className="h-4 w-4 text-emerald-500" />
            Family-App Cloud-Sync (Handy ↔ PC)
          </h2>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              syncStatus === 'synced'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : syncStatus === 'error'
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {authUser ? (
              <Cloud className="h-3.5 w-3.5" />
            ) : (
              <CloudOff className="h-3.5 w-3.5" />
            )}
            {syncStatus === 'synced'
              ? 'Synchronisiert'
              : syncStatus === 'syncing'
                ? 'Synchronisiere...'
                : syncStatus === 'error'
                  ? 'Sync-Fehler'
                  : supabaseReady
                    ? 'Bereit (nicht angemeldet)'
                    : 'Nur lokal'}
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400">
          Verbunden mit dem Family-App-Projekt (<code className="rounded bg-slate-100 px-1 dark:bg-slate-800">yoenyfrwlilcbhklfucr</code>, Tabellen <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">fn_*</code>, Admin-RLS aktiv).
        </p>

        {message && (
          <div
            className={`rounded-xl border p-3 text-xs sm:text-sm ${
              message.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            }`}
          >
            {message.text}
          </div>
        )}

        {syncError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
            {syncError}
          </div>
        )}

        {supabaseReady && !authUser && (
          <form
            onSubmit={handleAuthSubmit}
            className="space-y-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
          >
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Standalone-Login (falls nicht über Family-App geöffnet)
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Family-App Admin E-Mail"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Passwort"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              {busy ? 'Bitte warten...' : 'Anmelden & Sync starten'}
            </button>
          </form>
        )}

        {authUser && (
          <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Verbunden als {authUser.email}
                </div>
                {lastSyncedAt && (
                  <div className="text-xs text-slate-500">
                    Letzter Sync:{' '}
                    {new Date(lastSyncedAt).toLocaleTimeString('de-DE')}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={signOutCloud}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Abmelden
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => pushLocalToCloudNow().catch(() => {})}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Lokal → Cloud hochladen
              </button>
              <button
                type="button"
                onClick={() => pullCloudToLocalNow().catch(() => {})}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Cloud → Lokal laden
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
