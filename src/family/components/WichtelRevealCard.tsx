import React, { useEffect, useRef, useState } from 'react';
import type { WichtelAssignmentView, WichtelRound } from '../types';
import { UiBadge, UiButton, UiCard } from '../ui';

export interface WichtelRevealCardProps {
  round: WichtelRound;
  participantCount: number;
  assignment: WichtelAssignmentView | null;
  onReveal: () => Promise<void>;
}

function formatGermanDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getYiqValue(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return 0;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return 0;
  return (r * 299 + g * 587 + b * 114) / 1000;
}

export const WichtelRevealCard: React.FC<WichtelRevealCardProps> = ({
  round,
  participantCount,
  assignment,
  onReveal,
}) => {
  const [isOpening, setIsOpening] = useState(false);
  const [hiddenForPrivacy, setHiddenForPrivacy] = useState(true);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleStartReveal = () => {
    if (isOpening) return;
    setIsOpening(true);
    timerRef.current = window.setTimeout(async () => {
      timerRef.current = null;
      try {
        await onReveal();
        setHiddenForPrivacy(false);
      } finally {
        setIsOpening(false);
      }
    }, 600);
  };

  // Case 1: Round still open
  if (round.status === 'open') {
    return (
      <UiCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <UiBadge variant="warning">⏳ Noch nicht ausgelost</UiBadge>
        </div>

        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-extrabold text-main">
            {round.title}
          </h2>
          <p className="text-sm text-muted leading-relaxed">
            Die Auslosung steht noch aus. Sobald ein Admin die Runde auslost,
            kannst du hier dein persönliches Wichtel-Los aufdecken.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <UiBadge variant="neutral">👥 {participantCount} dabei</UiBadge>
          <UiBadge variant="neutral">
            📅 Bescherung: {formatGermanDate(round.event_date)}
          </UiBadge>
        </div>
      </UiCard>
    );
  }

  // Case 2A: Drawn, assignment exists, not yet revealed
  if (round.status === 'drawn' && assignment && !assignment.revealed) {
    return (
      <UiCard className="border-2 border-dashed border-brand-primary/50 text-center py-8 sm:py-10 space-y-5">
        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleStartReveal}
            disabled={isOpening}
            aria-label="Wichtel-Los aufdecken"
            className={`relative w-28 h-28 rounded-card bg-surface-alt border border-border flex items-center justify-center shadow-sm cursor-pointer select-none transition-transform focus:outline-none focus:ring-2 focus:ring-brand-primary ${
              isOpening ? 'gift-box-opening' : 'gift-box'
            }`}
          >
            <span className="text-6xl leading-none">🎁</span>
            {isOpening && (
              <span
                className="absolute -top-2 -right-2 text-2xl animate-ping"
                aria-hidden="true"
              >
                ✨
              </span>
            )}
          </button>
        </div>

        <div className="space-y-2 max-w-md mx-auto">
          <h2 className="text-xl sm:text-2xl font-extrabold text-main">
            🎁 Dein Wichtel-Los ist bereit!
          </h2>
          <p className="text-sm text-muted">
            Stell sicher, dass dir gerade niemand über die Schulter schaut.
          </p>
        </div>

        <div>
          <UiButton
            variant="primary"
            size="lg"
            loading={isOpening}
            onClick={handleStartReveal}
          >
            Jetzt Los aufdecken
          </UiButton>
        </div>
      </UiCard>
    );
  }

  // Case 2B: Assignment revealed
  if (assignment?.revealed) {
    if (hiddenForPrivacy) {
      return (
        <UiCard className="text-center py-8 space-y-4">
          <div className="text-5xl leading-none">🙈</div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-bold text-main">
              Dein Wichtel-Los ist verborgen
            </h2>
            <p className="text-sm text-muted">
              Stell kurz sicher, dass dir niemand über die Schulter schaut, bevor
              du es aufklappst.
            </p>
          </div>
          <div>
            <UiButton
              variant="secondary"
              onClick={() => setHiddenForPrivacy(false)}
            >
              👀 Los anzeigen
            </UiButton>
          </div>
        </UiCard>
      );
    }

    const yiq = getYiqValue(assignment.colorHex);
    const contrastText = yiq >= 160 ? '#1e293b' : '#ffffff';
    const overlayBg =
      yiq >= 160 ? 'rgba(255, 255, 255, 0.58)' : 'rgba(255, 255, 255, 0.16)';
    const overlayBorder =
      yiq >= 160 ? 'rgba(30, 41, 59, 0.16)' : 'rgba(255, 255, 255, 0.25)';

    const hasWishlist = Boolean(assignment.partnerWishlist?.trim());
    const hasNote = Boolean(assignment.partnerNote?.trim());

    return (
      <UiCard className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* Left card: Partner */}
          <div className="card-subtle flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                ✨ Wen du beschenkst:
              </p>

              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-3xl sm:text-4xl font-extrabold text-main tracking-tight">
                  {assignment.partnerName}
                </span>
                <span className="text-3xl leading-none" aria-hidden="true">
                  🎉
                </span>
              </div>

              <p className="text-sm text-main leading-relaxed">
                Bereite {assignment.partnerName} eine schöne Überraschung vor!
              </p>

              {(hasWishlist || hasNote) && (
                <div className="space-y-2 pt-1">
                  {hasWishlist && (
                    <div className="rounded-input bg-surface border border-border p-3 text-xs sm:text-sm space-y-1">
                      <p className="font-bold text-main">📝 Wunschzettel:</p>
                      <p className="text-muted whitespace-pre-wrap">
                        {assignment.partnerWishlist}
                      </p>
                    </div>
                  )}
                  {hasNote && (
                    <div className="rounded-input bg-surface border border-border p-3 text-xs sm:text-sm space-y-1">
                      <p className="font-bold text-main">
                        💌 Runden-Notiz:
                      </p>
                      <p className="text-muted whitespace-pre-wrap">
                        {assignment.partnerNote}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-border/60 text-xs font-semibold text-muted">
              📅 Fest: {formatGermanDate(assignment.eventDate || round.event_date)}
            </div>
          </div>

          {/* Right card: Assigned Color */}
          <div
            className="rounded-card p-5 sm:p-6 flex flex-col justify-between space-y-4 shadow-sm border border-black/10"
            style={{
              backgroundColor: assignment.colorHex,
              color: contrastText,
            }}
          >
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider opacity-85">
                🎨 Deine Geschenkfarbe
              </p>
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {assignment.colorName}
                </h3>
                <span className="font-mono text-xs font-semibold uppercase opacity-80">
                  {assignment.colorHex}
                </span>
              </div>
            </div>

            <div
              className="rounded-input p-3.5 text-xs sm:text-sm space-y-1 backdrop-blur-sm"
              style={{
                backgroundColor: overlayBg,
                border: `1px solid ${overlayBorder}`,
              }}
            >
              <p className="font-bold">⚠️ Die Wichtel-Farbregel</p>
              <p className="leading-relaxed opacity-95">
                Alle Geschenke für <strong>{assignment.partnerName}</strong>{' '}
                müssen zur Farbe <strong>{assignment.colorName}</strong> passen
                – ob Inhalt, Verpackung oder Thema!
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <UiButton
            variant="ghost"
            size="sm"
            onClick={() => setHiddenForPrivacy(true)}
          >
            🙈 Kurz verbergen
          </UiButton>
        </div>
      </UiCard>
    );
  }

  // Case 3: Drawn, but current user has no assignment
  return (
    <UiCard className="space-y-2">
      <h2 className="text-lg font-bold text-main">ℹ️ Nicht eingetragen</h2>
      <p className="text-sm text-muted">
        Du bist in dieser Wichtelrunde ({round.title}) aktuell nicht als
        Teilnehmer eingetragen. Bitte wende dich bei Bedarf an einen
        Familien-Admin.
      </p>
    </UiCard>
  );
};
