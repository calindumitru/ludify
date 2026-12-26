import { describe, expect, it } from 'vitest';
import worker from './index.ts';
import { checkBadBrief, checkBigBrief, checkBothGuides, checkBrief, checkBrokenFrame, checkDeckLevel, checkGuide, checkGuideThenBrief, checkPlan, checkPlanErrors, checkPlanRo, checkInvalid, checkNeither, checkPartial, checkPartialBrief, checkTool, checkValid, connect, loadDeck, PLAN_RO } from '../scripts/render-checks.ts';
import { plan, PLAYER_URI, render, renderCall } from './server.ts';

// The Worker's own fetch handler, called in-process: the same requests `wrangler dev` would get.
const client = () => connect('http://ludify.test/mcp', (url, init) => worker.fetch(new Request(url, init)));

describe('the tool list over MCP', () => {
  it('has only ludify_plan, ludify_guide and ludify_render', async () => {
    const { tools } = await (await client()).listTools();
    expect(tools.map(t => t.name).sort()).toEqual(['ludify_guide', 'ludify_plan', 'ludify_render']);
  });
});

describe('ludify_plan over MCP', () => {
  it('opens the narrowing form, with the questions and the research method as text', async () => {
    const { uri, text } = await checkPlan(await client());
    expect(uri).toBe('ui://ludify/plan-form-v2.html');
    expect(text).toMatch(/^The narrowing form for "Heat pumps for an old house" is showing\./);
  });

  it('returns a tool error listing each problem of bad extras', async () => {
    expect(await checkPlanErrors(await client())).toMatch(/^The narrowing form was not shown because of these problems:\n- /);
  });

  it('asks only the three fixed questions when there are no extras', async () => {
    const result = await (await client()).callTool({ name: 'ludify_plan', arguments: { topic: 'Heat pumps' } });
    expect(result.isError).toBeFalsy();
    expect(result._meta).toEqual({ plan: { topic: 'Heat pumps', extras: [] } });
  });

  it('opens the form in the user\'s language, dropping and naming a bad string', async () => {
    await checkPlanRo(await client());
  });

  it('opens the form in English, whatever is wrong with `lang` and `ui`', async () => {
    const c = await client();
    for (const [lang, ui] of [[42, 'not json'], ['r o', ['Trimite']], [null, null], ['', { submit: 7 }]]) {
      const result = await c.callTool({ name: 'ludify_plan', arguments: { topic: 'Heat pumps', lang, ui } });
      expect(result.isError).toBeFalsy();
      expect(result._meta).toEqual({ plan: { topic: 'Heat pumps', extras: [] } });
    }
  });

  it('sends the translated bad-plan line to the form when the extras are bad, and names a bad string too', () => {
    const out = plan('Pompe', [{ type: 'slider', q: 'x' }], 'ro', { badPlan: 'Întrebările au avut probleme.', sent: '' });
    expect(out.isError).toBe(true);
    expect(out._meta).toEqual({ words: { lang: 'ro', ui: { badPlan: 'Întrebările au avut probleme.' } } });
    expect((out.content[0] as { text: string }).text).toContain('- `ui.sent` must be one line of 1 to 80 characters.');
  });

  it('lists every form string for the model in the `ui` description', async () => {
    const { tools } = await (await client()).listTools();
    const props = tools.find(t => t.name === 'ludify_plan')!.inputSchema.properties as Record<string, { description: string }>;
    expect(props.lang.description).toMatch(/isn't English/);
    for (const k of Object.keys(PLAN_RO.ui)) expect(props.ui.description).toContain(`"${k}":`);
  });
});

describe('ludify_guide over MCP', () => {
  it('returns the manual, guide.md, as text', async () => {
    expect(await checkGuide(await client())).toMatch(/^# How to write a Ludify deck\n/);
  });

  it('returns the brief manual for a brief, whose example ludify_render shows whole', async () => {
    const { text, shown } = await checkGuideThenBrief(await client());
    expect(text).toMatch(/^# How to write a Ludify brief\n/);
    expect(shown).toBe('The brief is showing inline: 10 sections in 4 parts.');
  });

  it('returns both manuals for both', async () => {
    await checkBothGuides(await client());
  });

  it('refuses a format it does not know', async () => {
    const result = await (await client()).callTool({ name: 'ludify_guide', arguments: { format: 'podcast' } });
    expect(result.isError).toBe(true);
  });
});

describe('ludify_render over MCP', () => {
  it('lists a read-only tool that opens the deck player', async () => {
    const c = await client();
    expect(await checkTool(c)).toBe('ui://ludify/deck-player-v11.html');
  });

  it('plays a valid deck: the deck goes to the player in _meta', async () => {
    const c = await client();
    await checkValid(c, await checkTool(c));
  });

  it('returns a tool error listing each problem of an invalid deck', async () => {
    expect(await checkInvalid(await client())).toMatch(/^The deck was not shown because it has these problems:\n- /);
  });

  it('plays the valid cards of a deck still broken on attempt 2, naming the cards left out', async () => {
    expect(await checkPartial(await client())).toMatch(/^The deck is playing inline: 9 cards in 2 worlds\. 2 cards were left out/);
  });

  it('still returns errors for a deck-level problem on attempt 2', async () => {
    expect(await checkDeckLevel(await client())).toMatch(/^The deck was not shown because it has these problems:\n- /);
  });

  it('shows a brief on its own, quick, thorough and Romanian', async () => {
    const c = await client();
    for (const name of ['quick-brief.json', 'thorough-brief.json', 'ro-brief.json']) await checkBrief(c, name);
  });

  it('takes a 60 KB brief', async () => {
    expect(await checkBigBrief(await client())).toBeGreaterThanOrEqual(60 * 1024);
  });

  it('shows a brief with one broken block on the first try, without it', async () => {
    const text = await checkPartialBrief(await client(), 'broken-block-brief.json');
    expect(text).toMatch(/^The brief is showing inline: 4 sections in 4 parts\. Something is left out of 1 section, and a note at the top of the brief names it for the user\./);
  });

  it('shows tabs with one broken block in them, without that block', async () => {
    const text = await checkPartialBrief(await client(), 'broken-tab-brief.json');
    expect(text).toMatch(/^The brief is showing inline: 4 sections in 4 parts\. Something is left out of 1 section/);
    expect(text).toContain('\n- part 2, section 1, block 1, tab 1, block 2: `fmt` must be');
  });

  it('shows a brief without a section left empty', async () => {
    const text = await checkPartialBrief(await client(), 'empty-section-brief.json');
    expect(text).toMatch(/^The brief is showing inline: 4 sections in 4 parts\. Something is left out/);
  });

  it('returns a tool error for a brief with a broken frame', async () => {
    expect(await checkBrokenFrame(await client())).toMatch(/^The brief was not shown because it has these problems:\n- /);
  });

  it('returns a tool error listing each problem of a broken brief', async () => {
    expect(await checkBadBrief(await client())).toMatch(/^The brief was not shown because it has these problems:\n- /);
  });

  it('returns a tool error for neither a deck nor a brief', async () => {
    await checkNeither(await client());
  });

  it("asks the host for the clipboard, for a plan's Copy buttons", async () => {
    const { contents } = await (await client()).readResource({ uri: PLAYER_URI });
    expect(contents[0]._meta).toMatchObject({ ui: { permissions: { clipboardWrite: {} } } });
  });

  it('tells the model about briefs in every tool, under titles that fit both', async () => {
    const { tools } = await (await client()).listTools();
    for (const { name, title, description, annotations } of tools) {
      expect(description, name).toMatch(/brief/);
      expect(title, name).toMatch(/deck or brief/);
      expect(annotations?.title, name).toBe(title);
    }
    const { title, inputSchema } = tools.find(t => t.name === 'ludify_render')!;
    expect(title).toBe('Show a Ludify deck or brief');
    expect((inputSchema.properties as Record<string, { description?: string }>).brief.description).toMatch(/`lang`, `depth`, `hero` and `parts`/);
  });

  it('answers 404 off /mcp', async () => {
    const res = await worker.fetch(new Request('http://ludify.test/'));
    expect(res.status).toBe(404);
  });
});

describe('render', () => {
  it('keeps a deck\'s own progress key', async () => {
    const deck = await loadDeck('quick-deck.json');
    const out = await render(deck);
    expect((out._meta as { deck: { ui: { key: string } } }).deck.ui.key).toBe(deck.ui.key);
  });

  it('gives a deck without a key one from its content, the same each time', async () => {
    const deck = await loadDeck('quick-deck.json');
    delete deck.ui.key;
    const key = async (d: unknown) => ((await render(d))._meta as { deck: { ui: { key: string } } }).deck.ui.key;
    const k = await key(deck);
    expect(k).toMatch(/^ludify:[0-9a-f]{12}$/);
    expect(await key(structuredClone(deck))).toBe(k);
    deck.worlds[0].cards[0].h = 'Another heading';
    expect(await key(deck)).not.toBe(k);
  });

  it('plays a valid deck the same on any attempt, with no note', async () => {
    const deck = await loadDeck('quick-deck.json');
    const out = await render(deck, 3);
    expect(out.isError).toBeUndefined();
    expect(out._meta).toEqual({ deck });
  });

  it('plays a deck whose only problem is a ui string on attempt 2, with no cards left out', async () => {
    const deck = await loadDeck('quick-deck.json');
    deck.ui.next = 42;
    expect((await render(deck)).isError).toBe(true);
    const out = await render(deck, 2);
    expect(out.isError).toBeUndefined();
    expect((out._meta as { deck: { skipped?: unknown; ui: Record<string, unknown> } }).deck.skipped).toBeUndefined();
    expect((out.content[0] as { text: string }).text).toMatch(/^The deck is playing inline: 8 cards in 2 worlds\. No card was left out/);
  });

  it('turns input that is not a deck into a tool error, never a throw', async () => {
    for (const input of [undefined, null, 'not json', 42, []]) {
      const out = await render(input);
      expect(out.isError).toBe(true);
    }
  });
});

describe('renderCall', () => {
  it('plays a deck sent without a brief exactly as render does, on any attempt', async () => {
    for (const name of ['quick-deck.json', 'partial-deck.json']) for (const attempt of [undefined, 1, 2]) {
      const deck = await loadDeck(name);
      expect(await renderCall({ deck, attempt })).toEqual(await render(deck, attempt));
      expect(await renderCall({ deck, brief: null, attempt })).toEqual(await render(deck, attempt));
    }
  });

  it('plays the deck of a call that has both, and says the brief is not shown', async () => {
    const deck = await loadDeck('quick-deck.json');
    const out = await renderCall({ deck, brief: await loadDeck('quick-brief.json') });
    expect(out._meta).toEqual({ deck });
    expect((out.content[0] as { text: string }).text).toBe('The deck is playing inline: 8 cards in 2 worlds.');
    expect((out.content[1] as { text: string }).text).toMatch(/^The brief was not shown: /);
  });

  it('shows all of a brief that is over a cap, and reports it', async () => {
    const brief = await loadDeck('quick-brief.json');
    for (let i = 0; i < 2; i++) brief.parts[0].sections[0].blocks.push({ type: 'callout', tone: 'tip', text: 'x' });
    const out = await renderCall({ brief });
    expect(out.isError).toBeUndefined();
    expect(out._meta).toEqual({ brief });
    expect((out.content[0] as { text: string }).text).toMatch(/Nothing was left out.*\n- The brief has 4 callouts; a quick brief holds 3 at most/);
  });

  it('turns input that is not a brief into a tool error, never a throw', async () => {
    for (const brief of ['not json', 42, []]) expect((await renderCall({ brief })).isError).toBe(true);
  });
});
