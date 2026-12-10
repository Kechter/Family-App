import React, { useCallback, useLayoutEffect, useRef } from 'react';
import { ChevronDown, ChevronRight, Play } from 'lucide-react';
import type { DerivedCardFace, OutlineNode } from '../types/models';
import { RichText } from './RichText';

export interface OutlinerRowProps {
  node: OutlineNode;
  depth: number;
  childrenCount: number;
  faces: DerivedCardFace[];
  subtreeCardCount: number;
  subtreeDueCount: number;
  isReadMode: boolean;
  isFocused: boolean;
  isZoomRoot?: boolean;
  isSearchDimmed?: boolean;
  registerTextarea: (nodeId: string, el: HTMLTextAreaElement | null) => void;
  onFocusNode: (nodeId: string) => void;
  onBlurNode: (nodeId: string) => void;
  onChangeContent: (nodeId: string, content: string) => void;
  onToggleCollapse: (nodeId: string) => void;
  onZoom: (nodeId: string) => void;
  onInsertAfter: (nodeId: string) => void;
  onIndent: (nodeId: string) => void;
  onOutdent: (nodeId: string) => void;
  onMove: (nodeId: string, direction: 'up' | 'down') => void;
  onDelete: (nodeId: string) => void;
  onNavigateRow: (nodeId: string, direction: 'up' | 'down') => void;
  onStudySubtree: (nodeId: string) => void;
}

function getSyntaxBadgeInfo(faces: DerivedCardFace[]): {
  label: string;
  toneClass: string;
} | null {
  if (faces.length === 0) return null;
  const primary = faces[0];

  if (primary.kind === 'multiline') {
    return {
      label: 'Liste',
      toneClass:
        'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30',
    };
  }
  if (primary.kind === 'cloze') {
    return {
      label: faces.length > 1 ? `Cloze ×${faces.length}` : 'Cloze',
      toneClass:
        'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
    };
  }
  if (faces.length >= 2 || primary.badgeLabel === '⇄') {
    return {
      label: '⇄',
      toneClass:
        'bg-violet-500/15 text-violet-700 border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-400/30',
    };
  }
  if (primary.kind === 'backward') {
    return {
      label: '←',
      toneClass:
        'bg-sky-500/15 text-sky-700 border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
    };
  }
  return {
    label: '→',
    toneClass:
      'bg-indigo-500/15 text-indigo-700 border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30',
  };
}

