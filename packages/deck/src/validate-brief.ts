// validateBrief checks a model-written brief against brief.schema.json and the rules a schema can't
// express, and says what's wrong in plain sentences the model can act on. Like validateDeck, it
// never runs the brief's text and needs no generated code.
import { Validator, type OutputUnit } from '@cfworker/json-schema';
import schema from '../brief.schema.json' with { type: 'json' };
import { markIds } from './markdown.ts';
import { bytes, describer, isHttpsUrl, isObject, langRepeats, pointer, sentences, type Node, type Place } from './schema-errors.ts';

export const MAX_BRIEF_BYTES = 96 * 1024;
export const MAX_PILLS = 5;
export const TOPIC_PARTS = { min: 3, max: 6 };
/** The most a brief holds at each depth. */
export const CEILINGS = { quick: { sections: 12, callouts: 3 }, thorough: { sections: 30, callouts: 6 } };

export type BriefResult = { ok: boolean; errors: string[]; brief: Brief | null };

// The shape after validation; the schema is the full contract.
export type Block = { type: string; [field: string]: unknown };
export type Source = { label: string; url?: string; type: string };
export type Section = { id: string; title: string; short: string; lede?: string; blocks: Block[]; src?: Source[] };
export type Part = { id: string; title: string; intro?: string; sections: Section[] };
export type Hero = { kicker?: string; title: string; lead: string; facts?: { v: string; l: string }[]; disclaimer: string };
export type Brief = {
  lang: string; depth: keyof typeof CEILINGS; ui?: Record<string, unknown>;
  pills?: Record<string, { label: string; tone: string }>; hero: Hero; parts: Part[];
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
const frame = new Validator(outline as never, '2020-12', false);
const blockTypes = new Map((defs.block.oneOf as Node[]).map(entry => [
  (entry.properties!.type as { const: string }).const,
  { entry, validator: new Validator({ ...entry, $defs: schema.$defs } as never, '2020-12', false) },
]));
export const BLOCK_TYPES = [...blockTypes.keys()];
const typeList = `one of ${BLOCK_TYPES.join(', ')}`;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const items = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// What an entry of each list is called in an error; any other list has items.
const ENTRY: Record<string, string> = { parts: 'part', sections: 'section', blocks: 'block', src: 'source', facts: 'key fact', rows: 'row', dims: 'dimension', options: 'option', points: 'point' };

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
  return { where, field, desc, depth: path.length, unknown: "isn't a field here" };
}

const says = (errors: OutputUnit[], root: Node, where: string, whole: string) => sentences(errors, path => locate(root, path, where), whole);

// Rules of one block type that its schema entry can't express. Only run on a block that already
// matches its entry. A type with nothing to add has no line here. `pills` are the brief's own ids.
type Scored = { id: string; scores: Obj; points: [string, string][]; src: string };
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
};

function blockErrors(b: unknown, where: string, pills: string[]): string[] {
  if (!isObject(b)) return [`${where}: a block must be an object with a \`type\`, ${typeList}.`];
  if (b.type === undefined) return [`${where}: \`type\` is missing; add ${typeList}.`];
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

// ---------- structure ----------

// "Decisions for you" and Limits close the brief. They are the brief's own words on what it found,
// so neither needs a source; every other section does.
const CLOSING = ['decisions', 'limits'];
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
      errors.push(`part ${i + 1}: \`decisions\` and \`limits\` need a closing part of their own; move the other sections to an earlier part.`);
  });

  const seen = new Map<unknown, string>();
  for (const { section: { id }, where } of all) {
    if (typeof id !== 'string') continue;
    if (seen.has(id)) errors.push(`${where}: \`id\` "${id}" is already used by ${seen.get(id)}; give each section its own id.`);
    else seen.set(id, where);
  }

  const at = (id: string) => all.findIndex(x => x.section.id === id);
  const limits = at('limits'), decisions = at('decisions'), last = all.length - 1;
  if (limits < 0) errors.push("The brief has no limits section; end it with a closing part whose last section has `id: \"limits\"` and says what the research can't tell the reader.");
  else if (limits !== last) errors.push(`${all[limits].where}: \`limits\` must be the brief's last section; move it to the end.`);
  else if (decisions >= 0 && decisions !== last - 1) errors.push(`${all[decisions].where}: \`decisions\` must come right before \`limits\`; move it there.`);
  return errors;
}

