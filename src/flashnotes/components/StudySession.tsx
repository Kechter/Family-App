import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronRight,
  Code2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  PauseCircle,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { useApp } from '../context/AppContext';
import { buildStudyQueue, previewCardRatings } from '../lib/fsrsEngine';
import { createId } from '../lib/id';
import { groupNodesByParent, parseNodeCards } from '../lib/remnoteParser';
import { isSpeechSupported, speakText, stopSpeech } from '../lib/speech';
import type {
  CardKind,
  FlashcardRecord,
  FSRSRatingNum,
  OutlineNode,
  StudyMode,
  StudySessionCard,
} from '../types/models';
import { RichText } from './RichText';

interface SessionQueueItem {
  sessionItemId: string;
  data: StudySessionCard;
  isRetry: boolean;
}

interface SessionStats {
  totalReviews: number;
  again: number;
  hard: number;
  good: number;
  easy: number;
}

type UndoToken = Parameters<ReturnType<typeof useApp>['undoReview']>[0];

interface HistoryEntry {
  prevIndex: number;
  prevQueue: SessionQueueItem[];
  prevRequeueCounts: Record<string, number>;
  prevCompletedIds: string[];
  prevMissedIds: string[];
  prevStats: SessionStats;
  undoToken: UndoToken;
}

const MAX_REQUEUE_PER_CARD = 2;
const MC_REPS_THRESHOLD = 2;

interface McOption {
  text: string;
  isCorrect: boolean;
}

interface AiCoachFeedback {
  scorePct: number;
  verdict: string;
  summary: string;
  whatWasGood: string[];
  missingOrWrong: string[];
  tip: string;
  suggestedRating: FSRSRatingNum;
}

