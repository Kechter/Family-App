import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from '@supabase/supabase-js';
import {
  STARTER_DECKS,
  type StarterDeckId,
} from '../data/starterDecks';
import { pullAllFromCloud, pushAllToCloud } from '../lib/cloudSync';
import { rateCard } from '../lib/fsrsEngine';
import { createId } from '../lib/id';
import {
  buildDocumentFromMarkdown,
  groupNodesByParent,
  mergeMarkdownIntoDocument,
  reconcileDocumentCards,
} from '../lib/remnoteParser';
import {
  createSeedState,
  DEFAULT_SETTINGS,
  loadLocalState,
  saveLocalState,
} from '../lib/storage';
import {
  getSupabaseClient,
  isSupabaseConfigured,
} from '../lib/supabaseClient';
import type {
  AppTab,
  DocumentItem,
  FlashcardRecord,
  FSRSRatingNum,
  LocalStoreState,
  OutlineNode,
  StudyConfig,
  SyncStatus,
  UserSettings,
} from '../types/models';

interface UndoSnapshot {
  cardBefore: FlashcardRecord;
  logId: string | null;
}

interface AppContextValue {
  state: LocalStoreState;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  activeDocument: DocumentItem | null;
  setActiveDocumentId: (id: string | null) => void;
  zoomNodeId: string | null;
  setZoomNodeId: (id: string | null) => void;
  focusNodeId: string | null;
  setFocusNodeId: (id: string | null) => void;
  activeStudyConfig: StudyConfig | null;
  startStudy: (config: StudyConfig) => void;
  exitStudy: () => void;
  // Document actions
  createDocument: (title: string, icon?: string, examDate?: string | null) => DocumentItem;
  updateDocument: (id: string, patch: Partial<Pick<DocumentItem, 'title' | 'icon' | 'color' | 'examDate'>>) => void;
  deleteDocument: (id: string) => void;
  // Outliner actions
  updateNodeContent: (nodeId: string, content: string) => void;
  toggleNodeCollapse: (nodeId: string) => void;
  addRootNode: (documentId: string, content?: string) => string;
  insertNodeAfter: (nodeId: string, initialContent?: string) => string | null;
  indentNode: (nodeId: string) => boolean;
  outdentNode: (nodeId: string) => boolean;
  moveNode: (nodeId: string, direction: 'up' | 'down') => boolean;
  deleteNode: (nodeId: string) => string | null;
  // Study actions
  submitReview: (
    cardId: string,
    rating: FSRSRatingNum,
    config: StudyConfig,
  ) => { updatedCard: FlashcardRecord; undoToken: UndoSnapshot };
  undoReview: (snapshot: UndoSnapshot) => void;
  toggleCardSuspended: (cardId: string) => void;
  resetDocumentProgress: (documentId: string) => void;
  // Import / Export / Settings
  importMarkdownAsNewDoc: (markdown: string, customTitle?: string, icon?: string) => DocumentItem;
  mergeMarkdownIntoDoc: (
    documentId: string,
    markdown: string,
  ) => { matchedCount: number; addedCount: number };
  restoreEzAutomobileDeck: () => DocumentItem;
  installStarterDeck: (deckId: StarterDeckId) => DocumentItem;
  importJsonBackup: (jsonText: string) => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  // Cloud Sync & Auth
  authUser: User | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  supabaseReady: boolean;
  refreshSupabaseConnection: () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<string | null>;
  signOutCloud: () => Promise<void>;
  pushLocalToCloudNow: () => Promise<void>;
  pullCloudToLocalNow: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function collectSubtreeIds(
  nodes: OutlineNode[],
  rootId: string,
): Set<string> {
  const byParent = groupNodesByParent(nodes);
  const collected = new Set<string>();
  const stack = [rootId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (collected.has(cur)) continue;
    collected.add(cur);
    for (const child of byParent.get(cur) ?? []) {
      stack.push(child.id);
    }
  }
  return collected;
}

function reindexSiblings(
  nodes: OutlineNode[],
  documentId: string,
  parentId: string | null,
): OutlineNode[] {
  const siblings = nodes
    .filter((n) => n.documentId === documentId && n.parentId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const orderMap = new Map(siblings.map((n, idx) => [n.id, idx]));
  return nodes.map((n) =>
    orderMap.has(n.id) ? { ...n, sortOrder: orderMap.get(n.id)! } : n,
  );
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LocalStoreState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<AppTab>('notes');
  const [zoomNodeId, setZoomNodeId] = useState<string | null>(null);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [activeStudyConfig, setActiveStudyConfig] = useState<StudyConfig | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [supabaseVersion, setSupabaseVersion] = useState(0);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    isSupabaseConfigured() ? 'ready' : 'local',
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const initialSyncedUserRef = useRef<string | null>(null);
  const skipNextAutoPushRef = useRef(false);

  // Theme is scoped to the FlashNotes container in AppShell (so it never clashes with Family-App)

  // Persist locally on every state update
  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  // Initialize Supabase auth listener when configured
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setAuthUser(null);
      setSyncStatus('local');
      return;
    }
    setSyncStatus('ready');

    let mounted = true;
    client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setAuthUser(data.session?.user ?? null);
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setAuthUser(session?.user ?? null);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [supabaseVersion]);

