import React, { useCallback, useEffect, useState } from 'react';
import { useFamily } from '../FamilyContext';
import { familyService } from '../familyService';
import type { Profile } from '../types';
import { UiAlert, UiAvatar, UiBadge, UiButton, UiCard, UiConfirmModal } from '../ui';

const PRESET_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'Rot', hex: '#dc2626' },
  { name: 'Blau', hex: '#2563eb' },
  { name: 'Grün', hex: '#15803d' },
  { name: 'Gelb', hex: '#eab308' },
  { name: 'Orange', hex: '#ea580c' },
  { name: 'Lila', hex: '#7c3aed' },
  { name: 'Rosa', hex: '#db2777' },
  { name: 'Türkis', hex: '#0d9488' },
  { name: 'Braun', hex: '#78350f' },
  { name: 'Grau', hex: '#64748b' },
];

const PASSWORD_WORDS = [
  'stern',
  'tannen',
  'kerze',
  'schnee',
  'engel',
  'winter',
  'glanz',
  'wunder',
  'komet',
  'punsch',
] as const;

const PASSWORD_SYMBOLS = ['!', '#', '$', '%', '&', '*', '?'] as const;

function getSecureRandomInt(maxExclusive: number): number {
  if (
    typeof window !== 'undefined' &&
    window.crypto &&
    typeof window.crypto.getRandomValues === 'function'
  ) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let val = 0;
    do {
      window.crypto.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function createReadablePassword(): string {
  const word1 = PASSWORD_WORDS[getSecureRandomInt(PASSWORD_WORDS.length)];
  const word2 = PASSWORD_WORDS[getSecureRandomInt(PASSWORD_WORDS.length)];
  const digits = String(1000 + getSecureRandomInt(9000));
  const symbol = PASSWORD_SYMBOLS[getSecureRandomInt(PASSWORD_SYMBOLS.length)];
  return `${word1}-${word2}-${digits}${symbol}`;
}

function formatBirthday(birthday?: string | null): string {
  if (!birthday) return '–';
  const parts = birthday.split('-');
  if (parts.length === 3) {
    const months = [
      'Jan.',
      'Feb.',
      'März',
      'Apr.',
      'Mai',
      'Juni',
      'Juli',
      'Aug.',
      'Sept.',
      'Okt.',
      'Nov.',
      'Dez.',
    ];
    const day = parseInt(parts[2], 10);
    const month = parseInt(parts[1], 10) - 1;
    return `${day}. ${months[month] || ''}`;
  }
  return birthday;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    return true;
  } catch (err) {
    console.error('Kopieren fehlgeschlagen:', err);
    return false;
  }
}

export const ProfilePage: React.FC = () => {
  const { currentUser, setCurrentUser } = useFamily();
  const [familyMembers, setFamilyMembers] = useState<Profile[]>([]);

  // Section accordions
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [showFamilySection, setShowFamilySection] = useState(false);

  // Profile form state
  const [username, setUsername] = useState('');
  const [birthday, setBirthday] = useState('');
  const [avatarColor, setAvatarColor] = useState('#dc2626');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileError, setProfileError] = useState('');

  // Password form state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Admin invite form state
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteTempPassword, setInviteTempPassword] = useState(() =>
    createReadablePassword(),
  );
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [lastInviteText, setLastInviteText] = useState('');
  const [inviteCopied, setInviteCopied] = useState(false);

  // Admin password reset state
  const [resetTargetMember, setResetTargetMember] = useState<Profile | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetMessageText, setResetMessageText] = useState('');
  const [resetCopied, setResetCopied] = useState(false);

  // Admin role toggle & delete state
  const [roleToggleLoadingId, setRoleToggleLoadingId] = useState<string | null>(
    null,
  );
  const [deleteTargetMember, setDeleteTargetMember] = useState<Profile | null>(
    null,
  );
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [adminActionSuccess, setAdminActionSuccess] = useState('');
  const [adminActionError, setAdminActionError] = useState('');

  const loadData = useCallback(async () => {
    const [profile, members] = await Promise.all([
      familyService.getCurrentProfile(),
      familyService.getAllProfiles(),
    ]);
    if (profile) {
      setCurrentUser(profile);
      setUsername(profile.username || '');
      setBirthday(profile.birthday || '');
      setAvatarColor(profile.avatar_color || '#dc2626');
    }
    setFamilyMembers(members);
  }, [setCurrentUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const cleanName = username.trim();
    if (!cleanName) {
      setProfileError('Bitte gib einen gültigen Namen ein.');
      return;
    }

    setProfileLoading(true);
    setProfileError('');
    setProfileSuccess('');

    try {
      const payload: Partial<Profile> & { id: string } = {
        id: currentUser.id,
        username: cleanName,
        birthday: birthday || null,
        avatar_color: avatarColor || '#dc2626',
      };

      const { data, error } = await familyService.updateProfile(payload);
      if (error) throw new Error(error);

      setCurrentUser(data ?? { ...currentUser, ...payload });
      const members = await familyService.getAllProfiles();
      setFamilyMembers(members);
      setProfileSuccess('Dein Profil wurde erfolgreich gespeichert!');
      setTimeout(() => setProfileSuccess(''), 4000);
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Speichern des Profils.',
      );
    } finally {
      setProfileLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || !confirmPassword) {
      setPasswordError('Bitte fülle beide Passwort-Felder aus.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Die neuen Passwörter stimmen nicht überein.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Das Passwort muss mindestens 6 Zeichen lang sein.');
      return;
    }

    setPasswordLoading(true);
    setPasswordError('');
    setPasswordSuccess('');

    try {
      const { error } = await familyService.changePassword(newPassword);
      if (error) throw new Error(error);

      setPasswordSuccess('Dein Passwort wurde erfolgreich geändert!');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(''), 4000);
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Ändern des Passworts.',
      );
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !inviteName.trim() ||
      !inviteEmail.trim() ||
      inviteTempPassword.trim().length < 6
    ) {
      setInviteError(
        'Bitte alle Felder für die Einladung vollständig ausfüllen.',
      );
      return;
    }

    setInviteLoading(true);
    setInviteError('');
    setInviteSuccess('');
    setLastInviteText('');

    const cleanName = inviteName.trim();
    const cleanEmail = inviteEmail.trim();
    const cleanPassword = inviteTempPassword.trim();

    try {
      const { error, inviteText } =
        await familyService.createFamilyMemberInvite(
          cleanName,
          cleanEmail,
          cleanPassword,
          inviteRole,
        );

      if (error) throw new Error(error);

      setLastInviteText(inviteText);
      setInviteSuccess(
        `Familienmitglied "${cleanName}" wurde erfolgreich angelegt!`,
      );
      setFamilyMembers(await familyService.getAllProfiles());

      setInviteName('');
      setInviteEmail('');
      setInviteRole('member');
      setInviteTempPassword(createReadablePassword());
    } catch (err) {
      setInviteError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Erstellen der Einladung.',
      );
    } finally {
      setInviteLoading(false);
    }
  };

  const handleCopyInviteText = async () => {
    if (await copyTextToClipboard(lastInviteText)) {
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 3500);
    }
  };

  const openPasswordReset = (member: Profile) => {
    if (currentUser?.role !== 'admin') return;
    setResetTargetMember(member);
    setResetNewPassword(createReadablePassword());
    setResetError('');
    setResetSuccess('');
    setResetMessageText('');
    setResetCopied(false);
  };

  const closePasswordReset = () => {
    setResetTargetMember(null);
    setResetNewPassword('');
    setResetError('');
    setResetSuccess('');
    setResetMessageText('');
    setResetCopied(false);
  };

  const handleResetMemberPassword = async () => {
    if (currentUser?.role !== 'admin' || !resetTargetMember) return;

    const trimmedPassword = resetNewPassword.trim();
    if (trimmedPassword.length < 6) {
      setResetError('Das Passwort muss mindestens 6 Zeichen lang sein.');
      return;
    }

    setResetLoading(true);
    setResetError('');
    setResetSuccess('');
    setResetMessageText('');
    setResetCopied(false);

    try {
      const { error, messageText } =
        await familyService.adminResetUserPassword(
          resetTargetMember.id,
          trimmedPassword,
          resetTargetMember.username,
          resetTargetMember.email,
        );

      if (error) throw new Error(error);

      setResetSuccess(
        `Neues Passwort für "${resetTargetMember.username}" wurde gesetzt!`,
      );
      setResetMessageText(messageText);
    } catch (err) {
      setResetError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Zurücksetzen des Passworts.',
      );
    } finally {
      setResetLoading(false);
    }
  };

  const handleCopyResetText = async () => {
    if (await copyTextToClipboard(resetMessageText)) {
      setResetCopied(true);
      setTimeout(() => setResetCopied(false), 3500);
    }
  };

  const handleToggleMemberRole = async (member: Profile) => {
    if (currentUser?.role !== 'admin' || member.id === currentUser.id) return;

    const nextRole: 'admin' | 'member' =
      member.role === 'admin' ? 'member' : 'admin';
    setRoleToggleLoadingId(member.id);
    setAdminActionError('');
    setAdminActionSuccess('');

    try {
      const { error } = await familyService.adminSetUserRole(
        member.id,
        nextRole,
      );
      if (error) throw new Error(error);

      setFamilyMembers(await familyService.getAllProfiles());
      setAdminActionSuccess(
        `${member.username} ist jetzt ${nextRole === 'admin' ? 'Admin' : 'Mitglied'}.`,
      );
      setTimeout(() => setAdminActionSuccess(''), 4000);
    } catch (err) {
      setAdminActionError(
        err instanceof Error ? err.message : 'Fehler beim Ändern der Rolle.',
      );
    } finally {
      setRoleToggleLoadingId(null);
    }
  };

  const handleConfirmDeleteMember = async () => {
    if (currentUser?.role !== 'admin' || !deleteTargetMember) return;

    const target = deleteTargetMember;
    setDeleteLoading(true);
    setAdminActionError('');
    setAdminActionSuccess('');

    try {
      const { error } = await familyService.adminDeleteUser(target.id);
      if (error) throw new Error(error);

      if (resetTargetMember?.id === target.id) {
        closePasswordReset();
      }
      setDeleteTargetMember(null);
      setFamilyMembers(await familyService.getAllProfiles());
      setAdminActionSuccess(
        `Familienmitglied "${target.username}" wurde entfernt.`,
      );
      setTimeout(() => setAdminActionSuccess(''), 4000);
    } catch (err) {
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Löschen des Familienmitglieds.',
      );
      setDeleteTargetMember(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const isAdmin = currentUser?.role === 'admin';

  return (
    <div className="page-container max-w-3xl mx-auto space-y-6">
      {/* Header Section */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Mein Profil & Familie</h1>
          <p className="page-subtitle">
            Verwalte deine persönlichen Daten, dein Passwort und lade
            Familienmitglieder ein.
          </p>
        </div>
      </div>

      {/* SECTION 1: Mein Profil (Always Open) */}
      <UiCard extraClass="space-y-6">
        <div className="flex items-center gap-3 pb-3 border-b border-border">
          <div className="w-10 h-10 rounded-card bg-surface-alt text-brand-primary flex items-center justify-center text-xl flex-shrink-0 border border-border">
            👤
          </div>
          <div>
            <h2 className="section-title text-base sm:text-lg">Mein Profil</h2>
            <p className="text-xs text-muted">
              Name, Geburtstag und Profilfarbe
            </p>
          </div>
        </div>

        <UiAlert type="success" message={profileSuccess} />
        <UiAlert type="error" message={profileError} />

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label htmlFor="username" className="form-label">
              Name / Spitzname
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="z.B. Mama oder Jonathan"
              required
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="birthday" className="form-label">
              Geburtstag (für den Familienkalender)
            </label>
            <input
              id="birthday"
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <span className="form-label mb-2">Profilfarbe</span>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {PRESET_COLORS.map((col) => {
                  const isSelected = avatarColor === col.hex;
                  return (
                    <button
                      key={col.hex}
                      type="button"
                      onClick={() => setAvatarColor(col.hex)}
                      title={col.name}
                      style={{ backgroundColor: col.hex }}
                      className={`w-9 h-9 sm:w-8 sm:h-8 rounded-full shadow-xs transition-transform hover:scale-110 active:scale-95 flex items-center justify-center relative focus:outline-none cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-brand-primary scale-105'
                          : 'border border-black/10'
                      }`}
                    >
                      {isSelected && (
                        <span className="text-white text-xs font-black">✓</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 pt-1">
                <label
                  htmlFor="customColor"
                  className="btn btn-outline btn-sm cursor-pointer py-1.5 px-3 min-h-0"
                >
                  <input
                    id="customColor"
                    type="color"
                    value={avatarColor}
                    onChange={(e) => setAvatarColor(e.target.value)}
                    className="w-5 h-5 rounded cursor-pointer border-0 p-0 bg-transparent"
                  />
                  <span>Eigene Farbe wählen</span>
                </label>
                <div className="text-xs text-muted font-mono">{avatarColor}</div>
              </div>
            </div>
          </div>

          <UiButton type="submit" variant="primary" block loading={profileLoading}>
            {profileLoading ? 'Wird gespeichert...' : 'Profil speichern'}
          </UiButton>
        </form>
      </UiCard>

      {/* SECTION 2: 🔑 Passwort ändern (Collapsible Accordion) */}
      <UiCard extraClass="transition-all">
        <button
          type="button"
          onClick={() => setShowPasswordSection((prev) => !prev)}
          className="w-full flex items-center justify-between text-left p-1 focus:outline-none group cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-card bg-surface-alt text-brand-accent flex items-center justify-center text-xl flex-shrink-0 border border-border">
              🔑
            </div>
            <div>
              <h2 className="section-title text-base sm:text-lg group-hover:text-brand-primary transition-colors">
                Passwort ändern
              </h2>
              <p className="text-xs text-muted">
                Eigenes Anmeldekennwort sicher aktualisieren
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-muted group-hover:text-main">
            <span className="text-xs font-semibold hidden sm:inline">
              {showPasswordSection ? 'Zuklappen' : 'Öffnen'}
            </span>
            <svg
              className={`w-5 h-5 transition-transform duration-200 ${
                showPasswordSection ? 'rotate-180' : ''
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </div>
        </button>

        {showPasswordSection && (
          <div className="pt-5 mt-4 border-t border-border space-y-4">
            <UiAlert type="success" message={passwordSuccess} />
            <UiAlert type="error" message={passwordError} />

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label htmlFor="newPassword" className="form-label">
                  Neues Passwort
                </label>
                <input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="form-label">
                  Neues Passwort wiederholen
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  className="input-field"
                />
              </div>

              <UiButton
                type="submit"
                variant="secondary"
                block
                loading={passwordLoading}
              >
                {passwordLoading ? 'Wird geändert...' : 'Passwort aktualisieren'}
              </UiButton>
            </form>
          </div>
        )}
      </UiCard>

      {/* SECTION 3: 👨‍👩‍👧‍👦 Familienmitglieder & Admin-Tools (Collapsible Accordion) */}
      <UiCard extraClass="transition-all">
        <button
          type="button"
          onClick={() => setShowFamilySection((prev) => !prev)}
          className="w-full flex items-center justify-between text-left p-1 focus:outline-none group cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-card bg-surface-alt text-brand-secondary flex items-center justify-center text-xl flex-shrink-0 border border-border">
              👨‍👩‍👧‍👦
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="section-title text-base sm:text-lg group-hover:text-brand-primary transition-colors">
                  {isAdmin
                    ? 'Familienmitglieder & Admin-Tools'
                    : 'Familienmitglieder'}
                </h2>
                <UiBadge variant="neutral" extraClass="text-[11px] font-bold">
                  {familyMembers.length}
                </UiBadge>
              </div>
              <p className="text-xs text-muted">
                {isAdmin
                  ? 'Mitglieder verwalten, Passwörter zurücksetzen & neue Zugänge anlegen'
                  : 'Übersicht aller Familienmitglieder'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-muted group-hover:text-main">
            <span className="text-xs font-semibold hidden sm:inline">
              {showFamilySection ? 'Zuklappen' : 'Öffnen'}
            </span>
            <svg
              className={`w-5 h-5 transition-transform duration-200 ${
                showFamilySection ? 'rotate-180' : ''
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </div>
        </button>

        {showFamilySection && (
          <div className="pt-5 mt-4 border-t border-border space-y-6">
            {isAdmin && (adminActionSuccess || adminActionError) && (
              <div className="space-y-2">
                <UiAlert type="success" message={adminActionSuccess} />
                <UiAlert type="error" message={adminActionError} />
              </div>
            )}

            {/* Family Members List */}
            <div className="space-y-2">
              {familyMembers.map((member) => (
                <UiCard
                  key={member.id}
                  variant="subtle"
                  extraClass="p-3 space-y-3 transition-colors hover:bg-surface-alt/70"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UiAvatar
                        name={member.username}
                        color={member.avatar_color}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-main truncate">
                            {member.username}
                          </span>
                          {member.id === currentUser?.id && (
                            <UiBadge
                              variant="warning"
                              extraClass="text-[10px] py-0.5 px-1.5"
                            >
                              Du
                            </UiBadge>
                          )}
                        </div>
                        <div className="text-[11px] text-muted truncate">
                          {member.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 flex-shrink-0">
                      <div className="flex items-center gap-2">
                        <div className="text-xs text-muted hidden sm:block">
                          {formatBirthday(member.birthday)}
                        </div>
                        <UiBadge
                          variant={member.role === 'admin' ? 'primary' : 'neutral'}
                          extraClass="text-[10px]"
                        >
                          {member.role === 'admin' ? 'Admin' : 'Mitglied'}
                        </UiBadge>
                      </div>

                      {isAdmin && (
                        <div className="w-full sm:w-auto flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPasswordReset(member)}
                            title="Passwort zurücksetzen"
                            className="btn btn-outline btn-sm min-h-[38px] px-2.5 py-1.5 text-xs"
                          >
                            🔑 Passwort
                          </button>

                          {member.id !== currentUser?.id && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleToggleMemberRole(member)}
                                disabled={roleToggleLoadingId === member.id}
                                title={
                                  member.role === 'admin'
                                    ? 'Zum Mitglied herabstufen'
                                    : 'Zum Admin ernennen'
                                }
                                className="btn btn-outline btn-sm min-h-[38px] px-2.5 py-1.5 text-xs"
                              >
                                {roleToggleLoadingId === member.id
                                  ? '...'
                                  : member.role === 'admin'
                                    ? 'Mitglied'
                                    : '🛡️ Admin'}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setAdminActionError('');
                                  setDeleteTargetMember(member);
                                }}
                                title="Mitglied löschen"
                                aria-label="Mitglied löschen"
                                className="btn btn-outline btn-sm min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 hover:border-red-300"
                              >
                                🗑️
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Inline Password Reset Panel */}
                  {isAdmin && resetTargetMember?.id === member.id && (
                    <div className="pt-3 border-t border-border space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-main">
                          🔑 Neues Passwort für {resetTargetMember.username} setzen
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setResetNewPassword(createReadablePassword())
                          }
                          className="text-[11px] font-semibold text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>🎲</span> Zufallspasswort
                        </button>
                      </div>

                      <UiAlert type="success" message={resetSuccess} />
                      <UiAlert type="error" message={resetError} />

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={resetNewPassword}
                          onChange={(e) => setResetNewPassword(e.target.value)}
                          placeholder="Neues Passwort (mind. 6 Zeichen)"
                          className="input-field font-mono text-sm flex-1"
                        />
                        <div className="grid grid-cols-2 sm:flex items-center gap-2 flex-shrink-0">
                          <UiButton
                            type="button"
                            variant="primary"
                            size="sm"
                            extraClass="w-full sm:w-auto"
                            loading={resetLoading}
                            onClick={() => void handleResetMemberPassword()}
                          >
                            Passwort setzen
                          </UiButton>
                          <button
                            type="button"
                            onClick={closePasswordReset}
                            className="btn btn-outline btn-sm w-full sm:w-auto"
                          >
                            Abbrechen
                          </button>
                        </div>
                      </div>

                      {resetMessageText && (
                        <div className="bg-surface p-3 rounded-card border border-brand-accent/40 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-main flex items-center gap-1.5">
                              <span>📋</span> Nachricht für{' '}
                              {resetTargetMember.username}
                            </span>
                            <UiButton
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => void handleCopyResetText()}
                            >
                              {resetCopied
                                ? 'Kopiert! ✅'
                                : 'Für WhatsApp kopieren 💬'}
                            </UiButton>
                          </div>
                          <pre className="text-xs text-main whitespace-pre-wrap font-sans bg-surface-alt p-2.5 rounded-card border border-border leading-relaxed">
                            {resetMessageText}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </UiCard>
              ))}
            </div>

            {/* Admin Invite Form Area */}
            {isAdmin ? (
              <div className="pt-4 border-t border-border space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="section-title text-sm">
                    <span>✉️</span> Neues Familienmitglied anlegen
                  </h3>
                  <UiBadge variant="primary" extraClass="text-[10px]">
                    Admin-Funktion
                  </UiBadge>
                </div>

                <UiAlert type="success" message={inviteSuccess} />
                <UiAlert type="error" message={inviteError} />

                <form onSubmit={handleCreateInvite} className="space-y-3.5">
                  <div>
                    <label htmlFor="inviteName" className="form-label">
                      Name des Familienmitglieds
                    </label>
                    <input
                      id="inviteName"
                      type="text"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="z.B. Oma Ingrid oder Felix"
                      required
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label htmlFor="inviteEmail" className="form-label">
                      E-Mail-Adresse
                    </label>
                    <input
                      id="inviteEmail"
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="z.B. felix@familie.de"
                      required
                      className="input-field"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="invitePassword" className="form-label mb-0">
                        Start-Passwort
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setInviteTempPassword(createReadablePassword())
                        }
                        className="text-[11px] font-semibold text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>🎲</span> Neues Zufallspasswort
                      </button>
                    </div>
                    <input
                      id="invitePassword"
                      type="text"
                      value={inviteTempPassword}
                      onChange={(e) => setInviteTempPassword(e.target.value)}
                      placeholder="Startpasswort"
                      minLength={6}
                      required
                      className="input-field font-mono"
                    />
                  </div>

                  <div>
                    <label htmlFor="inviteRole" className="form-label">
                      Rolle
                    </label>
                    <select
                      id="inviteRole"
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(e.target.value as 'member' | 'admin')
                      }
                      className="select-field"
                    >
                      <option value="member">Mitglied (Standard)</option>
                      <option value="admin">
                        Admin (kann Runden auslosen & Mitglieder anlegen)
                      </option>
                    </select>
                  </div>

                  <UiButton
                    type="submit"
                    variant="secondary"
                    block
                    loading={inviteLoading}
                  >
                    {inviteLoading
                      ? 'Wird angelegt...'
                      : 'Zugang anlegen & Einladung erstellen'}
                  </UiButton>
                </form>

                {lastInviteText && (
                  <UiCard
                    variant="subtle"
                    extraClass="mt-4 border-brand-accent/40 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-main flex items-center gap-1.5">
                        <span>📋</span> Einladungstext bereit
                      </span>
                      <UiButton
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => void handleCopyInviteText()}
                      >
                        {inviteCopied
                          ? 'Kopiert! ✅'
                          : 'Für WhatsApp kopieren 💬'}
                      </UiButton>
                    </div>

                    <pre className="text-xs text-main whitespace-pre-wrap font-sans bg-surface p-3 rounded-card border border-border leading-relaxed">
                      {lastInviteText}
                    </pre>

                    <p className="text-[11px] text-muted">
                      💡 Tipp: Du kannst diesen Text direkt per WhatsApp oder
                      E-Mail an das neue Familienmitglied senden.
                    </p>
                  </UiCard>
                )}
              </div>
            ) : (
              <div className="pt-4 border-t border-border">
                <UiAlert
                  type="info"
                  message="Neue Zugänge können von Jonathan oder anderen Administratoren angelegt werden."
                />
              </div>
            )}
          </div>
        )}
      </UiCard>

      {/* Delete Member Confirmation Modal */}
      <UiConfirmModal
        open={Boolean(deleteTargetMember)}
        icon="🗑️"
        title="Familienmitglied löschen?"
        message={`Möchtest du ${deleteTargetMember?.username ?? ''} wirklich dauerhaft löschen? Das Konto und der Zugang werden unwiderruflich entfernt.`}
        confirmLabel="Dauerhaft löschen"
        cancelLabel="Abbrechen"
        variant="danger"
        loading={deleteLoading}
        onConfirm={() => void handleConfirmDeleteMember()}
        onCancel={() => {
          if (!deleteLoading) setDeleteTargetMember(null);
        }}
      />
    </div>
  );
};
