export type FSRSStateNum = 0 | 1 | 2 | 3; // 0=New, 1=Learning, 2=Review, 3=Relearning
export type FSRSRatingNum = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export type StudyMode =
  | 'due_ordered'
  | 'all_ordered'
  | 'due_shuffled'
  | 'all_shuffled'
  | 'new_ordered'
  | 'hard_only';

export type AppTab = 'notes' | 'study' | 'coding' | 'exam' | 'import' | 'settings';

export type CardKind = 'forward' | 'backward' | 'cloze' | 'multiline';

export interface DocumentItem {
  id: string;
  title: string;
  icon: string;
  color: string;
  examDate: string | null; // YYYY-MM-DD
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface OutlineNode {
  id: string;
  documentId: string;
  parentId: string | null;
  sortOrder: number;
  content: string;
  isCollapsed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardRecord {
  id: string;
  documentId: string;
  nodeId: string;
  cardKey: string; // e.g., 'forward', 'backward', 'multiline', 'cloze:0'
  dueAt: string; // ISO string
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: FSRSStateNum;
  lastReview: string | null;
  suspended: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewLog {
  id: string;
  cardId: string;
  rating: FSRSRatingNum;
  studyMode: StudyMode;
  stateBefore: FSRSStateNum;
  scheduledDays: number;
  elapsedDays: number;
  reviewedAt: string;
}

export interface UserSettings {
  requestRetention: number;
  maximumInterval: number;
  enableFuzz: boolean;
  theme: 'dark' | 'light';
}

export interface DerivedCardFace {
  cardKey: string;
  kind: CardKind;
  front: string;
  back: string;
  badgeLabel: string;
}

export interface StudyConfig {
  documentId: string | 'all';
  scopeNodeId: string | null;
  mode: StudyMode;
  updateFsrs: boolean;
  capToExamDate: boolean;
  excludeSuspended: boolean;
}

export interface StudySessionCard {
  card: FlashcardRecord;
  node: OutlineNode;
  document: DocumentItem;
  front: string;
  back: string;
  kind: CardKind;
  breadcrumbs: string[];
  treeIndex: number;
}

export interface RatingPreview {
  rating: FSRSRatingNum;
  label: string;
  intervalLabel: string;
  nextDue: string;
  nextState: FSRSStateNum;
}

export interface LocalStoreState {
  version: 1;
  documents: DocumentItem[];
  nodes: OutlineNode[];
  cards: FlashcardRecord[];
  reviewLogs: ReviewLog[];
  settings: UserSettings;
  activeDocumentId: string | null;
  deletedIds?: {
    documents: string[];
    nodes: string[];
    cards: string[];
  };
}

export interface SupabaseRuntimeConfig {
  url: string;
  publishableKey: string;
}

export type SyncStatus = 'local' | 'ready' | 'syncing' | 'synced' | 'error';
