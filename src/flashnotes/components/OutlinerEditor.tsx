import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUp,
  BookOpen,
  Braces,
  Calendar,
  ChevronRight,
  Download,
  Eye,
  FilePlus2,
  Home,
  ListTree,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  exportDocumentToRemNoteMarkdown,
  groupNodesByParent,
  parseNodeCards,
  stripCardSyntaxForBreadcrumb,
} from '../lib/remnoteParser';
import type { DerivedCardFace, OutlineNode } from '../types/models';
import { OutlinerRow } from './OutlinerRow';

const PRESET_ICONS = ['🚗', '📘', '⚡', '🧠', '💻', '⚙️', '📐'];

interface VisibleTreeRow {
  node: OutlineNode;
  depth: number;
  childrenCount: number;
  faces: DerivedCardFace[];
  subtreeCardCount: number;
  subtreeDueCount: number;
  isZoomRoot: boolean;
  isSearchDimmed: boolean;
}

function getDaysRemaining(examDate: string | null): number | null {
  if (!examDate) return null;
  const parts = examDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  const today = new Date();
  const todayLocal = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const examLocal = new Date(y, m - 1, d);
  return Math.round((examLocal.getTime() - todayLocal.getTime()) / 86_400_000);
}

function formatDaysBadge(days: number): { label: string; toneClass: string } {
  if (days < 0) {
    return {
      label: `Vor ${Math.abs(days)} ${Math.abs(days) === 1 ? 'Tag' : 'Tagen'}`,
      toneClass:
        'bg-slate-200/80 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
    };
  }
  if (days === 0) {
    return {
      label: 'Heute!',
      toneClass:
        'bg-rose-500/15 text-rose-700 border-rose-500/35 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-400/40',
    };
  }
  if (days === 1) {
    return {
      label: 'Noch 1 Tag',
      toneClass:
        'bg-rose-500/15 text-rose-700 border-rose-500/35 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-400/40',
    };
  }
  if (days <= 7) {
    return {
      label: `Noch ${days} Tage`,
      toneClass:
        'bg-amber-500/15 text-amber-700 border-amber-500/35 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-400/40',
    };
  }
  return {
    label: `Noch ${days} Tage`,
    toneClass:
      'bg-indigo-500/10 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30',
  };
}

