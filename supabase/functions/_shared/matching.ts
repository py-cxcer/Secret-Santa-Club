// Secret Santa matching. No imports, so it runs in both Deno and Node.

/** Unbiased cryptographically secure integer in [0, n). */
export function randomInt(n: number): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Returns [giver, receiver] pairs, or null when no valid assignment exists.
 *
 * First tries rejection sampling, which picks uniformly among all valid draws.
 * Heavily restricted events fall back to randomised augmenting paths, which is
 * complete: it finds a matching whenever one exists, in polynomial time.
 */
export function draw(
  ids: readonly string[],
  exclusions: readonly (readonly [string, string])[],
  attempts = 2000,
): [string, string][] | null {
  if (ids.length < 2) return null;
  const banned = new Set(exclusions.map(([g, r]) => `${g}>${r}`));
  const ok = (g: string, r: string) => g !== r && !banned.has(`${g}>${r}`);

  for (let t = 0; t < attempts; t++) {
    const receivers = shuffle(ids);
    if (ids.every((g, i) => ok(g, receivers[i]))) return ids.map((g, i) => [g, receivers[i]]);
  }

  const options = new Map(ids.map((g) => [g, shuffle(ids.filter((r) => ok(g, r)))]));
  const giverOf = new Map<string, string>();
  const place = (g: string, seen: Set<string>): boolean => {
    for (const r of options.get(g)!) {
      if (seen.has(r)) continue;
      seen.add(r);
      const other = giverOf.get(r);
      if (other === undefined || place(other, seen)) {
        giverOf.set(r, g);
        return true;
      }
    }
    return false;
  };
  for (const g of shuffle(ids)) if (!place(g, new Set())) return null;
  return [...giverOf].map(([r, g]) => [g, r]);
}
