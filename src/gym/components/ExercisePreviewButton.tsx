import React, { useState } from 'react';
import { Dumbbell, Loader2, X } from 'lucide-react';
import { CATEGORY_LABELS_DE, MUSCLE_LABELS_DE } from '../data/defaultData';
import { getExerciseMedia, type ExerciseMedia } from '../data/exerciseMedia';
import type { Exercise } from '../types';

interface ExercisePreviewButtonProps {
  exercise?: Exercise;
  fallbackName?: string;
  overrideMedia?: ExerciseMedia | null;
  overrideNotes?: string;
  overrideBadge?: string;
  size?: 'sm' | 'md';
}

export const ExercisePreviewButton: React.FC<ExercisePreviewButtonProps> = ({
  exercise,
  fallbackName,
  overrideMedia,
  overrideNotes,
  overrideBadge,
  size = 'md',
}) => {
  const [open, setOpen] = useState(false);
  const [thumbError, setThumbError] = useState(false);
  const [gifError, setGifError] = useState(false);
  const [gifLoaded, setGifLoaded] = useState(false);

  const media =
    overrideMedia !== undefined
      ? overrideMedia
      : exercise
        ? getExerciseMedia(exercise.id)
        : null;
  const title = exercise?.name ?? fallbackName ?? 'Übung';
  const notesText = overrideNotes ?? exercise?.notes;

  const thumbClass =
    size === 'sm' ? 'w-10 h-10 rounded-lg' : 'w-12 h-12 rounded-xl';

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setGifError(false);
          setGifLoaded(false);
          setOpen(true);
        }}
        title={`${title} – Ausführung & Animation ansehen`}
        className={`${thumbClass} relative overflow-hidden border border-border bg-white flex items-center justify-center flex-shrink-0 hover:ring-2 hover:ring-brand-primary/40 active:scale-95 transition-all`}
      >
        {media && !thumbError ? (
          <img
            src={media.thumbUrl}
            alt={title}
            loading="lazy"
            onError={() => setThumbError(true)}
            className="w-full h-full object-contain p-0.5"
          />
        ) : (
          <div className="w-full h-full bg-surface-alt flex items-center justify-center">
            <Dumbbell className="w-4 h-4 text-muted" />
          </div>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-surface border border-border overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 border-b border-border flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-bold text-base text-main leading-snug">
                  {title}
                </h3>
                {exercise ? (
                  <div className="flex flex-wrap gap-1 mt-1">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-alt border border-border text-muted">
                      {CATEGORY_LABELS_DE[exercise.category]}
                    </span>
                    {exercise.primaryMuscles.map((m) => (
                      <span
                        key={m}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-primary/10 text-brand-primary"
                      >
                        {MUSCLE_LABELS_DE[m]}
                      </span>
                    ))}
                  </div>
                ) : overrideBadge ? (
                  <div className="mt-1">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700">
                      {overrideBadge}
                    </span>
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-muted hover:text-main"
                aria-label="Schließen"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Smooth Animated GIF Demo */}
            <div className="p-4 space-y-3">
              {media && !gifError ? (
                <div className="relative rounded-2xl overflow-hidden bg-white border border-border aspect-square max-h-72 mx-auto flex items-center justify-center">
                  {!gifLoaded && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/80">
                      <Loader2 className="w-6 h-6 animate-spin text-brand-primary" />
                    </div>
                  )}
                  <img
                    src={media.gifUrl}
                    alt={`${title} – Animation`}
                    onLoad={() => setGifLoaded(true)}
                    onError={() => setGifError(true)}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="rounded-2xl bg-surface-alt border border-border p-5 text-center space-y-1.5">
                  <Dumbbell className="w-7 h-7 text-muted mx-auto opacity-70" />
                  <p className="text-xs font-medium text-muted">
                    Für diese Spezialübung gibt es noch keine passende Animation – orientiere dich an der Technik-Anleitung unten.
                  </p>
                </div>
              )}

              {notesText && (
                <div className="rounded-xl bg-surface-alt/80 border border-border/70 p-3 text-xs text-main leading-relaxed">
                  <div className="font-bold text-muted text-[11px] uppercase tracking-wider mb-1">
                    Ausführung & Technik
                  </div>
                  {notesText}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
