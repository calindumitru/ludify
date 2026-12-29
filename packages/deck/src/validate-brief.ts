// validateBrief checks a model-written brief against brief.schema.json and the rules a schema can't
// express, and says what's wrong in plain sentences the model can act on. Like validateDeck, it
// never runs the brief's text and needs no generated code. A partly broken brief comes back without
// its broken blocks, with `skipped` naming what is missing; a broken frame gives no brief.
import { Validator, type OutputUnit } from '@cfworker/json-schema';
import schema from '../brief.schema.json' with { type: 'json' };
import { compile, cycleIn } from './formula.ts';
import { markIds } from './markdown.ts';
import { bytes, describer, isHttpsUrl, isObject, langRepeats, missingKey, pointer, sentences, type Node, type Place } from './schema-errors.ts';

export const MAX_BRIEF_BYTES = 96 * 1024;
export const MAX_PILLS = 5;
export const TOPIC_PARTS = { min: 3, max: 6 };
/** The most a brief holds at each depth. */
export const CEILINGS = { quick: { sections: 12, callouts: 3 }, thorough: { sections: 30, callouts: 6 } };

// `brief` is what can be shown, so it's there with `ok: false` too, unless the frame is broken.
export type BriefResult = { ok: boolean; errors: string[]; brief: Brief | null };

// The shape after validation; the schema is the full contract.
export type Block = { type: string; [field: string]: unknown };
export type Source = { label: string; url?: string; type: string };
export type Section = { id: string; title: string; short: string; lede?: string; blocks: Block[]; src?: Source[] };
export type Part = { id: string; title: string; intro?: string; sections: Section[] };
export type Answer = { text: string; sure: 'low' | 'medium' | 'high'; changes?: string; fallback?: string };
/** What the reader marked in the deck before this brief, and the section that goes deepest on it. */
export type Wanted = { l: string; section: string };
export type Hero = { kicker?: string; title: string; lead: string; answer: Answer; disclaimer: string };
// A section that is missing, or is missing something: its place in the brief as written, and its name
// if it has one. Why goes to the model, never to the page.
export type LeftOut = { part: number; section: number; name?: string; missing: ('section' | 'content' | 'sources')[] };
export type Brief = {
  lang: string; depth: keyof typeof CEILINGS; ui?: Record<string, unknown>;
  pills?: Record<string, { label: string; tone: string }>; hero: Hero; wanted?: Wanted[]; parts: Part[];
  /** Only on a partly broken brief; not a field a model can send. */
  skipped?: LeftOut[];
};

type Obj = Record<string, unknown>;
const defs = schema.$defs as unknown as Record<string, Node>;
const describe = describer(defs);
const deref = (node?: Node): Node | undefined => (node?.$ref ? deref(defs[node.$ref.replace('#/$defs/', '')]) : node);

// The frame (everything but the blocks) comes from a copy of the schema whose blocks are left open;
// each block is then checked on its own against the entry its type names, so an error says which
// block it is and what that type needs.
const outline = structuredClone(schema) as unknown as Node & { $defs: Record<string, Node> };
outline.$id = schema.$id.replace(/\.json$/, '.outline.json');
outline.$defs.block = {};
outline.$defs.tabBlock = {};
const frame = new Validator(outline as never, '2020-12', false);
const blockTypes = new Map((defs.block.oneOf as Node[]).map(entry => [
  (entry.properties!.type as { const: string }).const,
  { entry, validator: new Validator({ ...entry, $defs: outline.$defs } as never, '2020-12', false) },
]));
export const BLOCK_TYPES = [...blockTypes.keys()];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const items = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// What an entry of each list is called in an error; any other list has items.
const ENTRY: Record<string, string> = { wanted: 'wanted topic', parts: 'part', sections: 'section', blocks: 'block', src: 'source', rows: 'row', dims: 'dimension', options: 'option', points: 'point', inputs: 'input', presets: 'preset', outputs: 'output', tabs: 'tab', steps: 'step', copy: 'copy text' };