export const OutlinerEditor: React.FC = () => {
  const {
    activeDocument,
    state,
    zoomNodeId,
    setZoomNodeId,
    focusNodeId,
    setFocusNodeId,
    updateDocument,
    updateNodeContent,
    toggleNodeCollapse,
    addRootNode,
    insertNodeAfter,
    indentNode,
    outdentNode,
    moveNode,
    deleteNode,
    startStudy,
    createDocument,
    restoreEzAutomobileDeck,
  } = useApp();

  const [isReadMode, setIsReadMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeEditNodeId, setActiveEditNodeId] = useState<string | null>(null);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [showMobileOptions, setShowMobileOptions] = useState(false);

  const textareaRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());

  const registerTextarea = useCallback(
    (nodeId: string, el: HTMLTextAreaElement | null) => {
      if (el) {
        textareaRefs.current.set(nodeId, el);
      } else {
        textareaRefs.current.delete(nodeId);
      }
    },
    [],
  );

  // Document nodes & lookup maps
  const docNodes = useMemo(() => {
    if (!activeDocument) return [];
    return state.nodes.filter((n) => n.documentId === activeDocument.id);
  }, [activeDocument, state.nodes]);

  const docNodesById = useMemo(
    () => new Map(docNodes.map((n) => [n.id, n])),
    [docNodes],
  );

  const byParent = useMemo(() => groupNodesByParent(docNodes), [docNodes]);

  const docCards = useMemo(() => {
    if (!activeDocument) return [];
    return state.cards.filter(
      (c) => c.documentId === activeDocument.id && !c.suspended,
    );
  }, [activeDocument, state.cards]);

  // Compute card counts (direct + subtree) per node
  const subtreeStats = useMemo(() => {
    const nowMs = Date.now();
    const directStats = new Map<string, { total: number; due: number }>();

    for (const card of docCards) {
      const entry = directStats.get(card.nodeId) ?? { total: 0, due: 0 };
      entry.total += 1;
      if (new Date(card.dueAt).getTime() <= nowMs) {
        entry.due += 1;
      }
      directStats.set(card.nodeId, entry);
    }

    const memo = new Map<string, { total: number; due: number }>();
    const visiting = new Set<string>();

    function compute(nodeId: string): { total: number; due: number } {
      const cached = memo.get(nodeId);
      if (cached) return cached;
      if (visiting.has(nodeId)) return { total: 0, due: 0 };
      visiting.add(nodeId);

      const own = directStats.get(nodeId) ?? { total: 0, due: 0 };
      let total = own.total;
      let due = own.due;

      const children = byParent.get(nodeId) ?? [];
      for (const child of children) {
        const sub = compute(child.id);
        total += sub.total;
        due += sub.due;
      }

      visiting.delete(nodeId);
      const res = { total, due };
      memo.set(nodeId, res);
      return res;
    }

    for (const node of docNodes) {
      compute(node.id);
    }

    return memo;
  }, [docCards, docNodes, byParent]);

  // Clear invalid zoomNodeId or activeEditNodeId when document/nodes change
  useEffect(() => {
    if (zoomNodeId && !docNodesById.has(zoomNodeId)) {
      setZoomNodeId(null);
    }
  }, [zoomNodeId, docNodesById, setZoomNodeId]);

  useEffect(() => {
    if (activeEditNodeId && !docNodesById.has(activeEditNodeId)) {
      setActiveEditNodeId(null);
    }
  }, [activeEditNodeId, docNodesById]);

  // Handle focusNodeId requests from AppContext
  useEffect(() => {
    if (!focusNodeId) return;
    setActiveEditNodeId(focusNodeId);
    const frame = window.requestAnimationFrame(() => {
      const el = textareaRefs.current.get(focusNodeId);
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
      setFocusNodeId(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusNodeId, setFocusNodeId]);

  // Breadcrumbs when zoomed into a node
  const breadcrumbs = useMemo(() => {
    if (!zoomNodeId) return [];
    const chain: OutlineNode[] = [];
    let curId: string | null = zoomNodeId;
    const seen = new Set<string>();
    while (curId && !seen.has(curId)) {
      seen.add(curId);
      const node = docNodesById.get(curId);
      if (!node) break;
      chain.unshift(node);
      curId = node.parentId;
    }
    return chain;
  }, [zoomNodeId, docNodesById]);

  // Visible rows under zoomNodeId (or root), respecting collapse unless searching
  const visibleRows = useMemo<VisibleTreeRow[]>(() => {
    if (!activeDocument) return [];
    const query = searchQuery.trim().toLowerCase();
    const isSearching = query.length > 0;

    // When searching, precompute which nodes match or have a matching descendant
    const selfMatches = new Set<string>();
    const subtreeMatches = new Set<string>();

    if (isSearching) {
      const checkMatch = (node: OutlineNode): boolean => {
        const hit = node.content.toLowerCase().includes(query);
        if (hit) selfMatches.add(node.id);
        let childHit = false;
        const children = byParent.get(node.id) ?? [];
        for (const child of children) {
          if (checkMatch(child)) childHit = true;
        }
        if (hit || childHit) {
          subtreeMatches.add(node.id);
          return true;
        }
        return false;
      };

      const startRoots =
        zoomNodeId && docNodesById.has(zoomNodeId)
          ? [docNodesById.get(zoomNodeId)!]
          : (byParent.get(null) ?? []);
      for (const root of startRoots) {
        checkMatch(root);
      }
    }

    const rows: VisibleTreeRow[] = [];
    const visited = new Set<string>();

    const walk = (node: OutlineNode, depth: number, isZoomRoot: boolean) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);

      if (isSearching && !subtreeMatches.has(node.id)) {
        return;
      }

      const children = byParent.get(node.id) ?? [];
      const faces = parseNodeCards(node, children, byParent);
      const stats = subtreeStats.get(node.id) ?? { total: 0, due: 0 };

      rows.push({
        node,
        depth,
        childrenCount: children.length,
        faces,
        subtreeCardCount: stats.total,
        subtreeDueCount: stats.due,
        isZoomRoot,
        isSearchDimmed: isSearching && !selfMatches.has(node.id),
      });

      if (isSearching || isZoomRoot || !node.isCollapsed) {
        for (const child of children) {
          walk(child, depth + 1, false);
        }
      }
    };

    if (zoomNodeId && docNodesById.has(zoomNodeId)) {
      walk(docNodesById.get(zoomNodeId)!, 0, true);
    } else {
      const roots = byParent.get(null) ?? [];
      for (const root of roots) {
        walk(root, 0, false);
      }
    }

    return rows;
  }, [
    activeDocument,
    searchQuery,
    zoomNodeId,
    docNodesById,
    byParent,
    subtreeStats,
  ]);

  // Scope stats for "Fach lernen" button
  const scopedStats = useMemo(() => {
    if (zoomNodeId && subtreeStats.has(zoomNodeId)) {
      return subtreeStats.get(zoomNodeId)!;
    }
    const nowMs = Date.now();
    let due = 0;
    for (const c of docCards) {
      if (new Date(c.dueAt).getTime() <= nowMs) {
        due += 1;
      }
    }
    return { total: docCards.length, due };
  }, [zoomNodeId, subtreeStats, docCards]);

  const handleFocusNode = useCallback((nodeId: string) => {
    setActiveEditNodeId(nodeId);
    window.requestAnimationFrame(() => {
      const el = textareaRefs.current.get(nodeId);
      if (el && document.activeElement !== el) {
        el.focus();
      }
    });
  }, []);

  const handleBlurNode = useCallback((nodeId: string) => {
    window.requestAnimationFrame(() => {
      const activeEl = document.activeElement;
      for (const [, el] of textareaRefs.current.entries()) {
        if (el === activeEl) return;
      }
      setActiveEditNodeId((cur) => (cur === nodeId ? null : cur));
    });
  }, []);

  const handleNavigateRow = useCallback(
    (nodeId: string, direction: 'up' | 'down') => {
      const idx = visibleRows.findIndex((r) => r.node.id === nodeId);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= visibleRows.length) return;
      const targetId = visibleRows[targetIdx].node.id;
      setActiveEditNodeId(targetId);
      window.requestAnimationFrame(() => {
        const el = textareaRefs.current.get(targetId);
        if (el) {
          el.focus();
          const pos = direction === 'up' ? el.value.length : 0;
          el.setSelectionRange(pos, pos);
        }
      });
    },
    [visibleRows],
  );

  const handleStudyDocument = () => {
    if (!activeDocument) return;
    startStudy({
      documentId: activeDocument.id,
      scopeNodeId: zoomNodeId,
      mode: scopedStats.due > 0 ? 'due_ordered' : 'all_ordered',
      updateFsrs: true,
      capToExamDate: true,
      excludeSuspended: true,
    });
  };

  const handleStudySubtree = useCallback(
    (nodeId: string) => {
      if (!activeDocument) return;
      const stats = subtreeStats.get(nodeId) ?? { total: 0, due: 0 };
      startStudy({
        documentId: activeDocument.id,
        scopeNodeId: nodeId,
        mode: stats.due > 0 ? 'due_ordered' : 'all_ordered',
        updateFsrs: true,
        capToExamDate: true,
        excludeSuspended: true,
      });
    },
    [activeDocument, subtreeStats, startStudy],
  );

  const handleExportMarkdown = () => {
    if (!activeDocument) return;
    const md = exportDocumentToRemNoteMarkdown(activeDocument, docNodes, true);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeName =
      activeDocument.title
        .trim()
        .replace(/[^a-zA-Z0-9äöüÄÖÜß\-_ ]+/g, '')
        .replace(/\s+/g, '_') || 'flashnotes_export';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Toolbar editing helpers (preserve focus on active textarea)
  const insertSnippetAtCursor = (snippet: string) => {
    if (!activeEditNodeId) return;
    const node = docNodesById.get(activeEditNodeId);
    if (!node) return;
    const el = textareaRefs.current.get(activeEditNodeId);
    const start = el ? el.selectionStart : node.content.length;
    const end = el ? el.selectionEnd : node.content.length;
    const next =
      node.content.slice(0, start) + snippet + node.content.slice(end);
    updateNodeContent(activeEditNodeId, next);
    const nextCursor = start + snippet.length;
    window.requestAnimationFrame(() => {
      const refEl = textareaRefs.current.get(activeEditNodeId);
      if (refEl) {
        refEl.focus();
        refEl.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const handleWrapCloze = () => {
    if (!activeEditNodeId) return;
    const node = docNodesById.get(activeEditNodeId);
    if (!node) return;
    const el = textareaRefs.current.get(activeEditNodeId);
    const start = el ? el.selectionStart : node.content.length;
    const end = el ? el.selectionEnd : node.content.length;
    const selected = node.content.slice(start, end);

    let next: string;
    let cursorStart: number;
    let cursorEnd: number;

    if (selected.length > 0) {
      next =
        node.content.slice(0, start) +
        `{{${selected}}}` +
        node.content.slice(end);
      cursorStart = start + selected.length + 4;
      cursorEnd = cursorStart;
    } else {
      next =
        node.content.slice(0, start) + '{{}}' + node.content.slice(end);
      cursorStart = start + 2;
      cursorEnd = start + 2;
    }

    updateNodeContent(activeEditNodeId, next);
    window.requestAnimationFrame(() => {
      const refEl = textareaRefs.current.get(activeEditNodeId);
      if (refEl) {
        refEl.focus();
        refEl.setSelectionRange(cursorStart, cursorEnd);
      }
    });
  };

  const handleAppendMultiline = () => {
    if (!activeEditNodeId) return;
    const node = docNodesById.get(activeEditNodeId);
    if (!node) return;
    const trimmedRight = node.content.replace(/\s+$/, '');
    if (trimmedRight.endsWith('>>>')) return;
    const next = trimmedRight ? `${trimmedRight} >>>` : '>>>';
    updateNodeContent(activeEditNodeId, next);
    window.requestAnimationFrame(() => {
      const refEl = textareaRefs.current.get(activeEditNodeId);
      if (refEl) {
        refEl.focus();
        refEl.setSelectionRange(next.length, next.length);
      }
    });
  };

  // Empty state when no active document exists
  if (!activeDocument) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
          <BookOpen className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Noch kein Fach ausgewählt
        </h2>
        <p className="mt-1.5 max-w-sm text-sm text-slate-500 dark:text-slate-400">
          Erstelle ein neues Fach für deine Notizen &amp; Karteikarten oder lade das
          vorbereitete Echtzeitsysteme-Deck.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => createDocument('Neues Fach')}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
          >
            <FilePlus2 className="h-4 w-4" />
            Neues Fach erstellen
          </button>
          <button
            type="button"
            onClick={() => restoreEzAutomobileDeck()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-4 w-4" />
            Starter-Deck laden (🚗)
          </button>
        </div>
      </div>
    );
  }

  const daysRemaining = getDaysRemaining(activeDocument.examDate);
  const daysBadge = daysRemaining !== null ? formatDaysBadge(daysRemaining) : null;
  const searchVisibleOnMobile = showMobileSearch || searchQuery.length > 0;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-2 pb-4 sm:gap-3 sm:pb-6">
      {/* Document Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xs sm:p-4 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex flex-col gap-2 sm:gap-3">
          {/* Compact Top Row: Icon + Title + Mobile Quick Controls */}
          <div className="flex items-center gap-2 sm:items-start sm:gap-2.5">
            <button
              type="button"
              onClick={() => setShowIconPicker((v) => !v)}
              title="Icon ändern"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-lg transition hover:border-indigo-400 sm:h-11 sm:w-11 sm:text-2xl dark:border-slate-700 dark:bg-slate-800"
            >
              {activeDocument.icon || '📘'}
            </button>

            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={activeDocument.title}
                onChange={(e) =>
                  updateDocument(activeDocument.id, { title: e.target.value })
                }
                placeholder="Fachtitel…"
                aria-label="Fachtitel"
                className="w-full bg-transparent text-base font-bold tracking-tight text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-xl dark:text-slate-100"
              />
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 sm:mt-1 sm:gap-2 sm:text-xs dark:text-slate-400">
                <span>{docNodes.length} Zeilen</span>
                <span>•</span>
                <span>
                  {scopedStats.total}{' '}
                  {scopedStats.total === 1 ? 'Karte' : 'Karten'}
                  {scopedStats.due > 0 ? ` (${scopedStats.due} fällig)` : ''}
                </span>
                {daysBadge && (
                  <span className="sm:hidden">• {daysBadge.label}</span>
                )}
              </div>
            </div>

            {/* Mobile-only compact controls */}
            <div className="flex shrink-0 items-center gap-1 sm:hidden">
              <button
                type="button"
                onClick={() => setShowMobileSearch((v) => !v)}
                aria-label="Suche ein-/ausblenden"
                aria-expanded={searchVisibleOnMobile}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border transition ${
                  searchVisibleOnMobile
                    ? 'border-indigo-400 bg-indigo-500/10 text-indigo-600 dark:border-indigo-500 dark:text-indigo-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Search className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setShowMobileOptions((v) => !v)}
                aria-label="Optionen ein-/ausblenden"
                aria-expanded={showMobileOptions}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border transition ${
                  showMobileOptions
                    ? 'border-indigo-400 bg-indigo-500/10 text-indigo-600 dark:border-indigo-500 dark:text-indigo-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                disabled={scopedStats.total === 0}
                onClick={handleStudyDocument}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Lernen</span>
                {scopedStats.due > 0 && (
                  <span className="rounded bg-white/20 px-1 py-0.5 text-[10px] leading-none">
                    {scopedStats.due}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Preset Emoji Icon Selector */}
          {showIconPicker && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/90 p-2 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="mr-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                Icon:
              </span>
              {PRESET_ICONS.map((emoji) => {
                const selected = activeDocument.icon === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      updateDocument(activeDocument.id, { icon: emoji });
                      setShowIconPicker(false);
                    }}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-lg transition ${
                      selected
                        ? 'bg-indigo-500/20 ring-2 ring-indigo-500'
                        : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          )}

          {/* Exam date + quick actions row (collapsed on < sm behind ⚙️ toggle, always visible on sm+) */}
          <div
            className={`${
              showMobileOptions ? 'flex' : 'hidden'
            } flex-wrap items-center justify-between gap-2 pt-0.5 sm:flex sm:pt-1`}
          >
            {/* Exam date input & days badge */}
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <span className="hidden sm:inline">Klausur:</span>
                <input
                  type="date"
                  value={activeDocument.examDate ?? ''}
                  onChange={(e) =>
                    updateDocument(activeDocument.id, {
                      examDate: e.target.value || null,
                    })
                  }
                  aria-label="Klausurdatum"
                  className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none dark:text-slate-100"
                />
              </label>

              {daysBadge && (
                <span
                  className={`inline-flex items-center rounded-lg border px-2 py-1 text-xs font-semibold ${daysBadge.toneClass}`}
                >
                  {daysBadge.label}
                </span>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Read / Edit mode toggle */}
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setIsReadMode(false)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    !isReadMode
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Pencil className="h-3 w-3" />
                  Bearbeiten
                </button>
                <button
                  type="button"
                  onClick={() => setIsReadMode(true)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    isReadMode
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  Leseansicht
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportMarkdown}
                title="Als RemNote-Markdown exportieren"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .md</span>
              </button>

              <button
                type="button"
                disabled={scopedStats.total === 0}
                onClick={handleStudyDocument}
                className="hidden items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 sm:inline-flex"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Fach lernen</span>
                {scopedStats.due > 0 && (
                  <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] leading-none">
                    {scopedStats.due}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Search input (toggled via 🔍 on < sm, always visible on sm+) */}
          <div className={`${searchVisibleOnMobile ? 'block' : 'hidden'} relative sm:block`}>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="In Notizen suchen..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none sm:py-2 dark:border-slate-700/80 dark:bg-slate-950/50 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Suche leeren"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Zoom Breadcrumb Bar */}
        {zoomNodeId && breadcrumbs.length > 0 && (
          <nav
            aria-label="Breadcrumb"
            className="mt-3 flex flex-wrap items-center gap-1 rounded-xl border border-indigo-500/20 bg-indigo-500/5 px-2.5 py-1.5 text-xs dark:bg-indigo-500/10"
          >
            <button
              type="button"
              onClick={() => setZoomNodeId(null)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-300"
            >
              <Home className="h-3.5 w-3.5" />
              <span className="max-w-[140px] truncate">{activeDocument.title}</span>
            </button>
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              const label =
                stripCardSyntaxForBreadcrumb(crumb.content) || 'Unbenannt';
              return (
                <React.Fragment key={crumb.id}>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => setZoomNodeId(crumb.id)}
                    className={`max-w-[180px] truncate rounded-md px-1.5 py-0.5 ${
                      isLast
                        ? 'font-semibold text-slate-800 dark:text-slate-100'
                        : 'text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-300'
                    }`}
                  >
                    {label}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>
        )}
      </section>

      {/* Outliner Tree */}
      <section className="rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
        {visibleRows.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {searchQuery.trim()
              ? `Keine Treffer für „${searchQuery.trim()}“.`
              : 'Dieses Dokument hat noch keine Notizen. Füge unten eine neue Zeile hinzu.'}
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {visibleRows.map((row) => (
              <OutlinerRow
                key={row.node.id}
                node={row.node}
                depth={row.depth}
                childrenCount={row.childrenCount}
                faces={row.faces}
                subtreeCardCount={row.subtreeCardCount}
                subtreeDueCount={row.subtreeDueCount}
                isReadMode={isReadMode}
                isFocused={activeEditNodeId === row.node.id}
                isZoomRoot={row.isZoomRoot}
                isSearchDimmed={row.isSearchDimmed}
                registerTextarea={registerTextarea}
                onFocusNode={handleFocusNode}
                onBlurNode={handleBlurNode}
                onChangeContent={updateNodeContent}
                onToggleCollapse={toggleNodeCollapse}
                onZoom={setZoomNodeId}
                onInsertAfter={(id) => insertNodeAfter(id)}
                onIndent={(id) => indentNode(id)}
                onOutdent={(id) => outdentNode(id)}
                onMove={(id, dir) => moveNode(id, dir)}
                onDelete={(id) => deleteNode(id)}
                onNavigateRow={handleNavigateRow}
                onStudySubtree={handleStudySubtree}
              />
            ))}
          </div>
        )}

        {/* Bottom add button */}
        <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => addRootNode(activeDocument.id)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-500/5 hover:text-indigo-600 sm:w-auto dark:border-slate-700 dark:text-slate-400 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
          >
            <Plus className="h-3.5 w-3.5" />
            Neue Zeile / Karte
          </button>
        </div>
      </section>

      {/* Sticky Mobile / Desktop Outliner Toolbar */}
      {activeEditNodeId && (
        <div
          role="toolbar"
          aria-label="Outliner-Werkzeugleiste"
          className="sticky bottom-1 z-20 mx-auto w-full max-w-4xl"
        >
          <div className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => outdentNode(activeEditNodeId)}
              title="Ausrücken (Shift+Tab)"
              className="flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeftToLine className="h-4 w-4" />
              <span className="hidden sm:inline">⇤</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => indentNode(activeEditNodeId)}
              title="Einrücken (Tab)"
              className="flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowRightToLine className="h-4 w-4" />
              <span className="hidden sm:inline">⇥</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => moveNode(activeEditNodeId, 'up')}
              title="Nach oben verschieben (Alt+↑)"
              className="flex shrink-0 items-center justify-center rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowUp className="h-4 w-4" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => moveNode(activeEditNodeId, 'down')}
              title="Nach unten verschieben (Alt+↓)"
              className="flex shrink-0 items-center justify-center rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 active:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowDown className="h-4 w-4" />
            </button>

            <div className="mx-0.5 h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertSnippetAtCursor(' >> ')}
              title="Vorwärtskarte einfügen ( >> )"
              className="shrink-0 rounded-xl bg-indigo-500/10 px-2.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
            >
              →
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertSnippetAtCursor(' <> ')}
              title="Beidseitige Karte einfügen ( <> )"
              className="shrink-0 rounded-xl bg-violet-500/10 px-2.5 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-500/20 dark:text-violet-300"
            >
              ⇄
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleWrapCloze}
              title="Lückentext {{...}}"
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-500/10 px-2.5 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
            >
              <Braces className="h-3.5 w-3.5" />
              <span>Cloze</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleAppendMultiline}
              title="Listen-Karte anhängen ( >>> )"
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-500/10 px-2.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <ListTree className="h-3.5 w-3.5" />
              <span>Liste</span>
            </button>

            <div className="mx-0.5 h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertNodeAfter(activeEditNodeId)}
              title="Neuen Punkt darunter einfügen"
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Plus className="h-4 w-4" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => deleteNode(activeEditNodeId)}
              title="Punkt löschen"
              className="inline-flex shrink-0 items-center justify-center rounded-xl px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
