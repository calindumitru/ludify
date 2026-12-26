// What a host sees from ludify_plan, ludify_guide and ludify_render, checked over MCP. Both the unit tests (the Worker's fetch
// handler in Node) and the smoke test (the Worker in `wrangler dev`) run these.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Client, StreamableHTTPClientTransport, type FetchLike } from '@modelcontextprotocol/client';
import { partialDeck, validateDeck } from '@ludify/deck/validate';
import { validateBrief } from '@ludify/deck/validate-brief';
import { FIXED, validatePlan } from '../src/plan.ts';

const fixture = (name: string) => new URL(`../../deck/fixtures/${name}`, import.meta.url);
/** A deck or brief from packages/deck/fixtures/. */
export const loadDeck = async (name: string) => JSON.parse(await readFile(fixture(name), 'utf8'));

// Which section of the brief each card names, by world and card, when a deck and a brief go in one call.
const LINKS = {
  quick: { '0:0': 'install', '0:1': 'running', '0:2': 'kinds', '1:0': 'insulation', '1:2': 'plan' },
  ro: { '0:0': 'fixare', '0:3': 'etape', '1:0': 'seara' },
};
/** The deck and brief fixtures on one topic, the deck's cards linked to the brief. */
export async function loadBoth(name: keyof typeof LINKS) {
  const [deck, brief] = await Promise.all([loadDeck(`${name}-deck.json`), loadDeck(`${name}-brief.json`)]);
  for (const [at, id] of Object.entries(LINKS[name])) {
    const [w, c] = at.split(':').map(Number);
    deck.worlds[w].cards[c].brief = id;
  }
  return { deck, brief };
}

// A broken copy of the quick fixture: three problems, each in a different place.
export async function brokenDeck() {
  const deck = await loadDeck('quick-deck.json');
  delete deck.worlds[0].cards[0].src; // info card without a source
  deck.worlds[0].cards[1].right = 9; // quiz answer index out of range
  deck.worlds[1].cards.pop(); // decision world without its summary
  return deck;
}

