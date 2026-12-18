import type {
  DocumentItem,
  FlashcardRecord,
  FSRSStateNum,
  FSRSRatingNum,
  LocalStoreState,
  OutlineNode,
  ReviewLog,
  StudyMode,
  UserSettings,
} from '../types/models';
import { getSupabaseClient } from './supabaseClient';

interface DbDocumentRow {
  id: string;
  user_id: string;
  title: string;
  icon: string;
  color: string;
  exam_date: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface DbNodeRow {
  id: string;
  user_id: string;
  document_id: string;
  parent_id: string | null;
  sort_order: number;
  content: string;
  is_collapsed: boolean;
  created_at: string;
  updated_at: string;
}

interface DbCardRow {
  id: string;
  user_id: string;
  document_id: string;
  node_id: string;
  card_key: string;
  due_at: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
  suspended: boolean;
  created_at: string;
  updated_at: string;
}

interface DbReviewLogRow {
  id: string;
  user_id: string;
  card_id: string;
  rating: number;
  study_mode: string;
  state_before: number;
  scheduled_days: number;
  elapsed_days: number;
  reviewed_at: string;
}

interface DbUserSettingsRow {
  user_id: string;
  request_retention: number;
  maximum_interval: number;
  enable_fuzz: boolean;
  theme: string;
  updated_at: string;
}

function toDbDocument(doc: DocumentItem, userId: string): DbDocumentRow {
  return {
    id: doc.id,
    user_id: userId,
    title: doc.title,
    icon: doc.icon,
    color: doc.color,
    exam_date: doc.examDate,
    sort_order: doc.sortOrder,
    created_at: doc.createdAt,
    updated_at: doc.updatedAt,
  };
}

function fromDbDocument(row: DbDocumentRow): DocumentItem {
  return {
    id: row.id,
    title: row.title,
    icon: row.icon,
    color: row.color,
    examDate: row.exam_date,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbNode(node: OutlineNode, userId: string): DbNodeRow {
  return {
    id: node.id,
    user_id: userId,
    document_id: node.documentId,
    parent_id: node.parentId,
    sort_order: node.sortOrder,
    content: node.content,
    is_collapsed: node.isCollapsed,
    created_at: node.createdAt,
    updated_at: node.updatedAt,
  };
}

function fromDbNode(row: DbNodeRow): OutlineNode {
  return {
    id: row.id,
    documentId: row.document_id,
    parentId: row.parent_id,
    sortOrder: row.sort_order,
    content: row.content,
    isCollapsed: row.is_collapsed,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbCard(card: FlashcardRecord, userId: string): DbCardRow {
  return {
    id: card.id,
    user_id: userId,
    document_id: card.documentId,
    node_id: card.nodeId,
    card_key: card.cardKey,
    due_at: card.dueAt,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: Math.round(card.elapsedDays || 0),
    scheduled_days: Math.round(card.scheduledDays || 0),
    learning_steps: Math.round(card.learningSteps || 0),
    reps: Math.round(card.reps || 0),
    lapses: Math.round(card.lapses || 0),
    state: Math.round(card.state || 0),
    last_review: card.lastReview,
    suspended: card.suspended,
    created_at: card.createdAt,
    updated_at: card.updatedAt,
  };
}

function fromDbCard(row: DbCardRow): FlashcardRecord {
  return {
    id: row.id,
    documentId: row.document_id,
    nodeId: row.node_id,
    cardKey: row.card_key,
    dueAt: row.due_at,
    stability: row.stability,
    difficulty: row.difficulty,
    elapsedDays: row.elapsed_days,
    scheduledDays: row.scheduled_days,
    learningSteps: row.learning_steps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as FSRSStateNum,
    lastReview: row.last_review,
    suspended: row.suspended,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toDbReviewLog(log: ReviewLog, userId: string): DbReviewLogRow {
  return {
    id: log.id,
    user_id: userId,
    card_id: log.cardId,
    rating: log.rating,
    study_mode: log.studyMode,
    state_before: log.stateBefore,
    scheduled_days: Math.round(log.scheduledDays || 0),
    elapsed_days: Math.round(log.elapsedDays || 0),
    reviewed_at: log.reviewedAt,
  };
}

function fromDbReviewLog(row: DbReviewLogRow): ReviewLog {
  return {
    id: row.id,
    cardId: row.card_id,
    rating: row.rating as FSRSRatingNum,
    studyMode: row.study_mode as StudyMode,
    stateBefore: row.state_before as FSRSStateNum,
    scheduledDays: row.scheduled_days,
    elapsedDays: row.elapsed_days,
    reviewedAt: row.reviewed_at,
  };
}

/**
 * Splits an array into fixed-size chunks for safe batched Supabase upserts/deletes.
 */
export function chunkArray<T>(items: T[], chunkSize = 250): T[][] {
  if (chunkSize <= 0) return [items];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * Topologically orders nodes so parents are inserted before children (satisfying FK constraints).
 */
export function sortNodesParentsFirst(nodes: OutlineNode[]): OutlineNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const depthMemo = new Map<string, number>();

  function getDepth(id: string, guard = new Set<string>()): number {
    if (depthMemo.has(id)) return depthMemo.get(id)!;
    const node = byId.get(id);
    if (!node || !node.parentId || guard.has(id)) {
      depthMemo.set(id, 0);
      return 0;
    }
    guard.add(id);
    const d = 1 + getDepth(node.parentId, guard);
    depthMemo.set(id, d);
    return d;
  }

  return [...nodes].sort((a, b) => getDepth(a.id) - getDepth(b.id));
}

export async function pullAllFromCloud(
  userId: string,
  fallbackSettings: UserSettings,
): Promise<Omit<LocalStoreState, 'version' | 'activeDocumentId'>> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase ist nicht konfiguriert.');

  const [docsRes, nodesRes, cardsRes, logsRes, settingsRes] = await Promise.all([
    client
      .from('fn_documents')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    client
      .from('fn_nodes')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    client.from('fn_cards').select('*').eq('user_id', userId),
    client
      .from('fn_review_logs')
      .select('*')
      .eq('user_id', userId)
      .order('reviewed_at', { ascending: false })
      .limit(2000),
    client
      .from('fn_user_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (docsRes.error) throw docsRes.error;
  if (nodesRes.error) throw nodesRes.error;
  if (cardsRes.error) throw cardsRes.error;
  if (logsRes.error) throw logsRes.error;
  if (settingsRes.error) throw settingsRes.error;

  const settingsRow = settingsRes.data as DbUserSettingsRow | null;
  const settings: UserSettings = settingsRow
    ? {
        requestRetention: settingsRow.request_retention,
        maximumInterval: settingsRow.maximum_interval,
        enableFuzz: settingsRow.enable_fuzz,
        theme: settingsRow.theme === 'light' ? 'light' : 'dark',
      }
    : fallbackSettings;

  return {
    documents: ((docsRes.data ?? []) as DbDocumentRow[]).map(fromDbDocument),
    nodes: ((nodesRes.data ?? []) as DbNodeRow[]).map(fromDbNode),
    cards: ((cardsRes.data ?? []) as DbCardRow[]).map(fromDbCard),
    reviewLogs: ((logsRes.data ?? []) as DbReviewLogRow[]).map(fromDbReviewLog),
    settings,
  };
}

export async function pushAllToCloud(
  userId: string,
  state: LocalStoreState,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase ist nicht konfiguriert.');

  // Delete pending removed items first (batched to avoid PostgREST URL/payload limits)
  if (state.deletedIds?.cards.length) {
    for (const chunk of chunkArray(state.deletedIds.cards, 250)) {
      const { error } = await client.from('fn_cards').delete().in('id', chunk);
      if (error) throw error;
    }
  }
  if (state.deletedIds?.nodes.length) {
    for (const chunk of chunkArray(state.deletedIds.nodes, 250)) {
      const { error } = await client.from('fn_nodes').delete().in('id', chunk);
      if (error) throw error;
    }
  }
  if (state.deletedIds?.documents.length) {
    for (const chunk of chunkArray(state.deletedIds.documents, 250)) {
      const { error } = await client.from('fn_documents').delete().in('id', chunk);
      if (error) throw error;
    }
  }

  if (state.documents.length > 0) {
    const { error } = await client
      .from('fn_documents')
      .upsert(state.documents.map((d) => toDbDocument(d, userId)));
    if (error) throw error;
  }

  if (state.nodes.length > 0) {
    const orderedNodes = sortNodesParentsFirst(state.nodes);
    for (const slice of chunkArray(orderedNodes, 250)) {
      const { error } = await client
        .from('fn_nodes')
        .upsert(slice.map((n) => toDbNode(n, userId)));
      if (error) throw error;
    }
  }

  if (state.cards.length > 0) {
    for (const slice of chunkArray(state.cards, 250)) {
      const { error } = await client
        .from('fn_cards')
        .upsert(slice.map((c) => toDbCard(c, userId)));
      if (error) throw error;
    }
  }

  if (state.reviewLogs.length > 0) {
    const recentLogs = state.reviewLogs.slice(0, 2000);
    for (const slice of chunkArray(recentLogs, 250)) {
      const { error } = await client
        .from('fn_review_logs')
        .upsert(slice.map((l) => toDbReviewLog(l, userId)));
      if (error) throw error;
    }
  }

  const { error: settingsError } = await client.from('fn_user_settings').upsert({
    user_id: userId,
    request_retention: state.settings.requestRetention,
    maximum_interval: state.settings.maximumInterval,
    enable_fuzz: state.settings.enableFuzz,
    theme: state.settings.theme,
  });
  if (settingsError) throw settingsError;
}
