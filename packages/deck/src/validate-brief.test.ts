import { describe, expect, it } from 'vitest';
import { Ajv2020 } from 'ajv/dist/2020.js';
import deckSchema from '../deck.schema.json' with { type: 'json' };
import schema from '../brief.schema.json' with { type: 'json' };
import brokenBlock from '../fixtures/broken-block-brief.json' with { type: 'json' };
import brokenFrame from '../fixtures/broken-frame-brief.json' with { type: 'json' };
import emptySection from '../fixtures/empty-section-brief.json' with { type: 'json' };
import interactive from '../fixtures/interactive-brief.json' with { type: 'json' };
import quick from '../fixtures/quick-brief.json' with { type: 'json' };
import ro from '../fixtures/ro-brief.json' with { type: 'json' };
import thorough from '../fixtures/thorough-brief.json' with { type: 'json' };
import visuals from '../fixtures/visuals-brief.json' with { type: 'json' };
import { validateBrief } from './validate-brief.ts';

type Json = any; // fixtures are edited freely to break them

// The errors for a copy of the quick fixture (3 topic parts, then `close` with decisions and
// limits) with one thing broken.
const errorsAfter = (edit: (brief: Json) => void, base: Json = quick): string[] => {
  const brief = structuredClone(base);
  edit(brief);
  const result = validateBrief(brief);
  expect(result.ok).toBe(result.errors.length === 0);
  if (result.ok) expect(result.brief).toEqual(brief);
  return result.errors;
};
const block = (b: Json): string[] => errorsAfter(x => { x.parts[0].sections[0].blocks = [b]; });
const section = (id: string) => ({ id, title: 'T', short: 'S', blocks: [{ type: 'p', text: 'x' }], src: [{ label: 'L', url: 'https://example.org/', type: 'study' }] });
const TEXT = 'text (Markdown-lite: **bold**, `code`, [text](https://…), plus {{<pill id>}}, {{judgment}} and {{scenario}})';

describe('valid briefs', () => {
  it.each([['quick', quick], ['thorough', thorough], ['Romanian', ro], ['visuals', visuals], ['interactive', interactive]])('accepts the %s fixture as it is', (_, brief) => {
    expect(validateBrief(brief)).toEqual({ ok: true, errors: [], brief });
  });

  it('reads a brief given as JSON text', () => {
    expect(validateBrief(JSON.stringify(quick)).brief).toEqual(quick);
  });

  it('needs only the frame: no pills, ui, kicker, facts, intro or lede', () => {
    expect(errorsAfter(b => {
      for (const p of b.parts) { delete p.intro; for (const s of p.sections) { delete s.lede; if (s.src) s.blocks = [{ type: 'p', text: 'x' }]; } }
      b.parts[3].sections.shift();
      delete b.pills; delete b.hero.kicker; delete b.hero.facts;
    })).toEqual([]);
  });

  it('is a valid draft 2020-12 schema that another validator agrees with', () => {
    const check = new Ajv2020({ allErrors: true }).compile(schema);
    for (const b of [quick, thorough, ro, visuals, interactive]) expect(check(b), JSON.stringify(check.errors)).toBe(true);
    const bad = structuredClone(quick) as Json;
    bad.parts[0].sections[0].blocks[0].type = 'panels';
    expect(check(bad)).toBe(false);
    const nested = structuredClone(interactive) as Json, tabs = nested.parts[2].sections[0].blocks[0];
    tabs.tabs[0].blocks = [structuredClone(tabs)];
    expect(check(nested)).toBe(false);
  });

  it("takes the same language tags as a deck", () => {
    expect(schema.properties.lang.pattern).toBe(deckSchema.properties.lang.pattern);
    expect(errorsAfter(b => { b.lang = 'english!'; })).toEqual(['brief: `lang` must be the brief\'s language as a BCP 47 tag, such as "en", "ro" or "pt-BR".']);
    expect(errorsAfter(b => { b.lang = 'de-1996-1996'; })).toEqual(['brief: `lang` must be the brief\'s language as a BCP 47 tag, such as "en", "ro" or "pt-BR", with no variant or extension used twice.']);
  });
});

describe('input that is not a brief', () => {
  it('never throws', () => {
    for (const x of [undefined, null, 42, [], '{"lang": "en",', { parts: 3 }, { parts: [null, { sections: [7, { blocks: [null, 3, {}] }] }] }, { hero: [], pills: [], ui: [] }]) {
      const result = validateBrief(x);
      expect(result.ok).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    }
  });

  it('says a brief is an object', () => {
    expect(validateBrief([]).errors).toEqual(['The brief must be a JSON object with `lang`, `depth`, `hero` and `parts`.']);
  });
});