// Where a path into the brief points: list entries make up the place ("part 1, section 2"), object
// keys the field ("hero.title"). An entry that is wrong as a whole is blamed on its list.
function locate(root: Node, path: string[], start: string): Place {
  let node = deref(root), where = start, field = '', desc: string | undefined;
  for (const [i, key] of path.entries()) {
    if (node?.items) {
      if (i === path.length - 1) break;
      const entry = `${ENTRY[field.split('.').at(-1)!] ?? 'item'} ${Number(key) + 1}`;
      where = where === 'brief' ? entry : `${where}, ${entry}`;
      node = deref(node.items as Node);
      if (!node?.items) field = '';
      continue;
    }
    const extra = node?.additionalProperties;
    const child: Node | undefined = node?.properties?.[key] ?? (isObject(extra) ? extra : undefined);
    field = field ? `${field}.${key}` : key;
    desc = describe(child);
    node = deref(child);
  }
  const unknown = where === 'brief' && field === 'hero.facts'
    ? 'gave way to `hero.answer`: say there what the evidence favours, and put the facts in their sections' : "isn't a field here";
  return { where, field, desc, depth: path.length, unknown };
}

const says = (errors: OutputUnit[], root: Node, where: string, whole: string) => sentences(errors, path => locate(root, path, where), whole);

