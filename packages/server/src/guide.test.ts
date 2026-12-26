import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import schema from '@ludify/deck/deck.schema.json' with { type: 'json' };
import briefSchema from '@ludify/deck/brief.schema.json' with { type: 'json' };
import { validateDeck } from '@ludify/deck/validate';
import { BLOCK_TYPES, MARKERS, validateBrief, type Block, type Brief } from '@ludify/deck/validate-brief';
import { DEFAULT_BRIEF_UI, DEFAULT_UI } from '@ludify/deck/ui';
import { joinParts, markedCards, marksMessage, picksMessage, threadsMessage } from '@ludify/deck/picks';

const guide = await readFile(new URL('../guide.md', import.meta.url), 'utf8');
const briefGuide = await readFile(new URL('../brief-guide.md', import.meta.url), 'utf8');

// The first ```json block after the `## <heading>` line.
function guideBlock(md: string, heading: string): string {
  const at = md.indexOf(`\n## ${heading}\n`);
  if (at < 0) throw new Error(`the manual has no "## ${heading}" section`);
  const block = /```json\n([\s\S]*?)\n```/.exec(md.slice(at));
  if (!block) throw new Error(`the manual's "## ${heading}" section has no json block`);
  return block[1];
}

describe('the guide (guide.md)', () => {
  it("embeds the validator's deck schema, unchanged", () => {
    expect(JSON.parse(guideBlock(guide, 'The deck schema')), 'copy packages/deck/deck.schema.json into guide.md').toEqual(schema);
  });

  it("embeds the engine's English strings, unchanged", () => {
    expect(JSON.parse(guideBlock(guide, "The engine's English strings")), 'copy DEFAULT_UI from packages/deck/src/ui.ts into guide.md').toEqual(DEFAULT_UI);
  });

  it('shows a whole quick deck that the validator accepts', () => {
    const result = validateDeck(JSON.parse(guideBlock(guide, 'A whole quick deck')));
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('names every card type the schema allows, and every source and grade', () => {
    const d = schema.$defs;
    for (const name of [...d.card.properties.type.enum, ...d.sourceTag.properties.source.enum, ...d.sourceTag.properties.grade.enum])
      expect(guide).toContain(`\`${name}\``);
  });

  it('covers decks from existing research and answering a picks message', () => {
    expect(guide).toMatch(/^## Decks from existing research/m);
    expect(guide).toMatch(/skip `ludify_plan`/);
    expect(guide).toContain('"src": {"notes": true}');
    expect(guide).toMatch(/^## Answering a picks message/m);
  });

  it('shows the picks message exactly as Send to chat writes it', () => {
    const at = guide.indexOf('\n## Answering a picks message\n');
    const shown = /```text\n([\s\S]*?)\n```/.exec(guide.slice(at))?.[1];
    const deck = JSON.parse(guideBlock(guide, 'A whole quick deck'));
    const summary = deck.worlds.flatMap((w: { cards: { type: string }[] }) => w.cards).find((c: { type: string }) => c.type === 'summary');
    // Quotes: "After insulating"; Type left open; Old boiler: "Remove it".
    const sent = picksMessage(deck.worlds, summary.from, { 'decide:0': 1, 'decide:2': 0 }, { intro: DEFAULT_UI.picksIntro, skipped: DEFAULT_UI.skipped });
    expect(shown, 'update the example in "## Answering a picks message"').toBe(sent);
  });

  it('shows a Check-yourself world that the validator accepts as the quick deck\'s ending', () => {
    const deck = JSON.parse(guideBlock(guide, 'A whole quick deck'));
    deck.worlds[1] = JSON.parse(guideBlock(guide, 'A Check-yourself world'));
    expect(validateDeck(deck).errors).toEqual([]);
  });

  it('shows the threads message exactly as Send to chat writes it', () => {
    const at = guide.indexOf('\n## Answering a threads message\n');
    const shown = /```text\n([\s\S]*?)\n```/.exec(guide.slice(at))?.[1];
    const { threads } = JSON.parse(guideBlock(guide, 'A Check-yourself world')).cards.at(-1);
    expect(shown, 'update the example in "## Answering a threads message"').toBe(threadsMessage(threads, [0, 2], DEFAULT_UI.threadsIntro));
  });

  it('shows the brief request exactly as Write the brief writes it, and sends the model to the brief manual', () => {
    const at = guide.indexOf('\n## Answering a brief request\n'), section = guide.slice(at, guide.indexOf('\n## ', at + 1));
    const deck = JSON.parse(guideBlock(guide, 'A whole quick deck'));
    const summary = deck.worlds.at(-1).cards.at(-1);
    const sent = joinParts(DEFAULT_UI.briefRequest,
      picksMessage(deck.worlds, summary.from, { 'decide:0': 1, 'decide:2': 0 }, { intro: DEFAULT_UI.picksIntro, skipped: DEFAULT_UI.skipped }),
      marksMessage(markedCards(deck.worlds, { 'costs:0': 1, 'costs:7': 1 }), DEFAULT_UI.marksIntro));
    expect(/```text\n([\s\S]*?)\n```/.exec(section)?.[1]).toBe(sent);
    expect(section).toContain('`format: "brief"`');
    expect(briefGuide).toMatch(/^## Briefs after a deck$/m);
  });

  it('keeps the evidence rules: no points, badges or streaks, never "proven for ADHD"', () => {
    expect(guide).toContain('No points, badges or streaks');
    expect(guide).toContain('Never write that something is "proven for ADHD"');
  });
});

describe('the brief guide (brief-guide.md)', () => {
  const example = (): Brief => JSON.parse(guideBlock(briefGuide, 'A whole quick brief'));
  const others = (): Block[] => JSON.parse(guideBlock(briefGuide, "Blocks the example doesn't use"));
  const blocksOf = (b: Brief) => b.parts.flatMap(p => p.sections.flatMap(s => s.blocks));

  it("embeds the validator's brief schema, unchanged", () => {
    expect(JSON.parse(guideBlock(briefGuide, 'The brief schema')), 'copy packages/deck/brief.schema.json into brief-guide.md').toEqual(briefSchema);
  });

  it("embeds the engine's English strings for a brief, unchanged", () => {
    expect(JSON.parse(guideBlock(briefGuide, "The engine's English strings")), 'copy DEFAULT_BRIEF_UI from packages/deck/src/ui.ts into brief-guide.md').toEqual(DEFAULT_BRIEF_UI);
  });

  it('gives the English of every `ui` key the schema allows', () => {
    type Keys = { properties?: Record<string, Keys> };
    const paths = (node: Keys, at = ''): string[] => Object.entries(node.properties ?? {}).flatMap(([k, v]) => (v.properties ? paths(v, `${at}${k}.`) : [`${at}${k}`]));
    const given = (map: object, at = ''): string[] => Object.entries(map).flatMap(([k, v]) => (typeof v === 'object' ? given(v, `${at}${k}.`) : [`${at}${k}`]));
    expect(given(JSON.parse(guideBlock(briefGuide, "The engine's English strings"))).sort()).toEqual(paths(briefSchema.$defs.ui as Keys).sort());
  });

  it('shows a whole quick brief that the validator accepts', () => {
    expect(validateBrief(example()).errors).toEqual([]);
  });

  it("shows the blocks the example doesn't use, and the validator accepts them", () => {
    const brief = example();
    brief.parts[0].sections[0].blocks.push(...others());
    expect(validateBrief(brief).errors).toEqual([]);
  });

  it('shows a `wanted` list that fits the example', () => {
    const brief = { ...example(), ...JSON.parse(`{${guideBlock(briefGuide, 'Briefs after a deck')}}`) };
    expect(brief.wanted).toHaveLength(2);
    expect(validateBrief(brief).errors).toEqual([]);
  });

  it('says when to use every block type, and shows each one', () => {
    const at = briefGuide.indexOf('\n## Which block for what\n');
    const table = briefGuide.slice(at, briefGuide.indexOf('\n## ', at + 1));
    expect([...table.matchAll(/^\| [^|]+ \| `(\w+)` \|/gm)].map(m => m[1]).sort()).toEqual([...BLOCK_TYPES].sort());
    expect([...new Set([...blocksOf(example()), ...others()].map(b => b.type))].sort()).toEqual([...BLOCK_TYPES].sort());
  });

  it('names both estimate markers, and every tone and source type', () => {
    const d = briefSchema.$defs, callout = d.block.oneOf.find(b => b.title === 'A callout')!.properties as unknown as { tone: { enum: string[] } };
    const rules = briefGuide.slice(0, briefGuide.indexOf('\n## The engine'));
    for (const m of MARKERS) expect(rules).toContain(`\`{{${m}}}\``);
    for (const name of [...d.pill.properties.tone.enum, ...callout.tone.enum, ...d.source.properties.type.enum]) expect(rules).toContain(`\`${name}\``);
  });

  it('writes no number of a chart anywhere else in the example', () => {
    type Charted = { items: { v?: number; lo?: number; hi?: number }[] };
    const brief = example(), charts = blocksOf(brief).filter(b => ['bars', 'range', 'stack'].includes(b.type));
    const shown = charts.flatMap(b => (b as unknown as Charted).items.flatMap(i => [i.v, i.lo, i.hi])).filter(v => v !== undefined && v >= 100);
    expect(shown).not.toEqual([]);
    const rest = JSON.stringify(brief, (_, v) => (charts.some(c => c.type === v?.type) ? undefined : v));
    for (const v of shown) expect(rest).not.toMatch(new RegExp(`\\b${v}\\b`));
  });

  it('keeps the evidence rules: no points, badges or streaks, never "proven for ADHD"', () => {
    expect(briefGuide).toContain('No points, badges, streaks');
    expect(briefGuide).toContain('Never write that something is "proven for ADHD"');
  });
});