describe('size', () => {
  const padded = (n: number) => { const b = structuredClone(thorough) as Json; b.parts[0].sections[0].blocks[0].text += 'x'.repeat(n - JSON.stringify(b).length); return b; };

  it('fits a 60 KB brief', () => {
    const b = padded(60 * 1024);
    expect(new TextEncoder().encode(JSON.stringify(b)).length).toBeGreaterThanOrEqual(60 * 1024);
    expect(validateBrief(b).ok).toBe(true);
  });

  it('turns down a brief over 96 KB, with its size and the limit', () => {
    expect(validateBrief(padded(100_000)).errors).toEqual([expect.stringMatching(/^The brief is 100,\d{3} bytes; the limit is 98,304 \(96 KB\), so shorten it\.$/)]);
  });
});

describe('the frame', () => {
  it('needs a hero with a title, a lead and a disclaimer', () => {
    expect(errorsAfter(b => { delete b.hero; })).toEqual(['brief: `hero` is missing; add the opening: {"kicker", "title", "lead", "facts", "disclaimer"}.']);
    expect(errorsAfter(b => { delete b.hero.disclaimer; })).toEqual(["brief: `hero.disclaimer` is missing; add text on what the brief is not, such as advice for the reader's own case."]);
    expect(errorsAfter(b => { b.hero.disclaimer = ''; })).toEqual(["brief: `hero.disclaimer` must be text on what the brief is not, such as advice for the reader's own case."]);
  });

  it('takes up to 3 key facts', () => {
    const facts = 'a list of up to 3 key facts, each {"v": the number or the fact, "l": what it is}';
    expect(errorsAfter(b => { b.hero.facts.push({ v: '4', l: 'one too many' }); })).toEqual([`brief: \`hero.facts\` must be ${facts}.`]);
    expect(errorsAfter(b => { delete b.hero.facts[1].l; })).toEqual([`key fact 2: \`l\` is missing; add ${TEXT}.`]);
  });

  it('needs a depth', () => {
    expect(errorsAfter(b => { b.depth = 'deep'; })).toEqual(['brief: `depth` must be "quick" or "thorough", the depth the research was done at.']);
  });

  it('turns down fields it does not know, such as a colour on a part', () => {
    expect(errorsAfter(b => { b.parts[1].c = 'w2'; })).toEqual(["part 2: `c` isn't a field here; remove it."]);
    expect(errorsAfter(b => { b.ui = { next: 'Next' }; })).toEqual(["brief: `ui.next` isn't a field here; remove it."]);
    expect(errorsAfter(b => { b.parts[0].sections[1].blocks[0].style = 'x'; })).toEqual(["part 1, section 2, block 1: `style` isn't a field here; remove it."]);
  });

  it('checks ui strings, down to the source labels', () => {
    expect(errorsAfter(b => { b.ui = { judgment: 7, sources: { study: '<b>Studiu</b>' } }; })).toEqual([
      'brief: `ui.sources.study` must be plain text without HTML tags.',
      'brief: `ui.judgment` must be plain text without HTML tags.',
    ]);
  });
});

describe('parts', () => {
  it('needs 3 to 6 topic parts before the closing part', () => {
    expect(errorsAfter(b => { b.parts.splice(1, 1); })).toEqual(['The brief has 2 topic parts; it needs 3 to 6 before the closing part, so split the topic further.']);
    expect(errorsAfter(b => {
      const extra = [1, 2, 3, 4].map(i => ({ id: `x${i}`, title: 'X', sections: [section(`x${i}`)] }));
      b.parts.splice(3, 0, ...extra);
    })).toEqual(['The brief has 7 topic parts; it needs 3 to 6 before the closing part, so merge some.']);
  });

  it('counts the closing part apart, whether decisions and limits share it or not', () => {
    expect(errorsAfter(b => {
      const [decisions, limits] = b.parts[3].sections;
      b.parts[3] = { id: 'a', title: 'A', sections: [decisions] };
      b.parts.push({ id: 'b', title: 'B', sections: [limits] });
    })).toEqual([]);
  });

  it('keeps topic sections out of the closing part', () => {
    expect(errorsAfter(b => { b.parts[3].sections.unshift(section('extra')); })).toEqual([
      'part 4: `decisions` and `limits` need a closing part of their own; move the other sections to an earlier part.',
    ]);
  });
});