// Rules of one block type that its schema entry can't express. Only run on a block that already
// matches its entry. A type with nothing to add has no line here. `pills` are the brief's own ids.
type Scored = { id: string; scores: Obj; points: [string, string][]; src: string };
type Input = { id: string; min: number; max: number; step: number; value: number; presets?: [string, number][] };
type Output = { id: string; f: string; src: string };
const BLOCK_RULES: Record<string, (b: Block, where: string, pills: string[]) => string[]> = {
  table(b, where) {
    const n = (b.cols as string[]).length, errors: string[] = [];
    const cells = (what: string, row: unknown[]) => {
      if (row.length !== n) errors.push(`${where}: ${what} has ${plural(row.length, 'cell')} for ${plural(n, 'column')}; give one per column, "" for an empty one.`);
    };
    (b.rows as unknown[][]).forEach((row, i) => cells(`row ${i + 1}`, row));
    if (b.total) cells('`total`', b.total as unknown[]);
    for (const i of items(b.num) as number[]) if (i >= n)
      errors.push(`${where}: \`num\` has ${i}, but the table has ${plural(n, 'column')}; use ${n === 1 ? 'index 0' : `indexes from 0 to ${n - 1}`}.`);
    return errors;
  },
  bars: (b, where) => (b.items as { v: number }[]).flatMap(({ v }, i) => (b.max !== undefined && v > (b.max as number)
    ? [`${where}, item ${i + 1}: \`v\` is ${v}, above \`max\` (${b.max}); raise \`max\` or leave it out.`] : [])),
  scale(b, where) {
    const errors: string[] = [], min = b.min as number, max = b.max as number, zones = b.zones as { to: number }[];
    if (max <= min) return [`${where}: \`max\` is ${max}, not above \`min\` (${min}).`];
    zones.forEach(({ to }, i) => {
      const from = i ? zones[i - 1].to : min;
      if (to <= from) errors.push(`${where}, zone ${i + 1}: \`to\` is ${to}, not above ${i ? 'the zone before it' : '`min`'} (${from}); give the zones from \`min\` up.`);
    });
    if (zones.at(-1)!.to !== max) errors.push(`${where}: the last zone ends at ${zones.at(-1)!.to}, not at \`max\` (${max}); end it there.`);
    (b.marks as { v: number }[]).forEach(({ v }, i) => {
      if (v < min || v > max) errors.push(`${where}, mark ${i + 1}: \`v\` is ${v}, outside \`min\` to \`max\` (${min} to ${max}); widen the line or drop the mark.`);
    });
    return errors;
  },
  line: (b, where) => (b.lines as { v: (number | null)[] }[]).flatMap(({ v }, i) => [
    ...(v.length !== (b.x as string[]).length ? [`${where}, line ${i + 1}: \`v\` has ${plural(v.length, 'number')} for ${plural((b.x as string[]).length, 'moment')} in \`x\`; give one per moment, null for none.`] : []),
    ...(v.filter(n => n !== null).length < 2 ? [`${where}, line ${i + 1}: \`v\` needs at least 2 numbers to make a line.`] : []),
  ]),
  range: (b, where) => (b.items as { lo: number; hi: number }[]).flatMap(({ lo, hi }, i) => (lo > hi
    ? [`${where}, item ${i + 1}: \`lo\` is ${lo}, above \`hi\` (${hi}); swap them.`] : [])),
  compare(b, where, pills) {
    const errors: string[] = [], dims = b.dims as { id: string }[], options = b.options as Scored[];
    const unique = (list: { id: string }[], what: string) => list.forEach(({ id }, i) => {
      const first = list.findIndex(x => x.id === id);
      if (first < i) errors.push(`${where}, ${what} ${i + 1}: \`id\` "${id}" is already used by ${what} ${first + 1}; give each its own.`);
    });
    unique(dims, 'dimension');
    unique(options, 'option');
    const ids = [...new Set(dims.map(d => d.id))];
    options.forEach((o, i) => {
      const at = `${where}, option ${i + 1}`;
      for (const id of ids) if (!Object.hasOwn(o.scores, id)) errors.push(`${at}: \`scores.${id}\` is missing; add ${describe(defs.score)}.`);
      for (const id of Object.keys(o.scores)) if (!ids.includes(id)) errors.push(`${at}: \`scores.${id}\` isn't one of the dimensions (${ids.join(', ')}); remove it or add it to \`dims\`.`);
      o.points.forEach(([pill], p) => {
        if (!pills.includes(pill)) errors.push(`${at}, point ${p + 1}: \`${pill}\` isn't a pill of this brief; add it to \`pills\`${pills.length ? ` or use one of ${pills.join(', ')}` : ''}.`);
      });
      if (!isHttpsUrl(o.src)) errors.push(`${at}: \`src\` must be an https URL.`);
    });
    return errors;
  },
  calc(b, where) {
    const errors: string[] = [], inputs = b.inputs as Input[], outputs = b.outputs as Output[], places = new Map<string, string>();
    const add = (id: string, place: string) => {
      if (places.has(id)) errors.push(`${where}, ${place}: \`id\` "${id}" is already used by ${places.get(id)}; give each input and output its own.`);
      else places.set(id, place);
    };
    inputs.forEach(({ id, min, max, step, value, presets = [] }, i) => {
      const at = `${where}, input ${i + 1}`;
      add(id, `input ${i + 1}`);
      if (min >= max) { errors.push(`${at}: \`min\` is ${min}, not below \`max\` (${max}); give the slider room to move.`); return; }
      // The slider stops only at min, min + step and so on; any other number would turn into the nearest of those.
      const fits = (what: string, v: number) => {
        const steps = (v - min) / step;
        if (v < min || v > max) errors.push(`${at}: ${what} is ${v}, outside ${min} to ${max}; move it inside or widen \`min\` and \`max\`.`);
        else if (Math.abs(steps - Math.round(steps)) > 1e-6) errors.push(`${at}: ${what} is ${v}, which steps of ${step} from ${min} don't reach; change it or \`step\`.`);
      };
      fits('`value`', value);
      presets.forEach(([, v], p) => fits(`preset ${p + 1}`, v));
    });
    outputs.forEach(({ id }, i) => add(id, `output ${i + 1}`));
    const uses = new Map<string, string[]>();
    outputs.forEach(({ id, f, src }, i) => {
      const at = `${where}, output ${i + 1}`;
      try {
        const { names } = compile(f);
        if (places.get(id) === `output ${i + 1}`) uses.set(id, names); // not a repeated id
        for (const n of names) if (!places.has(n)) errors.push(`${at}: \`f\` uses \`${n}\`, which isn't an input or output of this block; use one of ${[...places.keys()].slice(0, 12).join(', ')}, or add it to \`inputs\`.`);
      } catch (e) { errors.push(`${at}: \`f\` ${(e as Error).message}.`); }
      if (!isHttpsUrl(src)) errors.push(`${at}: \`src\` must be an https URL.`);
    });
    const cycle = cycleIn(uses);
    if (cycle) errors.push(`${where}, ${places.get(cycle[0])}: \`f\` goes round in a circle (${cycle.join(' → ')}); work one of them out from the inputs alone.`);
    return errors;
  },
};

