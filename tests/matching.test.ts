import { describe, expect, it } from 'vitest';
import { draw } from '../supabase/functions/_shared/matching';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

function check(people: string[], pairs: [string, string][], banned: [string, string][] = []) {
  expect(pairs.map((p) => p[0]).sort()).toEqual([...people].sort());
  expect(pairs.map((p) => p[1]).sort()).toEqual([...people].sort());
  for (const [g, r] of pairs) {
    expect(g).not.toBe(r);
    expect(banned).not.toContainEqual([g, r]);
  }
}

describe('draw', () => {
  it('gives everyone exactly one recipient and never themselves', () => {
    for (let n = 3; n <= 30; n++) check(ids(n), draw(ids(n), [])!);
  });

  it('respects exclusions', () => {
    const banned: [string, string][] = [['p0', 'p1'], ['p1', 'p0'], ['p2', 'p3']];
    for (let i = 0; i < 300; i++) check(ids(5), draw(ids(5), banned)!, banned);
  });

  it('returns null when restrictions make it impossible', () => {
    expect(draw(ids(3), [['p0', 'p1'], ['p0', 'p2']])).toBeNull();
    // two givers who can only give to the same person
    expect(draw(ids(4), [['p0', 'p1'], ['p0', 'p2'], ['p3', 'p1'], ['p3', 'p2'], ['p0', 'p3'], ['p3', 'p0']])).toBeNull();
  });

  it('finds the only valid cycle with the fallback matcher', () => {
    const people = ids(40);
    const banned: [string, string][] = [];
    people.forEach((g, i) => people.forEach((r, j) => { if (j !== (i + 1) % 40 && i !== j) banned.push([g, r]); }));
    check(people, draw(people, banned, 0)!, banned);
  });

  it('is randomised across all valid outcomes', () => {
    const seen = new Map<string, number>();
    for (let i = 0; i < 9000; i++) {
      const key = draw(ids(4), [])!.map((p) => p.join()).join('|');
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    expect(seen.size).toBe(9); // derangements of 4
    for (const count of seen.values()) expect(count).toBeGreaterThan(800);
  });
});