describe('sections', () => {
  it('needs a limits section, as the last one', () => {
    expect(errorsAfter(b => { b.parts[3].sections.pop(); })).toEqual([
      "The brief has no limits section; end it with a closing part whose last section has `id: \"limits\"` and says what the research can't tell the reader.",
    ]);
    expect(errorsAfter(b => { b.parts[3].sections.reverse(); })).toEqual([
      "part 4, section 1: `limits` must be the brief's last section; move it to the end.",
    ]);
  });

  it('puts decisions right before limits', () => {
    expect(errorsAfter(b => { b.parts.unshift({ id: 'first', title: 'F', sections: [b.parts[3].sections.shift()] }); })).toEqual([
      'part 1, section 1: `decisions` must come right before `limits`; move it there.',
    ]);
  });

  it('gives each section its own id', () => {
    expect(errorsAfter(b => { b.parts[2].sections[0].id = 'install'; })).toEqual([
      'part 3, section 1: `id` "install" is already used by part 1, section 1; give each section its own id.',
    ]);
    expect(errorsAfter(b => { b.parts[2].sections[0].id = 'Two Words'; })).toEqual([
      'part 3, section 1: `id` must be a short id of lowercase letters, digits and dashes, unique in the brief.',
    ]);
  });

  it('holds 12 at most on quick and 30 on thorough', () => {
    const fill = (b: Json, n: number) => { const have = b.parts.flatMap((p: Json) => p.sections).length; for (let i = have; i < n; i++) b.parts[0].sections.push(section(`fill-${i}`)); };
    expect(errorsAfter(b => fill(b, 12))).toEqual([]);
    expect(errorsAfter(b => fill(b, 14))).toEqual(['The brief has 14 sections; a quick brief holds 12 at most, so cut or merge 2.']);
    expect(errorsAfter(b => fill(b, 30), thorough)).toEqual([]);
    expect(errorsAfter(b => fill(b, 31), thorough)).toEqual(['The brief has 31 sections; a thorough brief holds 30 at most, so cut or merge 1.']);
  });

  it('needs a title, a short name and blocks', () => {
    expect(errorsAfter(b => { b.parts[1].sections[0] = { id: 'x', src: section('x').src }; })).toEqual([
      `part 2, section 1: \`title\` is missing; add ${TEXT}.`,
      'part 2, section 1: `short` is missing; add 2 or 3 words for the contents, as plain text without HTML tags.',
      'part 2, section 1: `blocks` is missing; add a list of blocks.',
    ]);
  });
});

describe('sources', () => {
  const src = (s: Json) => errorsAfter(b => { b.parts[0].sections[1].src = s; });

  it('are needed on every section but decisions and limits', () => {
    const missing = 'part 1, section 2: `src` is missing; add a list of sources, each {"label", "url", "type"}.';
    expect(src(undefined)).toEqual([missing]);
    expect(src([])).toEqual([missing]);
  });

  it('are https', () => {
    for (const url of ['http://example.org/', 'javascript:alert(1)', 'example.org', 'https://', 'https://exa mple.org/', 'https://[bad/'])
      expect(src([{ label: 'L', url, type: 'study' }]), url).toEqual(['part 1, section 2, source 1: `url` must be an https URL.']);
  });

  it('need a url, unless they are the user\'s notes', () => {
    expect(src([{ label: 'L', type: 'notes' }])).toEqual([]);
    expect(src([{ label: 'L', type: 'test' }])).toEqual(['part 1, section 2, source 1: `url` is missing; add an https URL, or use type "notes" for a fact from the user\'s notes.']);
  });

  it('name their type', () => {
    expect(src([{ label: 'L', url: 'https://example.org/' }, { label: 'L', url: 'https://example.org/', type: 'blog' }])).toEqual([
      'part 1, section 2, source 1: `type` is missing; add one of official, study, test, vendor, notes.',
      'part 1, section 2, source 2: `type` must be one of official, study, test, vendor, notes.',
    ]);
  });
});

describe('pills', () => {
  it('are 5 at most', () => {
    expect(errorsAfter(b => { for (const id of ['a', 'b', 'c']) b.pills[id] = { label: id, tone: 'good' }; })).toEqual(['The brief has 6 pills; it can have 5 at most, so drop 1.']);
  });

  it('have a label and one of the 5 tones', () => {
    expect(errorsAfter(b => { b.pills.good = { tone: 'red' }; })).toEqual([
      'brief: `pills.good.label` is missing; add plain text without HTML tags.',
      'brief: `pills.good.tone` must be one of good, caution, bad, unknown, you.',
    ]);
  });

  it('have an id that can be written as {{id}} and is not one of the two markers', () => {
    expect(errorsAfter(b => { b.pills.judgment = { label: 'x', tone: 'you' }; })).toEqual(['brief: the pill id `judgment` is one of the two estimate markers; rename the pill.']);
    expect(errorsAfter(b => { b.pills['my call'] = { label: 'x', tone: 'you' }; })).toEqual(['brief: the pill id `my call` must be lowercase letters, digits and dashes; rename the pill.']);
  });

  it('exist wherever a text names one', () => {
    const fix = (id: string) => `\`{{${id}}}\` isn't a pill of this brief; add \`${id}\` to \`pills\` or use one of good, depends, you, judgment, scenario.`;
    expect(errorsAfter(b => {
      b.hero.lead += ' {{a}}';
      b.parts[0].intro += ' {{b}}';
      b.parts[0].sections[0].lede += ' {{c}}';
      b.parts[0].sections[0].blocks[1].rows[2][1] += ' {{d}}';
      b.parts[0].sections[0].blocks[2].title += ' {{e}} `{{not-this}}`';
    })).toEqual([`hero: ${fix('a')}`, `part 1: ${fix('b')}`, `part 1, section 1: ${fix('c')}`, `part 1, section 1, block 2: ${fix('d')}`, `part 1, section 1, block 3: ${fix('e')}`]);
  });
});

