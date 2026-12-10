import { describe, expect, it } from 'vitest';
import { computeWichtelAssignments } from '../familyService';
import { WICHTEL_COLORS } from '../types';

describe('computeWichtelAssignments', () => {
  it('assigns every participant a distinct partner and color while respecting symmetric exclusions', () => {
    const users = ['u1', 'u2', 'u3', 'u4', 'u5'];
    const exclusions = [
      { userAId: 'u1', userBId: 'u2' },
      { userAId: 'u3', userBId: 'u4' },
    ];

    for (let run = 0; run < 20; run += 1) {
      const results = computeWichtelAssignments(users, exclusions, WICHTEL_COLORS);
      expect(results).toHaveLength(users.length);

      const receivers = new Set(results.map((r) => r.partnerUserId));
      expect(receivers.size).toBe(users.length);

      for (const r of results) {
        expect(r.giverUserId).not.toBe(r.partnerUserId);
        expect(r.color.hex).toMatch(/^#/);
        const forbidden1 =
          (r.giverUserId === 'u1' && r.partnerUserId === 'u2') ||
          (r.giverUserId === 'u2' && r.partnerUserId === 'u1');
        const forbidden2 =
          (r.giverUserId === 'u3' && r.partnerUserId === 'u4') ||
          (r.giverUserId === 'u4' && r.partnerUserId === 'u3');
        expect(forbidden1).toBe(false);
        expect(forbidden2).toBe(false);
      }
    }
  });

  it('throws a clear error when exclusions make any valid draw impossible', () => {
    const users = ['u1', 'u2'];
    const exclusions = [{ userAId: 'u1', userBId: 'u2' }];
    expect(() => computeWichtelAssignments(users, exclusions)).toThrow(
      /Keine gültige Auslosung möglich/,
    );
  });
});