export const OutlinerRow: React.FC<OutlinerRowProps> = ({
  node,
  depth,
  childrenCount,
  faces,
  subtreeCardCount,
  subtreeDueCount,
  isReadMode,
  isFocused,
  isZoomRoot = false,
  isSearchDimmed = false,
  registerTextarea,
  onFocusNode,
  onBlurNode,
  onChangeContent,
  onToggleCollapse,
  onZoom,
  onInsertAfter,
  onIndent,
  onOutdent,
  onMove,
  onDelete,
  onNavigateRow,
  onStudySubtree,
}) => {
  const localRef = useRef<HTMLTextAreaElement | null>(null);
  const showTextarea = !isReadMode || isFocused;

  const setRefs = useCallback(
    (el: HTMLTextAreaElement | null) => {
      localRef.current = el;
      registerTextarea(node.id, el);
    },
    [node.id, registerTextarea],
  );

  const resizeTextarea = useCallback(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(() => {
    if (showTextarea) {
      resizeTextarea();
    }
  }, [node.content, showTextarea, resizeTextarea]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;

    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      onMove(node.id, e.key === 'ArrowUp' ? 'up' : 'down');
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        onOutdent(node.id);
      } else {
        onIndent(node.id);
      }
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onInsertAfter(node.id);
      return;
    }

    if (e.key === 'Backspace' && node.content.length === 0) {
      e.preventDefault();
      onDelete(node.id);
      return;
    }

    if (e.key === 'ArrowUp' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      const target = e.currentTarget;
      if (
        target.selectionStart === target.selectionEnd &&
        !target.value.slice(0, target.selectionStart).includes('\n')
      ) {
        e.preventDefault();
        onNavigateRow(node.id, 'up');
      }
      return;
    }

    if (e.key === 'ArrowDown' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      const target = e.currentTarget;
      if (
        target.selectionStart === target.selectionEnd &&
        !target.value.slice(target.selectionEnd).includes('\n')
      ) {
        e.preventDefault();
        onNavigateRow(node.id, 'down');
      }
    }
  };

  const badge = getSyntaxBadgeInfo(faces);
  const mobileIndentPx = Math.min(depth, 5) * 10;
  const desktopIndentPx = Math.min(depth, 8) * 16;
  const indentStyle = {
    '--row-indent-m': `${mobileIndentPx + 4}px`,
    '--row-indent-d': `${desktopIndentPx + 6}px`,
    '--guide-left-m': `${Math.max(2, mobileIndentPx - 2)}px`,
    '--guide-left-d': `${Math.max(2, desktopIndentPx)}px`,
  } as React.CSSProperties;
  const isChapterHeading =
    depth === 0 && childrenCount > 0 && faces.length === 0;

  return (
    <div
      style={indentStyle}
      className={`group relative flex items-start gap-1.5 rounded-lg py-1 pr-1.5 pl-[var(--row-indent-m)] transition-colors sm:pl-[var(--row-indent-d)] ${
        isFocused
          ? 'bg-indigo-500/8 ring-1 ring-indigo-500/30 dark:bg-indigo-500/10'
          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
      } ${isSearchDimmed ? 'opacity-55' : ''}`}
    >
      {/* Vertical hierarchy guides for nested items */}
      {depth > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-[var(--guide-left-m)] border-l border-slate-200 sm:left-[var(--guide-left-d)] dark:border-slate-800"
        />
      )}

      {/* Collapse chevron */}
      <div className="mt-1 flex h-5 w-4 shrink-0 items-center justify-center">
        {childrenCount > 0 && !isZoomRoot ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onToggleCollapse(node.id)}
            aria-label={node.isCollapsed ? 'Ausklappen' : 'Einklappen'}
            className="-m-1 flex items-center justify-center rounded p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700/70 dark:hover:text-slate-200"
          >
            {node.isCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        ) : null}
      </div>

      {/* Bullet dot (click to zoom) */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onZoom(node.id)}
        title="In diesen Punkt hineinzoomen"
        aria-label="In Punkt zoomen"
        className="mt-1 -m-1 flex h-5 w-4 shrink-0 items-center justify-center rounded-full p-1.5 transition-transform hover:scale-110"
      >
        <span
          className={`block rounded-full transition-colors ${
            node.isCollapsed && childrenCount > 0
              ? 'h-2.5 w-2.5 bg-indigo-500 ring-3 ring-indigo-500/25'
              : isZoomRoot
                ? 'h-2.5 w-2.5 bg-indigo-500'
                : faces.length > 0
                  ? 'h-2 w-2 bg-indigo-500 dark:bg-indigo-400'
                  : 'h-1.5 w-1.5 bg-slate-400 group-hover:bg-indigo-500 dark:bg-slate-500 dark:group-hover:bg-indigo-400'
          }`}
        />
      </button>

      {/* Content area: textarea in edit/focus mode, RichText in read mode */}
      <div className="min-w-0 flex-1">
        {showTextarea ? (
          <textarea
            ref={setRefs}
            rows={1}
            value={node.content}
            placeholder="Notiz oder Karte (z. B. Frage >> Antwort, {{Cloze}})…"
            onFocus={() => onFocusNode(node.id)}
            onBlur={() => onBlurNode(node.id)}
            onChange={(e) => onChangeContent(node.id, e.target.value)}
            onKeyDown={handleKeyDown}
            className={`block w-full resize-none overflow-hidden bg-transparent py-0.5 leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-600 ${
              isZoomRoot
                ? 'text-base font-bold sm:text-lg'
                : isChapterHeading
                  ? 'text-[15px] font-semibold'
                  : 'text-sm sm:text-[15px]'
            }`}
          />
        ) : (
          <div
            role="button"
            tabIndex={0}
            onClick={() => onFocusNode(node.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onFocusNode(node.id);
              }
            }}
            className={`min-h-[1.6rem] cursor-text py-0.5 leading-relaxed text-slate-900 dark:text-slate-100 ${
              isZoomRoot
                ? 'text-base font-bold sm:text-lg'
                : isChapterHeading
                  ? 'text-[15px] font-semibold'
                  : 'text-sm sm:text-[15px]'
            }`}
          >
            {node.content.trim() ? (
              <RichText text={node.content} preserveNewlines />
            ) : (
              <span className="text-slate-400 italic dark:text-slate-600">
                Leere Zeile (tippen zum Bearbeiten)…
              </span>
            )}
          </div>
        )}
      </div>

      {/* Right-side badges */}
      {(badge || (childrenCount > 0 && subtreeCardCount > 0)) && (
        <div className="mt-0.5 flex shrink-0 items-center gap-1.5">
          {badge && (
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none ${badge.toneClass}`}
            >
              {badge.label}
            </span>
          )}

          {childrenCount > 0 && subtreeCardCount > 0 && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onStudySubtree(node.id)}
              title={
                subtreeDueCount > 0
                  ? `${subtreeDueCount} fällige / ${subtreeCardCount} Karten in diesem Kapitel lernen`
                  : `${subtreeCardCount} Karten in diesem Kapitel lernen`
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700 shadow-2xs transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
            >
              <Play className="h-2.5 w-2.5 fill-current text-indigo-500" />
              <span>
                {subtreeDueCount > 0
                  ? `${subtreeDueCount}/${subtreeCardCount}`
                  : subtreeCardCount}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
