import type {
  DerivedCardFace,
  DocumentItem,
  FlashcardRecord,
  OutlineNode,
} from '../types/models';
import { createId } from './id';

export interface OrderedTreeEntry {
  node: OutlineNode;
  depth: number;
  breadcrumbs: string[];
  children: OutlineNode[];
}

export interface ParsedMarkdownNode {
  tempId: string;
  parentTempId: string | null;
  sortOrder: number;
  content: string;
}

export interface ParsedMarkdownResult {
  title: string;
  nodes: ParsedMarkdownNode[];
}

interface ClozeMatch {
  fullMatch: string;
  groupKey: string;
  answer: string;
  start: number;
  end: number;
}

const CLOZE_REGEX = /\{\{(?:(c\d+)::)?([\s\S]+?)\}\}/g;

function extractClozes(text: string): ClozeMatch[] {
  const matches: ClozeMatch[] = [];
  let index = 0;
  CLOZE_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CLOZE_REGEX.exec(text)) !== null) {
    const groupKey = m[1] ? m[1].toLowerCase() : `i${index}`;
    matches.push({
      fullMatch: m[0],
      groupKey,
      answer: m[2].trim(),
      start: m.index,
      end: m.index + m[0].length,
    });
    index += 1;
  }
  return matches;
}

function renderClozeVariant(
  text: string,
  matches: ClozeMatch[],
  activeGroupKey: string,
  reveal: boolean,
): string {
  let result = '';
  let cursor = 0;
  for (const match of matches) {
    result += text.slice(cursor, match.start);
    if (match.groupKey === activeGroupKey) {
      result += reveal ? `==${match.answer}==` : '[...]';
    } else {
      result += match.answer;
    }
    cursor = match.end;
  }
  result += text.slice(cursor);
  return result.trim();
}

function formatChildrenAsBack(
  children: OutlineNode[],
  allNodesByParent: Map<string | null, OutlineNode[]>,
  depth = 0,
): string[] {
  const lines: string[] = [];
  const sorted = [...children].sort((a, b) => a.sortOrder - b.sortOrder);
  for (const child of sorted) {
    const indent = '  '.repeat(depth);
    lines.push(`${indent}• ${child.content.trim()}`);
    const grandChildren = allNodesByParent.get(child.id);
    if (grandChildren && grandChildren.length > 0 && depth < 2) {
      lines.push(...formatChildrenAsBack(grandChildren, allNodesByParent, depth + 1));
    }
  }
  return lines;
}

export function stripCardSyntaxForBreadcrumb(content: string): string {
  const trimmed = content.trim();
  if (trimmed.endsWith('>>>')) {
    return trimmed.slice(0, -3).trim();
  }
  if (trimmed.endsWith('::')) {
    return trimmed.slice(0, -2).trim();
  }
  for (const sep of [' <> ', ' >> ', ' << ', '<>', '>>', '<<']) {
    const idx = trimmed.indexOf(sep);
    if (idx > 0) {
      return trimmed.slice(0, idx).trim();
    }
  }
  return trimmed.replace(CLOZE_REGEX, (_, __, ans: string) => ans.trim());
}

/**
 * Derives 0..N flashcard faces from a single outline node and its direct children.
 * Supported RemNote-compatible syntax:
 *  - `Front >>>` (or trailing `::`) + child bullets -> multiline card
 *  - `Front <> Back` -> bidirectional (forward + backward)
 *  - `Front >> Back` -> forward card
 *  - `Back << Front` -> backward card (front = right side, back = left side)
 *  - `Text {{cloze}}` or `Text {{c1::cloze}}` -> cloze deletion cards
 */