describe('blocks', () => {
  it('are one of the known types', () => {
    const types = 'p, h, list, steps, table, callout, terms, bars, range, compare, calc, checklist, tabs';
    expect(block({ type: 'panels', items: [] })).toEqual([`part 1, section 1, block 1: \`type\` is "panels", which isn't a block type; use one of ${types}.`]);
    expect(block({ text: 'x' })).toEqual([`part 1, section 1, block 1: \`type\` is missing; add one of ${types}.`]);
    expect(block('text')).toEqual([`part 1, section 1, block 1: a block must be an object with a \`type\`, one of ${types}.`]);
  });

  it('name the field that is wrong, for each type', () => {
    const at = 'part 1, section 1, block 1';
    expect(block({ type: 'p' })).toEqual([`${at}: \`text\` is missing; add ${TEXT}.`]);
    expect(block({ type: 'h', text: 3 })).toEqual([`${at}: \`text\` must be ${TEXT}.`]);
    expect(block({ type: 'list', items: [] })).toEqual([`${at}: \`items\` must be a list of texts.`]);
    expect(block({ type: 'list', items: ['a', 5] })).toEqual([`${at}: \`items\` must be a list of texts.`]);
    expect(block({ type: 'steps', items: [{ t: 'a', d: 'b' }, { t: 'c' }] })).toEqual([`${at}, item 2: \`d\` is missing; add ${TEXT}.`]);
    expect(block({ type: 'terms', items: ['COP'] })).toEqual([`${at}: \`items\` must be a list of terms, each {"t": the term, "d": what it means}.`]);
    expect(block({ type: 'callout', tone: 'red', text: 'x' })).toEqual([`${at}: \`tone\` must be one of tip, warn, key, stop.`]);
  });

  it('keep a table square: every row, the total and num match the columns', () => {
    const at = 'part 1, section 1, block 1';
    const table = (more: Json) => block({ type: 'table', cols: ['a', 'b'], rows: [['1', '2']], ...more });
    expect(table({ num: [1], total: ['x', 'y'], note: 'n' })).toEqual([]);
    expect(table({ rows: [['1', '2'], ['1', '2', '3'], ['1']] })).toEqual([
      `${at}: row 2 has 3 cells for 2 columns; give one per column, "" for an empty one.`,
      `${at}: row 3 has 1 cell for 2 columns; give one per column, "" for an empty one.`,
    ]);
    expect(table({ total: ['x'] })).toEqual([`${at}: \`total\` has 1 cell for 2 columns; give one per column, "" for an empty one.`]);
    expect(table({ num: [2] })).toEqual([`${at}: \`num\` has 2, but the table has 2 columns; use indexes from 0 to 1.`]);
    expect(table({ rows: [['1', 2]] })).toEqual([`${at}, row 1: \`rows\` must be a list of rows, each a list with one string per column.`]);
  });

  it('hold 3 callouts at most on quick and 6 on thorough', () => {
    const add = (n: number) => (b: Json) => { for (let i = 0; i < n; i++) b.parts[0].sections[0].blocks.push({ type: 'callout', tone: 'tip', text: 'x' }); };
    expect(errorsAfter(add(1))).toEqual([]); // the quick fixture has 2, the thorough one 4
    expect(errorsAfter(add(2))).toEqual(['The brief has 4 callouts; a quick brief holds 3 at most, so turn 1 into plain text.']);
    expect(errorsAfter(add(2), thorough)).toEqual([]);
    expect(errorsAfter(add(3), thorough)).toEqual(['The brief has 7 callouts; a thorough brief holds 6 at most, so turn 1 into plain text.']);
  });
});

