import { describe, expect, it } from 'vitest';
import { Ajv2020 } from 'ajv/dist/2020.js';
import schema from '../deck.schema.json' with { type: 'json' };
import quick from '../fixtures/quick-deck.json' with { type: 'json' };
import learn from '../fixtures/learn-deck.json' with { type: 'json' };
import thorough from '../fixtures/thorough-deck.json' with { type: 'json' };
import { MAX_DECK_BYTES, partialDeck, validateDeck } from './validate.ts';

type Json = any; // fixtures are edited freely to break them

// A failing fixture: a copy of a valid deck with one thing broken.
const broken = (base: Json, edit: (deck: Json) => void): Json => {
  const deck = structuredClone(base);
  edit(deck);
  return deck;
};
const errorsOf = (deck: unknown) => validateDeck(deck).errors;

const SRC = 'the source: an https URL, or {"notes": true} for a fact from the user\'s notes';
const TAG = 'the source tag: {"source": one of official, study, test, vendor, notes}, plus "grade" (strong, moderate, weak, none, against) when the card claims an effect';

describe('valid decks', () => {
  it('accepts a quick deck (2 worlds) as it is', () => {
    expect(validateDeck(quick)).toEqual({ ok: true, errors: [], deck: quick, skipped: [] });
  });

  it('accepts a thorough deck (4 worlds) as it is', () => {
    expect(validateDeck(thorough)).toEqual({ ok: true, errors: [], deck: thorough, skipped: [] });
  });

  it('reads a deck given as JSON text', () => {
    expect(validateDeck(JSON.stringify(quick)).deck).toEqual(quick);
  });

  it('is a valid draft 2020-12 schema that another validator agrees with', () => {
    const ajv = new Ajv2020({ allErrors: true });
    const check = ajv.compile(schema);
    expect(check(quick)).toBe(true);
    expect(check(thorough)).toBe(true);
    expect(check(learn)).toBe(true);
    expect(check(broken(quick, d => { d.worlds[0].cards[1].right = 'one'; }))).toBe(false);
  });
});

