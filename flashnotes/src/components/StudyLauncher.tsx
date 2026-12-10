import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownNarrowWide,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  EyeOff,
  Flame,
  GraduationCap,
  Layers,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildStudyQueue,
  calculateStudyStreak,
  isCardDue,
} from '../lib/fsrsEngine';
import {
  buildTreeOrder,
  stripCardSyntaxForBreadcrumb,
} from '../lib/remnoteParser';
import type { StudyConfig, StudyMode } from '../types/models';

interface StudyModeOption {
  mode: StudyMode;
  title: string;
  description: string;
  badge?: string;
  icon: typeof Layers;
  accentClass: string;
}

const STUDY_MODES: StudyModeOption[] = [
  {
    mode: 'all_ordered',
    title: 'In Reihenfolge (Alle)',
    description: 'Alle Karten exakt nach Skript-Reihenfolge durchgehen (ohne Paywall)',
    badge: 'Skript-Order',
    icon: ArrowDownNarrowWide,
    accentClass: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    mode: 'due_ordered',
    title: 'Fällige in Reihenfolge',
    description: 'FSRS-fällige Karten in Dokument-Reihenfolge',
    badge: 'FSRS',
    icon: Clock,
    accentClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    mode: 'due_shuffled',
    title: 'Fällige gemischt',
    description: 'FSRS-fällige Karten zufällig gemischt',
    badge: 'FSRS',
    icon: Shuffle,
    accentClass: 'text-teal-600 dark:text-teal-400',
  },
  {
    mode: 'all_shuffled',
    title: 'Alle gemischt (Cram)',
    description: 'Komplettes Deck gemischt vor der Klausur',
    badge: 'Cram',
    icon: Layers,
    accentClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    mode: 'new_ordered',
    title: 'Nur Neue (Reihenfolge)',
    description: 'Ungelernte Karten Schritt für Schritt',
    icon: Sparkles,
    accentClass: 'text-sky-600 dark:text-sky-400',
  },
  {
    mode: 'hard_only',
    title: 'Schwierige & Fehler',
    description: 'Karten mit Fehlern (Lapses) oder hoher Schwierigkeit',
    icon: AlertTriangle,
    accentClass: 'text-rose-600 dark:text-rose-400',
  },
];

function formatGermanDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function StudyLauncher() {
  const { state, activeDocument, startStudy, resetDocumentProgress } = useApp();

  const [selectedDocId, setSelectedDocId] = useState<string | 'all'>(
    () => activeDocument?.id ?? 'all',
  );
  const [scopeNodeId, setScopeNodeId] = useState<string | null>(null);
  const [mode, setMode] = useState<StudyMode>('all_ordered');
  const [updateFsrs, setUpdateFsrs] = useState<boolean>(true);
  const [capToExamDate, setCapToExamDate] = useState<boolean>(true);
  const [excludeSuspended, setExcludeSuspended] = useState<boolean>(true);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const sortedDocs = useMemo(
    () => [...state.documents].sort((a, b) => a.sortOrder - b.sortOrder),
    [state.documents],
  );

  // Keep selectedDocId valid if documents are deleted or added
  useEffect(() => {
    if (
      selectedDocId !== 'all' &&
      !state.documents.some((d) => d.id === selectedDocId)
    ) {
      setSelectedDocId('all');
      setScopeNodeId(null);
    }
  }, [selectedDocId, state.documents]);

  // Reset sub-scope and confirmation when document selection changes
  useEffect(() => {
    setScopeNodeId(null);
    setConfirmReset(false);
    setResetMessage(null);
  }, [selectedDocId]);

  const selectedDoc = useMemo(
    () =>
      selectedDocId === 'all'
        ? null
        : state.documents.find((d) => d.id === selectedDocId) ?? null,
    [selectedDocId, state.documents],
  );

  // Build chapter / scope options via buildTreeOrder when a single document is selected
  const chapterOptions = useMemo(() => {
    if (selectedDocId === 'all') return [];
    const docNodes = state.nodes.filter((n) => n.documentId === selectedDocId);
    const entries = buildTreeOrder(docNodes, null);

    const directCardCount = new Map<string, number>();
    for (const card of state.cards) {
      if (card.documentId !== selectedDocId) continue;
      if (excludeSuspended && card.suspended) continue;
      directCardCount.set(
        card.nodeId,
        (directCardCount.get(card.nodeId) ?? 0) + 1,
      );
    }

    const subtreeCount = new Map<string, number>();
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const entry = entries[i];
      let count = directCardCount.get(entry.node.id) ?? 0;
      for (const child of entry.children) {
        count += subtreeCount.get(child.id) ?? 0;
      }
      subtreeCount.set(entry.node.id, count);
    }

    return entries
      .filter((entry) => {
        const count = subtreeCount.get(entry.node.id) ?? 0;
        return count > 0 && (entry.depth === 0 || entry.children.length > 0);
      })
      .map((entry) => ({
        id: entry.node.id,
        label: stripCardSyntaxForBreadcrumb(entry.node.content) || 'Ohne Titel',
        depth: entry.depth,
        cardCount: subtreeCount.get(entry.node.id) ?? 0,
      }));
  }, [selectedDocId, state.nodes, state.cards, excludeSuspended]);

  // Reset scopeNodeId if it no longer exists in the chapter list
  useEffect(() => {
    if (scopeNodeId && !chapterOptions.some((c) => c.id === scopeNodeId)) {
      setScopeNodeId(null);
    }
  }, [scopeNodeId, chapterOptions]);

  // Compute scoped cards for Top Stats Strip
  const scopedNodeIds = useMemo(() => {
    if (selectedDocId === 'all' || !scopeNodeId) return null;
    const docNodes = state.nodes.filter((n) => n.documentId === selectedDocId);
    const entries = buildTreeOrder(docNodes, scopeNodeId);
    return new Set(entries.map((e) => e.node.id));
  }, [selectedDocId, scopeNodeId, state.nodes]);

  const scopedCards = useMemo(() => {
    return state.cards.filter((card) => {
      if (selectedDocId !== 'all' && card.documentId !== selectedDocId) {
        return false;
      }
      if (scopedNodeIds && !scopedNodeIds.has(card.nodeId)) {
        return false;
      }
      return true;
    });
  }, [state.cards, selectedDocId, scopedNodeIds]);

  const stats = useMemo(() => {
    const now = new Date();
    const todayStr = now.toDateString();
    const learnedToday = state.reviewLogs.filter(
      (log) => new Date(log.reviewedAt).toDateString() === todayStr,
    ).length;

    const dueCount = scopedCards.filter((card) => isCardDue(card, now)).length;
    const streak = calculateStudyStreak(state.reviewLogs, now);
    const masteredCount = scopedCards.filter(
      (card) => card.state === 2 && card.reps > 0,
    ).length;

    return {
      learnedToday,
      dueCount,
      streak,
      masteredCount,
      totalCards: scopedCards.length,
    };
  }, [state.reviewLogs, scopedCards]);

  // Per-doc due counts for pills
  const docStatsMap = useMemo(() => {
    const now = new Date();
    const map = new Map<string, { due: number; total: number }>();
    for (const card of state.cards) {
      const entry = map.get(card.documentId) ?? { due: 0, total: 0 };
      entry.total += 1;
      if (isCardDue(card, now)) entry.due += 1;
      map.set(card.documentId, entry);
    }
    return map;
  }, [state.cards]);

  const studyConfig: StudyConfig = useMemo(
    () => ({
      documentId: selectedDocId,
      scopeNodeId: selectedDocId === 'all' ? null : scopeNodeId,
      mode,
      updateFsrs,
      capToExamDate,
      excludeSuspended,
    }),
    [selectedDocId, scopeNodeId, mode, updateFsrs, capToExamDate, excludeSuspended],
  );

  // Live counts per mode in current scope
  const modeCounts = useMemo(() => {
    const now = new Date();
    const counts = new Map<StudyMode, number>();
    for (const opt of STUDY_MODES) {
      const q = buildStudyQueue(
        state.documents,
        state.nodes,
        state.cards,
        {
          ...studyConfig,
          mode: opt.mode,
        },
        now,
      );
      counts.set(opt.mode, q.length);
    }
    return counts;
  }, [state.documents, state.nodes, state.cards, studyConfig]);

  const previewQueueCount = modeCounts.get(mode) ?? 0;

  const examDateDocs = useMemo(() => {
    if (selectedDoc) {
      return selectedDoc.examDate ? [selectedDoc] : [];
    }
    return sortedDocs.filter((d) => Boolean(d.examDate));
  }, [selectedDoc, sortedDocs]);

  const handleStart = () => {
    if (previewQueueCount === 0) return;
    startStudy(studyConfig);
  };

  const handleConfirmReset = () => {
    if (!selectedDoc) return;
    resetDocumentProgress(selectedDoc.id);
    setConfirmReset(false);
    setResetMessage(
      `Fortschritt für „${selectedDoc.title}“ zurückgesetzt.`,
    );
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-5 pb-24 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            <GraduationCap className="h-3.5 w-3.5" />
            FSRS Spaced Repetition · Ohne Limits
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Lernsitzung starten
          </h1>
        </div>
        {selectedDoc?.examDate && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-medium text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200">
            <CalendarClock className="h-3.5 w-3.5" />
            Klausur: {formatGermanDate(selectedDoc.examDate)}
          </div>
        )}
      </div>

      {/* Top Stats Strip */}
      <section
        aria-label="Lernstatistiken"
        className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Heute gelernt</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {stats.learnedToday}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Aktuell fällig</span>
            <Clock className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {stats.dueCount}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Lern-Streak</span>
            <Flame className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {stats.streak} Tage
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Gesamt / Beherrscht</span>
            <BookOpen className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {stats.masteredCount}{' '}
            <span className="text-base font-medium text-slate-400 dark:text-slate-500">
              / {stats.totalCards}
            </span>
          </div>
        </div>
      </section>

      {/* Scope Selector */}
      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Fach &amp; Bereich
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {sortedDocs.length}{' '}
            {sortedDocs.length === 1 ? 'Fach' : 'Fächer'}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedDocId('all')}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition ${
              selectedDocId === 'all'
                ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span>📚</span>
            <span>Alle Fächer</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-xs ${
                selectedDocId === 'all'
                  ? 'bg-indigo-500/70 text-white'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
              }`}
            >
              {state.cards.length}
            </span>
          </button>

          {sortedDocs.map((doc) => {
            const docStat = docStatsMap.get(doc.id) ?? { due: 0, total: 0 };
            const isSelected = selectedDocId === doc.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedDocId(doc.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span>{doc.icon}</span>
                <span className="max-w-[14rem] truncate">{doc.title}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-xs ${
                    isSelected
                      ? 'bg-indigo-500/70 text-white'
                      : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  {docStat.due > 0 ? `${docStat.due} fällig` : docStat.total}
                </span>
              </button>
            );
          })}
        </div>

        {/* Optional Chapter / Scope Dropdown */}
        {selectedDocId !== 'all' && chapterOptions.length > 0 && (
          <div className="mt-3.5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <label
              htmlFor="study-scope-select"
              className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Kapitel / Bereich
            </label>
            <select
              id="study-scope-select"
              value={scopeNodeId ?? ''}
              onChange={(e) => setScopeNodeId(e.target.value || null)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Alle Kapitel (gesamtes Fach)</option>
              {chapterOptions.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.depth > 0 ? `${'— '.repeat(Math.min(ch.depth, 3))}` : ''}
                  {ch.label} ({ch.cardCount})
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Study Mode Cards */}
      <section className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Lernmodus wählen
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Alle Modi frei verfügbar
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {STUDY_MODES.map((opt) => {
            const Icon = opt.icon;
            const isSelected = mode === opt.mode;
            const count = modeCounts.get(opt.mode) ?? 0;

            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => setMode(opt.mode)}
                className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/25 dark:border-indigo-400 dark:bg-indigo-950/40'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                }`}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800'
                      }`}
                    >
                      <Icon
                        className={`h-4.5 w-4.5 ${
                          isSelected ? 'text-white' : opt.accentClass
                        }`}
                      />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {opt.title}
                        </span>
                        {opt.badge && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      count > 0
                        ? isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                    }`}
                  >
                    {count} {count === 1 ? 'Karte' : 'Karten'}
                  </span>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Options Toggles */}
      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
        <h2 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
          Optionen
        </h2>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5 first:pt-0">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                FSRS-Fortschritt aktualisieren
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {updateFsrs
                  ? 'Bewertungen berechnen neue Wiederholungsintervalle.'
                  : 'Reiner Übungsmodus (Cram): Bestehende FSRS-Intervalle bleiben unverändert.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={updateFsrs}
              onChange={(e) => setUpdateFsrs(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-indigo-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Intervalle ans Klausurdatum anpassen
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {examDateDocs.length > 0
                  ? `Begrenzt maximale Intervalle vor dem Klausurtermin (${examDateDocs
                      .map((d) => `${d.icon} ${formatGermanDate(d.examDate!)}`)
                      .join(', ')}).`
                  : 'Kein Klausurdatum hinterlegt (optional in den Facheinstellungen setzbar).'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={capToExamDate}
              onChange={(e) => setCapToExamDate(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-indigo-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5 last:pb-0">
            <div className="flex items-start gap-2">
              <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Pausierte Karten ausblenden
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Ausgesetzte Karten werden in der Sitzung übersprungen.
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={excludeSuspended}
              onChange={(e) => setExcludeSuspended(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-indigo-600"
            />
          </label>
        </div>
      </section>

      {/* Primary CTA */}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={handleStart}
          disabled={previewQueueCount === 0}
          className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-indigo-600 px-6 py-4 text-base font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
        >
          <Play className="h-5 w-5 fill-current" />
          <span>
            Lernsitzung starten ({previewQueueCount}{' '}
            {previewQueueCount === 1 ? 'Karte' : 'Karten'})
          </span>
        </button>

        {previewQueueCount === 0 && (
          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            Für diese Auswahl gibt es aktuell keine Karten. Probiere z. B. „In
            Reihenfolge (Alle)“.
          </p>
        )}

        {/* Secondary Reset Action for selected document */}
        {selectedDoc && stats.totalCards > 0 && (
          <div className="mt-2 flex flex-col items-center">
            {resetMessage && (
              <div className="mb-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                {resetMessage}
              </div>
            )}

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => {
                  setResetMessage(null);
                  setConfirmReset(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-rose-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  Lernfortschritt für „{selectedDoc.title}“ zurücksetzen
                </span>
              </button>
            ) : (
              <div className="w-full rounded-2xl border border-rose-200 bg-rose-50/80 p-3.5 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
                <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                  FSRS-Fortschritt für „{selectedDoc.title}“ wirklich
                  zurücksetzen? Alle Karten werden wieder als „Neu“ markiert.
                </p>
                <div className="mt-2.5 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Ja, zurücksetzen
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default StudyLauncher;