export function parseNodeCards(
  node: OutlineNode,
  directChildren: OutlineNode[] = [],
  allNodesByParent?: Map<string | null, OutlineNode[]>,
): DerivedCardFace[] {
  const text = node.content.trim();
  if (!text) return [];

  // 1. Multiline card: ends with `>>>` or `::`
  if (text.endsWith('>>>') || text.endsWith('::')) {
    const delimiterLen = text.endsWith('>>>') ? 3 : 2;
    const front = text.slice(0, -delimiterLen).trim();
    if (!front) return [];
    const sortedChildren = [...directChildren].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );
    if (sortedChildren.length === 0) return [];
    const parentLookup = allNodesByParent ?? new Map<string | null, OutlineNode[]>();
    const backLines = formatChildrenAsBack(sortedChildren, parentLookup, 0);
    return [
      {
        cardKey: 'multiline',
        kind: 'multiline',
        front,
        back: backLines.join('\n'),
        badgeLabel: `Liste (${sortedChildren.length})`,
      },
    ];
  }

  // 2. Bidirectional `<>`
  const biIdx = text.indexOf('<>');
  if (biIdx !== -1) {
    const left = text.slice(0, biIdx).trim();
    const right = text.slice(biIdx + 2).trim();
    if (left && right) {
      return [
        {
          cardKey: 'forward',
          kind: 'forward',
          front: left,
          back: right,
          badgeLabel: '⇄',
        },
        {
          cardKey: 'backward',
          kind: 'backward',
          front: right,
          back: left,
          badgeLabel: '⇄',
        },
      ];
    }
  }

  // 3. Forward `>>`
  const fwdIdx = text.indexOf('>>');
  if (fwdIdx !== -1) {
    const left = text.slice(0, fwdIdx).trim();
    const right = text.slice(fwdIdx + 2).trim();
    if (left && right) {
      return [
        {
          cardKey: 'forward',
          kind: 'forward',
          front: left,
          back: right,
          badgeLabel: '→',
        },
      ];
    }
  }

  // 4. Backward `<<`
  const bwdIdx = text.indexOf('<<');
  if (bwdIdx !== -1) {
    const left = text.slice(0, bwdIdx).trim();
    const right = text.slice(bwdIdx + 2).trim();
    if (left && right) {
      return [
        {
          cardKey: 'backward',
          kind: 'backward',
          front: right,
          back: left,
          badgeLabel: '←',
        },
      ];
    }
  }

  // 5. Cloze `{{...}}` or `{{c1::...}}`
  const clozes = extractClozes(text);
  if (clozes.length > 0) {
    const seenGroups: string[] = [];
    for (const c of clozes) {
      if (!seenGroups.includes(c.groupKey)) {
        seenGroups.push(c.groupKey);
      }
    }
    return seenGroups.map((groupKey, idx) => ({
      cardKey: `cloze:${groupKey}`,
      kind: 'cloze',
      front: renderClozeVariant(text, clozes, groupKey, false),
      back: renderClozeVariant(text, clozes, groupKey, true),
      badgeLabel: seenGroups.length > 1 ? `Cloze ${idx + 1}/${seenGroups.length}` : 'Cloze',
    }));
  }

  return [];
}

/**
 * Groups nodes by parentId and sorts each sibling group by sortOrder.
 */
export function groupNodesByParent(
  nodes: OutlineNode[],
): Map<string | null, OutlineNode[]> {
  const map = new Map<string | null, OutlineNode[]>();
  for (const node of nodes) {
    const key = node.parentId ?? null;
    const list = map.get(key);
    if (list) {
      list.push(node);
    } else {
      map.set(key, [node]);
    }
  }
  for (const [, list] of map) {
    list.sort((a, b) => a.sortOrder - b.sortOrder);
  }
  return map;
}

/**
 * Deterministic DFS pre-order traversal of an outline document (or subtree).
 */
