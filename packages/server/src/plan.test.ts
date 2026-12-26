import { describe, expect, it } from 'vitest';
import { PLAN_RO } from '../scripts/render-checks.ts';
import { checkWords, FIXED, type Format, MAX_EXTRAS, planMessage, planText, validatePlan } from './plan.ts';

const choice = { type: 'choice' as const, q: 'Which country are you in?', opts: ['Romania', 'Italy', 'Elsewhere'] };
const text = { type: 'text' as const, q: 'How big is the house, in m²?' };

describe('validatePlan', () => {
  it('takes a topic alone, with no extras', () => {
    expect(validatePlan('Heat pumps', undefined)).toEqual({ ok: true, errors: [], plan: { topic: 'Heat pumps', extras: [] } });
  });

  it('takes up to three extras of either type and trims the text', () => {
    const r = validatePlan('  Heat pumps ', [choice, { ...text, q: ' How big is the house, in m²? ' }, text]);
    expect(r.errors).toEqual([]);
    expect(r.plan?.topic).toBe('Heat pumps');
    expect(r.plan?.extras).toEqual([choice, text, text]);
  });

  it('takes extras sent as a JSON string', () => {
    expect(validatePlan('Heat pumps', JSON.stringify([choice])).plan?.extras).toEqual([choice]);
  });

  it('names each problem exactly, by its place', () => {
    const r = validatePlan('Heat pumps', [
      { type: 'slider', q: 'How warm?' },
      { type: 'choice', q: '', opts: ['Only one'] },
      { type: 'text', q: 'Your <b>budget</b>?', hint: 'x' },
    ]);
    expect(r.ok).toBe(false);
    expect(r.errors).toEqual([
      'extra 1: `type` must be "choice" or "text".',
      'extra 2: `q` must be a question of 1 to 120 characters.',
      'extra 2: `opts` must list 2 to 6 options.',
      'extra 3: `hint` isn\'t a field of an extra; use only `type`, `q` and, for a choice, `opts`.',
      'extra 3: `q` must be plain text, with no HTML or Markdown.',
    ]);
  });

  it('allows at most three extras', () => {
    expect(validatePlan('Heat pumps', [text, text, text, text]).errors).toEqual([`extras: give at most ${MAX_EXTRAS} questions; this has 4.`]);
  });

  it('rejects extras that are not a list, and a missing topic', () => {
    expect(validatePlan('', { q: 'x' }).errors).toEqual([
      'topic: give the topic in a few words (1 to 200 characters).',
      'extras: must be a JSON list of questions, like [{"type": "text", "q": "Which country are you in?"}].',
    ]);
    expect(validatePlan('Heat pumps', '[not json').errors).toEqual([
      'extras: must be a JSON list of questions, like [{"type": "text", "q": "Which country are you in?"}].',
    ]);
  });

  it('checks each option, and repeats a question the fixed ones already ask', () => {
    const r = validatePlan('Heat pumps', [
      { type: 'choice', q: 'Which kind?', opts: ['Air', 'Air', 42, 'x'.repeat(61)] },
      { type: 'text', q: 'What do you already know?' },
    ]);
    expect(r.errors).toEqual([
      'extra 1: option 2 repeats option 1.',
      'extra 1: option 3 must be plain text of 1 to 60 characters.',
      'extra 1: option 4 must be plain text of 1 to 60 characters.',
      'extra 2: `q` repeats a question the form always asks; ask something about the topic itself.',
    ]);
  });

  it('rejects a text extra with options', () => {
    expect(validatePlan('Heat pumps', [{ ...text, opts: ['a', 'b'] }]).errors).toEqual([
      'extra 1: `opts` is only for a choice; remove it or make `type` "choice".',
    ]);
  });
});

describe('checkWords', () => {
  it('takes a whole Romanian form, as an object or a JSON string', () => {
    const want = { words: { lang: 'ro', ui: PLAN_RO.ui }, dropped: [] };
    expect(checkWords('ro', PLAN_RO.ui)).toEqual(want);
    expect(checkWords('RO', JSON.stringify(PLAN_RO.ui))).toEqual(want);
  });

  it('takes none: the form is in English', () => {
    expect(checkWords(undefined, undefined)).toEqual({ words: {}, dropped: [] });
  });

  it('drops each bad string by name and keeps the good ones', () => {
    const r = checkWords('ro', { know: ' Ce știi deja? ', deciding: 7, depth: 'a'.repeat(81), submit: '**Începe**', sent: 'a\nb', button: 'x', toString: 'y' });
    expect(r).toEqual({
      words: { lang: 'ro', ui: { know: 'Ce știi deja?' } },
      dropped: [
        '`ui.deciding` must be a string.',
        '`ui.depth` must be one line of 1 to 80 characters.',
        '`ui.submit` must be plain text, with no HTML or Markdown.',
        '`ui.sent` must be one line of 1 to 80 characters.',
        '`ui.button` isn\'t one of the form\'s strings.',
        '`ui.toString` isn\'t one of the form\'s strings.',
      ],
    });
  });

  it('drops a `lang` that isn\'t a language tag and a `ui` that isn\'t an object', () => {
    expect(checkWords('r o', ['x'])).toEqual({ words: {}, dropped: [
      '`lang` must be a BCP 47 language tag, such as "ro" or "pt-BR".',
      '`ui` must be a JSON object of the form\'s strings.',
    ] });
  });
});