function blockErrors(b: unknown, where: string, pills: string[], inTab: boolean): string[] {
  const typeList = `one of ${BLOCK_TYPES.filter(t => !inTab || !['tabs', 'plan'].includes(t)).join(', ')}`;
  if (!isObject(b)) return [`${where}: a block must be an object with a \`type\`, ${typeList}.`];
  if (b.type === undefined) return [`${where}: \`type\` is missing; add ${typeList}.`];
  if (inTab && b.type === 'tabs') return [`${where}: a tab can't hold more tabs; put these blocks straight in the tab, or make each of these a tab of the outer block.`];
  if (inTab && b.type === 'plan') return [`${where}: a tab can't hold the action plan; put it straight in the \`plan\` section.`];
  const known = blockTypes.get(b.type as string);
  if (!known) return [`${where}: \`type\` is ${JSON.stringify(b.type)}, which isn't a block type; use ${typeList}.`];
  const errors = says(known.validator.validate(b).errors, known.entry, where, `${where}: a block must be an object.`);
  return errors.length || !Object.hasOwn(BLOCK_RULES, b.type as string) ? errors : BLOCK_RULES[b.type as string](b as Block, where, pills);
}

// ---------- pills ----------

/** The two inline markers for an estimate the model made itself; the other {{…}} are pills. */
export const MARKERS = ['judgment', 'scenario'];

function pillRules(pills: Obj): string[] {
  const errors: string[] = [], ids = Object.keys(pills);
  if (ids.length > MAX_PILLS) errors.push(`The brief has ${ids.length} pills; it can have ${MAX_PILLS} at most, so drop ${ids.length - MAX_PILLS}.`);
  for (const id of ids) {
    if (MARKERS.includes(id)) errors.push(`brief: the pill id \`${id}\` is one of the two estimate markers; rename the pill.`);
    else if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) errors.push(`brief: the pill id \`${id}\` must be lowercase letters, digits and dashes; rename the pill.`);
  }
  return errors;
}

// The fields that aren't Markdown-lite, so a {{…}} in them means nothing.
const NOT_TEXT = new Set(['id', 'type', 'tone', 'short', 'url', 'src']);
const marksIn = (v: unknown): string[] =>
  typeof v === 'string' ? markIds(v)
    : Array.isArray(v) ? v.flatMap(marksIn)
      : isObject(v) ? Object.entries(v).flatMap(([k, x]) => (NOT_TEXT.has(k) ? [] : marksIn(x)))
        : [];

function markErrors(v: unknown, known: string[], where: string): string[] {
  return [...new Set(marksIn(v))].filter(id => !known.includes(id))
    .map(id => `${where}: \`{{${id}}}\` isn't a pill of this brief; add \`${id}\` to \`pills\` or use one of ${known.join(', ')}.`);
}

// ---------- the action plan ----------

const isPlan = (b: unknown): b is Obj => isObject(b) && b.type === 'plan';

// What the schema can't say of a step. A date is honest about where it comes from: the step's source,
// or a marker saying it's an estimate. An order is data, {"after": 2}, so no language has to be read.
function stepRules(s: { when?: string | { after: number }; src?: string }, before: number, known: string[], where: string): string[] {
  const errors = markErrors(s, known, where), { when, src } = s;
  if (src !== undefined && !isHttpsUrl(src)) errors.push(`${where}: \`src\` must be an https URL.`);
  if (typeof when === 'object') {
    if (when.after > before) errors.push(`${where}: \`when.after\` is ${when.after}, which isn't a step before this one; ${before ? 'name an earlier step' : 'leave `when` out'} or change the order.`);
  } else if (when !== undefined && src === undefined && !markIds(when).some(id => MARKERS.includes(id)))
    errors.push(`${where}: \`when\` doesn't say where the date comes from; add the step's \`src\` if a rule or an office set it, {{judgment}} or {{scenario}} in \`when\` if you estimated it, or write an order as {"after": <step number>}.`);
  return errors;
}

// A block's errors, what of it can be shown, and whether that is less than was written.
type Checked = { errors: string[]; shown: unknown[]; lost: boolean };