export function buildTreeOrder(
  nodes: OutlineNode[],
  scopeNodeId: string | null = null,
): OrderedTreeEntry[] {
  const byParent = groupNodesByParent(nodes);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const result: OrderedTreeEntry[] = [];

  function walk(node: OutlineNode, depth: number, ancestors: string[]) {
    const children = byParent.get(node.id) ?? [];
    result.push({
      node,
      depth,
      breadcrumbs: ancestors,
      children,
    });
    const nextAncestors = [...ancestors, stripCardSyntaxForBreadcrumb(node.content)];
    for (const child of children) {
      walk(child, depth + 1, nextAncestors);
    }
  }

  if (scopeNodeId) {
    const scopeNode = byId.get(scopeNodeId);
    if (!scopeNode) return [];
    // Collect ancestor breadcrumbs above scopeNode
    const scopeAncestors: string[] = [];
    let curParentId = scopeNode.parentId;
    const guard = new Set<string>();
    while (curParentId && !guard.has(curParentId)) {
      guard.add(curParentId);
      const p = byId.get(curParentId);
      if (!p) break;
      scopeAncestors.unshift(stripCardSyntaxForBreadcrumb(p.content));
      curParentId = p.parentId;
    }
    walk(scopeNode, 0, scopeAncestors);
    return result;
  }

  const roots = byParent.get(null) ?? [];
  for (const root of roots) {
    walk(root, 0, []);
  }
  return result;
}

/**
 * Reconciles FlashcardRecords for a single node against its parsed faces,
 * preserving FSRS scheduling state for unchanged cardKeys.
 */
