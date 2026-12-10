import React, { useEffect, useState } from 'react';
import {
  WICHTEL_COLORS,
  type Profile,
  type WichtelColor,
  type WichtelExclusion,
  type WichtelParticipant,
  type WichtelRound,
} from '../types';
import { UiAvatar, UiButton, UiCard } from '../ui';

export interface WichtelAdminPanelProps {
  round: WichtelRound;
  participants: WichtelParticipant[];
  allProfiles: Profile[];
  busy: boolean;
  onDraw: () => void;
  onReset: () => void;
  onSaveRoundDetails: (patch: {
    title: string;
    year: number;
    event_date: string;
  }) => Promise<void>;
  onSaveParticipants: (userIds: string[]) => Promise<void>;
  onSaveColors: (colors: WichtelColor[]) => Promise<void>;
  onSaveExclusions: (exclusions: WichtelExclusion[]) => Promise<void>;
}

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return '#ffffff';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return '#ffffff';
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 160 ? '#1e293b' : '#ffffff';
}

export const WichtelAdminPanel: React.FC<WichtelAdminPanelProps> = ({
  round,
  participants,
  allProfiles,
  busy,
  onDraw,
  onReset,
  onSaveRoundDetails,
  onSaveParticipants,
  onSaveColors,
  onSaveExclusions,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);

  // 1. Round details draft
  const [title, setTitle] = useState(round.title);
  const [year, setYear] = useState(round.year);
  const [eventDate, setEventDate] = useState(round.event_date);

  // 2. Participants draft
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>(() =>
    participants.map((p) => p.user_id),
  );

  // 3. Colors draft & custom color adder
  const activeColors =
    round.colors && round.colors.length > 0 ? round.colors : WICHTEL_COLORS;
  const [customColorName, setCustomColorName] = useState('');
  const [customColorHex, setCustomColorHex] = useState('#e11d48');

  // 4. Exclusions form
  const [exclA, setExclA] = useState('');
  const [exclB, setExclB] = useState('');
  const [exclError, setExclError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(round.title);
    setYear(round.year);
    setEventDate(round.event_date);
  }, [round.id, round.title, round.year, round.event_date]);

  useEffect(() => {
    setSelectedUserIds(participants.map((p) => p.user_id));
  }, [participants]);

  useEffect(() => {
    if (allProfiles.length >= 2 && !exclA && !exclB) {
      setExclA(allProfiles[0].id);
      setExclB(allProfiles[1].id);
    }
  }, [allProfiles, exclA, exclB]);

  const isDrawn = round.status === 'drawn';
  const drawDisabled =
    busy || (round.status === 'open' && participants.length < 2);

  const toggleParticipant = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleSaveDetailsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onSaveRoundDetails({
      title: title.trim(),
      year: Number(year) || new Date().getFullYear(),
      event_date: eventDate,
    });
  };

  const handleRemoveColor = async (colorToRemove: WichtelColor) => {
    if (activeColors.length <= 1) return;
    const next = activeColors.filter(
      (c) =>
        c.hex.toLowerCase() !== colorToRemove.hex.toLowerCase() ||
        c.name.toLowerCase() !== colorToRemove.name.toLowerCase(),
    );
    if (next.length === 0) return;
    await onSaveColors(next);
  };

  const isColorInPool = (color: WichtelColor): boolean =>
    activeColors.some(
      (c) =>
        c.hex.toLowerCase() === color.hex.toLowerCase() ||
        c.name.toLowerCase() === color.name.toLowerCase(),
    );

  const handleTogglePresetColor = async (preset: WichtelColor) => {
    if (isColorInPool(preset)) {
      if (activeColors.length <= 1) return;
      const next = activeColors.filter(
        (c) =>
          c.hex.toLowerCase() !== preset.hex.toLowerCase() &&
          c.name.toLowerCase() !== preset.name.toLowerCase(),
      );
      if (next.length === 0) return;
      await onSaveColors(next);
    } else {
      await onSaveColors([...activeColors, preset]);
    }
  };

  const handleLoadDefaultColors = async () => {
    await onSaveColors([...WICHTEL_COLORS]);
  };

  const handleAddCustomColor = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customColorName.trim();
    if (!trimmed) return;
    const normalizedHex = customColorHex.toLowerCase();
    const exists = activeColors.some(
      (c) =>
        c.name.toLowerCase() === trimmed.toLowerCase() ||
        c.hex.toLowerCase() === normalizedHex,
    );
    if (exists) return;
    await onSaveColors([
      ...activeColors,
      { name: trimmed, hex: customColorHex },
    ]);
    setCustomColorName('');
  };

  const getProfileName = (userId: string): string =>
    allProfiles.find((p) => p.id === userId)?.username || 'Unbekannt';

  const handleAddExclusion = async (e: React.FormEvent) => {
    e.preventDefault();
    setExclError(null);
    if (!exclA || !exclB) {
      setExclError('Bitte zwei Personen auswählen.');
      return;
    }
    if (exclA === exclB) {
      setExclError('Eine Person kann sich ohnehin nicht selbst ziehen.');
      return;
    }
    const current = round.exclusions ?? [];
    const duplicate = current.some(
      (ex) =>
        (ex.userAId === exclA && ex.userBId === exclB) ||
        (ex.userAId === exclB && ex.userBId === exclA),
    );
    if (duplicate) {
      setExclError('Dieser Ausschluss existiert bereits.');
      return;
    }
    await onSaveExclusions([...current, { userAId: exclA, userBId: exclB }]);
  };

  const handleRemoveExclusion = async (target: WichtelExclusion) => {
    const next = (round.exclusions ?? []).filter(
      (ex) =>
        !(
          (ex.userAId === target.userAId && ex.userBId === target.userBId) ||
          (ex.userAId === target.userBId && ex.userBId === target.userAId)
        ),
    );
    await onSaveExclusions(next);
  };

  const exclusions = round.exclusions ?? [];

  return (
    <UiCard variant="admin" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            🛡️ Familien-Admin Bereich
          </h2>
          <p className="text-sm text-white/70 mt-0.5">
            Runden-Verwaltung &amp; Auslosung
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1 rounded-full text-xs font-bold border ${
            isDrawn
              ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
              : 'bg-amber-500/20 text-amber-200 border-amber-400/35'
          }`}
        >
          {isDrawn ? '✓ Ausgelost' : '⏳ Offen (bearbeitbar)'}
        </span>
      </div>

      {/* Primary Action Box */}
      <div className="rounded-card bg-white/8 border border-white/15 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">
              🎲 Auslosung durchführen
            </h3>
            <p className="text-xs text-white/70 mt-0.5">
              {participants.length < 2
                ? 'Mindestens 2 Teilnehmer erforderlich, um auszulosen.'
                : isDrawn
                  ? 'Du kannst die Runde bei Bedarf neu auslosen oder zurücksetzen.'
                  : `${participants.length} Teilnehmer bereit für die zufällige Zuteilung.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <UiButton
            variant="primary"
            disabled={drawDisabled}
            loading={busy}
            onClick={onDraw}
          >
            {isDrawn ? 'Neu auslosen' : 'Wichtelrunde jetzt auslosen'}
          </UiButton>

          {isDrawn && (
            <UiButton variant="danger" disabled={busy} onClick={onReset}>
              🔄 Runde zurücksetzen
            </UiButton>
          )}
        </div>
      </div>

      {/* Advanced Toggle */}
      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full flex items-center justify-between rounded-input bg-white/8 hover:bg-white/12 border border-white/15 px-4 py-3 text-sm font-semibold text-white transition cursor-pointer"
        >
          <span>⚙️ Runden-Details, Teilnehmer, Farben &amp; Ausschlüsse</span>
          <span className="text-xs text-white/75">
            {showAdvanced ? '▲ Einklappen' : '▼ Aufklappen'}
          </span>
        </button>
      </div>

      {/* 4 Advanced Sub-Sections */}
      {showAdvanced && (
        <div className="space-y-6 pt-1">
          {/* 1. Rundendaten bearbeiten */}
          <form
            onSubmit={handleSaveDetailsSubmit}
            className="rounded-card bg-white/6 border border-white/12 p-4 sm:p-5 space-y-4"
          >
            <h4 className="text-sm font-bold uppercase tracking-wider text-white/90">
              1. Rundendaten bearbeiten
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="form-label !text-white/70">Titel</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="input-dark"
                />
              </div>
              <div>
                <label className="form-label !text-white/70">Jahr</label>
                <input
                  type="number"
                  required
                  min={2020}
                  max={2100}
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="input-dark"
                />
              </div>
              <div>
                <label className="form-label !text-white/70">
                  Bescherung (Datum)
                </label>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="input-dark"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <UiButton
                type="submit"
                variant="hero"
                size="sm"
                disabled={busy || !title.trim()}
              >
                Rundendaten speichern
              </UiButton>
            </div>
          </form>

          {/* 2. Teilnehmer auswählen */}
          <div className="rounded-card bg-white/6 border border-white/12 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold uppercase tracking-wider text-white/90">
                2. Teilnehmer auswählen
              </h4>
              <span className="text-xs font-semibold text-white/75">
                {selectedUserIds.length}/{allProfiles.length} ausgewählt
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {allProfiles.map((profile) => {
                const checked = selectedUserIds.includes(profile.id);
                return (
                  <label
                    key={profile.id}
                    className={`flex items-center gap-2.5 rounded-input border px-3 py-2 cursor-pointer transition select-none ${
                      checked
                        ? 'bg-white/14 border-white/40 text-white'
                        : 'bg-white/4 border-white/12 text-white/70 hover:bg-white/8'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleParticipant(profile.id)}
                      className="h-4 w-4 accent-amber-400 cursor-pointer"
                    />
                    <UiAvatar
                      name={profile.username}
                      color={profile.avatar_color}
                      size="xs"
                    />
                    <span className="text-sm font-medium truncate">
                      {profile.username}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end">
              <UiButton
                variant="hero"
                size="sm"
                disabled={busy}
                onClick={() => onSaveParticipants(selectedUserIds)}
              >
                Teilnehmer übernehmen
              </UiButton>
            </div>
          </div>

          {/* 3. Farb-Pool verwalten */}
          <div className="rounded-card bg-white/6 border border-white/12 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold uppercase tracking-wider text-white/90">
                3. Farb-Pool verwalten ({activeColors.length} Farben aktiv)
              </h4>
              <UiButton
                variant="outline"
                size="sm"
                disabled={busy}
                extraClass="!bg-white/10 !text-white !border-white/25 hover:!bg-white/20"
                onClick={handleLoadDefaultColors}
              >
                🔄 Standardfarben laden
              </UiButton>
            </div>

            {/* Active color chips */}
            <div className="flex flex-wrap gap-2">
              {activeColors.map((color) => {
                const fg = getContrastTextColor(color.hex);
                return (
                  <span
                    key={`${color.name}-${color.hex}`}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shadow-sm border border-black/15"
                    style={{ backgroundColor: color.hex, color: fg }}
                  >
                    <span>{color.name}</span>
                    {activeColors.length > 1 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRemoveColor(color)}
                        aria-label={`${color.name} entfernen`}
                        className="ml-0.5 rounded-full px-1 opacity-80 hover:opacity-100 cursor-pointer disabled:cursor-not-allowed"
                      >
                        ✕
                      </button>
                    )}
                  </span>
                );
              })}
            </div>

            {/* Preset toggle pills */}
            <div className="space-y-1.5">
              <p className="text-xs text-white/70 font-semibold">
                Standard-Farben umschalten:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {WICHTEL_COLORS.map((preset) => {
                  const active = isColorInPool(preset);
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      disabled={busy || (active && activeColors.length <= 1)}
                      onClick={() => handleTogglePresetColor(preset)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-white/20 border-white/50 text-white'
                          : 'bg-white/5 border-white/15 text-white/65 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>{preset.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom color adder */}
            <form
              onSubmit={handleAddCustomColor}
              className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-white/10"
            >
              <div className="flex-1 min-w-[160px]">
                <label className="form-label !text-white/70">
                  Eigene Farbe
                </label>
                <input
                  type="text"
                  placeholder="z. B. Petrol"
                  value={customColorName}
                  onChange={(e) => setCustomColorName(e.target.value)}
                  className="input-dark"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Farbwert wählen"
                  value={customColorHex}
                  onChange={(e) => setCustomColorHex(e.target.value)}
                  className="h-10 w-12 rounded-input border border-white/25 bg-transparent cursor-pointer p-0.5"
                />
                <span className="font-mono text-xs text-white/80 uppercase min-w-[64px]">
                  {customColorHex}
                </span>
              </div>

              <UiButton
                type="submit"
                variant="hero"
                size="sm"
                disabled={busy || !customColorName.trim()}
              >
                + Farbe hinzufügen
              </UiButton>
            </form>
          </div>

          {/* 4. Ausschlüsse festlegen */}
          <div className="rounded-card bg-white/6 border border-white/12 p-4 sm:p-5 space-y-4">
            <h4 className="text-sm font-bold uppercase tracking-wider text-white/90">
              4. Ausschlüsse festlegen
            </h4>

            {exclusions.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {exclusions.map((ex) => (
                  <span
                    key={`${ex.userAId}-${ex.userBId}`}
                    className="inline-flex items-center gap-2 rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-semibold text-white"
                  >
                    <span>
                      {getProfileName(ex.userAId)} ⚡{' '}
                      {getProfileName(ex.userBId)}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemoveExclusion(ex)}
                      aria-label="Ausschluss entfernen"
                      className="opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-white/65">
                Keine Ausschlussregeln festgelegt.
              </p>
            )}

            <form
              onSubmit={handleAddExclusion}
              className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/10"
            >
              <select
                aria-label="Person A"
                value={exclA}
                onChange={(e) => {
                  setExclA(e.target.value);
                  setExclError(null);
                }}
                className="input-dark !w-auto min-w-[130px] flex-1 [&>option]:bg-slate-900 [&>option]:text-white"
              >
                {allProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.username}
                  </option>
                ))}
              </select>

              <span className="text-xs font-semibold text-white/75 px-1">
                zieht nicht
              </span>

              <select
                aria-label="Person B"
                value={exclB}
                onChange={(e) => {
                  setExclB(e.target.value);
                  setExclError(null);
                }}
                className="input-dark !w-auto min-w-[130px] flex-1 [&>option]:bg-slate-900 [&>option]:text-white"
              >
                {allProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.username}
                  </option>
                ))}
              </select>

              <UiButton
                type="submit"
                variant="hero"
                size="sm"
                disabled={busy || allProfiles.length < 2}
              >
                + Ausschluss speichern
              </UiButton>
            </form>

            {exclError && (
              <p className="text-xs font-medium text-amber-300">{exclError}</p>
            )}
          </div>
        </div>
      )}
    </UiCard>
  );
};