// The plan's errors, and the plan without its broken steps. The steps left close up, so an order
// follows the step it names to its new number, and goes if that step did. Over 12 steps costs nothing.
function checkPlan(b: Obj, where: string, known: string[]): Checked {
  const { entry, validator } = blockTypes.get('plan')!;
  const steps = items(b.steps), errors: string[] = [], byStep = steps.map((): string[] => []);
  let lost = false;
  for (const e of validator.validate(b).errors) {
    const [list, i] = pointer(e.instanceLocation), errs = says([e], entry, where, `${where}: a block must be an object.`);
    if (list === 'steps' && i !== undefined) byStep[Number(i)].push(...errs);
    else {
      errors.push(...errs);
      lost ||= errs.length > 0 && e.keyword !== 'maxItems';
    }
  }
  steps.forEach((s, i) => { if (!byStep[i].length) byStep[i].push(...stepRules(s as Obj, i, known, `${where}, step ${i + 1}`)); });
  errors.push(...byStep.flat());
  const kept = (steps as Obj[]).flatMap((s, i) => (byStep[i].length ? [] : [{ s, n: i + 1 }]));
  const shown = kept.map(({ s }) => {
    if (!isObject(s.when)) return s;
    const { when: { after }, ...rest } = s as Obj & { when: { after: number } }, now = kept.findIndex(k => k.n === after) + 1;
    return { ...rest, ...(now && { when: { after: now } }) };
  });
  lost ||= !shown.length;
  return { errors, shown: lost ? [] : [{ ...b, steps: shown }], lost: lost || shown.length < steps.length };
}

// ---------- a block and what's in it ----------

// A block's errors, and what of it can be shown: tabs without the broken blocks in them and without
// a tab left empty; a plan without its broken steps; any other block whole or not at all.
function checkBlock(b: unknown, where: string, pills: string[], known: string[], inTab = false): Checked {
  if (isPlan(b) && !inTab) return checkPlan(b, where, known);
  const errors = blockErrors(b, where, pills, inTab), whole = errors.length === 0;
  if (inTab || !isObject(b) || b.type !== 'tabs') {
    if (whole) errors.push(...markErrors(b, known, where));
    return { errors, shown: errors.length ? [] : [b], lost: errors.length > 0 };
  }
  const tabs = items(b.tabs).map((tab, i) => {
    const { blocks } = isObject(tab) ? tab : {};
    return { ...tab as Obj, blocks: items(blocks).flatMap((x, j) => {
      const inner = checkBlock(x, `${where}, tab ${i + 1}, block ${j + 1}`, pills, known, true);
      errors.push(...inner.errors);
      return inner.shown;
    }) };
  }).filter(tab => tab.blocks.length);
  return { errors, shown: whole && tabs.length ? [{ ...b, tabs }] : [], lost: errors.length > 0 };
}

/** How many callouts a block is or, for tabs, holds. */
const calloutsIn = (b: unknown): number => (!isObject(b) ? 0 : b.type === 'callout' ? 1
  : b.type === 'tabs' ? items(b.tabs).flatMap(t => items(isObject(t) ? t.blocks : [])).filter(x => isObject(x) && x.type === 'callout').length : 0);

// ---------- structure ----------

// "Decisions for you", the action plan and Limits close the brief. They are the brief's own words on
// what it found, so none needs a source; every other section does.
const CLOSING = ['decisions', 'plan', 'limits'];
const isClosing = (s: unknown) => isObject(s) && CLOSING.includes(s.id as string);

type At = { section: Obj; where: string };

function structureRules(parts: { sections: unknown[] }[], all: At[]): string[] {
  const errors: string[] = [];
  const closing = parts.map(p => p.sections.length > 0 && p.sections.every(isClosing));
  const topics = closing.filter(c => !c).length;
  const { min, max } = TOPIC_PARTS;
  if (topics < min || topics > max)
    errors.push(`The brief has ${plural(topics, 'topic part')}; it needs ${min} to ${max} before the closing part, so ${topics < min ? 'split the topic further' : 'merge some'}.`);
  parts.forEach((p, i) => {
    if (!closing[i] && p.sections.some(isClosing))
      errors.push(`part ${i + 1}: \`decisions\`, \`plan\` and \`limits\` need a closing part of their own; move the other sections to an earlier part.`);
  });

  const at = (id: string) => all.findIndex(x => x.section.id === id);
  const limits = at('limits'), decisions = at('decisions'), plan = at('plan'), last = all.length - 1;
  if (limits < 0) errors.push("The brief has no limits section; end it with a closing part whose last section has `id: \"limits\"` and says what the research can't tell the reader.");
  else if (limits !== last) errors.push(`${all[limits].where}: \`limits\` must be the brief's last section; move it to the end.`);
  else {
    if (decisions >= 0 && plan < 0) errors.push(`${all[decisions].where}: \`decisions\` needs an action plan after it; add a section with \`id: "plan"\` and one \`plan\` block between \`decisions\` and \`limits\`.`);
    if (plan >= 0 && decisions < 0) errors.push(`${all[plan].where}: \`plan\` comes only after \`decisions\`; add that section before it, or remove \`plan\` if the user isn't deciding anything.`);
    if (plan >= 0 && plan !== last - 1) errors.push(`${all[plan].where}: \`plan\` must come right before \`limits\`; move it there.`);
    else if (plan >= 0 && decisions >= 0 && decisions !== last - 2) errors.push(`${all[decisions].where}: \`decisions\` must come right before \`plan\`; move it there.`);
  }
  return errors;
}