export async function connect(url: string, fetch?: FetchLike) {
  const client = new Client({ name: 'ludify-smoke', version: '0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), fetch ? { fetch } : undefined));
  return client;
}

type Text = { type: string; text?: string };
const textOf = (content: unknown) => (content as Text[]).filter(c => c.type === 'text').map(c => c.text).join('\n');

export async function checkTool(client: Client) {
  const { tools } = await client.listTools();
  const tool = tools.find(t => t.name === 'ludify_render');
  assert.ok(tool, 'ludify_render is listed');
  assert.equal(tool.annotations?.readOnlyHint, true, 'ludify_render is read-only');
  const uri = (tool._meta as { ui?: { resourceUri?: string } })?.ui?.resourceUri;
  assert.match(uri ?? '', /^ui:\/\//, 'ludify_render names its UI resource');
  return uri!;
}

const manual = (name: string) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const guideText = async (client: Client, args: { format?: string }) => {
  const result = await client.callTool({ name: 'ludify_guide', arguments: args });
  assert.notEqual(result.isError, true, textOf(result.content));
  return textOf(result.content);
};

// ludify_guide with no format, or "deck": a read-only tool that returns the whole deck manual as text.
export async function checkGuide(client: Client) {
  const { tools } = await client.listTools();
  const tool = tools.find(t => t.name === 'ludify_guide');
  assert.ok(tool, 'ludify_guide is listed');
  assert.equal(tool.annotations?.readOnlyHint, true, 'ludify_guide is read-only');
  assert.match(tool.description ?? '', /ludify_plan/, 'ludify_guide says when to skip ludify_plan');
  const text = await guideText(client, {});
  assert.equal(text, await manual('guide.md'), 'the manual is guide.md as it is');
  assert.equal(await guideText(client, { format: 'deck' }), text, '"deck" is the default');
  return text;
}

// A deck and a brief in one call: both reach the player.
export async function checkBoth(client: Client) {
  const { deck, brief } = await loadBoth('quick');
  const result = await client.callTool({ name: 'ludify_render', arguments: { deck, brief } });
  const text = textOf(result.content);
  assert.notEqual(result.isError, true, text);
  assert.deepEqual(result._meta, { deck, brief }, 'the deck and the brief reach the player in _meta');
  assert.match(text, /8 cards in 2 worlds[\s\S]*Brief tab beside it: 8 sections/);
  return text;
}

// ludify_guide for both: how to send the two, then both manuals.
export async function checkBothGuides(client: Client) {
  const text = await guideText(client, { format: 'both' });
  assert.ok(text.endsWith(`${await manual('guide.md')}\n${await manual('brief-guide.md')}`), 'both manuals, as they are');
  assert.match(text.slice(0, 600), /one `ludify_render` call/, 'the two go in one call');
  return text;
}

// What a model does for a brief: reads the manual, then sends a brief. The one it sends is the manual's own example.
export async function checkGuideThenBrief(client: Client) {
  const text = await guideText(client, { format: 'brief' });
  assert.equal(text, await manual('brief-guide.md'), 'the manual is brief-guide.md as it is');
  const json = /\n## A whole quick brief\n[\s\S]*?```json\n([\s\S]*?)\n```/.exec(text)?.[1];
  assert.ok(json, 'the manual has an example brief');
  const brief = JSON.parse(json);
  const result = await client.callTool({ name: 'ludify_render', arguments: { brief } });
  assert.notEqual(result.isError, true, textOf(result.content));
  assert.deepEqual(result._meta, { brief }, 'the whole example reaches the player');
  return { text, shown: textOf(result.content) };
}

export async function checkValid(client: Client, uri: string) {
  const deck = await loadDeck('quick-deck.json');
  const result = await client.callTool({ name: 'ludify_render', arguments: { deck } });
  assert.notEqual(result.isError, true, `valid deck is not an error: ${textOf(result.content)}`);
  assert.deepEqual((result._meta as { deck?: unknown })?.deck, deck, 'the deck reaches the player in _meta');
  assert.match(textOf(result.content), /8 cards in 2 worlds/);

  const { contents } = await client.readResource({ uri });
  const page = contents[0] as { mimeType?: string; text?: string };
  assert.equal(page.mimeType, 'text/html;profile=mcp-app');
  assert.match(page.text ?? '', /window\.ludifyBoot = \(\) => \{/, 'the player wraps the engine');
  assert.match(page.text ?? '', /<script type="application\/json" id="deck"><\/script>/, 'the player starts with no deck');
  return { result, html: page.text! };
}

// Attempt 1 (the default): a broken deck is a tool error listing every problem.
export async function checkInvalid(client: Client) {
  const deck = await brokenDeck();
  const result = await client.callTool({ name: 'ludify_render', arguments: { deck } });
  assert.equal(result.isError, true, 'broken deck is a tool error');
  const text = textOf(result.content);
  const lines = text.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2));
  assert.deepEqual(lines, validateDeck(deck).errors, 'the error text lists exactly what validateDeck found');
  assert.equal(lines.length, 3, text);
  assert.ok(lines.some(l => l.startsWith('world 1, card 1:') && l.includes('`src`')), 'names the info card without a source');
  assert.ok(lines.some(l => l.startsWith('world 1, card 2:') && l.includes('`right`')), 'names the quiz answer out of range');
  assert.ok(lines.some(l => l.includes('`summary`')), 'names the missing summary');
  assert.match(text, /ludify_guide/, 'the error points to ludify_guide');
  assert.match(text, /`attempt: 2`/, 'the error asks for attempt 2');
  assert.equal(result._meta, undefined, 'no deck is sent to the player');
  return text;
}

// Attempt 2, cards still broken: the valid cards play, with the note naming each card left out.
export async function checkPartial(client: Client) {
  const deck = await loadDeck('partial-deck.json');
  const first = await client.callTool({ name: 'ludify_render', arguments: { deck } });
  assert.equal(first.isError, true, 'attempt 1 with broken cards is still a tool error');
  const result = await client.callTool({ name: 'ludify_render', arguments: { deck, attempt: 2 } });
  const text = textOf(result.content);
  assert.notEqual(result.isError, true, `attempt 2 plays the valid cards: ${text}`);
  const played = (result._meta as { deck?: { skipped?: unknown[]; worlds: { cards: unknown[] }[] } })?.deck;
  assert.deepEqual(played, partialDeck(validateDeck(deck)), 'the player gets the valid cards and the cards left out');
  assert.equal(played?.skipped?.length, 2, 'two cards are left out');
  assert.match(text, /9 cards in 2 worlds/);
  assert.match(text, /2 cards were left out/);
  const lines = text.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2));
  assert.deepEqual(lines, validateDeck(deck).errors, 'the text lists what is still wrong');
  return text;
}

