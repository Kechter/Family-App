import {
  fsrs,
  generatorParameters,
  Rating,
  type Card as FsrsCard,
  type Grade,
} from 'ts-fsrs';
import type {
  DocumentItem,
  FlashcardRecord,
  FSRSRatingNum,
  FSRSStateNum,
  OutlineNode,
  RatingPreview,
  ReviewLog,
  StudyConfig,
  StudyMode,
  StudySessionCard,
  UserSettings,
} from '../types/models';
import { createId } from './id';
import {
  buildTreeOrder,
  groupNodesByParent,
  parseNodeCards,
} from './remnoteParser';

const GRADE_META: Array<{ rating: FSRSRatingNum; grade: Grade; label: string }> = [
  { rating: 1, grade: Rating.Again, label: 'Nochmal' },
  { rating: 2, grade: Rating.Hard, label: 'Schwer' },
  { rating: 3, grade: Rating.Good, label: 'Gut' },
  { rating: 4, grade: Rating.Easy, label: 'Einfach' },
];

export function computeEffectiveMaxInterval(
  settings: UserSettings,
  examDate: string | null | undefined,
  capToExamDate: boolean,
  now: Date = new Date(),
): number {
  let maxInterval = Math.max(1, settings.maximumInterval || 365);
  if (capToExamDate && examDate) {
    const examTarget = new Date(`${examDate}T23:59:59`);
    const diffMs = examTarget.getTime() - now.getTime();
    const daysLeft = Math.ceil(diffMs / 86_400_000);
    if (daysLeft >= 1) {
      maxInterval = Math.min(maxInterval, Math.max(1, daysLeft - 1));
    } else {
      maxInterval = 1;
    }
  }
  return maxInterval;
}

function createScheduler(
  settings: UserSettings,
  examDate?: string | null,
  capToExamDate = true,
  now: Date = new Date(),
) {
  const maxInterval = computeEffectiveMaxInterval(
    settings,
    examDate,
    capToExamDate,
    now,
  );
  const params = generatorParameters({
    request_retention: settings.requestRetention,
    maximum_interval: maxInterval,
    enable_fuzz: settings.enableFuzz,
    enable_short_term: true,
  });
  return fsrs(params);
}

export function toFsrsCard(record: FlashcardRecord): FsrsCard {
  return {
    due: new Date(record.dueAt),
    stability: record.stability,
    difficulty: record.difficulty,
    elapsed_days: record.elapsedDays,
    scheduled_days: record.scheduledDays,
    reps: record.reps,
    lapses: record.lapses,
    state: record.state,
    last_review: record.lastReview ? new Date(record.lastReview) : undefined,
  };
}

export function formatIntervalDe(due: Date, now: Date): string {
  const diffMs = due.getTime() - now.getTime();
  const diffMins = Math.round(diffMs / 60_000);
  if (diffMins < 1) return '< 1 Min.';
  if (diffMins < 60) return `${diffMins} Min.`;
  const diffHours = Math.round(diffMs / 3_600_000);
  if (diffHours < 24) return `${diffHours} Std.`;
  const diffDays = Math.round(diffMs / 86_400_000);
  if (diffDays === 1) return '1 Tag';
  if (diffDays < 14) return `${diffDays} Tage`;
  if (diffDays < 60) return `${Math.round(diffDays / 7)} Wo.`;
  if (diffDays < 365) return `${Math.round(diffDays / 30)} Mon.`;
  return `${(diffDays / 365).toFixed(1).replace('.', ',')} J.`;
}

export function previewCardRatings(
  record: FlashcardRecord,
  settings: UserSettings,
  now: Date = new Date(),
  examDate?: string | null,
  capToExamDate = true,
): RatingPreview[] {
  const scheduler = createScheduler(settings, examDate, capToExamDate, now);
  const result = scheduler.repeat(toFsrsCard(record), now);

  return GRADE_META.map(({ rating, grade, label }) => {
    const item = result[grade];
    return {
      rating,
      label,
      intervalLabel: formatIntervalDe(item.card.due, now),
      nextDue: item.card.due.toISOString(),
      nextState: item.card.state as FSRSStateNum,
    };
  });
}