// The sections whose id an earlier one already has, each with its error.
function repeatedIds(all: At[]): Map<Obj, string> {
  const errors = new Map<Obj, string>(), seen = new Map<string, string>();
  for (const { section, where } of all) {
    const { id } = section;
    if (typeof id !== 'string') continue;
    if (seen.has(id)) errors.set(section, `${where}: \`id\` "${id}" is already used by ${seen.get(id)}; give each section its own id.`);
    else seen.set(id, where);
  }
  return errors;
}

function ceilingRules(depth: unknown, sections: number, callouts: number): string[] {
  if (depth !== 'quick' && depth !== 'thorough') return [];
  const most = CEILINGS[depth], errors: string[] = [];
  if (sections > most.sections) errors.push(`The brief has ${sections} sections; a ${depth} brief holds ${most.sections} at most, so cut or merge ${sections - most.sections}.`);
  if (callouts > most.callouts) errors.push(`The brief has ${callouts} callouts; a ${depth} brief holds ${most.callouts} at most, so turn ${callouts - most.callouts} into plain text.`);
  return errors;
}

const needsSource = ({ section }: At) => !isClosing(section) && (section.src === undefined || (Array.isArray(section.src) && section.src.length === 0));

function sourceErrors(s: unknown, at: string): string[] {
  if (!isObject(s)) return [];
  const shape = new RegExp(defs.source.properties!.url.pattern as string);
  if (s.url === undefined && s.type !== undefined && s.type !== 'notes') return [`${at}: \`url\` is missing; add an https URL, or use type "notes" for a fact from the user's notes.`];
  // A URL that fails the schema's pattern is already reported.
  return typeof s.url === 'string' && shape.test(s.url) && !isHttpsUrl(s.url) ? [`${at}: \`url\` must be an https URL.`] : [];
}

// ---------- repairs ----------

/** `ui` without the strings that are wrong, so the English fills in; `bad` holds their paths. */
function goodUi(ui: unknown, bad: string[][]): Obj | undefined {
  if (!isObject(ui)) return undefined;
  const out = structuredClone(ui);
  for (const path of bad) {
    const map = path.slice(0, -1).reduce<unknown>((o, k) => (isObject(o) ? o[k] : undefined), out);
    if (isObject(map)) delete map[path.at(-1)!];
  }
  return out;
}

/** The pills, each broken one kept readable: its id stands in for a label, no colour for a tone. */
const goodPills = (pills: Obj, bad: Set<string>) => Object.fromEntries(Object.entries(pills).map(([id, p]) => {
  if (!bad.has(id)) return [id, p];
  const { label, tone } = isObject(p) ? p : {};
  return [id, { label: typeof label === 'string' && label ? label : id, tone: (defs.pill.properties!.tone.enum as unknown[]).includes(tone) ? tone : 'unknown' }];
})) as Brief['pills'];

// ---------- the check ----------

const SHAPE = 'a JSON object with `lang`, `depth`, `hero` and `parts`';
const fail = (error: string): BriefResult => ({ ok: false, errors: [error], brief: null });

/** The id of every section as the model wrote it, broken or not: a deck's card may name any of them.
 * Null when a section's id can't be read, because a card may mean that one. */
export function sectionIds(json: unknown): Set<string> | null {
  let brief = json;
  if (typeof json === 'string') try { brief = JSON.parse(json); } catch { return null; }
  const ids = items(isObject(brief) && brief.parts).flatMap(p => (isObject(p) && Array.isArray(p.sections) ? p.sections : [null])).map(s => (isObject(s) ? s.id : null));
  return ids.length && ids.every(id => typeof id === 'string') ? new Set(ids as string[]) : null;
}