// Attempt 2 with a deck-level problem: still a tool error, never a broken deck.
export async function checkDeckLevel(client: Client) {
  const deck = await brokenDeck();
  const result = await client.callTool({ name: 'ludify_render', arguments: { deck, attempt: 2 } });
  assert.equal(result.isError, true, 'a deck-level problem on attempt 2 is a tool error');
  const text = textOf(result.content);
  const lines = text.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2));
  assert.deepEqual(lines, validateDeck(deck).errors);
  assert.match(text, /`attempt: 3`/, 'the error asks for the next attempt');
  assert.equal(result._meta, undefined, 'no deck is sent to the player');
  return text;
}

// A brief on its own goes to the same player, and its text says what is showing.
export async function checkBrief(client: Client, name = 'thorough-brief.json') {
  const brief = await loadDeck(name);
  const result = await client.callTool({ name: 'ludify_render', arguments: { brief } });
  const text = textOf(result.content);
  assert.notEqual(result.isError, true, `a valid brief is not an error: ${text}`);
  assert.deepEqual(result._meta, { brief }, 'the brief reaches the player in _meta, with no deck');
  const sections = brief.parts.reduce((n: number, p: { sections: unknown[] }) => n + p.sections.length, 0);
  assert.equal(text, `The brief is showing inline: ${sections} sections in ${brief.parts.length} parts.`);
  return text;
}

// A brief near the size a model writes (60 KB) gets through the server.
export async function checkBigBrief(client: Client) {
  const brief = await loadDeck('thorough-brief.json');
  const block = brief.parts[0].sections[0].blocks[0];
  block.text += ` ${'More of the same evidence. '.repeat(Math.ceil((60 * 1024 - JSON.stringify(brief).length) / 27))}`;
  const bytes = new TextEncoder().encode(JSON.stringify(brief)).length;
  assert.ok(bytes >= 60 * 1024, `${bytes} bytes`);
  const result = await client.callTool({ name: 'ludify_render', arguments: { brief } });
  assert.notEqual(result.isError, true, textOf(result.content));
  assert.deepEqual(result._meta, { brief });
  return bytes;
}

// A partly broken brief shows on the first try; the text lists the problems and asks for one line to
// the user, not for a new brief.
export async function checkPartialBrief(client: Client, name: string) {
  const brief = await loadDeck(name);
  const result = await client.callTool({ name: 'ludify_render', arguments: { brief } });
  const text = textOf(result.content);
  assert.notEqual(result.isError, true, `a partly broken brief shows: ${text}`);
  const found = validateBrief(brief);
  assert.deepEqual(result._meta, { brief: found.brief }, 'the player gets the valid blocks and what is left out');
  assert.equal(found.brief?.skipped?.length, 1, `${name}: one section is named`);
  const lines = text.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2));
  assert.deepEqual(lines, found.errors, 'the text lists what is wrong');
  assert.equal(lines.length, 1, text);
  assert.ok(!JSON.stringify(result._meta).includes(lines[0]), 'the player never gets the errors');
  assert.match(text, /Tell the user in one line .*; call ludify_render again only if they ask/);
  return text;
}

// A broken frame: a tool error, with nothing for the player.
export async function checkBrokenFrame(client: Client) {
  const brief = await loadDeck('broken-frame-brief.json');
  const result = await client.callTool({ name: 'ludify_render', arguments: { brief } });
  const text = textOf(result.content);
  assert.equal(result.isError, true, 'a brief without its limits section is a tool error');
  assert.deepEqual(text.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2)), validateBrief(brief).errors);
  assert.deepEqual(result._meta, { format: 'brief' });
  return text;
}

