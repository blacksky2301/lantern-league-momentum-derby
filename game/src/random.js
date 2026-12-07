// Seeded randomness for the match simulation. The world never calls
// Math.random: every roll flows through the match's own generator, so a
// seed plus a list of inputs always replays the same match.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(lo, hi) {
      return lo + this.next() * (hi - lo);
    },
    chance(p) {
      return this.next() < p;
    },
    get state() {
      return state;
    },
  };
}

// A tiny deterministic scatter for decoration (crowd faces, grass speckle):
// same seed, same picture, on every load and in every screenshot.
export function scatter(seed, count) {
  const rng = makeRng(seed);
  const points = [];
  for (let i = 0; i < count; i += 1) {
    points.push({ x: rng.next(), y: rng.next(), r: rng.next(), tone: rng.next() });
  }
  return points;
}
