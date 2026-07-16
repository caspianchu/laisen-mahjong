export const RULES_VERSION = "simple-arena-v1";
export const INITIAL_SCORE = 25000;
export const MAX_TURNS = 64;

export const SUITS = ["万", "筒", "条"];
export const HONORS = ["东", "南", "西", "北", "中", "发", "白"];

export function tileLabel(tile) {
  if (tile < 27) return `${(tile % 9) + 1}${SUITS[Math.floor(tile / 9)]}`;
  return HONORS[tile - 27];
}

export function createWall() {
  return Array.from({ length: 34 * 4 }, (_, index) => Math.floor(index / 4));
}

// The MVP settlement rewards useful shapes; it is intentionally not a full
// Chinese Official rules implementation. Changes require a new rules version.
export function handValue(hand) {
  const counts = Array(34).fill(0);
  for (const tile of hand) counts[tile] += 1;
  const triples = counts.filter((count) => count >= 3).length;
  const pairs = counts.filter((count) => count >= 2).length;
  const terminals = hand.filter((tile) => tile >= 27 || tile % 9 === 0 || tile % 9 === 8).length;
  return triples * 1200 + pairs * 350 + terminals * 35;
}
