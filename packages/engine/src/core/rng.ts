import type { RngState } from '../types/state.js';

function fnv1a32(input: string, seedOffset: number): number {
  let hash = (0x811c9dc5 ^ seedOffset) >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function stepRng(rng: RngState): [number, RngState] {
  let s0 = rng.s0 | 0;
  let s1 = rng.s1 | 0;
  let s2 = rng.s2 | 0;
  let s3 = rng.s3 | 0;

  const t = (((s0 + s1) | 0) + s3) | 0;
  s3 = (s3 + 1) | 0;
  s0 = s1 ^ (s1 >>> 9);
  s1 = (s2 + (s2 << 3)) | 0;
  s2 = (s2 << 21) | (s2 >>> 11);
  s2 = (s2 + t) | 0;

  return [t >>> 0, { s0: s0 >>> 0, s1: s1 >>> 0, s2: s2 >>> 0, s3: s3 >>> 0 }];
}

export function createRngFromSeed(seed: string): RngState {
  let rng: RngState = {
    s0: fnv1a32(seed, 0x12345678),
    s1: fnv1a32(seed, 0x9e3779b9),
    s2: fnv1a32(seed, 0x85ebca6b),
    s3: fnv1a32(seed, 0xc2b2ae35),
  };
  for (let i = 0; i < 12; i++) {
    [, rng] = stepRng(rng);
  }
  return rng;
}

export function nextInt(rng: RngState, maxExclusive: number): [number, RngState] {
  if (maxExclusive <= 0) {
    throw new Error(`maxExclusive must be > 0, got ${maxExclusive}`);
  }
  const [val, next] = stepRng(rng);
  return [val % maxExclusive, next];
}

export function rollBattleDice(rng: RngState): [[number, number], RngState] {
  const [d1, rng1] = nextInt(rng, 4);
  const [d2, rng2] = nextInt(rng1, 4);
  return [[d1, d2], rng2];
}

export function shuffleWithRng<T>(rng: RngState, items: readonly T[]): [T[], RngState] {
  const arr = [...items];
  let currentRng = rng;
  for (let i = arr.length - 1; i > 0; i--) {
    const [j, next] = nextInt(currentRng, i + 1);
    currentRng = next;
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return [arr, currentRng];
}
