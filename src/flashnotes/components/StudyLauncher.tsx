import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownNarrowWide,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  EyeOff,
  Flame,
  GraduationCap,
  Layers,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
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
  shortTitle: string;
  description: string;
  badge?: string;
  icon: typeof Layers;
  accentClass: string;
}

const STUDY_MODES: StudyModeOption[] = [
  {
    mode: 'all_ordered',
    title: 'In Reihenfolge (Alle)',
    shortTitle: 'Alle (Reihenfolge)',
    description: 'Alle Karten exakt nach Skript-Reihenfolge durchgehen (ohne Paywall)',
    badge: 'Skript',
    icon: ArrowDownNarrowWide,
    accentClass: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    mode: 'due_ordered',
    title: 'Fällige in Reihenfolge',
    shortTitle: 'Fällige (Reihe)',
    description: 'FSRS-fällige Karten in Dokument-Reihenfolge',
    badge: 'FSRS',
    icon: Clock,
    accentClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    mode: 'due_shuffled',
    title: 'Fällige gemischt',
    shortTitle: 'Fällige (Mix)',
    description: 'FSRS-fällige Karten zufällig gemischt',
    badge: 'FSRS',
    icon: Shuffle,
    accentClass: 'text-teal-600 dark:text-teal-400',
  },
  {
    mode: 'all_shuffled',
    title: 'Alle gemischt (Cram)',
    shortTitle: 'Alle (Cram)',
    description: 'Komplettes Deck gemischt vor der Klausur',
    badge: 'Cram',
    icon: Layers,
    accentClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    mode: 'new_ordered',
    title: 'Nur Neue (Reihenfolge)',
    shortTitle: 'Nur Neue',
    description: 'Ungelernte Karten Schritt für Schritt',
    icon: Sparkles,
    accentClass: 'text-sky-600 dark:text-sky-400',
  },
  {
    mode: 'hard_only',
    title: 'Schwierige & Fehler',
    shortTitle: 'Schwierige',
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
  const [optionsOpen, setOptionsOpen] = useState<boolean>(false);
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
  const activeModeMeta =
    STUDY_MODES.find((m) => m.mode === mode) ?? STUDY_MODES[0];

  const examDateDocs = useMemo(() => {
    if (selectedDoc) {
      return selectedDoc.examDate ? [selectedDoc] : [];
    }
    return sortedDocs.filter((d) => Boolean(d.examDate));
  }, [selectedDoc, sortedDocs]);

  const optionsSummary = useMemo(() => {
    const parts: string[] = [];
    parts.push(updateFsrs ? 'FSRS aktiv' : 'Ohne FSRS');
    if (capToExamDate) parts.push('Klausur-Cap');
    if (!excludeSuspended) parts.push('inkl. Pausierte');
    return parts.join(' · ');
  }, [updateFsrs, capToExamDate, excludeSuspended]);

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
    <div className="flex h-full flex-col overflow-hidden">
      {/* Scrollable Config Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5 sm:px-6 sm:py-5">
        <div className="mx-auto w-full max-w-4xl space-y-3 sm:space-y-5">
          {/* Compact Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                <GraduationCap className="h-3.5 w-3.5" />
                FSRS · Ohne Limits
              </div>
              <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                Lernsitzung starten
              </h1>
            </div>
            {selectedDoc?.examDate && (
              <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-1 text-[11px] font-medium text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200 sm:text-xs">
                <CalendarClock className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                <span>{formatGermanDate(selectedDoc.examDate)}</span>
              </div>
            )}
          </div>

          {/* 1-Row Compact Stats Strip */}
          <section
            aria-label="Lernstatistiken"
            className="grid grid-cols-4 gap-1.5 sm:gap-3"
          >
            <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-800 dark:bg-slate-900/80 sm:rounded-2xl sm:p-3.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:text-xs">
                <span className="truncate">Heute</span>
                <CheckCircle2 className="hidden h-3.5 w-3.5 text-emerald-500 sm:block" />
              </div>
              <div className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-white sm:mt-1 sm:text-2xl">
                {stats.learnedToday}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-800 dark:bg-slate-900/80 sm:rounded-2xl sm:p-3.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:text-xs">
                <span className="truncate">Fällig</span>
                <Clock className="hidden h-3.5 w-3.5 text-indigo-500 sm:block" />
              </div>
              <div className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-white sm:mt-1 sm:text-2xl">
                {stats.dueCount}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-800 dark:bg-slate-900/80 sm:rounded-2xl sm:p-3.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:text-xs">
                <span className="truncate">Streak</span>
                <Flame className="hidden h-3.5 w-3.5 text-amber-500 sm:block" />
              </div>
              <div className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-white sm:mt-1 sm:text-2xl">
                {stats.streak}
                <span className="ml-0.5 text-xs font-medium text-slate-500 dark:text-slate-400 sm:ml-1 sm:text-sm">
                  <span className="sm:hidden">T</span>
                  <span className="hidden sm:inline">Tage</span>
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-800 dark:bg-slate-900/80 sm:rounded-2xl sm:p-3.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:text-xs">
                <span className="truncate">Sicher</span>
                <BookOpen className="hidden h-3.5 w-3.5 text-sky-500 sm:block" />
              </div>
              <div className="mt-0.5 truncate text-base font-bold tabular-nums text-slate-900 dark:text-white sm:mt-1 sm:text-2xl">
                {stats.masteredCount}
                <span className="text-xs font-medium text-slate-400 dark:text-slate-500 sm:text-sm">
                  /{stats.totalCards}
                </span>
              </div>
            </div>
          </section>

          {/* Compact Scope Selector */}
          <section className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80 sm:p-4">
            <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto sm:flex-wrap sm:gap-2">
              <button
                type="button"
                onClick={() => setSelectedDocId('all')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition sm:px-3.5 sm:py-2 sm:text-sm ${
                  selectedDocId === 'all'
                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span>📚</span>
                <span>Alle Fächer</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] ${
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
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition sm:px-3.5 sm:py-2 sm:text-sm ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{doc.icon}</span>
                    <span className="max-w-[9.5rem] truncate sm:max-w-[14rem]">
                      {doc.title}
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] ${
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

            {/* Compact Chapter / Scope Dropdown */}
            {selectedDocId !== 'all' && chapterOptions.length > 0 && (
              <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800 sm:mt-3 sm:pt-3">
                <select
                  id="study-scope-select"
                  aria-label="Kapitel oder Bereich"
                  value={scopeNodeId ?? ''}
                  onChange={(e) => setScopeNodeId(e.target.value || null)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:px-3 sm:py-2.5 sm:text-sm"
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

          {/* Compact 2x3 Study Mode Grid */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 sm:text-sm sm:normal-case sm:tracking-normal sm:text-slate-800 sm:dark:text-slate-200">
                Lernmodus wählen
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
                Ohne Limits
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {STUDY_MODES.map((opt) => {
                const Icon = opt.icon;
                const isSelected = mode === opt.mode;
                const count = modeCounts.get(opt.mode) ?? 0;

                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setMode(opt.mode)}
                    className={`group flex flex-col justify-between rounded-2xl border p-2.5 text-left transition sm:p-3.5 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/25 dark:border-indigo-400 dark:bg-indigo-950/40'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 sm:rounded-xl ${
                            isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 sm:h-4.5 sm:w-4.5 ${
                              isSelected ? 'text-white' : opt.accentClass
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-900 dark:text-white sm:hidden">
                            {opt.shortTitle}
                          </div>
                          <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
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
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums sm:px-2.5 sm:text-xs ${
                          count > 0
                            ? isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    </div>

                    <p className="mt-2 hidden text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:block">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Active Mode 1-Line Description Banner (mobile) */}
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-3 py-1.5 text-xs text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200 sm:hidden">
              <span className="shrink-0 font-semibold">
                {activeModeMeta.title}:
              </span>
              <span className="truncate text-indigo-800/90 dark:text-indigo-200/90">
                {activeModeMeta.description}
              </span>
            </div>
          </section>

          {/* Collapsible Options & Reset Accordion */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <button
              type="button"
              onClick={() => setOptionsOpen((prev) => !prev)}
              aria-expanded={optionsOpen}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left sm:px-4 sm:py-3"
            >
              <div className="flex min-w-0 items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 sm:text-sm">
                  Optionen &amp; Reset
                </span>
              </div>

              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {optionsSummary}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                    optionsOpen ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {optionsOpen && (
              <div className="border-t border-slate-100 px-3 pb-3 pt-1 dark:border-slate-800 sm:px-4 sm:pb-4">
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5">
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
                          ? `Klausurdatum-Cap aktiv (${examDateDocs
                              .map(
                                (d) =>
                                  `${d.icon} ${formatGermanDate(d.examDate!)}`,
                              )
                              .join(', ')}).`
                          : 'Kein Klausurdatum hinterlegt.'}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={capToExamDate}
                      onChange={(e) => setCapToExamDate(e.target.checked)}
                      className="h-5 w-5 shrink-0 accent-indigo-600"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5">
                    <div className="flex items-start gap-2">
                      <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <div>
                        <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                          Pausierte Karten ausblenden
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Ausgesetzte Karten werden übersprungen.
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

                {/* Secondary Reset Action for selected document */}
                {selectedDoc && stats.totalCards > 0 && (
                  <div className="mt-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    {resetMessage && (
                      <div className="mb-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-center text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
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
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>
                          Fortschritt für „{selectedDoc.title}“ zurücksetzen
                        </span>
                      </button>
                    ) : (
                      <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
                        <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                          FSRS-Fortschritt für „{selectedDoc.title}“ wirklich
                          zurücksetzen? Alle Karten werden wieder als „Neu“
                          markiert.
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
            )}
          </section>
        </div>
      </div>

      {/* Pinned Bottom CTA Bar */}
      <div className="shrink-0 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:px-6">
        <div className="mx-auto w-full max-w-4xl">
          <button
            type="button"
            onClick={handleStart}
            disabled={previewQueueCount === 0}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-500 sm:py-3.5 sm:text-base"
          >
            <Play className="h-4.5 w-4.5 fill-current sm:h-5 sm:w-5" />
            <span>
              Lernsitzung starten ({previewQueueCount}{' '}
              {previewQueueCount === 1 ? 'Karte' : 'Karten'})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default StudyLauncher;