  // Initial pull/seed sync once per authenticated user (shares Family-App session)
  useEffect(() => {
    if (!authUser || !isSupabaseConfigured()) {
      initialSyncedUserRef.current = null;
      return;
    }
    if (initialSyncedUserRef.current === authUser.id) return;

    let cancelled = false;
    (async () => {
      try {
        setSyncStatus('syncing');
        const cloud = await pullAllFromCloud(
          authUser.id,
          stateRef.current.settings,
        );
        if (cancelled) return;

        if (cloud.documents.length > 0) {
          // Self-heal: if any document in cloud has nodes with card syntax but missing fn_cards rows,
          // reconcile missing cards immediately and allow auto-push to persist them back to cloud.
          let reconciledCards = cloud.cards;
          let healedMissingCards = false;
          for (const doc of cloud.documents) {
            const beforeCount = reconciledCards.length;
            const nextCards = reconcileDocumentCards(
              doc.id,
              cloud.nodes,
              reconciledCards,
            );
            if (nextCards.length !== beforeCount) {
              healedMissingCards = true;
              reconciledCards = nextCards;
            }
          }

          skipNextAutoPushRef.current = !healedMissingCards;
          setState((prev) => ({
            ...prev,
            documents: cloud.documents,
            nodes: cloud.nodes,
            cards: reconciledCards,
            reviewLogs: cloud.reviewLogs,
            settings: cloud.settings,
            activeDocumentId:
              cloud.documents.find((d) => d.id === prev.activeDocumentId)?.id ??
              cloud.documents[0]?.id ??
              null,
            deletedIds: { documents: [], nodes: [], cards: [] },
          }));
        } else if (stateRef.current.documents.length > 0) {
          await pushAllToCloud(authUser.id, stateRef.current);
          if (cancelled) return;
          setState((prev) => ({
            ...prev,
            deletedIds: { documents: [], nodes: [], cards: [] },
          }));
        }
        initialSyncedUserRef.current = authUser.id;
        setSyncStatus('synced');
        setSyncError(null);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        if (cancelled) return;
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Initialer Sync fehlgeschlagen');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authUser]);

  // Auto-push to cloud when signed in (debounced)
  useEffect(() => {
    if (!authUser || !isSupabaseConfigured()) return;
    if (initialSyncedUserRef.current !== authUser.id) return;
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        setSyncStatus('syncing');
        await pushAllToCloud(authUser.id, stateRef.current);
        setState((prev) => ({
          ...prev,
          deletedIds: { documents: [], nodes: [], cards: [] },
        }));
        setSyncStatus('synced');
        setSyncError(null);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Sync fehlgeschlagen');
      }
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [
    authUser,
    state.documents,
    state.nodes,
    state.cards,
    state.reviewLogs,
    state.settings,
  ]);

  const activeDocument = useMemo(() => {
    return (
      state.documents.find((d) => d.id === state.activeDocumentId) ??
      state.documents[0] ??
      null
    );
  }, [state.documents, state.activeDocumentId]);

  const setActiveDocumentId = useCallback((id: string | null) => {
    setZoomNodeId(null);
    setFocusNodeId(null);
    setState((prev) => ({ ...prev, activeDocumentId: id }));
  }, []);

  const startStudy = useCallback((config: StudyConfig) => {
    setActiveStudyConfig(config);
    setActiveTab('study');
  }, []);

  const exitStudy = useCallback(() => {
    setActiveStudyConfig(null);
  }, []);

  const createDocument = useCallback(
    (title: string, icon = '📘', examDate: string | null = null) => {
      const nowIso = new Date().toISOString();
      const docId = createId();
      const firstNodeId = createId();
      const newDoc: DocumentItem = {
        id: docId,
        title: title.trim() || 'Neues Fach',
        icon,
        color: '#6366f1',
        examDate,
        sortOrder: stateRef.current.documents.length,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const firstNode: OutlineNode = {
        id: firstNodeId,
        documentId: docId,
        parentId: null,
        sortOrder: 0,
        content: '',
        isCollapsed: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        documents: [...prev.documents, newDoc],
        nodes: [...prev.nodes, firstNode],
        activeDocumentId: docId,
      }));
      setZoomNodeId(null);
      setFocusNodeId(firstNodeId);
      setActiveTab('notes');
      return newDoc;
    },
    [],
  );

  const updateDocument = useCallback(
    (
      id: string,
      patch: Partial<Pick<DocumentItem, 'title' | 'icon' | 'color' | 'examDate'>>,
    ) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === id ? { ...d, ...patch, updatedAt: nowIso } : d,
        ),
      }));
    },
    [],
  );

  const deleteDocument = useCallback((id: string) => {
    setState((prev) => {
      const nextDocs = prev.documents.filter((d) => d.id !== id);
      const removedCardIds = prev.cards
        .filter((c) => c.documentId === id)
        .map((c) => c.id);
      const removedNodeIds = prev.nodes
        .filter((n) => n.documentId === id)
        .map((n) => n.id);
      const nextActive =
        prev.activeDocumentId === id ? (nextDocs[0]?.id ?? null) : prev.activeDocumentId;
      return {
        ...prev,
        documents: nextDocs,
        nodes: prev.nodes.filter((n) => n.documentId !== id),
        cards: prev.cards.filter((c) => c.documentId !== id),
        activeDocumentId: nextActive,
        deletedIds: {
          documents: [...(prev.deletedIds?.documents ?? []), id],
          nodes: [...(prev.deletedIds?.nodes ?? []), ...removedNodeIds],
          cards: [...(prev.deletedIds?.cards ?? []), ...removedCardIds],
        },
      };
    });
    setZoomNodeId(null);
  }, []);

  const applyDocNodesAndReconcile = useCallback(
    (
      prev: LocalStoreState,
      documentId: string,
      nextDocNodes: OutlineNode[],
      nowIso: string,
      extraDeletedNodeIds: string[] = [],
    ): LocalStoreState => {
      const otherNodes = prev.nodes.filter((n) => n.documentId !== documentId);
      const existingDocCards = prev.cards.filter((c) => c.documentId === documentId);
      const otherCards = prev.cards.filter((c) => c.documentId !== documentId);

      const nextDocCards = reconcileDocumentCards(
        documentId,
        nextDocNodes,
        existingDocCards,
        nowIso,
      );
      const nextCardIds = new Set(nextDocCards.map((c) => c.id));
      const deletedCards = existingDocCards
        .filter((c) => !nextCardIds.has(c.id))
        .map((c) => c.id);

      return {
        ...prev,
        nodes: [...otherNodes, ...nextDocNodes],
        cards: [...otherCards, ...nextDocCards],
        deletedIds: {
          documents: prev.deletedIds?.documents ?? [],
          nodes: [...(prev.deletedIds?.nodes ?? []), ...extraDeletedNodeIds],
          cards: [...(prev.deletedIds?.cards ?? []), ...deletedCards],
        },
      };
    },
    [],
  );

  const updateNodeContent = useCallback(
    (nodeId: string, content: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const target = prev.nodes.find((n) => n.id === nodeId);
        if (!target) return prev;
        const docNodes = prev.nodes
          .filter((n) => n.documentId === target.documentId)
          .map((n) =>
            n.id === nodeId ? { ...n, content, updatedAt: nowIso } : n,
          );
        return applyDocNodesAndReconcile(
          prev,
          target.documentId,
          docNodes,
          nowIso,
        );
      });
    },
    [applyDocNodesAndReconcile],
  );

  const toggleNodeCollapse = useCallback((nodeId: string) => {
    setState((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === nodeId ? { ...n, isCollapsed: !n.isCollapsed } : n,
      ),
    }));
  }, []);

  const addRootNode = useCallback(
    (documentId: string, content = '') => {
      const nowIso = new Date().toISOString();
      const newId = createId();
      setState((prev) => {
        const docNodes = prev.nodes.filter((n) => n.documentId === documentId);
        const parentId = zoomNodeId;
        const siblings = docNodes.filter((n) => n.parentId === parentId);
        const maxSort = siblings.reduce(
          (max, n) => Math.max(max, n.sortOrder),
          -1,
        );
        const newNode: OutlineNode = {
          id: newId,
          documentId,
          parentId,
          sortOrder: maxSort + 1,
          content,
          isCollapsed: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return applyDocNodesAndReconcile(
          prev,
          documentId,
          [...docNodes, newNode],
          nowIso,
        );
      });
      setFocusNodeId(newId);
      return newId;
    },
    [applyDocNodesAndReconcile, zoomNodeId],
  );

  const insertNodeAfter = useCallback(
    (nodeId: string, initialContent = '') => {
      const nowIso = new Date().toISOString();
      const newId = createId();
      let created = false;

      setState((prev) => {
        const target = prev.nodes.find((n) => n.id === nodeId);
        if (!target) return prev;
        created = true;
        const docNodes = prev.nodes.filter(
          (n) => n.documentId === target.documentId,
        );
        const children = docNodes.filter((n) => n.parentId === target.id);

        // If node has visible children and is expanded, insert as first child (RemNote behavior)
        const insertAsFirstChild = children.length > 0 && !target.isCollapsed;
        const parentId = insertAsFirstChild ? target.id : target.parentId;
        const insertAtOrder = insertAsFirstChild ? 0 : target.sortOrder + 1;

        const shifted = docNodes.map((n) => {
          if (n.parentId === parentId && n.sortOrder >= insertAtOrder) {
            return { ...n, sortOrder: n.sortOrder + 1, updatedAt: nowIso };
          }
          return n;
        });

        const newNode: OutlineNode = {
          id: newId,
          documentId: target.documentId,
          parentId,
          sortOrder: insertAtOrder,
          content: initialContent,
          isCollapsed: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        return applyDocNodesAndReconcile(
          prev,
          target.documentId,
          [...shifted, newNode],
          nowIso,
        );
      });

      if (created) {
        setFocusNodeId(newId);
        return newId;
      }
      return null;
    },
    [applyDocNodesAndReconcile],
  );

  const indentNode = useCallback(
    (nodeId: string) => {
      let didIndent = false;
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const target = prev.nodes.find((n) => n.id === nodeId);
        if (!target) return prev;
        const docNodes = prev.nodes.filter(
          (n) => n.documentId === target.documentId,
        );
        const siblings = docNodes
          .filter((n) => n.parentId === target.parentId)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const idx = siblings.findIndex((s) => s.id === nodeId);
        if (idx <= 0) return prev;

        const newParent = siblings[idx - 1];
        const newParentChildren = docNodes.filter(
          (n) => n.parentId === newParent.id,
        );
        const nextSort =
          newParentChildren.reduce((m, c) => Math.max(m, c.sortOrder), -1) + 1;

        let updatedDocNodes = docNodes.map((n) => {
          if (n.id === nodeId) {
            return {
              ...n,
              parentId: newParent.id,
              sortOrder: nextSort,
              updatedAt: nowIso,
            };
          }
          if (n.id === newParent.id && n.isCollapsed) {
            return { ...n, isCollapsed: false, updatedAt: nowIso };
          }
          return n;
        });

        updatedDocNodes = reindexSiblings(
          updatedDocNodes,
          target.documentId,
          target.parentId,
        );
        didIndent = true;
        return applyDocNodesAndReconcile(
          prev,
          target.documentId,
          updatedDocNodes,
          nowIso,
        );
      });
      return didIndent;
    },
    [applyDocNodesAndReconcile],
  );

  const outdentNode = useCallback(
    (nodeId: string) => {
      let didOutdent = false;
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const target = prev.nodes.find((n) => n.id === nodeId);
        if (!target || !target.parentId) return prev;
        if (zoomNodeId && target.parentId === zoomNodeId) return prev;

        const docNodes = prev.nodes.filter(
          (n) => n.documentId === target.documentId,
        );
        const currentParent = docNodes.find((n) => n.id === target.parentId);
        if (!currentParent) return prev;

        const grandParentId = currentParent.parentId;
        const insertOrder = currentParent.sortOrder + 1;

        let updatedDocNodes = docNodes.map((n) => {
          if (
            n.parentId === grandParentId &&
            n.sortOrder >= insertOrder
          ) {
            return { ...n, sortOrder: n.sortOrder + 1, updatedAt: nowIso };
          }
          if (n.id === nodeId) {
            return {
              ...n,
              parentId: grandParentId,
              sortOrder: insertOrder,
              updatedAt: nowIso,
            };
          }
          return n;
        });

        updatedDocNodes = reindexSiblings(
          updatedDocNodes,
          target.documentId,
          target.parentId,
        );
        updatedDocNodes = reindexSiblings(
          updatedDocNodes,
          target.documentId,
          grandParentId,
        );
        didOutdent = true;
        return applyDocNodesAndReconcile(
          prev,
          target.documentId,
          updatedDocNodes,
          nowIso,
        );
      });
      return didOutdent;
    },
    [applyDocNodesAndReconcile, zoomNodeId],
  );

  const moveNode = useCallback(
    (nodeId: string, direction: 'up' | 'down') => {
      let moved = false;
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const target = prev.nodes.find((n) => n.id === nodeId);
        if (!target) return prev;
        const docNodes = prev.nodes.filter(
          (n) => n.documentId === target.documentId,
        );
        const siblings = docNodes
          .filter((n) => n.parentId === target.parentId)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const idx = siblings.findIndex((s) => s.id === nodeId);
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (idx === -1 || swapIdx < 0 || swapIdx >= siblings.length) {
          return prev;
        }

        const other = siblings[swapIdx];
        const updatedDocNodes = docNodes.map((n) => {
          if (n.id === target.id) {
            return { ...n, sortOrder: other.sortOrder, updatedAt: nowIso };
          }
          if (n.id === other.id) {
            return { ...n, sortOrder: target.sortOrder, updatedAt: nowIso };
          }
          return n;
        });

        moved = true;
        return applyDocNodesAndReconcile(
          prev,
          target.documentId,
          updatedDocNodes,
          nowIso,
        );
      });
      return moved;
    },
    [applyDocNodesAndReconcile],
  );

  const deleteNode = useCallback(
    (nodeId: string) => {
      let fallbackFocusId: string | null = null;
      const nowIso = new Date().toISOString();

      setState((prev) => {
        const target = prev.nodes.find((n) => n.id === nodeId);
        if (!target) return prev;
        const docNodes = prev.nodes.filter(
          (n) => n.documentId === target.documentId,
        );
        const siblings = docNodes
          .filter((n) => n.parentId === target.parentId)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const idx = siblings.findIndex((s) => s.id === nodeId);
        if (idx > 0) {
          fallbackFocusId = siblings[idx - 1].id;
        } else if (target.parentId) {
          fallbackFocusId = target.parentId;
        }

        const subtreeIds = collectSubtreeIds(docNodes, nodeId);
        let remaining = docNodes.filter((n) => !subtreeIds.has(n.id));
        remaining = reindexSiblings(
          remaining,
          target.documentId,
          target.parentId,
        );

        return applyDocNodesAndReconcile(
          prev,
          target.documentId,
          remaining,
          nowIso,
          Array.from(subtreeIds),
        );
      });

      if (fallbackFocusId) {
        setFocusNodeId(fallbackFocusId);
      }
      return fallbackFocusId;
    },
    [applyDocNodesAndReconcile],
  );

  const submitReview = useCallback(
    (cardId: string, rating: FSRSRatingNum, config: StudyConfig) => {
      const currentCard = stateRef.current.cards.find((c) => c.id === cardId);
      if (!currentCard) {
        throw new Error('Karte nicht gefunden');
      }

      if (!config.updateFsrs) {
        return {
          updatedCard: currentCard,
          undoToken: { cardBefore: currentCard, logId: null },
        };
      }

      const doc = stateRef.current.documents.find(
        (d) => d.id === currentCard.documentId,
      );
      const { updatedCard, reviewLog } = rateCard(
        currentCard,
        rating,
        stateRef.current.settings,
        config.mode,
        new Date(),
        doc?.examDate,
        config.capToExamDate,
      );

      setState((prev) => ({
        ...prev,
        cards: prev.cards.map((c) => (c.id === cardId ? updatedCard : c)),
        reviewLogs: [reviewLog, ...prev.reviewLogs].slice(0, 2000),
      }));

      return {
        updatedCard,
        undoToken: { cardBefore: currentCard, logId: reviewLog.id },
      };
    },
    [],
  );

  const undoReview = useCallback((snapshot: UndoSnapshot) => {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) =>
        c.id === snapshot.cardBefore.id ? snapshot.cardBefore : c,
      ),
      reviewLogs: snapshot.logId
        ? prev.reviewLogs.filter((l) => l.id !== snapshot.logId)
        : prev.reviewLogs,
    }));
  }, []);

  const toggleCardSuspended = useCallback((cardId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) =>
        c.id === cardId ? { ...c, suspended: !c.suspended, updatedAt: nowIso } : c,
      ),
    }));
  }, []);

  const resetDocumentProgress = useCallback((documentId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) =>
        c.documentId === documentId
          ? {
              ...c,
              dueAt: nowIso,
              stability: 0,
              difficulty: 0,
              elapsedDays: 0,
              scheduledDays: 0,
              learningSteps: 0,
              reps: 0,
              lapses: 0,
              state: 0,
              lastReview: null,
              updatedAt: nowIso,
            }
          : c,
      ),
    }));
  }, []);

  const importMarkdownAsNewDoc = useCallback(
    (markdown: string, customTitle?: string, icon = '📘') => {
      const built = buildDocumentFromMarkdown(markdown, {
        title: customTitle,
        icon,
        sortOrder: stateRef.current.documents.length,
      });
      setState((prev) => ({
        ...prev,
        documents: [...prev.documents, built.document],
        nodes: [...prev.nodes, ...built.nodes],
        cards: [...prev.cards, ...built.cards],
        activeDocumentId: built.document.id,
      }));
      setZoomNodeId(null);
      return built.document;
    },
    [],
  );

  const mergeMarkdownIntoDoc = useCallback(
    (documentId: string, markdown: string) => {
      const targetDoc = stateRef.current.documents.find(
        (d) => d.id === documentId,
      );
      if (!targetDoc) {
        throw new Error('Zieldokument nicht gefunden.');
      }
      const existingNodes = stateRef.current.nodes.filter(
        (n) => n.documentId === documentId,
      );
      const existingCards = stateRef.current.cards.filter(
        (c) => c.documentId === documentId,
      );
      const merged = mergeMarkdownIntoDocument(
        targetDoc,
        existingNodes,
        existingCards,
        markdown,
      );
      const nextNodeIds = new Set(merged.nodes.map((n) => n.id));
      const nextCardIds = new Set(merged.cards.map((c) => c.id));
      const removedNodeIds = existingNodes
        .filter((n) => !nextNodeIds.has(n.id))
        .map((n) => n.id);
      const removedCardIds = existingCards
        .filter((c) => !nextCardIds.has(c.id))
        .map((c) => c.id);

      setState((prev) => ({
        ...prev,
        nodes: [
          ...prev.nodes.filter((n) => n.documentId !== documentId),
          ...merged.nodes,
        ],
        cards: [
          ...prev.cards.filter((c) => c.documentId !== documentId),
          ...merged.cards,
        ],
        deletedIds: {
          documents: prev.deletedIds?.documents ?? [],
          nodes: [...(prev.deletedIds?.nodes ?? []), ...removedNodeIds],
          cards: [...(prev.deletedIds?.cards ?? []), ...removedCardIds],
        },
      }));

      return {
        matchedCount: merged.matchedCount,
        addedCount: merged.addedCount,
      };
    },
    [],
  );

  const installStarterDeck = useCallback(
    (deckId: StarterDeckId) => {
      const def = STARTER_DECKS.find((d) => d.id === deckId) ?? STARTER_DECKS[0];
      const existing = stateRef.current.documents.find((d) =>
        d.title.toLowerCase().includes(def.matchKeyword),
      );
      if (existing) {
        mergeMarkdownIntoDoc(existing.id, def.markdown);
        setActiveDocumentId(existing.id);
        return existing;
      }
      const created = importMarkdownAsNewDoc(def.markdown, def.title, def.icon);
      if (def.color || def.examDate) {
        updateDocument(created.id, {
          color: def.color,
          examDate: def.examDate,
        });
      }
      return created;
    },
    [importMarkdownAsNewDoc, mergeMarkdownIntoDoc, setActiveDocumentId, updateDocument],
  );

  const restoreEzAutomobileDeck = useCallback(
    () => installStarterDeck('ez_automobile'),
    [installStarterDeck],
  );

  const importJsonBackup = useCallback((jsonText: string) => {
    const parsed = JSON.parse(jsonText) as Partial<LocalStoreState>;
    if (!Array.isArray(parsed.documents) || !Array.isArray(parsed.nodes)) {
      throw new Error('Ungültiges FlashNotes-Backup-Format.');
    }
    setState({
      version: 1,
      documents: parsed.documents,
      nodes: parsed.nodes,
      cards: Array.isArray(parsed.cards) ? parsed.cards : [],
      reviewLogs: Array.isArray(parsed.reviewLogs) ? parsed.reviewLogs : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
      activeDocumentId: parsed.documents[0]?.id ?? null,
      deletedIds: { documents: [], nodes: [], cards: [] },
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const refreshSupabaseConnection = useCallback(() => {
    setSupabaseVersion((v) => v + 1);
    setSyncStatus(isSupabaseConfigured() ? 'ready' : 'local');
    setSyncError(null);
  }, []);

  const pullCloudToLocalNow = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client || !authUser) {
      throw new Error('Bitte zuerst bei Supabase anmelden.');
    }
    setSyncStatus('syncing');
    try {
      const cloud = await pullAllFromCloud(
        authUser.id,
        stateRef.current.settings,
      );
      if (cloud.documents.length > 0) {
        setState((prev) => ({
          ...prev,
          documents: cloud.documents,
          nodes: cloud.nodes,
          cards: cloud.cards,
          reviewLogs: cloud.reviewLogs,
          settings: cloud.settings,
          activeDocumentId:
            cloud.documents.find((d) => d.id === prev.activeDocumentId)?.id ??
            cloud.documents[0]?.id ??
            null,
          deletedIds: { documents: [], nodes: [], cards: [] },
        }));
      }
      setSyncStatus('synced');
      setSyncError(null);
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'Cloud-Abruf fehlgeschlagen');
      throw err;
    }
  }, [authUser]);

  const pushLocalToCloudNow = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client || !authUser) {
      throw new Error('Bitte zuerst bei Supabase anmelden.');
    }
    setSyncStatus('syncing');
    try {
      await pushAllToCloud(authUser.id, stateRef.current);
      setState((prev) => ({
        ...prev,
        deletedIds: { documents: [], nodes: [], cards: [] },
      }));
      setSyncStatus('synced');
      setSyncError(null);
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'Cloud-Upload fehlgeschlagen');
      throw err;
    }
  }, [authUser]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase ist noch nicht konfiguriert.');
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    if (data.user) {
      setAuthUser(data.user);
      setSyncStatus('syncing');
      const cloud = await pullAllFromCloud(
        data.user.id,
        stateRef.current.settings,
      );
      if (cloud.documents.length === 0 && stateRef.current.documents.length > 0) {
        await pushAllToCloud(data.user.id, stateRef.current);
      } else if (cloud.documents.length > 0) {
        setState((prev) => ({
          ...prev,
          documents: cloud.documents,
          nodes: cloud.nodes,
          cards: cloud.cards,
          reviewLogs: cloud.reviewLogs,
          settings: cloud.settings,
          activeDocumentId: cloud.documents[0]?.id ?? null,
          deletedIds: { documents: [], nodes: [], cards: [] },
        }));
      }
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const client = getSupabaseClient();
      if (!client) throw new Error('Supabase ist noch nicht konfiguriert.');
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      if (data.session && data.user) {
        setAuthUser(data.user);
        await pushAllToCloud(data.user.id, stateRef.current);
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        return null;
      }
      return 'Konto erstellt! Falls E-Mail-Bestätigung aktiv ist, bestätige bitte deinen Posteingang und melde dich danach an.';
    },
    [],
  );

  const signOutCloud = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) return;
    await client.auth.signOut();
    setAuthUser(null);
    setSyncStatus(isSupabaseConfigured() ? 'ready' : 'local');
  }, []);

  // Ensure seed isn't lost if local storage was empty
  useEffect(() => {
    if (state.documents.length === 0 && state.nodes.length === 0) {
      // Allow user to deliberately have 0 docs, unless initial boot failed
    }
  }, [state.documents.length, state.nodes.length]);

  const value: AppContextValue = {
    state,
    activeTab,
    setActiveTab,
    activeDocument,
    setActiveDocumentId,
    zoomNodeId,
    setZoomNodeId,
    focusNodeId,
    setFocusNodeId,
    activeStudyConfig,
    startStudy,
    exitStudy,
    createDocument,
    updateDocument,
    deleteDocument,
    updateNodeContent,
    toggleNodeCollapse,
    addRootNode,
    insertNodeAfter,
    indentNode,
    outdentNode,
    moveNode,
    deleteNode,
    submitReview,
    undoReview,
    toggleCardSuspended,
    resetDocumentProgress,
    importMarkdownAsNewDoc,
    mergeMarkdownIntoDoc,
    restoreEzAutomobileDeck,
    installStarterDeck,
    importJsonBackup,
    updateSettings,
    authUser,
    syncStatus,
    syncError,
    lastSyncedAt,
    supabaseReady: isSupabaseConfigured(),
    refreshSupabaseConnection,
    signInWithEmail,
    signUpWithEmail,
    signOutCloud,
    pushLocalToCloudNow,
    pullCloudToLocalNow,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export { createSeedState };