describe('a plan in Romanian', () => {
  const { words } = checkWords(PLAN_RO.lang, PLAN_RO.ui);

  it('rejects an extra that repeats a translated question, or the English one', () => {
    const r = validatePlan('Pompe', [{ type: 'text', q: 'ce știi deja' }, { type: 'text', q: 'What do you already know?' }, text], words);
    expect(r.errors).toEqual([1, 2].map(n => `extra ${n}: \`q\` repeats a question the form always asks; ask something about the topic itself.`));
    expect(validatePlan('Pompe', [{ type: 'text', q: 'Ce știi deja?' }]).ok).toBe(true);
  });

  it('posts the message in Romanian', () => {
    const plan = validatePlan('Pompe de căldură', PLAN_RO.extras, words).plan!;
    expect(planMessage(plan, { deciding: 'Dacă schimb centrala', format: 'brief', depth: 'thorough', know: '', extras: ['120'] })).toBe([
      'Planul meu Ludify: Pompe de căldură',
      '- Ce ai de decis sau ce vrei să înțelegi?: Dacă schimb centrala',
      '- Ce să fac?: un brief',
      '- Cât de în profunzime să meargă cercetarea?: amănunțit',
      '- Ce știi deja?: (fără răspuns)',
      '- Ce suprafață are casa, în m²?: 120',
    ].join('\n'));
  });

  it('falls back to English for each missing string', () => {
    const plan = { topic: 'Pompe', extras: [], ui: { know: 'Ce știi deja?' } };
    expect(planMessage(plan, { deciding: 'x', know: 'y', extras: [] })).toBe(
      'My Ludify plan: Pompe\n- What are you deciding, or what do you want to understand?: x\n- What should I make?: a deck\n- How deep should the research go?: quick\n- Ce știi deja?: y');
  });

  it('tells the model the exact intro, what the depth words mean and the questions in Romanian', () => {
    const t = planText({ topic: 'Pompe', extras: [], ...words });
    expect(t).toContain('a message that starts "Planul meu Ludify:"');
    expect(t).not.toContain('My Ludify plan');
    expect(t).toContain('In that message, "rapid" means quick and "amănunțit" means thorough');
    for (const q of ['deciding', 'format', 'depth', 'know', 'deck', 'deckNote', 'brief', 'both', 'quick', 'thorough', 'thoroughNote'] as const) expect(t).toContain(PLAN_RO.ui[q]);
    expect(t).not.toContain(FIXED.deciding);
    expect(t).toContain('`format: "deck"` for "un pachet", `"brief"` for "un brief", `"both"` for "un pachet și un brief"');
  });
});

describe('planMessage', () => {
  it('lists every answer under the topic, in the form\'s order', () => {
    const plan = { topic: 'Heat pumps', extras: [choice, text] };
    const msg = planMessage(plan, { deciding: 'Whether to replace\n my gas boiler', format: 'both', depth: 'thorough', know: '', extras: ['Romania', ' 120 '] });
    expect(msg).toBe([
      'My Ludify plan: Heat pumps',
      `- ${FIXED.deciding}: Whether to replace my gas boiler`,
      `- ${FIXED.format}: a deck and a brief`,
      `- ${FIXED.depth}: thorough`,
      `- ${FIXED.know}: (no answer)`,
      '- Which country are you in?: Romania',
      '- How big is the house, in m²?: 120',
    ].join('\n'));
  });

  it('names each format, and a deck when none is chosen', () => {
    const line = (format?: Format) => planMessage({ topic: 'T', extras: [] }, { deciding: '', format, know: '', extras: [] }).split('\n')[2];
    expect([line(), line('deck'), line('brief'), line('both')]).toEqual(['a deck', 'a deck', 'a brief', 'a deck and a brief'].map(w => `- What should I make?: ${w}`));
  });

  it('defaults the depth to quick', () => {
    expect(planMessage({ topic: 'T', extras: [] }, { deciding: 'x', know: 'y', extras: [] })).toContain(`- ${FIXED.depth}: quick`);
  });
});

describe('planText', () => {
  it('gives the questions for a host without the form, and the research method', () => {
    const t = planText({ topic: 'Heat pumps', extras: [choice, text] });
    expect(t).toContain('Heat pumps');
    for (const q of [...Object.values(FIXED), choice.q, text.q]) expect(t).toContain(q);
    expect(t).toContain('Romania / Italy / Elsewhere');
    expect(t).toMatch(/My Ludify plan/);
    expect(t).toMatch(/primary/);
    expect(t).toMatch(/peer-reviewed/);
    expect(t).toMatch(/ludify_guide/);
    expect(t).toContain('`format: "deck"` for "a deck", `"brief"` for "a brief", `"both"` for "a deck and a brief"');
    expect(t).toMatch(/a deck if they didn't say/);
    expect(t).toMatch(/only something to understand[^\n]*Check yourself/);
    expect(t).toMatch(/quick/);
    expect(t).toMatch(/thorough/);
  });
});