describe('visual blocks', () => {
  const at = 'part 1, section 1, block 1';
  const LABEL = 'plain text without HTML tags, Markdown or {{…}}';

  it('bars start at 0 and stay inside `max`', () => {
    const bars = (v: Json, more: Json = {}) => block({ type: 'bars', title: 'T', fmt: '{v}%', items: [{ l: 'a', v: 3 }, { l: 'b', v }], ...more });
    expect(bars(0, { max: 100, note: 'n' })).toEqual([]);
    for (const v of [-1, '5', null]) expect(bars(v), String(v)).toEqual([`${at}, item 2: \`v\` must be a number, 0 or more, without its unit.`]);
    expect(bars(undefined)).toEqual([`${at}, item 2: \`v\` is missing; add a number, 0 or more, without its unit.`]);
    expect(bars(12, { max: 10 })).toEqual([`${at}, item 2: \`v\` is 12, above \`max\` (10); raise \`max\` or leave it out.`]);
    expect(bars(1, { max: 0 })).toEqual([`${at}: \`max\` must be the number a full bar stands for, above 0, or left out for the largest value.`]);
    expect(bars(1, { fmt: '%' })).toEqual([`${at}: \`fmt\` must be a number template with {v} or {v:N} (N decimals, 0 to 20), such as "{v} min" or "g = {v:2}".`]);
  });

  it('a range goes from `lo` up to `hi`, between two named ends', () => {
    const range = (item: Json, more: Json = {}) => block({ type: 'range', title: 'T', fmt: '€{v}', ends: ['sale', 'list'], items: [{ l: 'a', lo: -2, hi: 3 }, item], ...more });
    expect(range({ l: 'b', lo: 4, hi: 4 })).toEqual([]);
    expect(range({ l: 'b', lo: 5, hi: 4 })).toEqual([`${at}, item 2: \`lo\` is 5, above \`hi\` (4); swap them.`]);
    expect(range({ l: 'b', lo: '€4', hi: 5 })).toEqual([`${at}, item 2: \`lo\` must be a number without its unit.`]);
    expect(range({ l: 'b {{good}}', lo: 4, hi: 5 })).toEqual([`${at}, item 2: \`l\` must be ${LABEL}.`]);
    expect(range({ l: 'b', lo: 4, hi: 5 }, { ends: ['sale'] })).toEqual([`${at}: \`ends\` must be a list of two names, for the low end and the high end.`]);
  });

  const compare = (edit: (b: Json) => void) => {
    const option = (id: string) => ({ id, name: id, scores: { cost: [4, 'low'], noise: [0, 'high'] }, verdict: 'v', why: 'w', points: [['good', 'p']], src: 'https://example.org/' });
    const b = { type: 'compare', dims: [{ id: 'cost', label: 'Cost' }, { id: 'noise', label: 'Noise' }], options: [option('a'), option('b')] };
    edit(b);
    return block(b);
  };

  it('compare scores every option on every dimension, 0 to 5, with a confidence', () => {
    expect(compare(() => {})).toEqual([]);
    const score = 'a score: [a whole number from 0 to 5, "low", "medium" or "high" for how sure it is]';
    expect(compare(b => { delete b.options[1].scores.noise; })).toEqual([`${at}, option 2: \`scores.noise\` is missing; add ${score}.`]);
    for (const bad of [[6, 'low'], [-1, 'low'], [2.5, 'low'], ['4', 'low'], [4, 'sure'], [4], 4])
      expect(compare(b => { b.options[0].scores.cost = bad; }), JSON.stringify(bad)).toEqual([`${at}, option 1: \`scores.cost\` must be ${score}.`]);
    expect(compare(b => { b.options[0].scores.price = [1, 'low']; })).toEqual([`${at}, option 1: \`scores.price\` isn't one of the dimensions (cost, noise); remove it or add it to \`dims\`.`]);
  });

  it('compare holds 2 to 6 options by 2 to 6 dimensions, each with its own id', () => {
    expect(compare(b => { b.options.pop(); })).toEqual([`${at}: \`options\` must be a list of 2 to 6 options, each {"id", "name", "scores", "verdict", "why", "points", "src"}.`]);
    expect(compare(b => { b.dims = Array.from({ length: 7 }, (_, i) => ({ id: `d${i}`, label: 'D' })); })).toEqual([`${at}: \`dims\` must be a list of 2 to 6 dimensions, each {"id", "label"}.`]);
    expect(compare(b => { b.options[1].id = 'a'; })).toEqual([`${at}, option 2: \`id\` "a" is already used by option 1; give each its own.`]);
    expect(compare(b => { b.dims[1].id = 'cost'; for (const o of b.options) delete o.scores.noise; })).toEqual([`${at}, dimension 2: \`id\` "cost" is already used by dimension 1; give each its own.`]);
  });

  it('compare tags each point with a pill and links an https source', () => {
    expect(compare(b => { b.options[0].points.push(['nope', 'x']); })).toEqual([`${at}, option 1, point 2: \`nope\` isn't a pill of this brief; add it to \`pills\` or use one of good, depends, you.`]);
    expect(compare(b => { b.options[0].points = [['good']]; })).toEqual([`${at}, option 1: \`points\` must be a list of points, each [a pill id, text].`]);
    for (const src of ['http://example.org/', 'https://[bad/']) expect(compare(b => { b.options[0].src = src; }), src).toEqual([`${at}, option 1: \`src\` must be an https URL.`]);
  });
});

