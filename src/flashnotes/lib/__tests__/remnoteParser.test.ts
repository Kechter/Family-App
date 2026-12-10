import { describe, expect, it } from 'vitest';
import ezAutomobileRaw from '../../data/ez_automobile.md?raw';
import {
  buildDocumentFromMarkdown,
  buildTreeOrder,
  exportDocumentToRemNoteMarkdown,
  mergeMarkdownIntoDocument,
  parseNodeCards,
  parseRemNoteMarkdown,
} from '../remnoteParser';
import type { OutlineNode } from '../../types/models';

describe('remnoteParser', () => {
  it('parses forward, backward, bidirectional, cloze, and multiline cards', () => {
    const parentNode: OutlineNode = {
      id: 'n1',
      documentId: 'd1',
      parentId: null,
      sortOrder: 0,
      content: 'WCET >> Worst-Case Execution Time',
      isCollapsed: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    expect(parseNodeCards(parentNode)).toMatchObject([
      {
        cardKey: 'forward',
        kind: 'forward',
        front: 'WCET',
        back: 'Worst-Case Execution Time',
      },
    ]);

    const bwdNode: OutlineNode = {
      ...parentNode,
      id: 'n2',
      content: 'Antwort << Frage',
    };
    expect(parseNodeCards(bwdNode)).toMatchObject([
      {
        cardKey: 'backward',
        kind: 'backward',
        front: 'Frage',
        back: 'Antwort',
      },
    ]);

    const biNode: OutlineNode = {
      ...parentNode,
      id: 'n3',
      content: 'RMS <> Rate-Monotonic Scheduling',
    };
    const biFaces = parseNodeCards(biNode);
    expect(biFaces).toHaveLength(2);
    expect(biFaces[0]).toMatchObject({
      cardKey: 'forward',
      front: 'RMS',
      back: 'Rate-Monotonic Scheduling',
    });
    expect(biFaces[1]).toMatchObject({
      cardKey: 'backward',
      front: 'Rate-Monotonic Scheduling',
      back: 'RMS',
    });

    const clozeNode: OutlineNode = {
      ...parentNode,
      id: 'n4',
      content: 'Liu-Layland Grenze liegt bei {{69%}} für {{n -> unendlich}}',
    };
    const clozeFaces = parseNodeCards(clozeNode);
    expect(clozeFaces).toHaveLength(2);
    expect(clozeFaces[0].front).toBe(
      'Liu-Layland Grenze liegt bei [...] für n -> unendlich',
    );
    expect(clozeFaces[0].back).toBe(
      'Liu-Layland Grenze liegt bei ==69%== für n -> unendlich',
    );

    const groupedCloze: OutlineNode = {
      ...parentNode,
      id: 'n4b',
      content: '{{c1::A}} und {{c1::B}} sowie {{c2::C}}',
    };
    const groupedFaces = parseNodeCards(groupedCloze);
    expect(groupedFaces).toHaveLength(2);
    expect(groupedFaces[0].front).toBe('[...] und [...] sowie C');

    const multiNode: OutlineNode = {
      ...parentNode,
      id: 'n5',
      content: '3 Task-Zustände >>>',
    };
    const children: OutlineNode[] = [
      { ...parentNode, id: 'c1', parentId: 'n5', sortOrder: 0, content: 'Running' },
      { ...parentNode, id: 'c2', parentId: 'n5', sortOrder: 1, content: 'Ready' },
      { ...parentNode, id: 'c3', parentId: 'n5', sortOrder: 2, content: 'Blocked' },
    ];
    const multiFaces = parseNodeCards(multiNode, children);
    expect(multiFaces).toHaveLength(1);
    expect(multiFaces[0]).toMatchObject({
      cardKey: 'multiline',
      kind: 'multiline',
      front: '3 Task-Zustände',
    });
    expect(multiFaces[0].back).toContain('Running');
    expect(multiFaces[0].back).toContain('Blocked');
  });

  it('parses ez_automobile.md with all 6 chapters and updated RemNote cards', () => {
    const built = buildDocumentFromMarkdown(ezAutomobileRaw);
    expect(built.document.title).toContain('Echtzeitsysteme im Automobil');

    const rootChapters = built.nodes.filter((n) => n.parentId === null);
    expect(rootChapters).toHaveLength(6);
    expect(built.cards.length).toBeGreaterThanOrEqual(150);

    // Ensure deterministic pre-order preserves chapter 1 -> chapter 6 order
    const ordered = buildTreeOrder(built.nodes);
    expect(ordered[0].node.content).toContain('1. Einführung');
    expect(ordered[ordered.length - 1].node.content).toContain('Real-Time');
  });

  it('round-trips markdown export and preserves FSRS progress on smart merge', () => {
    const initialMd = `- Testfach\n  - Kapitel 1\n    - Frage 1 >> Antwort 1\n    - Frage 2 >> Antwort 2`;
    const built = buildDocumentFromMarkdown(initialMd);

    // Simulate user reviewed card 1
    const card1 = built.cards[0];
    const reviewedCard = {
      ...card1,
      reps: 3,
      stability: 12.5,
      state: 2 as const,
      dueAt: '2026-12-25T10:00:00Z',
    };

    const updatedMd = `- Testfach\n  - Kapitel 1\n    - Frage 1 >> Antwort 1 (präzisiert)\n    - Frage 2 >> Antwort 2\n    - Frage 3 >> Neue Karte`;
    const merged = mergeMarkdownIntoDocument(
      built.document,
      built.nodes,
      [reviewedCard, built.cards[1]],
      updatedMd,
    );

    expect(merged.matchedCount).toBeGreaterThanOrEqual(3);
    expect(merged.addedCount).toBe(1);
    expect(merged.cards).toHaveLength(3);

    const preserved = merged.cards.find((c) => c.id === reviewedCard.id);
    expect(preserved).toBeDefined();
    expect(preserved?.reps).toBe(3);
    expect(preserved?.stability).toBe(12.5);

    const exported = exportDocumentToRemNoteMarkdown(
      built.document,
      merged.nodes,
      true,
    );
    const reparsed = parseRemNoteMarkdown(exported);
    expect(reparsed.nodes).toHaveLength(4);
  });
});
