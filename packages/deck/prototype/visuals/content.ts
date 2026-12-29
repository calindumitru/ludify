// PROTOTYPE for #136, never merged. One invented topic as the same brief at three levels, the five new
// visuals alone, and two deck cards. The town, its rules and every number are made up.

type Level = 'a' | 'b' | 'c' | 'e';
type Block = Record<string, unknown>;

const src = (label: string, path: string, type = 'official') => [{ label, url: `https://example.org/${path}`, type }];

// ---------- the data each visual draws ----------
const FLOW = {
  type: 'flow',
  title: 'Which rule applies to you',
  q: 'How many hives will you keep?',
  a: [
    { l: 'Three or more', then: 'A permit (€40), and an inspection every year.' },
    {
      l: 'One or two',
      then: {
        q: "Is the hive 5 m or more from the nearest neighbour's window?",
        a: [
          { l: 'Yes', then: 'No permit. Register the hive by 1 October.' },
          {
            l: 'No',
            then: {
              q: 'Is there a hedge or fence 2 m high in between?',
              a: [
                { l: 'Yes', then: 'No permit. Register the hive by 1 October.' },
                { l: 'No', then: 'A permit (€40).' },
              ],
            },
          },
        ],
      },
    },
  ],
};

const TIMELINE = {
  type: 'timeline',
  title: 'The first year of a hive',
  items: [
    { when: 'March', l: 'Order the bees and the hive', d: 'Suppliers sell out by April.' },
    { when: 'Late April', l: 'The bees arrive', est: true, d: 'A cold spring moves it into May.' },
    { when: 'May', to: 'July', l: 'The colony builds up', d: 'Look inside every 7 to 10 days.' },
    { when: 'August', l: 'A first, small harvest', est: true, d: 'Only if the hive weighs over 26 kg.' },
    { when: 'September', l: 'Feed sugar syrup' },
    { when: '1 October', l: 'Last day to register the hive' },
    { when: 'Nov', to: 'Feb', l: 'Leave the hive closed', d: 'Weigh it, but don’t open it.' },
  ],
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SETTLED = [10, 9, 12, 20, 35, 50, 48, 38, 28, 20, 14, 11];
const FIRST = [null, null, null, 5, 10, 18, 26, 24, 20, 16, 12, 10];
const LINE = {
  type: 'line',
  title: 'Bees in the hive through the year, in thousands',
  fmt: '{v}k',
  x: MONTHS,
  lines: [{ l: 'Settled hive', v: SETTLED }, { l: 'First-year hive', v: FIRST }],
  note: 'Counted from frames at each inspection. {{judgment}}',
};

const SCALE = {
  type: 'scale',
  title: 'Hive weight in October',
  fmt: '{v} kg',
  min: 0,
  max: 40,
  zones: [{ l: 'feed now', to: 20 }, { l: 'top up', to: 26 }, { l: 'enough for winter', to: 40 }],
  marks: [{ l: 'First-year hive', v: 22 }, { l: 'Second-year hive', v: 31 }],
  note: 'The zones are the town beekeepers’ guide’s.',
};

const GRID = {
  type: 'grid',
  title: 'First-year hives that don’t reach spring',
  items: [{ l: 'fed in autumn', n: 14 }, { l: 'not fed', n: 28 }],
  note: 'Counted over five winters in the town’s register.',
};

const COST = {
  type: 'stack',
  title: 'Where the money goes',
  fmt: '€{v}',
  items: [{ l: 'Hive and frames', v: 180 }, { l: 'Bees', v: 150 }, { l: 'Suit and tools', v: 90 }, { l: 'Extractor, rented for a day', v: 30 }, { l: 'Sugar for feeding', v: 25 }],
};

// ---------- the sections, by level ----------
// a: as a brief is written today (text, lists, tables, bars, a stacked bar).
// b: the same text, with a new visual where a table or list stood.
// c: the visual leads; the title says the point, and almost nothing else is written.
// e: as c, with the section's text under the visual (the Owner's ask after seeing c), and a floating button to the next section.
type Sec = { id: string; short: string; title: Record<'a' | 'b' | 'c', string>; lede?: string; text: Block[]; today: Block[]; visual: Block; from: ReturnType<typeof src> };

const p = (text: string): Block => ({ type: 'p', text });

const SECTIONS: Record<string, Sec> = {
  permit: {
    id: 'permit', short: 'Permit',
    title: { a: 'Do you need a permit?', b: 'Do you need a permit?', c: 'One or two hives, 5 m from a window: no permit' },
    lede: 'It depends on how many hives you keep and how close the neighbours are.',
    text: [p('The town’s rules turn on three things: the number of hives, the distance to the nearest neighbour’s window, and whether something tall stands in between.')],
    today: [
      { type: 'list', items: [
        'With **one or two hives**, you need no permit when the hive stands 5 m or more from the nearest neighbour’s window.',
        'Closer than 5 m, a hedge or fence 2 m high in between also spares you the permit.',
        'Without one, you need a permit, which costs €40.',
        'With **three or more hives** you always need the permit, and the hives are inspected every year.',
      ] },
      { type: 'callout', tone: 'key', text: 'A hive that needs no permit must still be registered by 1 October.' },
    ],
    visual: FLOW,
    from: src('Town rules on keeping bees (invented)', 'bee-rules'),
  },
  year: {
    id: 'year', short: 'The year',
    title: { a: 'What happens when', b: 'What happens when', c: 'Order in March, harvest in August, closed by November' },
    lede: 'Most of the first year is waiting.',
    text: [p('Two dates can’t slip: the order in March, because suppliers sell out, and the registration on 1 October.')],
    today: [{
      type: 'table', cols: ['When', 'What', 'Note'],
      rows: TIMELINE.items.map(x => [x.to ? `${x.when} to ${x.to}` : x.est ? `${x.when} (estimate)` : x.when, x.l, x.d ?? '']),
    }],
    visual: TIMELINE,
    from: src('Town beekeepers’ guide (invented)', 'bee-guide'),
  },
  colony: {
    id: 'colony', short: 'Colony size',
    title: { a: 'How the colony grows and shrinks', b: 'How the colony grows and shrinks', c: 'A first hive peaks a month later, at half the size' },
    lede: 'A hive is biggest in early summer and smallest in winter.',
    text: [p('A first-year colony starts in April and never catches up that year. Fewer bees bring in less nectar, so expect little honey before the second summer.')],
    today: [{
      type: 'table', cols: ['Month', 'Settled hive', 'First-year hive'], num: [1, 2],
      rows: MONTHS.map((m, i) => [m, `${SETTLED[i]}k`, FIRST[i] == null ? '–' : `${FIRST[i]}k`]),
      note: 'Bees in the hive, in thousands. Counted from frames at each inspection. {{judgment}}',
    }],
    visual: LINE,
    from: src('Town beekeepers’ guide (invented)', 'bee-guide'),
  },
  weight: {
    id: 'weight', short: 'Winter weight',
    title: { a: 'Is the hive heavy enough for winter?', b: 'Is the hive heavy enough for winter?', c: 'A first-year hive is 4 kg short of enough' },
    lede: 'The bees live on their own honey until spring.',
    text: [p('So beekeepers weigh the hive in October. What it weighs says whether to feed.')],
    today: [
      { type: 'table', cols: ['Weight in October', 'What to do'], rows: [['Under 20 kg', 'Feed now'], ['20 to 26 kg', 'Top up'], ['Over 26 kg', 'Enough for winter']], note: 'The zones are the town beekeepers’ guide’s.' },
      p('A typical first-year hive weighs **22 kg**, a second-year hive **31 kg**.'),
    ],
    visual: SCALE,
    from: src('Town beekeepers’ guide (invented)', 'bee-guide'),
  },
  losses: {
    id: 'losses', short: 'Losses',
    title: { a: 'How often a first hive is lost', b: 'How often a first hive is lost', c: 'Feeding in autumn halves the losses' },
    lede: 'Some hives die over winter whatever you do.',
    text: [p('Feeding in autumn is the cheapest thing that changes the odds.')],
    today: [{ type: 'bars', title: 'First-year hives that don’t reach spring', fmt: '{v} of 100', max: 100, items: GRID.items.map(x => ({ l: x.l[0].toUpperCase() + x.l.slice(1), v: x.n })), note: GRID.note }],
    visual: GRID,
    from: src('Town hive register (invented)', 'hive-register', 'study'),
  },
  cost: {
    id: 'cost', short: 'Cost',
    title: { a: 'What the first year costs', b: 'What the first year costs', c: 'About €475 in the first year' },
    lede: 'The hive and the bees are most of it.',
    text: [p('An extractor is used one day a year, so rent it.')],
    today: [COST],
    visual: COST,
    from: src('Three suppliers’ price lists (invented)', 'prices', 'vendor'),
  },
};

function section(s: Sec, level: Level): Block {
  const lead = level === 'c' || level === 'e';
  const blocks = level === 'a' ? [...s.text, ...s.today] : level === 'b' ? [...s.text, s.visual] : level === 'c' ? [s.visual] : [s.visual, ...(s.lede ? [p(s.lede)] : []), ...s.text];
  return { id: s.id, title: s.title[lead ? 'c' : level], short: s.short, ...(lead ? {} : { lede: s.lede }), blocks, src: s.from };
}

const KICKER: Record<Level, string> = {
  a: 'Prototype · level 1 of 3 · as a brief is drawn today',
  b: 'Prototype · level 2 of 3 · with the new visuals',
  c: 'Prototype · level 3 of 3 · visuals lead',
  e: 'Prototype · level 3, with the text under each visual',
};

export function brief(level: Level): Block {
  const S = SECTIONS, part = (id: string, title: string, ...ids: string[]) => ({ id, title, sections: ids.map(i => section(S[i], level)) });
  return {
    lang: 'en',
    depth: 'quick',
    hero: {
      kicker: KICKER[level],
      title: 'Keeping one beehive in town',
      lead: level === 'c' || level === 'e' ? 'What it takes in the first year.' : 'What the rules ask, what the first year looks like, and what it costs.',
      answer: {
        text: 'One hive is within reach: no permit if it stands 5 m from a neighbour’s window, about €475 in the first year, and little honey before the second.',
        sure: 'medium',
        ...(level === 'c' || level === 'e' ? {} : { changes: 'A neighbour’s window closer than 5 m with nothing tall in between: then you need the permit.' }),
      },
      disclaimer: 'A prototype page. The town, its rules and every number are invented.',
    },
    parts: [
      part('rules', 'The rules', 'permit'),
      part('first-year', 'The first year', 'year', 'colony'),
      part('winter', 'Getting through winter', 'weight', 'losses'),
      part('money', 'The money', 'cost'),
      { id: 'closing', title: 'Before you rely on this', sections: [{ id: 'limits', title: 'What this can’t tell you', short: 'Limits', blocks: [p('Everything here is invented to try out visuals. Don’t keep bees by it.')] }] },
    ],
  };
}

/** The five new visuals alone, in the research's order, each with the data it is drawn from. */
export function gallery(): Block {
  const one = (id: string, short: string, lede: string, visual: Block) => ({ id, title: short, short, lede, blocks: [visual] });
  return {
    lang: 'en',
    depth: 'quick',
    hero: {
      kicker: 'Prototype · the five new visuals',
      title: 'The five new visuals',
      lead: 'In the order the research ranked them. Each is drawn by Ludify from plain data, in one colour, and nothing moves.',
      answer: { text: 'Nothing to choose here: every number is invented.', sure: 'low' },
      disclaimer: 'A prototype page. Every number is invented.',
    },
    parts: [
      { id: 'one', title: 'Where a value sits', sections: [one('scale', 'Scale', 'One to three values on a line of named zones.', SCALE)] },
      { id: 'two', title: 'What happens when', sections: [one('timeline', 'Timeline', 'A dot is a date, a bar is a period, a ring is an estimate.', TIMELINE)] },
      { id: 'three', title: 'What applies to me', sections: [one('flow', 'Flow', 'Questions about rules, each path ending in a fact.', FLOW)] },
      { id: 'four', title: 'Which way it is going', sections: [
        one('line', 'Line chart', 'One or two lines from zero, each named at its end.', LINE),
        one('grid', 'Grid of 100', 'One chance, or the same chance with and without something.', GRID),
      ] },
    ],
  };
}

/** Two cards: a scale to read, and a guess whose answer is drawn on a grid of 100 beside the reader's own number. */
export const DECK = {
  lang: 'en',
  ui: {
    key: 'ludify:prototype:visuals',
    docTitle: 'Prototype: visual cards',
    kicker: 'Prototype · visuals as deck cards',
    title: 'Keeping one {beehive} in town',
    lead: 'Two cards with a visual: one to read, one to play. Every number is invented.',
  },
  worlds: [{
    id: 'winter',
    title: 'Getting through winter',
    tease: 'A scale to read, then a guess answered on a grid of 100.',
    mins: 1,
    cards: [
      {
        type: 'info',
        tag: { source: 'official' },
        h: 'Weigh the hive in October',
        p: ['The bees live on their own honey until spring. What the hive weighs says whether to feed.'],
        visual: { ...SCALE, title: 'A first-year hive is 4 kg short of enough' },
        src: 'https://example.org/bee-guide',
      },
      {
        type: 'guess',
        h: 'Of 100 first-year hives that weren’t fed in autumn, how many don’t reach spring?',
        min: 0, max: 100, step: 1, start: 50, answer: 28, tol: 5, fmt: '{v} of 100',
        why: 'More than one in four. Feeding in autumn halves it, to 14 of 100.',
        visual: { type: 'grid', title: 'First-year hives that don’t reach spring', items: [{ l: 'what happens, not fed', n: 28 }] },
        src: 'https://example.org/hive-register',
      },
    ],
    recap: ['Under 26 kg in October, feed.', '28 of 100 unfed first hives are lost; 14 of 100 fed ones.'],
  }],
};

/** What the switcher says beside each view, and the questions a reader could answer from that level alone.
 * Each level gets different questions, so answering one level's doesn't give away the next. */
export const VIEWS = [
  {
    id: 'a', name: 'Today', about: 'Level 1 of 3. As a brief is drawn today: text, lists, tables, bars and a stacked bar. About what “more tables and text” would give.',
    ask: [
      { q: 'You have one hive, 3 m from a neighbour’s window, behind a 2 m hedge. Do you need a permit?', a: 'No. One or two hives closer than 5 m need no permit when a hedge or fence 2 m high stands in between. Register by 1 October.' },
      { q: 'In which month is a first-year colony at its biggest, and how big?', a: 'July, at about 26,000 bees.' },
    ],
  },
  {
    id: 'b', name: 'With visuals', about: 'Level 2 of 3. The same text, with a new visual where a table or a list stood. About what “whatever fits best” would give.',
    ask: [
      { q: 'A hive weighs 22 kg in October. What should you do, and how far is it from enough?', a: 'Top up: it is in the 20 to 26 kg zone, 4 kg short of “enough for winter”.' },
      { q: 'What comes between the bees arriving and the first harvest, and how long does it last?', a: 'The colony builds up, from May to July: about three months, with a look inside every 7 to 10 days.' },
    ],
  },
  {
    id: 'c', name: 'Visuals lead', about: 'Level 3 of 3. One visual per section, its point in the title, almost no other text. About what “more charts” would give.',
    ask: [
      { q: 'Of 100 first-year hives, how many are lost when fed in autumn, and how many when not?', a: '14 of 100 fed, 28 of 100 not fed.' },
      { q: 'You want three hives. What do the rules ask?', a: 'A permit (€40) and an inspection every year, whatever the distance.' },
    ],
  },
  {
    id: 'e', name: 'Visuals lead + text', about: 'Level 3 again, with each section’s text under its visual, always there. The title still says what you are looking at; the button at the bottom right jumps to the next section.',
    ask: [
      { q: 'From the visual alone: what does the hive with its frames cost?', a: '€180, the largest slice of the €475.' },
      { q: 'Why is there little honey before the second summer? (This one is in the text.)', a: 'A first-year colony starts in April and never catches up that year; fewer bees bring in less nectar.' },
    ],
  },
  { id: 'g', name: 'The five visuals', about: 'Each new visual on its own, in the research’s order: scale, timeline, flow, line chart, grid of 100. Try both widths and both themes.', ask: [] },
  { id: 'd', name: 'Deck cards', about: 'Two of them as deck cards: a scale to read, then a guess. Lock a guess in to see it drawn beside the real number.', ask: [] },
];

export const docData = (id: string): { brief: unknown; deck: unknown } =>
  (id === 'd' ? { brief: null, deck: DECK } : { brief: id === 'g' ? gallery() : brief(id as Level), deck: { ui: {}, worlds: [] } });