describe('a calculator', () => {
  const at = 'part 1, section 1, block 1';
  const calc = (edit: (b: Json) => void) => {
    const b = { type: 'calc', inputs: [{ id: 'n', label: 'N', min: 0, max: 10, step: 0.1, value: 0.3, fmt: '{v}', presets: [['Low', 2.7]] }], outputs: [{ id: 'year', label: 'Y', f: 'n * 12', fmt: '€{v:0}', src: 'https://example.org/' }, { id: 'net', label: 'Net', f: 'year - n', fmt: '{v}', src: 'https://example.org/' }] };
    edit(b);
    return block(b);
  };
  const f = (...formulas: string[]) => calc(b => { b.outputs.length = formulas.length; formulas.forEach((x, i) => { b.outputs[i].f = x; }); });

  it('takes help, presets and notes, or none of them', () => {
    expect(calc(() => {})).toEqual([]);
    expect(calc(b => { b.inputs[0].help = '**h**'; b.outputs[0].note = '{{good}}'; b.note = 'x'; delete b.inputs[0].presets; })).toEqual([]);
  });

  it('reports a formula that can not be read, with the fix', () => {
    expect(f('n +')).toEqual([`${at}, output 1: \`f\` stops where a value is due; add a number, an id or a ( after \`+\`.`]);
    expect(f('n % 2', 'sqrt(n)')).toEqual([
      `${at}, output 1: \`f\` has \`%\` at character 3; a formula holds only numbers, ids, + - * / ( ), min, max and round.`,
      `${at}, output 2: \`f\` has \`sqrt\` at character 1, which isn't a function here; use min, max or round.`,
    ]);
    expect(f(7 as never)).toEqual([expect.stringMatching(/^part 1, section 1, block 1, output 1: `f` must be a formula of up to 300 characters/)]);
    expect(f('('.repeat(40_000))).toEqual([`${at}, output 1: \`f\` is 40,000 characters long; the limit is 300, so move a part into an output of its own.`]);
  });

  it('reports a name that is no input or output', () => {
    expect(f('n * rate')).toEqual([`${at}, output 1: \`f\` uses \`rate\`, which isn't an input or output of this block; use one of n, year, or add it to \`inputs\`.`]);
    for (const id of ['constructor', '__proto__']) expect(f(id)).toEqual([expect.stringContaining(`uses \`${id}\`, which isn't an input`)]);
  });

  it('reports outputs that go round in a circle', () => {
    expect(f('net + 1', 'year * 2')).toEqual([`${at}, output 1: \`f\` goes round in a circle (year → net → year); work one of them out from the inputs alone.`]);
    expect(f('year')).toEqual([`${at}, output 1: \`f\` goes round in a circle (year → year); work one of them out from the inputs alone.`]);
  });

  it('gives every input and output an id of its own that a formula can hold', () => {
    expect(calc(b => { b.outputs[1].id = 'n'; })).toEqual([`${at}, output 2: \`id\` "n" is already used by input 1; give each input and output its own.`]);
    for (const id of ['a-b', 'min', '__proto__', '2n', '']) expect(calc(b => { b.outputs[1].id = id; }), id)
      .toEqual([`${at}, output 2: \`id\` must be an id for formulas: letters, digits and underscores, starting with a letter, and not min, max or round.`]);
    expect(calc(b => { b.inputs[0].id = 'constructor'; b.outputs[0].f = 'constructor * 12'; b.outputs[1].f = 'year'; })).toEqual([]);
  });

  it('keeps the start and the presets on the slider', () => {
    expect(calc(b => { b.inputs[0].value = 12; })).toEqual([`${at}, input 1: \`value\` is 12, outside 0 to 10; move it inside or widen \`min\` and \`max\`.`]);
    expect(calc(b => { b.inputs[0].step = 2; b.inputs[0].value = 4; })).toEqual([`${at}, input 1: preset 1 is 2.7, which steps of 2 from 0 don't reach; change it or \`step\`.`]);
    expect(calc(b => { b.inputs[0].max = 0; })).toEqual([`${at}, input 1: \`min\` is 0, not below \`max\` (0); give the slider room to move.`]);
    expect(calc(b => { b.inputs[0].step = 0; })).toEqual([`${at}, input 1: \`step\` must be a number above 0, how far the slider moves at a time.`]);
    expect(calc(b => { b.inputs[0].presets = [['Low', '5']]; })).toEqual([`${at}, input 1, preset 1: \`presets\` must be a list of presets, each [a short label, the number it sets].`]);
  });

  it('needs a source for every result', () => {
    expect(calc(b => { delete b.outputs[0].src; })).toEqual([`${at}, output 1: \`src\` is missing; add an https URL.`]);
    expect(calc(b => { b.outputs[0].src = 'https://[bad/'; })).toEqual([`${at}, output 1: \`src\` must be an https URL.`]);
  });
});

