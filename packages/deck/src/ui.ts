// The engine's own words, in English. A deck written in another language carries a `ui` block with
// the same keys translated; its strings win, key by key. Every one of them is plain text: the
// engine shows it with textContent or escapes it, never as markup.

export const DEFAULT_UI = {
  gistTitle: '⚡ The 60-second version',
  gistOpen: 'open ▾',
  gistClose: 'close ▴',
  left: '{n} cards left · ~{m} min',
  allDoneShort: 'All done',
  worldMeta: 'World {i} · {m} min',
  calmOn: 'Calm mode: hide XP',
  calmOff: 'Show XP again',
  speak: 'Read this card aloud',
  anyOrder: 'Play in any order',
  resume: 'Pick up where you stopped',
  reset: 'Start over',
  resetAsk: 'Tap again to clear your progress',
  map: 'Map',
  mapLabel: 'Back to the map',
  prevLabel: 'Previous card',
  keysHint: '← → keys or swipe',
  progressLabel: 'Cards done',
  tags: {
    info: 'Know this',
    big: 'One number',
    quiz: 'Quick quiz',
    guess: 'Guess',
    order: 'Put in order',
    multi: 'Pick all that apply',
    decide: 'Your call',
    summary: 'Your picks',
  },
  sources: {
    official: 'Official source',
    study: 'Study',
    test: 'Test',
    vendor: 'Vendor claim',
    notes: 'From your notes · unverified',
  },
  grades: {
    strong: 'Strong evidence',
    moderate: 'Moderate evidence',
    weak: 'Weak evidence',
    none: 'No evidence',
    against: 'Evidence against',
  },
  source: 'Source',
  more: 'Tell me more',
  next: 'Next →',
  finishWorld: 'Finish world →',
  lock: 'Lock it in',
  undo: 'Undo last',
  yes: ['Nailed it.', 'Spot on.', 'Yes!', 'Exactly.'],
  no: "Not quite. Here's the answer:",
  close: 'Close. The full answer:',
  orderWas: "Here's the real order:",
  actual: 'The real number: {v}.',
  lean: 'research leans',
  noted: 'Noted.',
  changeAny: 'You can change it any time.',
  skipped: '(skipped)',
  skippedNote: 'These cards had a problem, so they are left out:',
  skippedWhy: 'this card broke a deck rule',
  send: 'Send to chat',
  sent: 'Sent to the chat ✓',
  sendEnter: "It's in your message box: press Enter to send. Claude may show a safety warning first; it's only your picks.",
  sendFailed: "Couldn't send it. Try again.",
  picksIntro: 'My Ludify picks:',
  threadsTag: 'Dig deeper',
  threadsHint: 'Tick the ones you want to go deeper on, then send them to the chat.',
  threadsIntro: 'My Ludify threads to dig into:',
  goDeeper: 'Go deeper',
  marksIntro: 'I want more on:',
  writeBrief: 'Write the brief',
  briefRequest: 'Write me the brief for this Ludify deck.',
  deckTab: 'Deck',
  briefTab: 'Brief',
  moreInBrief: '📖 More in the brief: {s} →',
  backToCard: '↩ Back to your card: {h}',
  toPicks: 'Make your picks in the deck: “{w}” →',
  whyRight: 'right first try',
  whyTried: 'for trying',
  whyClose: 'close guess',
  whyDecide: 'decision made',
  recapTitle: 'To keep from this world',
  nextWorld: 'Next: {w} →',
};

export type Ui = typeof DEFAULT_UI & Record<string, unknown>;

// A brief's own words, in English; its `ui` block overrides them the same way.
export const DEFAULT_BRIEF_UI = {
  contents: 'Contents',
  sourcesTitle: 'Sources ({n})',
  sources: DEFAULT_UI.sources,
  callouts: { tip: 'Tip', warn: 'Watch out', key: 'Key point', stop: 'Stop' },
  judgment: 'judgment',
  scenario: 'scenario',
  showNumbers: 'Show numbers',
  speak: 'Read aloud',
  stack: { total: 'Total', missing: 'Still missing' },
  visuals: { estimate: 'estimate', of100: 'of 100', zone: 'Zone' },
  next: 'Next',
  scoreNote: 'Scores from 0 to 5, and verdicts',
  confidence: { low: 'low confidence', medium: 'medium confidence', high: 'high confidence' },
  source: 'Source',
  answer: { title: 'The answer', changes: 'What would change it', fallback: 'If it falls through' },
  plan: {
    done: '{n} of {total} done',
    after: 'after step {n}',
    why: 'Why',
    where: 'Where',
    bring: 'Bring',
    watch: 'Watch for',
    copy: 'Copy',
    copied: 'Copied',
    copyBlocked: 'Copying is blocked here. The text is selected, so copy it yourself.',
  },
  wanted: 'You wanted more on',
  skippedNote: 'Some of this brief had a problem and is left out:',
  skipped: { section: 'the whole section', content: 'some of its content', sources: 'one or more sources' },
};

export type BriefUi = typeof DEFAULT_BRIEF_UI & Record<string, unknown>;

const isMap = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

// A `ui` block over its English defaults; the label maps (tags, sources and so on) merge key by key.
function merge(defaults: Record<string, unknown>, ui: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = { ...defaults };
  const maps = new Set(Object.keys(defaults).filter(k => isMap(defaults[k])));
  for (const k of maps) out[k] = { ...(out[k] as object) };
  if (!isMap(ui)) return out;
  for (const [k, v] of Object.entries(ui)) {
    if (k === '__proto__') continue;
    if (maps.has(k)) {
      if (!isMap(v)) continue;
      const map = out[k] as Record<string, unknown>;
      for (const [kk, vv] of Object.entries(v)) if (kk !== '__proto__') map[kk] = vv;
    } else out[k] = v;
  }
  return out;
}

/** The deck's `ui` block over the English defaults. */
export const mergeUi = (deckUi: unknown): Ui => merge(DEFAULT_UI, deckUi) as Ui;

/** The brief's `ui` block over the English defaults. */
export const mergeBriefUi = (briefUi: unknown): BriefUi => merge(DEFAULT_BRIEF_UI, briefUi) as BriefUi;

/** A template with its {name} slots filled; values go in as written, unknown slots stay. */
export const fill = (template: unknown, values: Record<string, unknown>): string =>
  String(template ?? '').replace(/\{(\w+)\}/g, (slot, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : slot));

/** Hyphenated letters and digits: the validator checks a tag's shape; this only keeps an odd one. */
const LANG_TAG = /^[A-Za-z0-9]{1,8}(-[A-Za-z0-9]{1,8})*$/;

/** The deck's language as a canonical BCP 47 tag; a tag Intl can't canonicalize stays as written when it is hyphenated letters and digits, and anything else is English. */
export function deckLang(lang: unknown): string {
  if (typeof lang !== 'string' || !lang) return 'en';
  try {
    return Intl.getCanonicalLocales(lang)[0] ?? 'en';
  } catch {
    return LANG_TAG.test(lang) ? lang : 'en';
  }
}
