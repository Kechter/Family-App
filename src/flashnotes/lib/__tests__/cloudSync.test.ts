import { describe, expect, it } from 'vitest';
import { chunkArray, sortNodesParentsFirst } from '../cloudSync';
import type { OutlineNode } from '../../types/models';

function makeNode(id: string, parentId: string | null): OutlineNode {
  return {
    id,
    documentId: 'doc-1',
    parentId,
    sortOrder: 0,
    content: id,
    isCollapsed: false,
    createdAt: '2026-12-18T10:00:00.000Z',
    updatedAt: '2026-12-18T10:00:00.000Z',
  };
}

describe('cloudSync helpers', () => {
  it('orders parent nodes before their children and grandchildren', () => {
    const nodes = [
      makeNode('grandchild', 'child'),
      makeNode('child', 'root'),
      makeNode('root', null),
      makeNode('orphan', 'missing-parent'),
    ];
    const ordered = sortNodesParentsFirst(nodes).map((n) => n.id);
    expect(ordered.indexOf('root')).toBeLessThan(ordered.indexOf('child'));
    expect(ordered.indexOf('child')).toBeLessThan(ordered.indexOf('grandchild'));
    expect(ordered).toHaveLength(4);
  });

  it('handles cyclic parent references without infinite recursion', () => {
    const nodes = [makeNode('a', 'b'), makeNode('b', 'a')];
    const ordered = sortNodesParentsFirst(nodes);
    expect(ordered).toHaveLength(2);
  });

  it('chunks arrays cleanly into fixed-size batches', () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkArray([], 250)).toEqual([]);
  });
});
