import React, { useEffect, useState } from 'react';
import { useFamily } from '../FamilyContext';
import { familyService } from '../familyService';
import type { Profile } from '../types';
import { UiAlert, UiAvatar, UiBadge, UiButton, UiCard } from '../ui';

export interface LoginPageProps {
  onSuccessNavigate?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccessNavigate }) => {
  const { signIn, demoSignIn, isDemoMode } = useFamily();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoadingId, setDemoLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [demoProfiles, setDemoProfiles] = useState<Profile[]>([]);

  useEffect(() => {
    if (!isDemoMode) return;
    let active = true;
    familyService.getAllProfiles().then((profiles) => {
      if (active) setDemoProfiles(profiles);
    });
    return () => {
      active = false;
    };
  }, [isDemoMode]);

  const navigateAfterLogin = () => {
    if (onSuccessNavigate) {
      onSuccessNavigate();
    } else {
      window.location.hash = '#/wichteln';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await signIn(email, password);
      if (res.error) {
        setError(res.error);
        return;
      }
      navigateAfterLogin();
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (profileId: string) => {
    setError(null);
    setDemoLoadingId(profileId);
    try {
      const user = await demoSignIn(profileId);
      if (user) {
        navigateAfterLogin();
      } else {
        setError('Demo-Anmeldung fehlgeschlagen.');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Demo-Anmeldung fehlgeschlagen.',
      );
    } finally {
      setDemoLoadingId(null);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-canvas px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-16 h-16 rounded-card bg-surface-alt border border-border flex items-center justify-center shadow-sm">
            <img
              src="./assets/icon.svg"
              alt="Familien-App Logo"
              className="w-10 h-10 object-contain"
            />
          </div>
          <div>
            <h1 className="page-title">Familien-App</h1>
            <p className="page-subtitle">
              Gemeinsamer Familienbereich &amp; Wichteln
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <UiCard className="space-y-5">
          <UiAlert
            type="error"
            message={error}
            dismissible
            onDismiss={() => setError(null)}
          />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="form-label">
                E-Mail
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                placeholder="name@familie.de"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="form-label">
                Passwort
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-field"
              />
            </div>

            <UiButton
              type="submit"
              variant="primary"
              block
              loading={loading}
              disabled={demoLoadingId !== null}
            >
              Anmelden
            </UiButton>
          </form>

          <p className="text-xs text-center text-muted pt-1">
            Noch keinen Zugang? Zugänge werden intern vom Familien-Admin im Profil angelegt.
          </p>
        </UiCard>

        {/* Demo Quick-Login Section */}
        {isDemoMode && (
          <UiCard variant="subtle" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-main">
                ⚡ Schnell-Login (Demo-Modus)
              </span>
              <UiBadge variant="warning">Passwort: familie2026</UiBadge>
            </div>

            <div className="space-y-2">
              {demoProfiles.map((profile) => {
                const isBusy = demoLoadingId === profile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    disabled={loading || demoLoadingId !== null}
                    onClick={() => handleDemoLogin(profile.id)}
                    className="w-full flex items-center justify-between gap-3 rounded-input bg-surface border border-border px-3 py-2.5 text-left transition-all hover:border-brand-primary/50 hover:bg-surface-alt/40 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UiAvatar
                        name={profile.username}
                        color={profile.avatar_color}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-main truncate">
                            {profile.username}
                          </span>
                          {profile.role === 'admin' && (
                            <UiBadge variant="primary">Admin</UiBadge>
                          )}
                        </div>
                        <p className="text-xs text-muted truncate">
                          {profile.email}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-brand-primary shrink-0">
                      {isBusy ? 'Lädt…' : 'Anmelden →'}
                    </span>
                  </button>
                );
              })}
            </div>
          </UiCard>
        )}
      </div>
    </div>
  );
};