function ceilingRules(depth: unknown, sections: number, callouts: number): string[] {
  if (depth !== 'quick' && depth !== 'thorough') return [];
  const most = CEILINGS[depth], errors: string[] = [];
  if (sections > most.sections) errors.push(`The brief has ${sections} sections; a ${depth} brief holds ${most.sections} at most, so cut or merge ${sections - most.sections}.`);
  if (callouts > most.callouts) errors.push(`The brief has ${callouts} callouts; a ${depth} brief holds ${most.callouts} at most, so turn ${callouts - most.callouts} into plain text.`);
  return errors;
}

function sourceRules({ section, where }: At): string[] {
  const src = items(section.src), errors: string[] = [];
  if (!isClosing(section) && (section.src === undefined || (Array.isArray(section.src) && src.length === 0)))
    errors.push(`${where}: \`src\` is missing; add ${describe(defs.section.properties!.src)}.`);
  src.forEach((s, i) => {
    if (!isObject(s)) return;
    const at = `${where}, source ${i + 1}`, shape = new RegExp(defs.source.properties!.url.pattern as string);
    if (s.url === undefined && s.type !== undefined && s.type !== 'notes') errors.push(`${at}: \`url\` is missing; add an https URL, or use type "notes" for a fact from the user's notes.`);
    // A URL that fails the schema's pattern is already reported.
    else if (typeof s.url === 'string' && shape.test(s.url) && !isHttpsUrl(s.url)) errors.push(`${at}: \`url\` must be an https URL.`);
  });
  return errors;
}

// ---------- the check ----------

const SHAPE = 'a JSON object with `lang`, `depth`, `hero` and `parts`';
const fail = (error: string): BriefResult => ({ ok: false, errors: [error], brief: null });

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
  for (const e of frame.validate(input).errors) {
    const [head, p, key, s] = pointer(e.instanceLocation);
    const place = head === 'parts' && p !== undefined ? (key === 'sections' && s !== undefined ? `${p}.${s}` : p) : null;
    const errs = says([e], schema as unknown as Node, 'brief', `The brief must be ${SHAPE}.`);
    if (place === null) whole.push(...errs);
    else byPlace.set(place, [...(byPlace.get(place) ?? []), ...errs]);
  }
  if (typeof input.lang === 'string' && langRepeats(input.lang))
    whole.push(`brief: \`lang\` must be ${describe(schema.properties.lang as Node)}, with no variant or extension used twice.`);
  const pills = isObject(input.pills) ? input.pills : {};
  whole.push(...pillRules(pills));
  const known = [...Object.keys(pills), ...MARKERS];
  whole.push(...markErrors(input.hero, known, 'hero'));

  const parts = items(input.parts).map(p => (isObject(p) ? { ...p, sections: items(p.sections) } : { sections: [] }) as Obj & { sections: unknown[] });
  const inside: string[] = [], all: At[] = [];
  let callouts = 0;
  parts.forEach((part, pi) => {
    inside.push(...(byPlace.get(String(pi)) ?? []), ...markErrors([part.title, part.intro], known, `part ${pi + 1}`));
    part.sections.forEach((s, si) => {
      const section = isObject(s) ? s : {}, where = `part ${pi + 1}, section ${si + 1}`, at = { section, where };
      all.push(at);
      inside.push(...(byPlace.get(`${pi}.${si}`) ?? []), ...markErrors([section.title, section.lede], known, where));
      items(section.blocks).forEach((b, bi) => {
        const here = `${where}, block ${bi + 1}`;
        if (isObject(b) && b.type === 'callout') callouts++;
        const errs = blockErrors(b, here, Object.keys(pills));
        inside.push(...(errs.length ? errs : markErrors(b, known, here)));
      });
      if (isObject(s)) inside.push(...sourceRules(at));
    });
  });

  // With no list of parts there is no structure to speak of; the frame already says so.
  const structure = Array.isArray(input.parts) ? [...structureRules(parts, all), ...ceilingRules(input.depth, all.length, callouts)] : [];
  const errors = [...new Set([...whole, ...structure, ...inside])];
  return errors.length ? { ok: false, errors, brief: null } : { ok: true, errors, brief: input as unknown as Brief };
}