const RATING_LABEL_BY_NUM: Record<FSRSRatingNum, string> = {
  1: 'Nochmal',
  2: 'Schwer',
  3: 'Gut',
  4: 'Einfach',
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = hashSeed(seedStr);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildMcOptions(
  current: StudySessionCard,
  allNodes: OutlineNode[],
  seedStr: string,
): McOption[] | null {
  const correctText = current.back.trim();
  if (!correctText || current.kind === 'cloze') return null;

  const docNodes = allNodes.filter((n) => n.documentId === current.document.id);
  const byParent = groupNodesByParent(docNodes);

  const sameChapterPool: string[] = [];
  const otherChapterPool: string[] = [];
  const seen = new Set<string>([correctText.toLowerCase()]);

  for (const node of docNodes) {
    if (node.id === current.node.id) continue;
    const children = byParent.get(node.id) ?? [];
    const faces = parseNodeCards(node, children, byParent);
    for (const f of faces) {
      const candidate = f.back.trim();
      const norm = candidate.toLowerCase();
      if (!candidate || seen.has(norm)) continue;
      seen.add(norm);
      if (node.parentId === current.node.parentId) {
        sameChapterPool.push(candidate);
      } else {
        otherChapterPool.push(candidate);
      }
    }
  }

  const pickedSame = seededShuffle(sameChapterPool, `${seedStr}_same`).slice(0, 3);
  const needed = 3 - pickedSame.length;
  const pickedOther =
    needed > 0
      ? seededShuffle(otherChapterPool, `${seedStr}_other`).slice(0, needed)
      : [];

  const distractors = [...pickedSame, ...pickedOther];
  if (distractors.length < 2) return null;

  const options: McOption[] = [
    { text: correctText, isCorrect: true },
    ...distractors.map((text) => ({ text, isCorrect: false })),
  ];
  return seededShuffle(options, `${seedStr}_opts`);
}

const EMPTY_STATS: SessionStats = {
  totalReviews: 0,
  again: 0,
  hard: 0,
  good: 0,
  easy: 0,
};

const MODE_LABELS: Record<StudyMode, string> = {
  all_ordered: 'In Reihenfolge',
  due_ordered: 'Fällige (Reihenfolge)',
  due_shuffled: 'Fällige (Gemischt)',
  all_shuffled: 'Cram (Gemischt)',
  new_ordered: 'Nur Neue',
  hard_only: 'Schwierige',
};

const CARD_KIND_LABELS: Record<CardKind, string> = {
  forward: '→ Vorwärts',
  backward: '⇄ Rückwärts',
  cloze: 'Cloze',
  multiline: 'Liste',
};

const RATING_STYLES: Record<
  FSRSRatingNum,
  { button: string; shortcut: string }
> = {
  1: {
    button:
      'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-950/80',
    shortcut: 'bg-rose-200/70 text-rose-900 dark:bg-rose-900/70 dark:text-rose-100',
  },
  2: {
    button:
      'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950/80',
    shortcut:
      'bg-amber-200/70 text-amber-900 dark:bg-amber-900/70 dark:text-amber-100',
  },
  3: {
    button:
      'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-950/80',
    shortcut:
      'bg-emerald-200/70 text-emerald-900 dark:bg-emerald-900/70 dark:text-emerald-100',
  },
  4: {
    button:
      'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-900/70 dark:bg-sky-950/50 dark:text-sky-200 dark:hover:bg-sky-950/80',
    shortcut: 'bg-sky-200/70 text-sky-900 dark:bg-sky-900/70 dark:text-sky-100',
  },
};

function wrapQueue(cards: StudySessionCard[]): SessionQueueItem[] {
  return cards.map((data) => ({
    sessionItemId: createId(),
    data,
    isRetry: false,
  }));
}

export function StudySession() {
  const {
    activeStudyConfig,
    exitStudy,
    state,
    submitReview,
    undoReview,
    toggleCardSuspended,
    updateNodeContent,
    setActiveTab,
    setActiveDocumentId,
    setZoomNodeId,
  } = useApp();

  const [queue, setQueue] = useState<SessionQueueItem[]>(() =>
    activeStudyConfig
      ? wrapQueue(
          buildStudyQueue(
            state.documents,
            state.nodes,
            state.cards,
            activeStudyConfig,
          ),
        )
      : [],
  );
  const [totalUnique, setTotalUnique] = useState<number>(() => queue.length);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const [adaptiveMcEnabled, setAdaptiveMcEnabled] = useState<boolean>(true);
  const [selectedMcIdx, setSelectedMcIdx] = useState<number | null>(null);
  const [aiCoachEnabled, setAiCoachEnabled] = useState<boolean>(false);
  const [codeFontEnabled, setCodeFontEnabled] = useState<boolean>(false);
  const [coachAnswer, setCoachAnswer] = useState<string>('');
  const [coachLoading, setCoachLoading] = useState<boolean>(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [coachFeedback, setCoachFeedback] = useState<AiCoachFeedback | null>(null);
  const [audioAutoEnabled, setAudioAutoEnabled] = useState<boolean>(false);
  const [speechRate, setSpeechRate] = useState<number>(1.05);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const speechSupported = useMemo(() => isSpeechSupported(), []);
  const [requeueCounts, setRequeueCounts] = useState<Record<string, number>>({});
  const [completedUniqueIds, setCompletedUniqueIds] = useState<string[]>([]);
  const [missedCardIds, setMissedCardIds] = useState<string[]>([]);
  const [stats, setStats] = useState<SessionStats>(EMPTY_STATS);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [requeueNotice, setRequeueNotice] = useState<string | null>(null);

  // Quick inline edit modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [editDraft, setEditDraft] = useState<string>('');

  const prevConfigRef = useRef(activeStudyConfig);
  const noticeTimerRef = useRef<number | null>(null);

  const resetSessionWithCards = useCallback((cards: StudySessionCard[]) => {
    const wrapped = wrapQueue(cards);
    setQueue(wrapped);
    setTotalUnique(wrapped.length);
    setCurrentIndex(0);
    setIsRevealed(false);
    setSelectedMcIdx(null);
    setCoachAnswer('');
    setCoachError(null);
    setCoachFeedback(null);
    setCoachLoading(false);
    setRequeueCounts({});
    setCompletedUniqueIds([]);
    setMissedCardIds([]);
    setStats(EMPTY_STATS);
    setHistory([]);
    setRequeueNotice(null);
    setIsEditModalOpen(false);
  }, []);

  // Re-initialize only if activeStudyConfig changes to a different config while mounted
  useEffect(() => {
    if (prevConfigRef.current === activeStudyConfig) return;
    prevConfigRef.current = activeStudyConfig;
    if (!activeStudyConfig) {
      resetSessionWithCards([]);
      return;
    }
    const built = buildStudyQueue(
      state.documents,
      state.nodes,
      state.cards,
      activeStudyConfig,
    );
    resetSessionWithCards(built);
  }, [
    activeStudyConfig,
    resetSessionWithCards,
    state.documents,
    state.nodes,
    state.cards,
  ]);

  // Keep queue items reactively synced if user edits a node or toggles suspended
  useEffect(() => {
    if (queue.length === 0) return;

    const nodeById = new Map(state.nodes.map((n) => [n.id, n]));
    const cardById = new Map(state.cards.map((c) => [c.id, c]));
    const docById = new Map(state.documents.map((d) => [d.id, d]));
    const byParentCache = new Map<string, Map<string | null, OutlineNode[]>>();

    const getDocParents = (docId: string) => {
      let cached = byParentCache.get(docId);
      if (!cached) {
        cached = groupNodesByParent(
          state.nodes.filter((n) => n.documentId === docId),
        );
        byParentCache.set(docId, cached);
      }
      return cached;
    };

    let anyChanged = false;
    const syncedQueue = queue.map((item) => {
      const latestNode = nodeById.get(item.data.node.id);
      const latestCard = cardById.get(item.data.card.id);
      const latestDoc = docById.get(item.data.document.id);
      if (!latestNode || !latestCard || !latestDoc) return item;

      const byParent = getDocParents(latestDoc.id);
      const children = byParent.get(latestNode.id) ?? [];
      const faces = parseNodeCards(latestNode, children, byParent);
      const matchingFace = faces.find((f) => f.cardKey === latestCard.cardKey);

      const nextFront = matchingFace ? matchingFace.front : item.data.front;
      const nextBack = matchingFace ? matchingFace.back : item.data.back;
      const nextKind = matchingFace ? matchingFace.kind : item.data.kind;

      if (
        latestCard === item.data.card &&
        latestNode === item.data.node &&
        latestDoc === item.data.document &&
        nextFront === item.data.front &&
        nextBack === item.data.back &&
        nextKind === item.data.kind
      ) {
        return item;
      }

      anyChanged = true;
      return {
        ...item,
        data: {
          ...item.data,
          card: latestCard,
          node: latestNode,
          document: latestDoc,
          front: nextFront,
          back: nextBack,
          kind: nextKind,
        },
      };
    });

    if (anyChanged) {
      setQueue(syncedQueue);
    }
  }, [queue, state.nodes, state.cards, state.documents]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const currentItem =
    currentIndex < queue.length ? queue[currentIndex] : undefined;
  const isComplete = queue.length > 0 && currentIndex >= queue.length;

  const mcOptions = useMemo(() => {
    if (!currentItem || !adaptiveMcEnabled || aiCoachEnabled) return null;
    if (currentItem.data.card.reps >= MC_REPS_THRESHOLD) return null;
    return buildMcOptions(currentItem.data, state.nodes, currentItem.sessionItemId);
  }, [currentItem, adaptiveMcEnabled, aiCoachEnabled, state.nodes]);

  const isMcActive = Boolean(mcOptions && mcOptions.length >= 3);

  // Reset AI Coach input & stop speech when switching to a different card
  useEffect(() => {
    setCoachAnswer('');
    setCoachError(null);
    setCoachFeedback(null);
    setCoachLoading(false);
    stopSpeech();
    setIsSpeaking(false);
  }, [currentItem?.sessionItemId]);

  // Stop speech when leaving study session
  useEffect(() => () => stopSpeech(), []);

  // Auto-read front on new card and back on reveal when Audio mode is ON
  useEffect(() => {
    if (!audioAutoEnabled || !speechSupported || !currentItem || isComplete) return;
    const textToRead = isRevealed ? currentItem.data.back : currentItem.data.front;
    setIsSpeaking(true);
    const ok = speakText(textToRead, {
      rate: speechRate,
      onEnd: () => setIsSpeaking(false),
    });
    if (!ok) setIsSpeaking(false);
  }, [audioAutoEnabled, speechSupported, currentItem, isRevealed, isComplete, speechRate]);

  const handleSpeakCurrent = useCallback(() => {
    if (!currentItem || !speechSupported) return;
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
      return;
    }
    const textToRead = isRevealed
      ? `${currentItem.data.front}. Antwort: ${currentItem.data.back}`
      : currentItem.data.front;
    setIsSpeaking(true);
    const ok = speakText(textToRead, {
      rate: speechRate,
      onEnd: () => setIsSpeaking(false),
    });
    if (!ok) setIsSpeaking(false);
  }, [currentItem, speechSupported, isSpeaking, isRevealed, speechRate]);

  const handleAskAiCoach = useCallback(async () => {
    if (!currentItem || coachLoading) return;
    const trimmed = coachAnswer.trim();
    if (!trimmed) {
      setCoachError('Schreibe zuerst deine eigene Antwort oder deinen Code-Ansatz.');
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setCoachError('Supabase ist nicht verbunden – KI-Coach benötigt Login/Cloud.');
      return;
    }

    setCoachLoading(true);
    setCoachError(null);
    try {
      const { data, error: fnErr } = await client.functions.invoke('exam-grader', {
        body: {
          mode: 'card_coach',
          deckTitle: currentItem.data.document.title,
          chapter: currentItem.data.breadcrumbs.join(' › '),
          question: currentItem.data.front,
          expectedAnswer: currentItem.data.back,
          userAnswer: trimmed,
        },
      });
      if (fnErr) {
        throw new Error(fnErr.message || 'KI-Coach konnte nicht erreicht werden.');
      }
      if (data?.error) {
        throw new Error(String(data.error));
      }
      const raw = data?.coach as Partial<AiCoachFeedback> | undefined;
      if (!raw || typeof raw.summary !== 'string') {
        throw new Error('Ungültige Antwort vom KI-Coach.');
      }
      const ratingNum = Number(raw.suggestedRating);
      const safeRating: FSRSRatingNum =
        ratingNum === 1 || ratingNum === 2 || ratingNum === 3 || ratingNum === 4
          ? ratingNum
          : 3;
      setCoachFeedback({
        scorePct: Math.max(0, Math.min(100, Math.round(Number(raw.scorePct) || 0))),
        verdict: String(raw.verdict || 'Feedback'),
        summary: raw.summary,
        whatWasGood: Array.isArray(raw.whatWasGood) ? raw.whatWasGood.map(String) : [],
        missingOrWrong: Array.isArray(raw.missingOrWrong) ? raw.missingOrWrong.map(String) : [],
        tip: String(raw.tip || ''),
        suggestedRating: safeRating,
      });
      setIsRevealed(true);
    } catch (err) {
      setCoachError(
        err instanceof Error ? err.message : 'Fehler beim Bewerten mit KI-Coach.',
      );
    } finally {
      setCoachLoading(false);
    }
  }, [currentItem, coachAnswer, coachLoading]);

  const ratingPreviews = useMemo(() => {
    if (!currentItem || !activeStudyConfig || !activeStudyConfig.updateFsrs) {
      return [];
    }
    return previewCardRatings(
      currentItem.data.card,
      state.settings,
      new Date(),
      currentItem.data.document.examDate,
      activeStudyConfig.capToExamDate,
    );
  }, [currentItem, activeStudyConfig, state.settings, isRevealed]);

  const showNotice = useCallback((msg: string) => {
    setRequeueNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setRequeueNotice(null);
    }, 2200);
  }, []);

  const handleRate = useCallback(
    (rating: FSRSRatingNum) => {
      if (!activeStudyConfig || !currentItem) return;

      const { updatedCard, undoToken } = submitReview(
        currentItem.data.card.id,
        rating,
        activeStudyConfig,
      );

      // Snapshot current session state for clean undo
      const historyEntry: HistoryEntry = {
        prevIndex: currentIndex,
        prevQueue: queue,
        prevRequeueCounts: requeueCounts,
        prevCompletedIds: completedUniqueIds,
        prevMissedIds: missedCardIds,
        prevStats: stats,
        undoToken,
      };

      const cardId = currentItem.data.card.id;
      const currentRequeues = requeueCounts[cardId] ?? 0;
      const shouldRequeue =
        rating === 1 && currentRequeues < MAX_REQUEUE_PER_CARD;

      let nextQueue = queue;
      let nextRequeueCounts = requeueCounts;
      let nextCompletedIds = completedUniqueIds;

      if (shouldRequeue) {
        const retryItem: SessionQueueItem = {
          sessionItemId: createId(),
          data: {
            ...currentItem.data,
            card: updatedCard,
          },
          isRetry: true,
        };
        const insertAt = Math.min(queue.length, currentIndex + 4);
        nextQueue = [
          ...queue.slice(0, insertAt),
          retryItem,
          ...queue.slice(insertAt),
        ];
        nextRequeueCounts = {
          ...requeueCounts,
          [cardId]: currentRequeues + 1,
        };
        showNotice('+1 erneut eingeplant');
      } else {
        if (!completedUniqueIds.includes(cardId)) {
          nextCompletedIds = [...completedUniqueIds, cardId];
        }
        setRequeueNotice(null);
      }

      const nextMissedIds =
        rating <= 2 && !missedCardIds.includes(cardId)
          ? [...missedCardIds, cardId]
          : missedCardIds;

      const nextStats: SessionStats = {
        totalReviews: stats.totalReviews + 1,
        again: stats.again + (rating === 1 ? 1 : 0),
        hard: stats.hard + (rating === 2 ? 1 : 0),
        good: stats.good + (rating === 3 ? 1 : 0),
        easy: stats.easy + (rating === 4 ? 1 : 0),
      };

      setHistory((prev) => [...prev, historyEntry]);
      setQueue(nextQueue);
      setRequeueCounts(nextRequeueCounts);
      setCompletedUniqueIds(nextCompletedIds);
      setMissedCardIds(nextMissedIds);
      setStats(nextStats);
      setCurrentIndex(currentIndex + 1);
      setIsRevealed(false);
      setSelectedMcIdx(null);
    },
    [
      activeStudyConfig,
      currentItem,
      submitReview,
      currentIndex,
      queue,
      requeueCounts,
      completedUniqueIds,
      missedCardIds,
      stats,
      showNotice,
    ],
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    undoReview(last.undoToken);
    setHistory((prev) => prev.slice(0, -1));
    setCurrentIndex(last.prevIndex);
    setQueue(last.prevQueue);
    setRequeueCounts(last.prevRequeueCounts);
    setCompletedUniqueIds(last.prevCompletedIds);
    setMissedCardIds(last.prevMissedIds);
    setStats(last.prevStats);
    setIsRevealed(false);
    setSelectedMcIdx(null);
    setCoachAnswer('');
    setCoachError(null);
    setCoachFeedback(null);
    setCoachLoading(false);
    setRequeueNotice(null);
  }, [history, undoReview]);

  const handleOpenEdit = useCallback(() => {
    if (!currentItem) return;
    setEditDraft(currentItem.data.node.content);
    setIsEditModalOpen(true);
  }, [currentItem]);

  const handleSaveEdit = useCallback(() => {
    if (!currentItem) return;
    updateNodeContent(currentItem.data.node.id, editDraft);
    setIsEditModalOpen(false);
  }, [currentItem, editDraft, updateNodeContent]);

  const handleOpenInNotes = useCallback(() => {
    if (!currentItem) return;
    setActiveDocumentId(currentItem.data.document.id);
    setZoomNodeId(currentItem.data.node.parentId);
    exitStudy();
    setActiveTab('notes');
  }, [
    currentItem,
    setActiveDocumentId,
    setZoomNodeId,
    exitStudy,
    setActiveTab,
  ]);

  const handleRestartFull = useCallback(() => {
    if (!activeStudyConfig) return;
    const rebuilt = buildStudyQueue(
      state.documents,
      state.nodes,
      state.cards,
      activeStudyConfig,
    );
    resetSessionWithCards(rebuilt);
  }, [
    activeStudyConfig,
    state.documents,
    state.nodes,
    state.cards,
    resetSessionWithCards,
  ]);

  const handlePracticeMistakes = useCallback(() => {
    if (missedCardIds.length === 0) return;
    const missedSet = new Set(missedCardIds);
    const seen = new Set<string>();
    const cardById = new Map<string, FlashcardRecord>(
      state.cards.map((c) => [c.id, c]),
    );
    const mistakeCards: StudySessionCard[] = [];

    for (const item of queue) {
      const cid = item.data.card.id;
      if (missedSet.has(cid) && !seen.has(cid)) {
        seen.add(cid);
        const latestCard = cardById.get(cid) ?? item.data.card;
        mistakeCards.push({
          ...item.data,
          card: latestCard,
        });
      }
    }

    resetSessionWithCards(mistakeCards);
  }, [missedCardIds, queue, state.cards, resetSessionWithCards]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditModalOpen || !activeStudyConfig) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key.toLowerCase() === 'z' && !e.altKey && !e.shiftKey) {
        if (history.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }

      if (isComplete || !currentItem) return;

      if (!isRevealed) {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          setIsRevealed(true);
        }
        return;
      }

      if (activeStudyConfig.updateFsrs) {
        if (e.key === '1') {
          e.preventDefault();
          handleRate(1);
        } else if (e.key === '2') {
          e.preventDefault();
          handleRate(2);
        } else if (e.key === '3') {
          e.preventDefault();
          handleRate(3);
        } else if (e.key === '4') {
          e.preventDefault();
          handleRate(4);
        }
      } else {
        if (e.key === '1') {
          e.preventDefault();
          handleRate(1);
        } else if (
          e.key === '2' ||
          e.key === '3' ||
          e.key === '4' ||
          e.key === ' ' ||
          e.key === 'Enter'
        ) {
          e.preventDefault();
          handleRate(3);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isEditModalOpen,
    activeStudyConfig,
    isComplete,
    currentItem,
    isRevealed,
    history.length,
    handleUndo,
    handleRate,
  ]);

  if (!activeStudyConfig) {
    return (
      <div className="flex h-full flex-col items-center justify-center overflow-hidden bg-slate-50 p-6 text-center dark:bg-slate-950">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Keine aktive Lernsitzung ausgewählt.
        </p>
        <button
          type="button"
          onClick={exitStudy}
          className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Zur Übersicht
        </button>
      </div>
    );
  }

  // Empty queue fallback
  if (queue.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center overflow-hidden bg-slate-50 px-6 text-center dark:bg-slate-950">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
          Keine Karten in dieser Auswahl
        </h2>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Wähle einen anderen Modus oder ein anderes Kapitel, um zu starten.
        </p>
        <button
          type="button"
          onClick={exitStudy}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          <ArrowLeft className="h-4 w-4" />
          Zurück zur Auswahl
        </button>
      </div>
    );
  }

  // End-of-session Completion Screen
  if (isComplete) {
    return (
      <div className="flex h-full flex-col justify-center overflow-y-auto bg-slate-50 px-3 py-4 dark:bg-slate-950 sm:px-6 sm:py-8">
        <div className="mx-auto w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-4 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 sm:h-16 sm:w-16">
            <Trophy className="h-6 w-6 sm:h-8 sm:w-8" />
          </div>

          <h1 className="mt-3 text-xl font-bold text-slate-900 dark:text-white sm:mt-4 sm:text-2xl">
            Lernsitzung abgeschlossen!
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            {totalUnique} {totalUnique === 1 ? 'Karte' : 'Karten'} durchgearbeitet
            {!activeStudyConfig.updateFsrs
              ? ' (Übungsmodus ohne FSRS-Änderung)'
              : ''}
          </p>

          {/* Stats Breakdown */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-6 sm:grid-cols-5 sm:gap-2.5">
            <div className="col-span-2 rounded-2xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/50 sm:col-span-1 sm:p-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Gesamt
              </div>
              <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
                {stats.totalReviews}
              </div>
            </div>
            <div className="rounded-2xl border border-rose-200/70 bg-rose-50/70 p-2.5 dark:border-rose-900/50 dark:bg-rose-950/30 sm:p-3">
              <div className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                Nochmal
              </div>
              <div className="mt-0.5 text-lg font-bold text-rose-800 dark:text-rose-200 sm:text-xl">
                {stats.again}
              </div>
            </div>
            <div className="rounded-2xl border border-amber-200/70 bg-amber-50/70 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/30 sm:p-3">
              <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                Schwer
              </div>
              <div className="mt-0.5 text-lg font-bold text-amber-800 dark:text-amber-200 sm:text-xl">
                {stats.hard}
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30 sm:p-3">
              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                Gut
              </div>
              <div className="mt-0.5 text-lg font-bold text-emerald-800 dark:text-emerald-200 sm:text-xl">
                {stats.good}
              </div>
            </div>
            <div className="rounded-2xl border border-sky-200/70 bg-sky-50/70 p-2.5 dark:border-sky-900/50 dark:bg-sky-950/30 sm:p-3">
              <div className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                Einfach
              </div>
              <div className="mt-0.5 text-lg font-bold text-sky-800 dark:text-sky-200 sm:text-xl">
                {stats.easy}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-5 flex flex-col gap-2 sm:mt-7 sm:gap-2.5">
            {missedCardIds.length > 0 && (
              <button
                type="button"
                onClick={handlePracticeMistakes}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-400 sm:py-3.5"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Fehler nochmal üben ({missedCardIds.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRestartFull}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 sm:py-3.5"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Nochmal starten</span>
            </button>

            <div className="flex gap-2">
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:px-4 sm:py-3"
                >
                  <Undo2 className="h-4 w-4" />
                  <span>Letzte rückgängig</span>
                </button>
              )}
              <button
                type="button"
                onClick={exitStudy}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800 sm:px-4 sm:py-3"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Zurück</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active Study Card
  const completedCount = Math.min(completedUniqueIds.length, totalUnique);
  const progressPct =
    totalUnique > 0 ? Math.round((completedCount / totalUnique) * 100) : 0;
  const remainingRetries = queue
    .slice(currentIndex)
    .filter((item) => item.isRetry).length;
  const isSuspended = currentItem?.data.card.suspended ?? false;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Compact Top Header */}
      <header className="pt-safe shrink-0 border-b border-slate-200/70 bg-slate-50/95 px-3 py-2 dark:border-slate-800/70 dark:bg-slate-950/95 sm:px-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={exitStudy}
                title="Sitzung beenden"
                aria-label="Sitzung beenden"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:h-9 sm:w-9"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="hidden min-w-0 flex-wrap items-center gap-1.5 sm:flex">
                <span className="truncate rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 sm:px-2.5 sm:py-1 sm:text-xs">
                  {MODE_LABELS[activeStudyConfig.mode]}
                </span>
                {!activeStudyConfig.updateFsrs && (
                  <span className="rounded-lg bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 sm:px-2 sm:py-1 sm:text-[11px]">
                    Ohne FSRS
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {speechSupported && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !audioAutoEnabled;
                    setAudioAutoEnabled(next);
                    if (!next) {
                      stopSpeech();
                      setIsSpeaking(false);
                    }
                  }}
                  title="Auto-Vorlesen: Frage und Antwort automatisch vorlesen lassen"
                  className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition sm:h-9 sm:px-2.5 sm:text-xs ${
                    audioAutoEnabled
                      ? 'border-sky-400 bg-sky-50 text-sky-700 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {audioAutoEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">Audio</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setAiCoachEnabled((v) => !v);
                  setCoachError(null);
                  setSelectedMcIdx(null);
                }}
                title="Eigene Antwort/Code eintippen und per Gemini KI-Coach bewerten lassen"
                className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition sm:h-9 sm:px-2.5 sm:text-xs ${
                  aiCoachEnabled
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                <span className="sm:hidden">KI</span>
                <span className="hidden sm:inline">KI-Coach</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAdaptiveMcEnabled((v) => !v);
                  setSelectedMcIdx(null);
                }}
                disabled={aiCoachEnabled}
                title="Erste 2 Durchgänge Multiple Choice, danach frei antworten"
                className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition disabled:opacity-40 sm:h-9 sm:px-2.5 sm:text-xs ${
                  adaptiveMcEnabled && !aiCoachEnabled
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <span className="sm:hidden">{adaptiveMcEnabled ? 'MC' : 'Frei'}</span>
                <span className="hidden sm:inline">{adaptiveMcEnabled ? 'MC → Frei' : 'Nur Frei'}</span>
              </button>

              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                title="Rückgängig (Z)"
                aria-label="Rückgängig"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:h-9 sm:px-2.5"
              >
                <Undo2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="hidden sm:inline">Rückgängig</span>
              </button>

              <button
                type="button"
                onClick={handleOpenEdit}
                title="Karte bearbeiten"
                aria-label="Karte bearbeiten"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:h-9 sm:px-2.5"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Bearbeiten</span>
              </button>

              {currentItem && (
                <button
                  type="button"
                  onClick={() => toggleCardSuspended(currentItem.data.card.id)}
                  title={isSuspended ? 'Karte fortsetzen' : 'Karte aussetzen'}
                  aria-label={isSuspended ? 'Karte fortsetzen' : 'Karte aussetzen'}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition sm:h-9 sm:px-2.5 ${
                    isSuspended
                      ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {isSuspended ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {isSuspended ? 'Ausgesetzt' : 'Aussetzen'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Slim Progress Bar + Counter */}
          <div className="flex items-center gap-2.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300 dark:bg-indigo-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300 sm:text-xs">
              <span>
                {completedCount} / {totalUnique}
              </span>
              {remainingRetries > 0 && (
                <span className="rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 sm:text-[11px]">
                  +{remainingRetries} erneut
                </span>
              )}
            </div>
          </div>

          {requeueNotice && (
            <div className="flex items-center justify-center">
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-200">
                {requeueNotice}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Scrollable Middle Card Pane */}
      {currentItem && (
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-2 sm:px-6 sm:py-4">
          <div
            role={!isRevealed && !isMcActive && !aiCoachEnabled ? 'button' : undefined}
            tabIndex={!isRevealed && !isMcActive && !aiCoachEnabled ? 0 : undefined}
            onClick={() => {
              if (!isRevealed && !isMcActive && !aiCoachEnabled) setIsRevealed(true);
            }}
            onKeyDown={(e) => {
              if (!isRevealed && !isMcActive && !aiCoachEnabled && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                setIsRevealed(true);
              }
            }}
            className={`my-auto mx-auto flex w-full max-w-2xl flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition dark:border-slate-800 dark:bg-slate-900 sm:min-h-[280px] sm:rounded-3xl sm:p-6 ${
              !isRevealed && !isMcActive && !aiCoachEnabled
                ? 'cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700'
                : ''
            }`}
          >
            <div>
              {/* Card Header: Breadcrumbs + Kind Pill */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <nav
                  aria-label="Kartenpfad"
                  className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs"
                >
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                    <span>{currentItem.data.document.icon}</span>
                    <span>{currentItem.data.document.title}</span>
                  </span>
                  {currentItem.data.breadcrumbs.map((crumb, idx) => (
                    <span
                      key={`${idx}-${crumb}`}
                      className="inline-flex items-center gap-1"
                    >
                      <ChevronRight className="h-3 w-3 shrink-0 text-slate-400 sm:h-3.5 sm:w-3.5" />
                      <span className="max-w-[12rem] truncate sm:max-w-[16rem]">
                        {crumb}
                      </span>
                    </span>
                  ))}
                </nav>

                <div className="flex items-center gap-1.5">
                  {speechSupported && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSpeakCurrent();
                      }}
                      title={isSpeaking ? 'Vorlesen stoppen' : 'Karte vorlesen'}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition sm:px-2.5 sm:text-[11px] ${
                        isSpeaking
                          ? 'bg-sky-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-sky-100 hover:text-sky-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>{isSpeaking ? 'Stopp' : 'Vorlesen'}</span>
                    </button>
                  )}
                  {audioAutoEnabled && speechSupported && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSpeechRate((r) => (r < 1.15 ? 1.25 : r < 1.35 ? 1.45 : 1.0));
                      }}
                      title="Vorlese-Tempo wechseln"
                      className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                    >
                      {speechRate.toFixed(1)}×
                    </button>
                  )}
                  {currentItem.isRetry && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 sm:px-2.5 sm:text-[11px]">
                      Erneut
                    </span>
                  )}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300 sm:px-2.5 sm:text-[11px]">
                    {isMcActive
                      ? `Multiple Choice (${currentItem.data.card.reps}/${MC_REPS_THRESHOLD})`
                      : adaptiveMcEnabled
                        ? 'Frei (Auswendig)'
                        : CARD_KIND_LABELS[currentItem.data.kind]}
                  </span>
                </div>
              </div>

              {isSuspended && (
                <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <PauseCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Diese Karte ist ausgesetzt. Klicke oben auf „Ausgesetzt“,
                    um sie wieder zu aktivieren.
                  </span>
                </div>
              )}

              {/* Front Side */}
              <div className="mt-3 text-base font-medium leading-relaxed text-slate-900 dark:text-slate-50 sm:mt-5 sm:text-xl">
                <RichText text={currentItem.data.front} preserveNewlines />
              </div>

              {/* Adaptive Multiple Choice Options (Phase 1: reps < 2) */}
              {isMcActive && mcOptions && (
                <div className="mt-4 space-y-2">
                  {mcOptions.map((opt, idx) => {
                    const letter = String.fromCharCode(65 + idx);
                    const isSelected = selectedMcIdx === idx;
                    const showResult = isRevealed || selectedMcIdx !== null;
                    let optionStyle =
                      'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-100';
                    if (showResult) {
                      if (opt.isCorrect) {
                        optionStyle =
                          'border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 font-semibold';
                      } else if (isSelected) {
                        optionStyle =
                          'border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200';
                      } else {
                        optionStyle =
                          'border-slate-200/70 bg-slate-50/40 text-slate-500 opacity-70 dark:border-slate-800';
                      }
                    }

                    return (
                      <button
                        key={letter}
                        type="button"
                        disabled={showResult}
                        onClick={() => {
                          setSelectedMcIdx(idx);
                          setIsRevealed(true);
                        }}
                        className={`w-full rounded-xl border p-3 text-left text-xs sm:text-sm transition flex items-start gap-2.5 ${optionStyle}`}
                      >
                        <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-current/25 text-xs font-bold">
                          {letter}
                        </span>
                        <span className="flex-1 leading-snug">
                          <RichText text={opt.text} preserveNewlines />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* AI Coach Answer Box */}
              {aiCoachEnabled && (
                <div className="mt-4 space-y-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      <Bot className="h-3.5 w-3.5" />
                      Deine Antwort (ohne AI-Hilfe formulieren)
                    </span>
                    <button
                      type="button"
                      onClick={() => setCodeFontEnabled((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition ${
                        codeFontEnabled
                          ? 'border-emerald-400 bg-emerald-100 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200'
                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <Code2 className="h-3 w-3" />
                      Code-Stil
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    value={coachAnswer}
                    onChange={(e) => setCoachAnswer(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        void handleAskAiCoach();
                      }
                    }}
                    placeholder="Erkläre es in eigenen Worten oder schreibe deinen TypeScript/Python-Code … (Strg+Enter zum Prüfen)"
                    className={`w-full rounded-xl border border-slate-200 bg-white p-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm ${
                      codeFontEnabled ? 'font-mono sm:text-xs' : ''
                    }`}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Bewertung per Google Gemini · danach Musterantwort &amp; FSRS
                    </span>
                    <button
                      type="button"
                      disabled={coachLoading || !coachAnswer.trim()}
                      onClick={() => void handleAskAiCoach()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {coachLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>{coachLoading ? 'Prüfe …' : 'Mit KI-Coach prüfen'}</span>
                    </button>
                  </div>

                  {coachError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                      {coachError}
                    </div>
                  )}

                  {coachFeedback && (
                    <div className="space-y-2 rounded-xl border border-emerald-300/70 bg-white p-3 text-xs dark:border-emerald-800/70 dark:bg-slate-900">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                          <Sparkles className="h-3.5 w-3.5" />
                          {coachFeedback.scorePct}% · {coachFeedback.verdict}
                        </span>
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                          Empfehlung: {RATING_LABEL_BY_NUM[coachFeedback.suggestedRating]}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-200">
                        {coachFeedback.summary}
                      </p>
                      {coachFeedback.whatWasGood.length > 0 && (
                        <div className="text-emerald-700 dark:text-emerald-300">
                          <strong>Stark:</strong> {coachFeedback.whatWasGood.join(' · ')}
                        </div>
                      )}
                      {coachFeedback.missingOrWrong.length > 0 && (
                        <div className="text-amber-700 dark:text-amber-300">
                          <strong>Fehlt / Bug:</strong> {coachFeedback.missingOrWrong.join(' · ')}
                        </div>
                      )}
                      {coachFeedback.tip && (
                        <div className="text-slate-600 dark:text-slate-300">
                          <strong>Tipp:</strong> {coachFeedback.tip}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Back Side (Free Recall Mode) */}
              {isRevealed && !isMcActive && (
                <>
                  <div className="my-3 border-t border-dashed border-slate-200 dark:border-slate-700 sm:my-5" />
                  <div className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 sm:text-lg">
                    <RichText text={currentItem.data.back} preserveNewlines />
                  </div>
                </>
              )}
            </div>

            {!isRevealed && !isMcActive && !aiCoachEnabled && (
              <div className="mt-4 text-center text-[11px] text-slate-400 dark:text-slate-500 sm:mt-6 sm:text-xs">
                Tippe auf die Karte
                <span className="hidden sm:inline"> oder drücke Leertaste</span>
                , um die Antwort zu sehen
              </div>
            )}
          </div>
        </main>
      )}

      {/* Fixed Bottom Thumb-Zone Footer */}
      <footer className="pb-safe shrink-0 border-t border-slate-200/80 bg-white/95 px-3 pt-2 backdrop-blur dark:border-slate-800/80 dark:bg-slate-950/95 sm:px-6 sm:py-3">
        <div className="mx-auto w-full max-w-2xl">
          {!isRevealed ? (
            <button
              type="button"
              onClick={() => setIsRevealed(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-500 active:scale-[0.99] sm:py-4 sm:text-base"
            >
              <span>Antwort zeigen</span>
              <span className="hidden sm:inline">(Leertaste)</span>
            </button>
          ) : activeStudyConfig.updateFsrs ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ratingPreviews.map((preview) => {
                const style = RATING_STYLES[preview.rating];
                return (
                  <button
                    key={preview.rating}
                    type="button"
                    onClick={() => handleRate(preview.rating)}
                    className={`relative flex flex-col items-center justify-center rounded-2xl border px-3 py-2.5 text-center transition active:scale-[0.98] sm:py-3 ${style.button}`}
                  >
                    <span
                      className={`hidden sm:inline absolute right-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-bold ${style.shortcut}`}
                    >
                      {preview.rating}
                    </span>
                    <span className="text-sm font-bold">{preview.label}</span>
                    <span className="mt-0.5 text-xs opacity-85">
                      {preview.intervalLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleRate(1)}
                className="relative flex items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm font-bold text-rose-800 transition hover:bg-rose-100 active:scale-[0.98] dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-950/80 sm:px-4 sm:py-3"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Nochmal später</span>
                <span className="hidden sm:inline rounded bg-rose-200/70 px-1.5 py-0.5 text-[10px] font-bold dark:bg-rose-900/70">
                  1
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleRate(3)}
                className="relative flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-800 transition hover:bg-emerald-100 active:scale-[0.98] dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-950/80 sm:px-4 sm:py-3"
              >
                <Check className="h-4 w-4" />
                <span>Gewusst / Weiter</span>
                <span className="hidden sm:inline rounded bg-emerald-200/70 px-1.5 py-0.5 text-[10px] font-bold dark:bg-emerald-900/70">
                  2
                </span>
              </button>
            </div>
          )}
        </div>
      </footer>

      {/* Quick Inline Edit Modal */}
      {isEditModalOpen && currentItem && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:items-center"
          onClick={() => setIsEditModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Karte direkt bearbeiten
              </h2>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                aria-label="Modal schließen"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              rows={5}
              autoFocus
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />

            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Syntax: <code>&gt;&gt;</code> Vorwärts · <code>&lt;&gt;</code>{' '}
              Beidseitig · <code>{'{{Lücke}}'}</code> Cloze ·{' '}
              <code>&gt;&gt;&gt;</code> Listen-Karte
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleOpenInNotes}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Im Outliner öffnen</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                >
                  Speichern
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default StudySession;