export function rateCard(
  record: FlashcardRecord,
  rating: FSRSRatingNum,
  settings: UserSettings,
  studyMode: StudyMode,
  now: Date = new Date(),
  examDate?: string | null,
  capToExamDate = true,
): {
  updatedCard: FlashcardRecord;
  reviewLog: ReviewLog;
} {
  const scheduler = createScheduler(settings, examDate, capToExamDate, now);
  const grade = rating as Grade;
  const item = scheduler.next(toFsrsCard(record), now, grade);
  const nowIso = now.toISOString();

  const updatedCard: FlashcardRecord = {
    ...record,
    dueAt: item.card.due.toISOString(),
    stability: item.card.stability,
    difficulty: item.card.difficulty,
    elapsedDays: item.card.elapsed_days,
    scheduledDays: item.card.scheduled_days,
    reps: item.card.reps,
    lapses: item.card.lapses,
    state: item.card.state as FSRSStateNum,
    lastReview: item.card.last_review
      ? item.card.last_review.toISOString()
      : nowIso,
    updatedAt: nowIso,
  };

  const reviewLog: ReviewLog = {
    id: createId(),
    cardId: record.id,
    rating,
    studyMode,
    stateBefore: item.log.state as FSRSStateNum,
    scheduledDays: item.log.scheduled_days,
    elapsedDays: item.log.elapsed_days,
    reviewedAt: nowIso,
  };

  return { updatedCard, reviewLog };
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function isCardDue(card: FlashcardRecord, now: Date = new Date()): boolean {
  return !card.suspended && new Date(card.dueAt).getTime() <= now.getTime();
}

export function isCardHard(card: FlashcardRecord): boolean {
  return (
    !card.suspended &&
    (card.lapses > 0 || card.difficulty >= 6.5 || card.state === 3)
  );
}

export function buildStudyQueue(
  documents: DocumentItem[],
  nodes: OutlineNode[],
  cards: FlashcardRecord[],
  config: StudyConfig,
  now: Date = new Date(),
): StudySessionCard[] {
  const sortedDocs = [...documents].sort((a, b) => a.sortOrder - b.sortOrder);
  const targetDocs =
    config.documentId === 'all'
      ? sortedDocs
      : sortedDocs.filter((d) => d.id === config.documentId);

  const nodesByDoc = new Map<string, OutlineNode[]>();
  for (const node of nodes) {
    const list = nodesByDoc.get(node.documentId);
    if (list) list.push(node);
    else nodesByDoc.set(node.documentId, [node]);
  }

  const cardByNodeAndKey = new Map<string, FlashcardRecord>();
  for (const card of cards) {
    cardByNodeAndKey.set(`${card.nodeId}::${card.cardKey}`, card);
  }

  const queue: StudySessionCard[] = [];
  let globalTreeIndex = 0;

  for (const doc of targetDocs) {
    const docNodes = nodesByDoc.get(doc.id) ?? [];
    const byParent = groupNodesByParent(docNodes);
    const scopeId =
      config.documentId !== 'all' && config.scopeNodeId
        ? config.scopeNodeId
        : null;
    const ordered = buildTreeOrder(docNodes, scopeId);

    for (const entry of ordered) {
      const faces = parseNodeCards(entry.node, entry.children, byParent);
      for (const face of faces) {
        const record = cardByNodeAndKey.get(`${entry.node.id}::${face.cardKey}`);
        if (!record) continue;
        if (config.excludeSuspended && record.suspended) continue;

        let include = false;
        switch (config.mode) {
          case 'due_ordered':
          case 'due_shuffled':
            include = new Date(record.dueAt).getTime() <= now.getTime();
            break;
          case 'all_ordered':
          case 'all_shuffled':
            include = true;
            break;
          case 'new_ordered':
            include = record.state === 0 && record.reps === 0;
            break;
          case 'hard_only':
            include = isCardHard(record);
            break;
        }

        if (include) {
          queue.push({
            card: record,
            node: entry.node,
            document: doc,
            front: face.front,
            back: face.back,
            kind: face.kind,
            breadcrumbs: entry.breadcrumbs,
            treeIndex: globalTreeIndex,
          });
          globalTreeIndex += 1;
        }
      }
    }
  }

  if (config.mode === 'due_shuffled' || config.mode === 'all_shuffled') {
    shuffleInPlace(queue);
  }

  return queue;
}

export function calculateStudyStreak(
  reviewLogs: ReviewLog[],
  now: Date = new Date(),
): number {
  if (reviewLogs.length === 0) return 0;
  const days = new Set(
    reviewLogs.map((log) => log.reviewedAt.slice(0, 10)),
  );
  const cursor = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  const todayKey = cursor.toISOString().slice(0, 10);
  if (!days.has(todayKey)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  let streak = 0;
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}