describe('tabs', () => {
  const at = 'part 1, section 1, block 1', p = { type: 'p', text: 'x' };
  const tabs = (...blocks: Json[]) => block({ type: 'tabs', tabs: [{ label: 'A', blocks }, { label: 'B', blocks: [p] }] });

  it('hold any block but more tabs', () => {
    expect(tabs(p, { type: 'checklist', items: ['x'] })).toEqual([]);
    expect(tabs(p, { type: 'tabs', tabs: [] })).toEqual([`${at}, tab 1, block 2: a tab can't hold more tabs; put these blocks straight in the tab, or make each of these a tab of the outer block.`]);
    expect(tabs({ type: 'panels' })).toEqual([`${at}, tab 1, block 1: \`type\` is "panels", which isn't a block type; use one of p, h, list, steps, table, callout, terms, bars, range, compare, calc, checklist.`]);
  });

  it('name the tab and block of an error inside them', () => {
    expect(tabs(p, { type: 'list' }, { type: 'p', text: '{{nope}}' }).map(e => e.split(':')[0])).toEqual([`${at}, tab 1, block 2`, `${at}, tab 1, block 3`]);
  });

  it('are 2 or more, each with a label and blocks', () => {
    expect(block({ type: 'tabs', tabs: [{ label: 'A', blocks: [p] }] })).toEqual([`${at}: \`tabs\` must be a list of 2 or more tabs, each {"label", "blocks"}.`]);
    expect(tabs()).toEqual([`${at}, tab 1: \`blocks\` must be a list of blocks of any type but tabs.`]);
    expect(block({ type: 'tabs', tabs: [{ label: 'A', blocks: [p] }, { blocks: [p] }] })).toEqual([`${at}, tab 2: \`label\` is missing; add plain text without HTML tags, Markdown or {{…}}.`]);
  });

  it('count their callouts towards the brief\'s', () => {
    const c = { type: 'callout', tone: 'tip', text: 'x' };
    expect(tabs(c, c)).toEqual([]); // the quick fixture has one more, outside this section
    expect(tabs(c, c, c)).toEqual(['The brief has 4 callouts; a quick brief holds 3 at most, so turn 1 into plain text.']);
  });
});

it('lists every problem at once, in the order of the brief', () => {
  expect(errorsAfter(b => {
    delete b.hero.title;
    b.parts[0].sections[0].blocks[0].text = '';
    b.parts[2].sections[0].src = [];
    b.parts[1].sections[0].blocks[0].items[1].d = 9;
  }).map(e => e.split(':')[0])).toEqual(['brief', 'part 1, section 1, block 1', 'part 2, section 1, block 1, item 2', 'part 3, section 1']);
});