export function syncNodeCards(
  existingCardsForNode: FlashcardRecord[],
  documentId: string,
  node: OutlineNode,
  directChildren: OutlineNode[],
  allNodesByParent: Map<string | null, OutlineNode[]>,
  nowIso: string = new Date().toISOString(),
): {
  cards: FlashcardRecord[];
  faces: DerivedCardFace[];
} {
  const faces = parseNodeCards(node, directChildren, allNodesByParent);
  const existingByKey = new Map(existingCardsForNode.map((c) => [c.cardKey, c]));
  const cards: FlashcardRecord[] = faces.map((face) => {
    const prev = existingByKey.get(face.cardKey);
    if (prev) {
      return prev;
    }
    return {
      id: createId(),
      documentId,
      nodeId: node.id,
      cardKey: face.cardKey,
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
      suspended: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });
  return { cards, faces };
}

/**
 * Rebuilds all FlashcardRecords for a document's nodes, preserving existing FSRS progress
 * where (nodeId, cardKey) still exists.
 */
export function reconcileDocumentCards(
  documentId: string,
  docNodes: OutlineNode[],
  existingDocCards: FlashcardRecord[],
  nowIso: string = new Date().toISOString(),
): FlashcardRecord[] {
  const byParent = groupNodesByParent(docNodes);
  const existingByNode = new Map<string, FlashcardRecord[]>();
  for (const card of existingDocCards) {
    const list = existingByNode.get(card.nodeId);
    if (list) list.push(card);
    else existingByNode.set(card.nodeId, [card]);
  }

  const nextCards: FlashcardRecord[] = [];
  for (const node of docNodes) {
    const children = byParent.get(node.id) ?? [];
    const { cards } = syncNodeCards(
      existingByNode.get(node.id) ?? [],
      documentId,
      node,
      children,
      byParent,
      nowIso,
    );
    nextCards.push(...cards);
  }
  return nextCards;
}

/**
 * Parses RemNote-compatible Markdown (indented bullet lists and/or headings)
 * into a flat node list with parent references and deterministic sort_order.
 */
export function parseRemNoteMarkdown(
  markdown: string,
  fallbackTitle = 'Importiertes Fach',
): ParsedMarkdownResult {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');

  interface RawItem {
    indent: number;
    content: string;
    isHeading: boolean;
    headingLevel: number;
  }

  const rawItems: RawItem[] = [];
  let currentHeadingIndent = -1;

  for (const line of lines) {
    if (!line.trim()) continue;

    // Match Markdown heading (#, ##, ###...)
    const headingMatch = line.match(/^\s*(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const headingIndent = (headingMatch[1].length - 1) * 2;
      currentHeadingIndent = headingIndent;
      rawItems.push({
        indent: headingIndent,
        content: headingMatch[2].trim(),
        isHeading: true,
        headingLevel: headingMatch[1].length,
      });
      continue;
    }

    // Match bullet list item (-, *, +)
    const bulletMatch = line.match(/^([ \t]*)[-*+]\s+(.+)$/);
    if (bulletMatch) {
      const ws = bulletMatch[1].replace(/\t/g, '  ');
      const baseIndent = currentHeadingIndent >= 0 ? currentHeadingIndent + 2 : 0;
      rawItems.push({
        indent: baseIndent + ws.length,
        content: bulletMatch[2].trim(),
        isHeading: false,
        headingLevel: 0,
      });
      continue;
    }

    // Plain non-empty text line (nest under current heading if any)
    rawItems.push({
      indent: currentHeadingIndent >= 0 ? currentHeadingIndent + 2 : 0,
      content: line.trim(),
      isHeading: false,
      headingLevel: 0,
    });
  }

  if (rawItems.length === 0) {
    return { title: fallbackTitle, nodes: [] };
  }

  const parsedNodes: ParsedMarkdownNode[] = [];
  const stack: Array<{ indent: number; tempId: string }> = [];
  const childCountByParent = new Map<string | null, number>();

  for (const item of rawItems) {
    while (stack.length > 0 && stack[stack.length - 1].indent >= item.indent) {
      stack.pop();
    }
    const parentTempId = stack.length > 0 ? stack[stack.length - 1].tempId : null;
    const sortOrder = childCountByParent.get(parentTempId) ?? 0;
    childCountByParent.set(parentTempId, sortOrder + 1);

    const tempId = createId();
    parsedNodes.push({
      tempId,
      parentTempId,
      sortOrder,
      content: item.content,
    });
    stack.push({ indent: item.indent, tempId });
  }

  // If there's a single top-level node without card delimiters that wraps the rest of the file
  // (classic RemNote export style, e.g. `- Echtzeitsysteme im Automobil – Klausurvorbereitung`),
  // promote its children to root chapters and use it as the document title.
  const rootNodes = parsedNodes.filter((n) => n.parentTempId === null);
  if (rootNodes.length === 1 && parsedNodes.length > 1) {
    const singleRoot = rootNodes[0];
    const hasCardDelimiter =
      singleRoot.content.includes('>>') ||
      singleRoot.content.includes('<<') ||
      singleRoot.content.includes('<>') ||
      singleRoot.content.includes('{{');
    if (!hasCardDelimiter) {
      const title = singleRoot.content
        .replace(/\s*\(RemNote\)\s*$/i, '')
        .trim();
      const promoted = parsedNodes
        .filter((n) => n.tempId !== singleRoot.tempId)
        .map((n) =>
          n.parentTempId === singleRoot.tempId
            ? { ...n, parentTempId: null }
            : n,
        );
      return {
        title: title || fallbackTitle,
        nodes: promoted,
      };
    }
  }

  return {
    title: fallbackTitle,
    nodes: parsedNodes,
  };
}

/**
 * Materializes ParsedMarkdownResult into DocumentItem + OutlineNodes + FlashcardRecords.
 */
export function buildDocumentFromMarkdown(
  markdown: string,
  options?: {
    title?: string;
    icon?: string;
    color?: string;
    examDate?: string | null;
    sortOrder?: number;
    documentId?: string;
    nowIso?: string;
  },
): {
  document: DocumentItem;
  nodes: OutlineNode[];
  cards: FlashcardRecord[];
} {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const parsed = parseRemNoteMarkdown(markdown, options?.title ?? 'Neues Fach');
  const documentId = options?.documentId ?? createId();

  const document: DocumentItem = {
    id: documentId,
    title: options?.title?.trim() || parsed.title,
    icon: options?.icon ?? '📘',
    color: options?.color ?? '#6366f1',
    examDate: options?.examDate ?? null,
    sortOrder: options?.sortOrder ?? 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nodes: OutlineNode[] = parsed.nodes.map((n) => ({
    id: n.tempId,
    documentId,
    parentId: n.parentTempId,
    sortOrder: n.sortOrder,
    content: n.content,
    isCollapsed: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const cards = reconcileDocumentCards(documentId, nodes, [], nowIso);
  return { document, nodes, cards };
}

/**
 * Exports a document back to clean 2-space indented RemNote Markdown.
 */
export function exportDocumentToRemNoteMarkdown(
  doc: DocumentItem,
  docNodes: OutlineNode[],
  includeRootTitle = true,
): string {
  const entries = buildTreeOrder(docNodes);
  const lines: string[] = [];
  if (includeRootTitle) {
    lines.push(`- ${doc.title}`);
  }
  const baseIndent = includeRootTitle ? 1 : 0;
  for (const entry of entries) {
    const indent = '  '.repeat(entry.depth + baseIndent);
    lines.push(`${indent}- ${entry.node.content}`);
  }
  return lines.join('\n') + '\n';
}

function normalizeMatchKey(content: string): string {
  return stripCardSyntaxForBreadcrumb(content)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Smart Re-Import: Replaces document outline with updated Markdown while preserving
 * existing node IDs and FSRS FlashcardRecords wherever front/content matches!
 */
export function mergeMarkdownIntoDocument(
  document: DocumentItem,
  existingNodes: OutlineNode[],
  existingCards: FlashcardRecord[],
  markdown: string,
  nowIso: string = new Date().toISOString(),
): {
  nodes: OutlineNode[];
  cards: FlashcardRecord[];
  matchedCount: number;
  addedCount: number;
} {
  const parsed = parseRemNoteMarkdown(markdown, document.title);

  // Build pool of existing nodes indexed by exact content and normalized question/title key
  const byExact = new Map<string, OutlineNode[]>();
  const byNorm = new Map<string, OutlineNode[]>();
  for (const n of existingNodes) {
    const exact = n.content.trim();
    byExact.set(exact, [...(byExact.get(exact) ?? []), n]);
    const norm = normalizeMatchKey(n.content);
    if (norm) {
      byNorm.set(norm, [...(byNorm.get(norm) ?? []), n]);
    }
  }

  const usedExistingIds = new Set<string>();
  const tempToRealId = new Map<string, string>();
  let matchedCount = 0;
  let addedCount = 0;

  function claimMatch(content: string): OutlineNode | undefined {
    const exactList = byExact.get(content.trim()) ?? [];
    for (const candidate of exactList) {
      if (!usedExistingIds.has(candidate.id)) {
        usedExistingIds.add(candidate.id);
        return candidate;
      }
    }
    const normList = byNorm.get(normalizeMatchKey(content)) ?? [];
    for (const candidate of normList) {
      if (!usedExistingIds.has(candidate.id)) {
        usedExistingIds.add(candidate.id);
        return candidate;
      }
    }
    return undefined;
  }

  // First pass: assign real IDs
  const matchedEntries = parsed.nodes.map((p) => {
    const match = claimMatch(p.content);
    const realId = match ? match.id : createId();
    if (match) matchedCount += 1;
    else addedCount += 1;
    tempToRealId.set(p.tempId, realId);
    return { p, match, realId };
  });

  // Second pass: construct OutlineNodes with mapped parentId
  const nextNodes: OutlineNode[] = matchedEntries.map(({ p, match, realId }) => ({
    id: realId,
    documentId: document.id,
    parentId: p.parentTempId ? tempToRealId.get(p.parentTempId) ?? null : null,
    sortOrder: p.sortOrder,
    content: p.content,
    isCollapsed: match ? match.isCollapsed : false,
    createdAt: match ? match.createdAt : nowIso,
    updatedAt: nowIso,
  }));

  const nextCards = reconcileDocumentCards(
    document.id,
    nextNodes,
    existingCards,
    nowIso,
  );

  return {
    nodes: nextNodes,
    cards: nextCards,
    matchedCount,
    addedCount,
  };
}
