import React, { useEffect, useState } from 'react';
import { Dumbbell, ExternalLink, Pause, Play, X } from 'lucide-react';
import { CATEGORY_LABELS_DE, MUSCLE_LABELS_DE } from '../data/defaultData';
import {
  getExerciseDemoImages,
  getExerciseYoutubeSearchUrl,
} from '../data/exerciseMedia';
import type { Exercise } from '../types';

interface ExercisePreviewButtonProps {
  exercise?: Exercise;
  fallbackName?: string;
  overrideImages?: [string, string] | null;
  overrideNotes?: string;
  overrideBadge?: string;
  size?: 'sm' | 'md';
}

export const ExercisePreviewButton: React.FC<ExercisePreviewButtonProps> = ({
  exercise,
  fallbackName,
  overrideImages,
  overrideNotes,
  overrideBadge,
  size = 'md',
}) => {
  const [open, setOpen] = useState(false);
  const [frame, setFrame] = useState<0 | 1>(0);
  const [playing, setPlaying] = useState(true);
  const [imgError, setImgError] = useState(false);

  const images =
    overrideImages !== undefined
      ? overrideImages
      : exercise
        ? getExerciseDemoImages(exercise.id)
        : null;
  const title = exercise?.name ?? fallbackName ?? 'Übung';
  const notesText = overrideNotes ?? exercise?.notes;

  useEffect(() => {
    if (!open || !playing || !images) return;
    const id = window.setInterval(() => {
      setFrame((f) => (f === 0 ? 1 : 0));
    }, 1050);
    return () => window.clearInterval(id);
  }, [open, playing, images]);

  const thumbClass =
    size === 'sm' ? 'w-10 h-10 rounded-lg' : 'w-12 h-12 rounded-xl';

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setFrame(0);
          setPlaying(true);
          setOpen(true);
        }}
        title={`${title} – Ausführung & Animation ansehen`}
        className={`${thumbClass} relative overflow-hidden border border-border bg-surface-alt flex items-center justify-center flex-shrink-0 hover:ring-2 hover:ring-brand-primary/40 active:scale-95 transition-all`}
      >
        {images && !imgError ? (
          <img
            src={images[0]}
            alt={title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <Dumbbell className="w-4 h-4 text-muted" />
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

            {/* Animated 2-Frame Demo */}
            <div className="p-4 space-y-3">
              {images && !imgError ? (
                <div className="relative rounded-2xl overflow-hidden bg-surface-alt border border-border aspect-[4/3]">
                  <img
                    src={images[0]}
                    alt={`${title} – Startposition`}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <img
                    src={images[1]}
                    alt={`${title} – Endposition`}
                    className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ease-in-out ${
                      frame === 1 ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <div className="absolute bottom-2 inset-x-2 flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold">
                      {frame === 0 ? '1 / 2 · Startposition' : '2 / 2 · Endposition'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPlaying((p) => !p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold"
                    >
                      {playing ? (
                        <>
                          <Pause className="w-3 h-3" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" /> Play
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-surface-alt border border-border p-6 text-center text-xs text-muted">
                  Kein Vorschaubild vorhanden – schau dir direkt ein kurzes Technik-Video an.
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

              <a
                href={getExerciseYoutubeSearchUrl(title)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-surface-alt hover:bg-border/50 border border-border text-xs font-bold text-main flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-brand-primary" />
                Kurzes Technik-Video auf YouTube ansehen
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