// Never throws: whatever the input, the caller gets a result to show the model.
export function validateBrief(json: unknown): BriefResult {
  try {
    return check(json);
  } catch (e) {
    return fail(`The brief couldn't be checked (${(e as Error)?.message ?? e}); send it again as ${SHAPE}.`);
  }
}

function check(json: unknown): BriefResult {
  let text: string;
  try { text = typeof json === 'string' ? json : JSON.stringify(json) ?? ''; } catch { return fail('The brief must be JSON data.'); }
  const size = bytes(text);
  if (size > MAX_BRIEF_BYTES)
    return fail(`The brief is ${size.toLocaleString('en')} bytes; the limit is ${MAX_BRIEF_BYTES.toLocaleString('en')} (96 KB), so shorten it.`);
  let input: unknown;
  try { input = JSON.parse(text === '' ? 'null' : text); } catch (e) { return fail(`The brief isn't valid JSON: ${(e as Error).message}.`); }
  if (!isObject(input)) return fail(`The brief must be ${SHAPE}.`);

  // The frame's errors, kept by the part and section they belong to, so the list reads in the
  // brief's order.
  const whole: string[] = [], byPlace = new Map<string, string[]>();
  // What those errors cost: the whole brief (the hero or a part), or a field of a section or `ui`,
  // or a pill. `faults` holds a section's broken fields, a source as "src.<index>".
  let broken = false;
  const faults = new Map<string, Set<string>>(), badUi: string[][] = [], badPills = new Set<string>(), badWanted = new Set<number>();
  for (const e of frame.validate(input).errors) {
    const path = pointer(e.instanceLocation), missing = missingKey(e);
    const [head, p, key, s] = path;
    const place = head === 'parts' && p !== undefined ? (key === 'sections' && s !== undefined ? `${p}.${s}` : p) : null;
    const errs = says([e], schema as unknown as Node, 'brief', `The brief must be ${SHAPE}.`);
    if (place === null) whole.push(...errs);
    else byPlace.set(place, [...(byPlace.get(place) ?? []), ...errs]);

    const at = missing ? [...path, missing] : path;
    if (errs.length === 0) continue; // it only says that something under it failed
    if (head === 'ui') badUi.push(path.slice(1));
    else if (head === 'pills') badPills.add(p);
    else if (e.keyword === 'false') continue; // an unknown field is never drawn
    else if (head === 'wanted') badWanted.add(Number(p));
    else if (place?.includes('.')) faults.set(place, (faults.get(place) ?? new Set()).add(at[4] === 'src' && at[5] ? `src.${at[5]}` : at[4] ?? 'section'));
    else if (at[0] === 'hero' || at[0] === 'parts') broken = true;
  }
  if (typeof input.lang === 'string' && langRepeats(input.lang))
    whole.push(`brief: \`lang\` must be ${describe(schema.properties.lang as Node)}, with no variant or extension used twice.`);
  const pills = isObject(input.pills) ? input.pills : {};
  whole.push(...pillRules(pills));
  const known = [...Object.keys(pills), ...MARKERS];
  const heroMarks = markErrors(input.hero, known, 'hero');
  whole.push(...heroMarks);

  const parts = items(input.parts).map(p => (isObject(p) ? { ...p, sections: items(p.sections) } : { sections: [] }) as Obj & { sections: unknown[] });
  const inside: string[] = [], all: At[] = parts.flatMap((part, pi) => part.sections.map((s, si) => ({ section: isObject(s) ? s : {}, where: `part ${pi + 1}, section ${si + 1}` })));
  const repeated = repeatedIds(all);
  items(input.wanted).forEach((x, i) => {
    if (badWanted.has(i) || all.some(({ section }) => section.id === (x as Wanted).section)) return;
    whole.push(`wanted topic ${i + 1}: \`section\` is "${(x as Wanted).section}", which isn't a section of this brief; use a section's \`id\`.`);
  });
  const kept: Part[] = [], skipped: LeftOut[] = [];
  let callouts = 0, next = 0;
  parts.forEach((part, pi) => {
    const partMarks = markErrors([part.title, part.intro], known, `part ${pi + 1}`), sections: Section[] = [];
    if (partMarks.length) broken = true;
    inside.push(...(byPlace.get(String(pi)) ?? []), ...partMarks);
    part.sections.forEach((s, si) => {
      const at = all[next++], { section, where } = at, bad = faults.get(`${pi}.${si}`) ?? new Set();
      inside.push(...(byPlace.get(`${pi}.${si}`) ?? []));
      for (const field of ['title', 'lede']) {
        const errs = markErrors(section[field], known, where);
        if (errs.length) bad.add(field);
        inside.push(...errs);
      }
      let lost = false; // a block, one in a tab, or a step
      const blocks = items(section.blocks).flatMap((b, bi) => {
        const { errors: errs, shown, lost: less } = checkBlock(b, `${where}, block ${bi + 1}`, Object.keys(pills), known);
        callouts += calloutsIn(b);
        const extra = !isPlan(b) ? '' : section.id !== 'plan' ? 'a `plan` block goes only in the `plan` section; move it there, or use `steps` for how one thing is done'
          : items(section.blocks).findIndex(isPlan) < bi ? 'the brief already has its `plan` block; put every step in that one' : '';
        if (extra) errs.unshift(`${where}, block ${bi + 1}: ${extra}.`);
        inside.push(...errs);
        lost ||= less || extra !== '';
        return extra ? [] : shown;
      });
      if (section.id === 'plan' && blocks.length && !items(section.blocks).some(isPlan)) {
        inside.push(`${where}: the \`plan\` section has no \`plan\` block; add {"type": "plan", "steps"} with ${describe((blockTypes.get('plan')!.entry.properties!).steps)}.`);
        lost = true;
      }
      if (isObject(s) && needsSource(at)) {
        inside.push(`${where}: \`src\` is missing; add ${describe(defs.section.properties!.src)}.`);
        bad.add('src');
      }
      const src = items(section.src).filter((x, i) => {
        const errs = sourceErrors(x, `${where}, source ${i + 1}`);
        inside.push(...errs);
        return errs.length === 0 && !bad.has(`src.${i}`);
      });

      const gone = blocks.length === 0 || repeated.has(section) || ['section', 'id', 'title', 'short'].some(f => bad.has(f));
      const missing: LeftOut['missing'] = gone ? ['section'] : [
        ...(bad.has('lede') || lost ? ['content' as const] : []),
        ...(bad.has('src') || src.length < items(section.src).length ? ['sources' as const] : []),
      ];
      if (missing.length) {
        const name = [bad.has('title') ? '' : section.title, section.short].find(x => typeof x === 'string' && x) as string | undefined;
        skipped.push({ part: pi + 1, section: si + 1, ...(name && { name }), missing });
      }
      if (gone && section.id === 'limits') broken = true;
      const { lede, src: _, ...rest } = section;
      if (!gone) sections.push({ ...rest, ...(lede !== undefined && !bad.has('lede') && { lede }), blocks, ...(section.src !== undefined && { src }) } as Section);
    });
    if (sections.length) kept.push({ ...part, sections } as unknown as Part);
  });

  // With no list of parts there is no structure to speak of; the frame already says so.
  const structure = Array.isArray(input.parts) ? structureRules(parts, all) : [];
  const ceilings = Array.isArray(input.parts) ? ceilingRules(input.depth, all.length, callouts) : [];
  const errors = [...new Set([...whole, ...structure, ...repeated.values(), ...ceilings, ...inside])];
  if (!errors.length) return { ok: true, errors, brief: input as unknown as Brief };
  if (broken || heroMarks.length || structure.length) return { ok: false, errors, brief: null };
  if (kept.every(p => p.sections.every(isClosing))) return { ok: false, errors: [...errors, 'The brief has no valid section before the closing part; fix the sections above.'], brief: null };
  const ui = goodUi(input.ui, badUi);
  // A link to a section that isn't shown is hidden, whether it was never there or was left out.
  const shownIds = new Set(kept.flatMap(p => p.sections.map(s => s.id)));
  const wanted = (items(input.wanted) as Wanted[]).filter((x, i) => !badWanted.has(i) && shownIds.has(x.section));
  const brief = {
    lang: input.lang, depth: input.depth, ...(ui && { ui }), pills: goodPills(pills, badPills), hero: input.hero, ...(wanted.length && { wanted }), parts: kept,
    ...(skipped.length && { skipped }),
  } as Brief;
  return { ok: false, errors, brief };
}