describe('a partly broken brief', () => {
  const partial = (edit: (brief: Json) => void, base: Json = quick) => {
    const brief = structuredClone(base);
    edit(brief);
    const { ok, errors, brief: shown } = validateBrief(brief);
    expect(ok).toBe(false);
    expect(errors.length).toBeGreaterThan(0);
    return shown as Json;
  };
  const none = (edit: (brief: Json) => void) => expect(partial(edit)).toBeNull();
  const ids = (b: Json) => b.parts.flatMap((p: Json) => p.sections.map((s: Json) => s.id));

  it('leaves out a broken block and says which section it is missing from', () => {
    const b = partial(() => {}, brokenBlock);
    expect(b.parts[0].sections[0].blocks).toEqual([brokenBlock.parts[0].sections[0].blocks[0], brokenBlock.parts[0].sections[0].blocks[2]]);
    expect(b.parts.slice(1)).toEqual(brokenBlock.parts.slice(1));
    expect(b.skipped).toEqual([{ part: 1, section: 1, name: 'Prețul de cumpărare', missing: ['content'] }]);
  });

  it('leaves out only the broken block of a tab, a tab left empty, and tabs with nothing left', () => {
    const p = { type: 'p', text: 'x' }, bad = { type: 'p' };
    const shown = (...tabs: Json[][]) => {
      const b = partial(x => { x.parts[0].sections[0].blocks = [p, { type: 'tabs', tabs: tabs.map((blocks, i) => ({ label: `T${i}`, blocks })) }]; });
      expect(b.skipped).toEqual([{ part: 1, section: 1, name: 'The price of the installation', missing: ['content'] }]);
      return b.parts[0].sections[0].blocks.slice(1);
    };
    expect(shown([p, bad], [p])).toEqual([{ type: 'tabs', tabs: [{ label: 'T0', blocks: [p] }, { label: 'T1', blocks: [p] }] }]);
    expect(shown([bad], [p])).toEqual([{ type: 'tabs', tabs: [{ label: 'T1', blocks: [p] }] }]);
    expect(shown([bad], [bad])).toEqual([]);
  });

  it('leaves out a calculator with one broken formula whole', () => {
    const b = partial(x => { x.parts[0].sections[0].blocks[0].outputs[1].f = 'hours *'; }, interactive);
    expect(b.parts[0].sections[0].blocks).toEqual(interactive.parts[0].sections[0].blocks.slice(1));
  });

  it('leaves out a section left empty', () => {
    const b = partial(() => {}, emptySection);
    expect(ids(b)).toEqual(['buying', 'size', 'lock', 'limits']);
    expect(b.skipped).toEqual([{ part: 1, section: 2, name: 'What upkeep costs', missing: ['section'] }]);
  });

  it('leaves out a part left empty, as long as one topic section is left', () => {
    const b = partial(x => { x.parts[2].sections[0].blocks = [{ type: 'p' }]; });
    expect(b.parts.map((p: Json) => p.id)).toEqual(['costs', 'house', 'close']);
    const all = structuredClone(quick) as Json;
    for (const p of all.parts.slice(0, 3)) for (const s of p.sections) s.blocks = [];
    const result = validateBrief(all);
    expect(result.brief).toBeNull();
    expect(result.errors).toContain('The brief has no valid section before the closing part; fix the sections above.');
  });

  it('shows nothing when the hero, the parts or the limits section is broken', () => {
    expect(validateBrief(brokenFrame).brief).toBeNull();
    none(b => { delete b.hero; });
    none(b => { b.hero.disclaimer = ''; });
    none(b => { b.hero.lead += ' {{nope}}'; });
    none(b => { delete b.parts; });
    none(b => { delete b.parts[1].title; });
    none(b => { b.parts[1].sections = []; });
    none(b => { b.parts.splice(1, 1); });
    none(b => { b.parts[3].sections.pop(); });
    none(b => { delete b.parts[3].sections[1].title; });
    none(b => { b.parts[3].sections.reverse(); });
  });

  it('keeps the limits section without one broken block of several', () => {
    const b = partial(x => { x.parts[3].sections[1].blocks.push({ type: 'p' }); });
    expect(b.parts[3].sections[1]).toEqual(quick.parts[3].sections[1]);
    expect(b.skipped).toEqual([{ part: 4, section: 2, name: "What this can't tell you", missing: ['content'] }]);
  });

  it('leaves out a section without a usable id, title or short name', () => {
    expect(partial(b => { delete b.parts[0].sections[0].title; }).skipped).toEqual([{ part: 1, section: 1, name: 'Install price', missing: ['section'] }]);
    expect(partial(b => { b.parts[0].sections[1] = 7; }).skipped).toEqual([{ part: 1, section: 2, missing: ['section'] }]);
    const b = partial(x => { x.parts[2].sections[0].id = 'install'; });
    expect(ids(b)).toEqual(['install', 'running', 'insulation', 'words', 'decisions', 'limits']);
    expect(b.skipped).toEqual([{ part: 3, section: 1, name: 'Air-source or ground-source', missing: ['section'] }]);
  });

  it('leaves out a broken opening line or source, and keeps the section', () => {
    const b = partial(x => { x.parts[0].sections[0].lede = 5; x.parts[0].sections[0].src[0].url = 'http://example.org/'; delete x.parts[0].sections[1].src; });
    expect(b.parts[0].sections[0]).toEqual({ ...quick.parts[0].sections[0], lede: undefined, src: [{ label: 'Your quote from March', type: 'notes' }] });
    expect(b.parts[0].sections[1].blocks).toEqual(quick.parts[0].sections[1].blocks);
    expect(b.skipped).toEqual([
      { part: 1, section: 1, name: 'The price of the installation', missing: ['content', 'sources'] },
      { part: 1, section: 2, name: 'What it costs to run', missing: ['sources'] },
    ]);
  });

  it('drops nothing when a cap is exceeded', () => {
    const b = partial(x => {
      for (let i = 0; i < 8; i++) x.parts[0].sections.push(section(`more-${i}`));
      for (let i = 0; i < 4; i++) x.parts[0].sections[0].blocks.push({ type: 'callout', tone: 'tip', text: 'x' });
      for (const id of ['a', 'b', 'c']) x.pills[id] = { label: id, tone: 'good' };
    });
    expect([ids(b).length, b.parts[0].sections[0].blocks.length, Object.keys(b.pills).length]).toEqual([15, 7, 6]);
    expect(b.skipped).toBeUndefined();
  });

  it('uses the English for a broken ui string, the id for a broken pill label, and drops nothing', () => {
    const b = partial(x => {
      x.lang = 'english!'; x.depth = 'deep'; x.skipped = [{ part: 1 }];
      x.ui = { contents: 7, judgment: 'my view', sources: { study: '<b>Study</b>', test: 'Trial' } };
      x.pills.good = { tone: 'red' }; x.pills.you = null;
    });
    expect(b.ui).toEqual({ judgment: 'my view', sources: { test: 'Trial' } });
    expect(b.pills).toEqual({ ...quick.pills, good: { label: 'good', tone: 'unknown' }, you: { label: 'you', tone: 'unknown' } });
    expect(b.parts).toEqual(quick.parts);
    expect(b.skipped).toBeUndefined();
  });
});