// A brief broken in its hero and elsewhere: a tool error listing exactly what validateBrief found.
export async function checkBadBrief(client: Client) {
  const brief = await loadDeck('quick-brief.json');
  delete brief.hero.disclaimer;
  brief.parts[0].sections[0].src[0].url = 'http://example.org/';
  brief.parts[1].sections[0].blocks[0].type = 'panels';
  const result = await client.callTool({ name: 'ludify_render', arguments: { brief } });
  const text = textOf(result.content);
  assert.equal(result.isError, true, 'a broken brief is a tool error');
  const lines = text.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2));
  assert.deepEqual(lines, validateBrief(brief).errors, 'the error text lists exactly what validateBrief found');
  assert.equal(lines.length, 3, text);
  assert.match(text, /call ludify_render again with the whole brief/);
  assert.match(text, /ludify_guide with `format: "brief"`/, 'the error points to the brief manual');
  assert.deepEqual(result._meta, { format: 'brief' }, 'the player learns only that it was a brief');
  return text;
}

// Neither a deck nor a brief.
export async function checkNeither(client: Client) {
  const result = await client.callTool({ name: 'ludify_render', arguments: {} });
  const text = textOf(result.content);
  assert.equal(result.isError, true, 'neither a deck nor a brief is a tool error');
  assert.match(text, /needs a `deck` or a `brief`/);
  assert.equal(result._meta, undefined);
  return text;
}

// ludify_plan's sample input: a topic and two extras, one of each type.
export const PLAN_INPUT = {
  topic: 'Heat pumps for an old house',
  extras: [
    { type: 'choice', q: 'Which country are you in?', opts: ['Romania', 'Italy', 'Elsewhere'] },
    { type: 'text', q: 'How big is the house, in m²?' },
  ],
};

// The same form in Romanian: every one of its strings, translated.
export const PLAN_RO = {
  topic: 'Pompe de căldură pentru o casă veche',
  extras: [{ type: 'text', q: 'Ce suprafață are casa, în m²?' }],
  lang: 'ro',
  ui: {
    deciding: 'Ce ai de decis sau ce vrei să înțelegi?',
    format: 'Ce să fac?',
    depth: 'Cât de în profunzime să meargă cercetarea?',
    know: 'Ce știi deja?',
    deck: 'Un pachet: subiectul e nou pentru mine, vreau să intru în el',
    brief: 'Un brief: știu bazele, vreau în profunzime',
    both: 'Amândouă odată',
    deckNote: 'poți cere brieful după aceea',
    deckWord: 'un pachet',
    briefWord: 'un brief',
    bothWord: 'un pachet și un brief',
    quick: 'Rapid: o căutare mai scurtă, esențialul',
    thorough: 'Amănunțit: o căutare mai largă, mai multe surse primare',
    thoroughNote: 'Durează mai mult și poate atinge limitele de utilizare ale planurilor gratuite.',
    quickWord: 'rapid',
    thoroughWord: 'amănunțit',
    kicker: 'Ludify · înainte de cercetare',
    lead: 'Câteva întrebări, ca cercetarea să ți se potrivească. Sari peste oricare vrei.',
    submit: 'Începe cercetarea',
    composerNote: 'Răspunsurile tale ajung în caseta de mesaj; apasă Enter acolo ca să le trimiți.',
    sent: 'Trimis în chat ✓',
    sendEnter: 'E în caseta ta de mesaj: apasă Enter ca să trimiți. Claude poate afișa întâi un avertisment de siguranță; sunt doar răspunsurile tale.',
    sendFailed: 'Nu s-a putut trimite. Încearcă din nou sau copiază asta în chat:',
    badPlan: 'Întrebările au avut probleme, așa că nu sunt afișate. Asistentul le va corecta și va încerca din nou.',
    intro: 'Planul meu Ludify:',
    noAnswer: '(fără răspuns)',
  },
};