describe('deck-level errors leave no deck', () => {
  it('rejects a deck over 64 KB', () => {
    const big = broken(quick, d => { d.worlds[0].cards[0].more = 'x'.repeat(MAX_DECK_BYTES); });
    const result = validateDeck(big);
    expect(result.deck).toBeNull();
    expect(result.errors).toEqual([`The deck is ${new TextEncoder().encode(JSON.stringify(big)).length.toLocaleString('en')} bytes; the limit is 65,536 (64 KB), so shorten it.`]);
  });

  it('rejects text that is not JSON', () => {
    expect(errorsOf('{"lang": "en",')).toEqual([expect.stringMatching(/^The deck isn't valid JSON: .+\.$/)]);
  });

  it('rejects a deck that is not an object', () => {
    expect(errorsOf([])).toEqual(['The deck must be a JSON object with `lang` and `worlds`.']);
  });

  it('accepts sound BCP 47 tags and rejects the rest', () => {
    for (const lang of ['en', 'pt-BR', 'zh-Hant-TW', 'de-CH-1996', 'es-419', 'x-ludify', 'en-x-test', 'en-US-u-ca-gregory'])
      expect(validateDeck(broken(quick, d => { d.lang = lang; })).ok, lang).toBe(true);
    for (const lang of ['en-US-US', 'English', 'en-', 'en--US', 'e', 'en-x', 'de-1996-1996', 'en-a-bbb-a-ccc'])
      expect(errorsOf(broken(quick, d => { d.lang = lang; }))[0], lang).toMatch(/^deck: `lang` must be the deck's language as a BCP 47 tag/);
  });

  it('needs lang as a BCP 47 tag', () => {
    expect(errorsOf(broken(quick, d => { delete d.lang; }))).toEqual([
      'deck: `lang` is missing; add the deck\'s language as a BCP 47 tag, such as "en", "ro" or "pt-BR".',
    ]);
    expect(errorsOf(broken(quick, d => { d.lang = 'English'; }))).toEqual([
      'deck: `lang` must be the deck\'s language as a BCP 47 tag, such as "en", "ro" or "pt-BR".',
    ]);
  });

  it('names unknown deck fields', () => {
    expect(errorsOf(broken(quick, d => { d.title = 'x'; }))).toEqual(['deck: `title` isn\'t a deck field; remove it.']);
  });

  it('needs 2 or 4 worlds', () => {
    const three = broken(thorough, d => { d.worlds.splice(1, 1); });
    expect(errorsOf(three)).toEqual(['The deck has 3 worlds; it needs 2 (quick) or 4 (thorough).']);
  });

  it('needs every world field', () => {
    const result = validateDeck(broken(quick, d => { d.worlds[0].c = 'w5'; delete d.worlds[0].recap; }));
    expect(result.deck).toBeNull();
    expect(result.errors).toEqual([
      'world 1: `recap` is missing; add the world\'s key points, shown when the world ends: 1 to 3 texts the reader should still know tomorrow.',
      'world 1: `c` must be the world\'s colour: one of w1, w2, w3, w4.',
    ]);
  });

  it('turns down a world with a badge: Ludify gives none', () => {
    const result = validateDeck(broken(quick, d => { d.worlds[0].badge = { ico: '💶', name: 'Cost Counter' }; }));
    expect(result.deck).toBeNull();
    expect(result.errors).toEqual(["world 1: `badge` isn't a world field; remove it."]);
  });

  it('turns down XP on the summary card: reaching a card earns none', () => {
    const result = validateDeck(broken(quick, d => { d.worlds[1].cards[2].xp = 20; }));
    expect(result.deck).toBeNull();
    expect(result.errors).toEqual(["world 2, card 3: `xp` isn't a field of a summary card; remove it."]);
  });

  it('needs each world id once', () => {
    expect(errorsOf(broken(quick, d => { d.worlds[1].id = 'costs'; d.worlds[1].cards[2].from = [['costs', 0]]; }))).toEqual([
      'world 2: `id` "costs" is already used by world 1; give each world its own id.',
      'world 2, card 3: `from` entry 1 points at card index 0 of world "costs", which isn\'t a `decide` card; point it at one (card indexes count from 0).',
    ]);
  });

  it('needs a decision world last: decide cards only, then one summary', () => {
    expect(errorsOf(broken(quick, d => { d.worlds[1].cards.splice(0, 2, structuredClone(d.worlds[0].cards[1])); }))).toEqual([
      'world 2: the last world is the decision world, so it needs `decide` cards and then one `summary`; it has no `decide` card.',
      'world 2, card 1: the decision world holds only `decide` cards and one `summary`; move this `quiz` card to an earlier world.',
      'world 2, card 2: `from` entry 1 points at card index 0 of world "decide", which isn\'t a `decide` card; point it at one (card indexes count from 0).',
      'world 2, card 2: `from` entry 2 points at card index 1 of world "decide", which isn\'t a `decide` card; point it at one (card indexes count from 0).',
    ]);
  });

  it('needs the summary as the decision world\'s last card, and only there', () => {
    expect(errorsOf(broken(quick, d => { d.worlds[1].cards.pop(); }))).toEqual([
      'world 2: the decision world must end with one `summary` card; add it after the `decide` cards.',
    ]);
    expect(errorsOf(broken(quick, d => { d.worlds[1].cards.unshift(d.worlds[1].cards.pop()); d.worlds[1].cards[0].from = [['decide', 1]]; }))).toEqual([
      'world 2, card 1: the `summary` card must be the decision world\'s last card; move it to the end.',
    ]);
    expect(errorsOf(broken(quick, d => { d.worlds[0].cards.splice(0, 0, structuredClone(d.worlds[1].cards[2])); }))).toEqual([
      'world 1, card 1: a `summary` card belongs only at the end of the decision world; move it there.',
    ]);
  });

  it('needs exactly one limits card, right before the decision world', () => {
    const limits = (d: Json) => d.worlds[0].cards.pop();
    expect(errorsOf(broken(quick, limits))).toEqual([
      'The deck has no limits card; add an `info` card with `kind: "limits"` as the last card of world 1, right before the decision world.',
    ]);
    expect(errorsOf(broken(quick, d => { d.worlds[0].cards.unshift(structuredClone(d.worlds[0].cards.at(-1))); }))).toEqual([
      'world 1, card 1: the deck has more than one limits card; keep one, as the last card of world 1.',
    ]);
    expect(errorsOf(broken(thorough, d => { d.worlds[0].cards.push(d.worlds[2].cards.pop()); }))).toEqual([
      'world 1, card 4: the limits card must be the last card of world 3, right before the decision world; move it there.',
    ]);
  });

  it('needs summary.from to point at existing decide cards', () => {
    expect(errorsOf(broken(quick, d => { d.worlds[1].cards[2].from = [['decide', 0], ['nowhere', 0], ['costs', 1], ['decide', 9]]; }))).toEqual([
      'world 2, card 3: `from` entry 2 points at world "nowhere", which doesn\'t exist; use a world `id` from this deck.',
      'world 2, card 3: `from` entry 3 points at card index 1 of world "costs", which isn\'t a `decide` card; point it at one (card indexes count from 0).',
      'world 2, card 3: `from` entry 4 points at card index 9 of world "decide", which isn\'t a `decide` card; point it at one (card indexes count from 0).',
    ]);
  });

  it('leaves no deck when a card the structure needs is broken', () => {
    const summary = validateDeck(broken(quick, d => { d.worlds[1].cards[2].from = []; }));
    expect(summary.deck).toBeNull();
    expect(summary.errors).toEqual(['world 2, card 3: `from` must be the decide cards to collect, as [world id, card index counting from 0] pairs.']);
    const limits = validateDeck(broken(quick, d => { d.worlds[0].cards[4].p = 3; }));
    expect(limits.deck).toBeNull();
    expect(limits.errors).toEqual(['world 1, card 5: `p` must be the body: text, or a list of paragraphs.']);
  });

  it('still checks the structure when a card is not an object', () => {
    const noLimits = validateDeck(broken(quick, d => { d.worlds[0].cards.pop(); d.worlds[0].cards[1] = 'quiz'; }));
    expect(noLimits.deck).toBeNull();
    expect(noLimits.errors).toEqual([
      'The deck has no limits card; add an `info` card with `kind: "limits"` as the last card of world 1, right before the decision world.',
      'world 1, card 2: the card must be an object with `type` and `h`.',
    ]);
    const noSummary = validateDeck(broken(quick, d => { d.worlds[1].cards.pop(); d.worlds[0].cards[1] = null; }));
    expect(noSummary.deck).toBeNull();
    expect(noSummary.errors).toEqual([
      'world 2: the decision world must end with one `summary` card; add it after the `decide` cards.',
      'world 1, card 2: the card must be an object with `type` and `h`.',
    ]);
  });

  it('never throws, whatever it is given', () => {
    const cyclic: Json = { lang: 'en' };
    cyclic.worlds = [cyclic];
    const odd: unknown[] = [undefined, null, 1, 'x', [], {}, 10n, cyclic, { lang: 'en', worlds: [null] }, { lang: 'en', worlds: [{ cards: [null, 1, []] }] },
      { lang: 'en', worlds: [{ cards: 'x' }, { cards: [{ type: 'summary', from: 'x' }] }] }, broken(quick, d => { d.worlds[1].cards[2].from = [[1, 'x']]; })];
    for (const input of odd) {
      const result = validateDeck(input);
      expect(result.ok).toBe(false);
      expect(result.deck).toBeNull();
      expect(result.errors.length).toBeGreaterThan(0);
    }
  });

  it('leaves no deck when a world has no valid card left', () => {
    const result = validateDeck(broken(thorough, d => { for (const c of d.worlds[1].cards) delete c.src; }));
    expect(result.deck).toBeNull();
    expect(result.errors).toEqual([
      `world 2, card 1: \`src\` is missing; add ${SRC}.`,
      `world 2, card 2: \`src\` is missing; add ${SRC}.`,
      `world 2, card 3: \`src\` is missing; add ${SRC}.`,
      'world 2 has no valid cards left; fix its cards.',
    ]);
  });
});

describe('card errors drop only that card', () => {
  const one = (edit: (d: Json) => void, base: Json = quick) => validateDeck(broken(base, edit));

  it('plays the rest of the deck and lists the skipped card', () => {
    const result = one(d => { delete d.worlds[0].cards[1].why; });
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual(['world 1, card 2: `why` is missing; add the explanation shown after the play, naming the number, the reason or the source.']);
    expect(result.skipped).toEqual([{ world: 1, card: 2, type: 'quiz', h: 'What drives running costs most?', errors: result.errors }]);
    const expected = broken(quick, d => { d.worlds[0].cards.splice(1, 1); });
    expect(result.deck).toEqual(expected);
  });

  it('keeps summary.from on the same decide cards after a drop', () => {
    const result = one(d => {
      d.worlds[0].cards.splice(2, 0, structuredClone(d.worlds[1].cards[0]));
      d.worlds[1].cards[2].from.push(['costs', 2]);
      d.worlds[0].cards[0].src = 'http://example.org/not-https';
    });
    expect(result.errors).toEqual([`world 1, card 1: \`src\` must be ${SRC}.`]);
    expect(result.deck!.worlds[0].cards[1].type).toBe('decide');
    expect(result.deck!.worlds[1].cards[2].from).toEqual([['decide', 0], ['decide', 1], ['costs', 1]]);
  });

  it('has eight card types and no challenge', () => {
    expect(one(d => { d.worlds[0].cards[1] = { type: 'challenge', h: 'Break even', calc: 'v => v' }; }).errors).toEqual([
      'world 1, card 2: `type` must be the card type: one of info, big, quiz, guess, order, multi, decide, summary.',
    ]);
  });

  it('has no ticket on decide cards', () => {
    expect(one(d => { d.worlds[0].cards.splice(0, 0, { ...structuredClone(d.worlds[1].cards[0]), ticket: 'https://example.org/1' }); d.worlds[1].cards[2].from = [['decide', 0]]; }).errors).toEqual([
      'world 1, card 1: `ticket` isn\'t a field of a decide card; remove it.',
    ]);
  });

  it('needs number formats as templates', () => {
    expect(one(d => { d.worlds[0].cards[2].fmt = "v => v + ' min'"; }).errors).toEqual([
      'world 1, card 3: `fmt` must be a number template with {v} or {v:N} (N decimals, 0 to 20), such as "{v} min" or "g = {v:2}".',
    ]);
    expect(one(d => { d.worlds[0].cards[2].fmt = '{v:21}'; }).errors).toHaveLength(1);
  });

  it('needs src on every factual card: an https URL or {"notes": true}', () => {
    expect(one(d => { delete d.worlds[0].cards[1].src; }).errors).toEqual([`world 1, card 2: \`src\` is missing; add ${SRC}.`]);
    expect(one(d => { d.worlds[0].cards[1].src = 'Smith 2020 · [table](https://example.org)'; }).errors).toEqual([`world 1, card 2: \`src\` must be ${SRC}.`]);
    expect(one(d => { d.worlds[0].cards[1].src = { notes: false }; }).errors).toEqual([`world 1, card 2: \`src\` must be ${SRC}.`]);
    expect(one(d => { d.worlds[0].cards[1].src = 'https://example.org/a b'; }).errors).toEqual([`world 1, card 2: \`src\` must be ${SRC}.`]);
    for (const src of ['https://#', 'https://', 'https:///path', 'https://?q', 'https://[::1', 'https://user@example.org'])
      expect(one(d => { d.worlds[0].cards[1].src = src; }).errors, src).toEqual([`world 1, card 2: \`src\` must be ${SRC}.`]);
  });

  it('exempts only the limits card from src', () => {
    expect(one(d => { delete d.worlds[0].cards[4].kind; }).errors).toEqual([
      'The deck has no limits card; add an `info` card with `kind: "limits"` as the last card of world 1, right before the decision world.',
      `world 1, card 5: \`tag\` is missing; add ${TAG}.`,
      `world 1, card 5: \`src\` is missing; add ${SRC}.`,
    ]);
    expect(one(d => { d.worlds[0].cards[1].kind = 'limits'; }).errors[0]).toBe(
      'world 1, card 2: the deck has more than one limits card; keep one, as the last card of world 1.');
  });

  it('needs a source tag on info cards, with an optional evidence grade', () => {
    expect(one(d => { delete d.worlds[0].cards[0].tag; }).errors).toEqual([`world 1, card 1: \`tag\` is missing; add ${TAG}.`]);
    expect(one(d => { d.worlds[0].cards[0].tag = 'Strong evidence'; }).errors).toEqual([`world 1, card 1: \`tag\` must be ${TAG}.`]);
    expect(one(d => { d.worlds[0].cards[0].tag = { source: 'blog' }; }).errors).toEqual([`world 1, card 1: \`tag\` must be ${TAG}.`]);
    expect(one(d => { d.worlds[0].cards[0].tag = { source: 'study', grade: 'great' }; }).errors).toEqual([`world 1, card 1: \`tag\` must be ${TAG}.`]);
    expect(one(d => { d.worlds[0].cards[0].tag = { source: 'study', grade: 'strong' }; }).ok).toBe(true);
  });

  it('checks indexes and ranges inside a card', () => {
    expect(one(d => { d.worlds[0].cards[1].right = 3; }).errors).toEqual([
      'world 1, card 2: `right` is 3, but the card has 3 options; use an index from 0 to 2.',
    ]);
    expect(one(d => { d.worlds[2].cards[0].right = [1, 4]; }, thorough).errors).toEqual([
      'world 3, card 1: `right` has 4, but the card has 4 options; use indexes from 0 to 3.',
    ]);
    expect(one(d => { d.worlds[1].cards[1].shown = [2, 0, 0]; }, thorough).errors).toEqual([
      'world 2, card 2: `shown` must list each index of `items` (0 to 2) exactly once.',
    ]);
    expect(one(d => { d.worlds[0].cards[2].start = 7; }).errors).toEqual([
      'world 1, card 3: `start` (7) must be between `min` and `max` (1 to 6).',
    ]);
    expect(one(d => { d.worlds[0].cards[2].min = 6; }).errors).toEqual([
      'world 1, card 3: `min` (6) must be less than `max` (6).',
    ]);
  });

  it('drops a broken decide card while another decision remains, and re-points the summary', () => {
    const result = one(d => { delete d.worlds[1].cards[0].short; });
    expect(result.errors).toEqual(['world 2, card 1: `short` is missing; add a short name for the decision, used in the summary.']);
    expect(result.skipped.map(s => [s.world, s.card])).toEqual([[2, 1]]);
    expect(result.deck).toEqual(broken(quick, d => { d.worlds[1].cards.splice(0, 1); d.worlds[1].cards[1].from = [['decide', 0]]; }));
  });

  it('checks decide cards for indexes too', () => {
    const result = one(d => { d.worlds[1].cards[0].lean = 3; d.worlds[1].cards[0].after.pop(); });
    expect(result.errors).toEqual([
      'world 2, card 1: `lean` is 3, but the card has 3 options; use an index from 0 to 2.',
      'world 2, card 1: `after` has 2 texts for 3 options; give one per option.',
    ]);
    expect(result.deck!.worlds[1].cards).toHaveLength(2);
  });

  it('leaves no deck when no decision is left', () => {
    const none = one(d => { delete d.worlds[1].cards[0].short; delete d.worlds[1].cards[1].short; });
    expect(none.deck).toBeNull();
    expect(none.errors.at(-1)).toBe('world 2 has no valid `decide` card left; fix its decide cards.');
    const uncollected = one(d => { delete d.worlds[1].cards[0].short; d.worlds[1].cards[2].from = [['decide', 0]]; });
    expect(uncollected.deck).toBeNull();
    expect(uncollected.errors.at(-1)).toBe('world 2, card 3: every card `from` points at was skipped; fix those decide cards.');
  });

  it('reports every broken field of a card, once each', () => {
    expect(one(d => { d.worlds[0].cards[1].opts = ['a', 1, 'c', 'd', 'e']; d.worlds[0].cards[1].extra = 1; delete d.worlds[0].cards[1].h; }).errors).toEqual([
      'world 1, card 2: `h` is missing; add the headline, which states the point.',
      'world 1, card 2: `opts` must be 2 to 4 options, each a text.',
      'world 1, card 2: `extra` isn\'t a field of a quiz card; remove it.',
    ]);
  });

  it('names a card that is not an object', () => {
    expect(one(d => { d.worlds[0].cards[1] = 'quiz'; }).errors).toEqual(['world 1, card 2: the card must be an object with `type` and `h`.']);
  });
});

describe('a deck that ends on a Check-yourself world', () => {
  const THREADS = 'the threads the user can ask to go deeper on, in a Check-yourself world only: a list of 3 to 6 plain texts without HTML tags';
  const one = (edit: (d: Json) => void) => validateDeck(broken(learn, edit));
  const thread = 'Un subiect';

  it('is accepted as it is, with 3 to 6 threads', () => {
    expect(validateDeck(learn)).toEqual({ ok: true, errors: [], deck: learn, skipped: [] });
    for (const n of [3, 6]) expect(one(d => { d.worlds[1].cards[3].threads = Array(n).fill(thread); }).ok, `${n} threads`).toBe(true);
  });

  it('is accepted on thorough depth too', () => {
    expect(validateDeck(broken(thorough, d => { d.worlds[3].cards = structuredClone(learn.worlds[1].cards); })).errors).toEqual([]);
  });

  it('needs 3 to 6 threads, each plain text', () => {
    for (const threads of [Array(2).fill(thread), Array(7).fill(thread), [thread, thread, '<b>x</b>'], [thread, thread, ''], [thread, thread, ' \n'], 'x']) {
      const result = one(d => { d.worlds[1].cards[3].threads = threads; });
      expect(result.deck).toBeNull();
      expect(result.errors).toEqual([`world 2, card 4: \`threads\` must be ${THREADS}.`]);
    }
  });

  it('is never mixed with the decision world', () => {
    const decide = structuredClone(quick.worlds[1].cards[0]);
    const mixed = one(d => { d.worlds[1].cards.unshift(decide); });
    expect(mixed.deck).toBeNull();
    expect(mixed.errors).toEqual([
      'world 2, card 1: the Check-yourself world holds only `quiz`, `order` and `guess` cards and one `summary`; remove this `decide` card, or, if the user is deciding something, end on `decide` cards and a `summary` with `from` instead.',
    ]);
    const earlier = one(d => { d.worlds[0].cards.unshift(decide); });
    expect(earlier.deck).toBeNull();
    expect(earlier.errors).toEqual([
      'world 1, card 1: a deck that ends on a Check-yourself world has no `decide` cards; remove this one, or, if the user is deciding something, end on `decide` cards and a `summary` with `from` instead.',
    ]);
    expect(one(d => { d.worlds[1].cards[3].from = [['verifica', 0]]; }).errors).toEqual([
      'world 2, card 4: the `summary` has both `from` and `threads`; keep only `from` after `decide` cards, or only `threads` after recall cards.',
    ]);
    expect(errorsOf(broken(quick, d => { d.worlds[1].cards.splice(1, 0, structuredClone(d.worlds[0].cards[1])); d.worlds[1].cards[3].from = [['decide', 0], ['decide', 2]]; }))).toEqual([
      'world 2, card 2: the decision world holds only `decide` cards and one `summary`; move this `quiz` card to an earlier world.',
    ]);
  });

  it('turns away other cards, and needs a recall card', () => {
    expect(one(d => { d.worlds[1].cards.unshift(structuredClone(d.worlds[0].cards[0])); }).errors).toEqual([
      'world 2, card 1: the Check-yourself world holds only `quiz`, `order` and `guess` cards and one `summary`; move this `info` card to an earlier world.',
    ]);
    expect(one(d => { d.worlds[1].cards.splice(0, 3); }).errors).toEqual([
      'world 2: the Check-yourself world needs at least one recall card (`quiz`, `order` or `guess`) before its `summary`.',
    ]);
  });

  it('needs the limits card right before it', () => {
    expect(one(d => { d.worlds[0].cards.pop(); }).errors).toEqual([
      'The deck has no limits card; add an `info` card with `kind: "limits"` as the last card of world 1, right before the Check-yourself world.',
    ]);
  });

  it('needs a summary with threads at the end', () => {
    expect(one(d => { d.worlds[1].cards.pop(); }).errors).toEqual([
      'world 2: the Check-yourself world must end with one `summary` card; add it after the recall cards.',
    ]);
    expect(one(d => { delete d.worlds[1].cards[3].threads; }).errors).toEqual([
      `world 2, card 4: \`threads\` is missing; add ${THREADS}.`,
    ]);
    expect(errorsOf(broken(quick, d => { delete d.worlds[1].cards[2].from; }))).toEqual([
      'world 2, card 3: `from` is missing; add the decide cards to collect, as [world id, card index counting from 0] pairs.',
    ]);
  });

  it('leaves a broken recall card out and keeps the rest', () => {
    const result = one(d => { d.worlds[1].cards[0].right = 9; });
    expect(result.errors).toEqual(['world 2, card 1: `right` is 9, but the card has 2 options; use an index from 0 to 1.']);
    expect(partialDeck(result)).toEqual({
      ...broken(learn, d => { d.worlds[1].cards.splice(0, 1); }),
      skipped: [{ world: 2, card: 1, type: 'quiz', h: learn.worlds[1].cards[0].h }],
    });
  });

  it('leaves no deck when every recall card is broken', () => {
    const result = one(d => { for (const c of d.worlds[1].cards.slice(0, 3)) delete c.why; });
    expect(result.deck).toBeNull();
    expect(result.errors.at(-1)).toBe('world 2 has no valid recall card (`quiz`, `order` or `guess`) left; fix its recall cards.');
  });
});

describe('the ui block', () => {
  it('drops a broken string and keeps the deck', () => {
    const result = validateDeck(broken(thorough, d => { d.ui.next = '<b>Next</b>'; d.ui.whyWin = 'won'; d.ui.tags.challenge = 'Challenge'; }));
    expect(result.errors).toEqual([
      'deck: `ui.tags.challenge` isn\'t one of the engine\'s strings; remove it.',
      'deck: `ui.next` must be plain text without HTML tags.',
      'deck: `ui.whyWin` isn\'t one of the engine\'s strings; remove it.',
    ]);
    expect(result.deck).toEqual(broken(thorough, d => { delete d.ui.next; }));
    expect(result.skipped).toEqual([]);
  });

  it('needs ui.fullLink to be an https URL with a host', () => {
    const result = validateDeck(broken(thorough, d => { d.ui.fullLink = 'https://#'; }));
    expect(result.errors).toEqual(['deck: `ui.fullLink` must be an https URL.']);
    expect(result.deck!.ui).not.toHaveProperty('fullLink');
  });

  it('allows text that only mentions < and >', () => {
    expect(validateDeck(broken(thorough, d => { d.ui.lead = 'd < 0.5 is small, > 0.8 large'; })).ok).toBe(true);
  });
});

describe('partialDeck: the deck a failed retry plays', () => {
  it('is the valid cards plus a `skipped` list naming each card left out, without the English errors', () => {
    const result = validateDeck(broken(quick, d => { delete d.worlds[0].cards[0].src; d.worlds[0].cards[1].right = 9; }));
    expect(partialDeck(result)).toEqual({
      ...result.deck,
      skipped: [
        { world: 1, card: 1, type: 'info', h: quick.worlds[0].cards[0].h },
        { world: 1, card: 2, type: 'quiz', h: quick.worlds[0].cards[1].h },
      ],
    });
  });

  it('is null when no deck can be played', () => {
    expect(partialDeck(validateDeck(broken(quick, d => { d.worlds[1].cards.pop(); })))).toBeNull();
  });

  it('is the deck as it is when nothing was skipped', () => {
    expect(partialDeck(validateDeck(quick))).toEqual(quick);
  });
});

describe('a card that names a section of the brief sent with the deck', () => {
  const link = (id: unknown) => broken(quick, d => { d.worlds[0].cards[1].brief = id; });
  const ids = new Set(['running']);

  it('is fine when the brief has the section', () => {
    expect(validateDeck(link('running'), ids).errors).toEqual([]);
  });

  it('is a broken card when the section was never in the brief, left out like any other', () => {
    const result = validateDeck(link('runing'), ids);
    expect(result.errors).toEqual(['world 1, card 2: `brief` is "runing", which isn\'t a section of the brief; use a section\'s `id`, or leave `brief` out.']);
    expect(result.skipped).toMatchObject([{ world: 1, card: 2, h: 'What drives running costs most?' }]);
    expect(partialDeck(result)!.worlds[0].cards).toHaveLength(4);
  });

  it('is fine when no brief says which sections there are', () => {
    expect(validateDeck(link('running')).errors).toEqual([]);
  });

  it('is a broken card when it names no id at all', () => {
    expect(validateDeck(link(3), ids).errors).toEqual(['world 1, card 2: `brief` must be the `id` of the section of the brief, sent in the same call, that says more on this card.']);
  });
});
