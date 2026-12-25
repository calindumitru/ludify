// Which entry of a brief's contents is marked, and the reader's saved place. No page in here: the
// caller (brief-page.ts) measures and scrolls.

/** The scrolling area: how far down it is and the furthest it goes. */
export type Spot = { top: number; max: number };
/** The same, with where each section starts in it. */
export type View = Spot & { tops: number[] };

// A section counts as being read once its start is this close to the top, in pixels.
const NEAR = 80;

/** Marks the section being read, by index; -1 is the opening, before the first section. */
export function marker() {
  let chosen: { i: number; top: number; max: number } | null = null;
  return {
    /** The reader picked an entry, and the area now stands at `top` of `max`. */
    choose(i: number, { top, max }: Spot) { chosen = { i, top, max }; },
    /** The text changed size and may have moved the area by itself; that is not the reader scrolling. */
    settle({ top, max }: Spot) { if (chosen) chosen = { i: chosen.i, top, max }; },
    /** The picked entry, until the reader scrolls by hand. */
    chosen: () => chosen?.i ?? null,
    /** The area scrolled: the section to mark. Anywhere but where the pick left it, the reader moved,
        unless `max` changed too: then the text changed size, and its scroll came before `settle`. */
    moved({ top, max, tops }: View): number {
      if (chosen && max !== chosen.max) chosen = { i: chosen.i, top, max };
      if (chosen && Math.abs(top - chosen.top) <= 1) return chosen.i;
      chosen = null;
      if (top > 0 && top >= max - 1) return tops.length - 1; // the last sections can't reach the top
      return tops.findLastIndex(t => t <= top + NEAR);
    },
  };
}

// ---------- the saved place ----------
// Like a deck's progress: one localStorage entry per brief, its key made from the content. The entry
// is an object, so more can be kept beside `at`, the id of the section being read ('' in the opening): `ticks` and
// `values`, every checklist item's and plan step's tick and every slider's number, in the page's order.

/** The brief's own key: a 53-bit hash (cyrb53) of its parts. crypto.subtle would be async. */
export function placeKey(parts: unknown): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of JSON.stringify(parts)) {
    const n = c.codePointAt(0)!;
    a = Math.imul(a ^ n, 2654435761);
    b = Math.imul(b ^ n, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `ludify:brief:${(4294967296 * (2097151 & b) + (a >>> 0)).toString(16)}`;
}

function load(key: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key)!);
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {};
  } catch { return {}; }
}

export function readPlace(key: string): string {
  const { at } = load(key);
  return typeof at === 'string' ? at : '';
}

export const savePlace = (key: string, at: string): void => save(key, { at });

/** The reader's ticks and slider numbers, in the page's order. */
export type Answers = { ticks: boolean[]; values: number[] };

/** The answers kept; NaN for a slider's number that can't be read. */
export function readAnswers(key: string): Answers {
  const { ticks, values } = load(key), list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
  return { ticks: list(ticks).map(x => x === true), values: list(values).map(x => (typeof x === 'number' ? x : NaN)) };
}

export const saveAnswers = (key: string, { ticks, values }: Answers): void => save(key, { ticks, values });

function save(key: string, some: Record<string, unknown>): void {
  try { localStorage.setItem(key, JSON.stringify({ ...load(key), ...some })); } catch { /* storage is blocked: nothing kept */ }
}