// ludify_plan in Romanian with one bad string: the form still opens, and the text names the string.
export async function checkPlanRo(client: Client) {
  const result = await client.callTool({ name: 'ludify_plan', arguments: { ...PLAN_RO, ui: { ...PLAN_RO.ui, submit: '<b>Începe</b>' } } });
  const text = textOf(result.content);
  assert.notEqual(result.isError, true, text);
  const { submit: _, ...ui } = PLAN_RO.ui;
  assert.deepEqual(result._meta, { plan: { ...PLAN_RO, ui } }, 'the translated strings reach the form, without the bad one');
  assert.match(text, /a message that starts "Planul meu Ludify:"/, 'the text names the translated intro');
  assert.deepEqual(text.split('\n').filter(l => l.startsWith('- `ui')), ['- `ui.submit` must be plain text, with no HTML or Markdown.'], text);
  return text;
}

// ludify_plan: a read-only tool that opens the narrowing form, with the plan in _meta for the form
// and, as text, the same questions and the research method.
export async function checkPlan(client: Client) {
  const { tools } = await client.listTools();
  const tool = tools.find(t => t.name === 'ludify_plan');
  assert.ok(tool, 'ludify_plan is listed');
  assert.equal(tool.annotations?.readOnlyHint, true, 'ludify_plan is read-only');
  const uri = (tool._meta as { ui?: { resourceUri?: string } })?.ui?.resourceUri;
  assert.match(uri ?? '', /^ui:\/\//, 'ludify_plan names its UI resource');

  const result = await client.callTool({ name: 'ludify_plan', arguments: PLAN_INPUT });
  const text = textOf(result.content);
  assert.notEqual(result.isError, true, text);
  assert.deepEqual((result._meta as { plan?: unknown })?.plan, PLAN_INPUT, 'the plan reaches the form in _meta');
  for (const q of [...Object.values(FIXED), ...PLAN_INPUT.extras.map(x => x.q)])
    assert.ok(text.includes(q), `the text fallback asks "${q}"`);
  assert.match(text, /Romania \/ Italy \/ Elsewhere/, 'the text fallback lists a choice\'s options');
  assert.match(text, /primary/, 'the method prefers primary sources');
  assert.match(text, /peer-reviewed/, 'the method prefers peer-reviewed sources');
  assert.match(text, /call ludify_guide/, 'the method says to call ludify_guide before writing');

  const { contents } = await client.readResource({ uri: uri! });
  const page = contents[0] as { mimeType?: string; text?: string };
  assert.equal(page.mimeType, 'text/html;profile=mcp-app');
  assert.match(page.text ?? '', /<main id="main"><\/main>/, 'the form page starts empty');
  return { uri: uri!, text, html: page.text! };
}

// Bad extras: a tool error listing exactly what validatePlan found, and nothing for the form.
export async function checkPlanErrors(client: Client) {
  const extras = [
    { type: 'slider', q: 'How warm do you keep it?' },
    { type: 'choice', q: 'Which fuel do you use now?', opts: ['Gas'] },
    { type: 'text', q: 'Your <b>budget</b>?' },
    { type: 'text', q: 'Anything else?' },
  ];
  for (const bad of [extras, extras.slice(0, 3)]) {
    const result = await client.callTool({ name: 'ludify_plan', arguments: { topic: PLAN_INPUT.topic, extras: bad } });
    assert.equal(result.isError, true, 'bad extras are a tool error');
    const lines = textOf(result.content).split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2));
    assert.deepEqual(lines, validatePlan(PLAN_INPUT.topic, bad).errors, 'the error text lists exactly what validatePlan found');
    assert.equal(result._meta, undefined, 'no plan is sent to the form');
  }
  const result = await client.callTool({ name: 'ludify_plan', arguments: { topic: PLAN_INPUT.topic, extras: extras.slice(0, 3) } });
  const text = textOf(result.content);
  assert.deepEqual(text.split('\n').filter(l => l.startsWith('- ')), [
    '- extra 1: `type` must be "choice" or "text".',
    '- extra 2: `opts` must list 2 to 6 options.',
    '- extra 3: `q` must be plain text, with no HTML or Markdown.',
  ], text);
  assert.match(text, /call ludify_plan again/, 'the error asks for another call');
  return text;
}
