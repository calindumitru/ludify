import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import schema from '@ludify/deck/deck.schema.json' with { type: 'json' };
import { validateDeck } from '@ludify/deck/validate';
import { DEFAULT_UI } from '@ludify/deck/ui';
import { picksMessage, threadsMessage } from '@ludify/deck/picks';

const guide = await readFile(new URL('../guide.md', import.meta.url), 'utf8');

// The first ```json block after the `## <heading>` line.
function guideBlock(md: string, heading: string): string {
  const at = md.indexOf(`\n## ${heading}\n`);
  if (at < 0) throw new Error(`guide.md has no "## ${heading}" section`);
  const block = /```json\n([\s\S]*?)\n```/.exec(md.slice(at));
  if (!block) throw new Error(`guide.md's "## ${heading}" section has no json block`);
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

  it('keeps the evidence rules: no points, badges or streaks, never "proven for ADHD"', () => {
    expect(guide).toContain('No points, badges or streaks');
    expect(guide).toContain('Never write that something is "proven for ADHD"');
  });
});
