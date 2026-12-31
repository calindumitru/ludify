import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { spokenLines, utterances } from './aloud.ts';
import { briefHtml } from './brief.ts';

type Json = any;

const main = (blocks: Json[], more: Json = {}): HTMLElement => {
  const box = new JSDOM('<!doctype html><main></main>').window.document.querySelector('main')!;
  box.innerHTML = briefHtml({
    lang: 'en', depth: 'quick', pills: { ok: { label: 'holds up', tone: 'good' } }, hero: { title: 'T' },
    parts: [{ id: 'p', title: 'P', sections: [{ id: 's', title: 'The **price**', short: 'S', blocks }] }], ...more,
  } as Json);
  return box;
};
// What is said for a section with these blocks, after its title.
const said = (...blocks: Json[]) => {
  const [title, ...rest] = spokenLines(main(blocks).querySelector('.b-sec')!);
  expect(title).toBe('The price');
  return rest;
};

describe('what is read aloud', () => {
  it('p, h and list, with no Markdown marks and the numbers of an ordered list', () => {
    expect(said(
      { type: 'p', text: 'It **costs** `x` at [the shop](https://example.org/).' }, { type: 'h', text: 'Then' },
      { type: 'list', items: ['**One** {{ok}}', 'two'] }, { type: 'list', ordered: true, items: ['a', 'b'] },
    )).toEqual(['It costs x at the shop.', 'Then', 'One, holds up', 'two', '1. a', '2. b']);
  });

  it('pills and markers as words set off by commas', () => {
    expect(said({ type: 'p', text: '{{ok}} It costs €300 {{judgment}}. A claim ({{ok}}) and {{scenario}} more, e.g. 1,500.' }))
      .toEqual(['holds up, It costs €300, judgment. A claim (holds up) and, scenario, more, e.g. 1,500.']);
  });

  it('steps and terms, a title and its text apart', () => {
    const items = [{ t: 'First', d: 'how' }, { t: 'Then', d: 'what' }];
    expect(said({ type: 'steps', items })).toEqual(['1. First', 'how', '2. Then', 'what']);
    expect(said({ type: 'terms', items })).toEqual(['First', 'how', 'Then', 'what']);
  });

  it("a table row by row, each value after its column's name", () => {
    expect(said({ type: 'table', cols: ['Item', 'Cost', 'Verdict'], rows: [['Pump', '€7', '{{ok}}'], ['Pipe', '€1', '']], total: ['Both', '€8', ''], note: 'A note' }))
      .toEqual(['Pump, Cost: €7, Verdict: holds up', 'Pipe, Cost: €1', 'Both, Cost: €8', 'A note']);
  });

  it('a callout after its tone or title', () => {
    expect(said({ type: 'callout', tone: 'warn', text: 'Mind it.' }, { type: 'callout', tone: 'tip', title: 'Ask!', text: 'Now.' })).toEqual(['Watch out. Mind it.', 'Ask! Now.']);
  });

  it('bars, a range and a stacked bar row by row, once', () => {
    expect(said({ type: 'bars', title: 'Hair', fmt: '{v}%', items: [{ l: 'Fins', v: 5 }, { l: 'Bristles', v: 51 }], note: 'A test {{judgment}}' }))
      .toEqual(['Hair', 'Fins, 5%', 'Bristles, 51%', 'A test, judgment']);
    expect(said({ type: 'range', title: 'Rent', fmt: '€{v}', ends: ['low', 'high'], items: [{ l: 'Centre', lo: 900, hi: 1200 }] }))
      .toEqual(['Rent', 'Centre, low: €900, high: €1200']);
    expect(said({ type: 'stack', title: 'Deposit', fmt: '€{v}', items: [{ l: 'Savings', v: 40 }, { l: 'Gift', v: 10 }], target: { l: 'Asked', v: 80 } }))
      .toEqual(['Deposit', 'Savings, €40', 'Gift, €10', 'Total, €50', 'Asked, €80', 'Still missing, €30']);
  });

  it('a timeline item by item, a pause after its date and before its extra line', () => {
    expect(said({ type: 'timeline', title: 'The year', items: [
      { when: '14 March', l: 'The office **opens**' },
      { when: '1 Feb 2027', to: '30 April 2027', l: 'Something that happens', d: 'One more line.' },
      { when: 'about the end of September', l: 'Something that happens', d: 'One more line.', est: true },
      { when: '3 p.m.', l: 'The doors close.', d: 'Nobody gets in' },
      { when: 'May', l: 'The list comes out', est: true },
    ], note: 'A note' })).toEqual([
      'The year', '1. 14 March: The office opens',
      '2. 1 Feb 2027 – 30 April 2027: Something that happens. One more line.',
      '3. about the end of September: Something that happens, estimate. One more line.',
      '4. 3 p.m.: The doors close. Nobody gets in', '5. May: The list comes out, estimate', 'A note',
    ]);
  });

  it('a flow three questions deep, a pause between an answer and what follows', () => {
    expect(said({ type: 'flow', title: 'Which rule', q: 'Is there a wall?', a: [
      { l: 'Yes, on every side', then: 'Tell the **town**.' },
      { l: 'No', then: { q: 'Is it far?', a: [
        { l: 'Yes', then: 'No permit.' },
        { l: 'No', then: { q: 'How many hives?', a: [{ l: 'One:', then: 'A letter.' }, { l: 'More', then: 'A permit {{ok}}' }] } },
      ] } },
    ], note: 'A note' })).toEqual([
      'Which rule', 'Is there a wall?', 'Yes, on every side: Tell the town.', 'No', 'Is it far?', 'Yes: No permit.',
      'No', 'How many hives?', 'One: A letter.', 'More: A permit, holds up', 'A note',
    ]);
  });

  it('a scale and a line chart row by row, a gap as a dash', () => {
    expect(said({ type: 'scale', title: 'Noise', fmt: '{v} dB', min: 30, max: 80, zones: [{ l: 'quiet', to: 50 }, { l: 'loud', to: 80 }], marks: [{ l: 'Pump', v: 45 }], note: 'A note' }))
      .toEqual(['Noise', 'Pump, 45 dB, quiet', 'Zone: quiet, 30 dB – 50 dB', 'Zone: loud, 50 dB – 80 dB', 'A note']);
    expect(said({ type: 'line', title: 'Rent', fmt: '€{v}', x: ['2023', '2024', '2025', '2026'], lines: [{ l: 'Centre', v: [900, null, 950, 990] }, { l: 'Edge', v: [600, 610, 620, 650] }], note: 'A note' }))
      .toEqual(['Rent', '2023, Centre: €900, Edge: €600', '2024, Centre: –, Edge: €610', '2025, Centre: €950, Edge: €620', '2026, Centre: €990, Edge: €650', 'A note']);
  });

  it("a comparison option by option, each with what's behind its scores", () => {
    const option = (name: string, n: number) => ({ name, scores: { h: [n, 'low'], p: [4, 'high'] }, verdict: `${name} is {{ok}}`, why: 'Because.', points: [['ok', 'quiet']], src: 'https://example.org/' });
    const rest = (name: string) => [`${name} is, holds up`, 'Because.', 'holds up, quiet'];
    expect(said({ type: 'compare', dims: [{ id: 'h', label: 'Hair' }, { id: 'p', label: 'Price' }], options: [option('A', 0), option('B', 5)] })).toEqual([
      'Scores from 0 to 5, and verdicts, judgment',
      'A, Hair: 0, low confidence, Price: 4, high confidence', ...rest('A'),
      'B, Hair: 5, low confidence, Price: 4, high confidence', ...rest('B'),
    ]);
  });

  it('a calculator as its numbers stand, without its buttons', () => {
    const calc = { type: 'calc', inputs: [{ id: 'a', label: 'Hours', help: 'A week.', min: 0, max: 9, step: 1, value: 2, fmt: '{v} h', presets: [['Few', 1], ['Many', 8]] }], outputs: [{ id: 'b', label: 'A year', f: 'a*52', fmt: '{v} h', note: 'About.', src: 'https://example.org/' }] };
    expect(said(calc)).toEqual(['Hours: 2 h', 'A week.', 'A year: 104 h', 'About.']);
    const box = main([calc]).querySelector('.b-sec')!;
    box.querySelector('output')!.textContent = '156 h';
    expect(spokenLines(box)).toContain('A year: 156 h');
  });

  it('a checklist, and every tab after its name', () => {
    expect(said({ type: 'checklist', items: ['Look **up**', 'Look down'] })).toEqual(['Look up', 'Look down']);
    expect(said({ type: 'tabs', tabs: [{ label: 'Flat', blocks: [{ type: 'p', text: 'small' }] }, { label: 'House', blocks: [{ type: 'p', text: 'big' }] }] })).toEqual(['Flat', 'small', 'House', 'big']);
  });

  it('an action plan step by step, closed steps too', () => {
    const steps = [{ t: 'Call', why: 'It is **free**.', when: 'Monday {{judgment}}', where: 'Office', bring: ['ID', 'Lease'], watch: 'Queues', copy: [{ l: 'Say', text: 'Hello,\nis it free?' }], src: 'https://example.org/' }, { t: 'Go', why: 'To sign.', when: { after: 1 } }];
    expect(said({ type: 'plan', steps })).toEqual(['0 of 2 done', '1. Call', 'Monday, judgment', 'Why', 'It is free.', 'Where', 'Office', 'Bring', 'ID', 'Lease', 'Watch for', 'Queues', 'Say', 'Hello, is it free?', '2. Go', 'after step 1', 'Why', 'To sign.']);
  });

  it('the answer, with how sure it is', () => {
    const hero = { title: 'T', answer: { text: 'Take **A**.', sure: 'medium', changes: 'A lower price.', fallback: 'B' } };
    expect(spokenLines(main([], { hero }).querySelector('.b-answer')!)).toEqual(['The answer', 'Take A.', 'medium confidence', 'What would change it: A lower price.', 'If it falls through: B']);
  });

  it('leaves the page as it was, and the folded sources out', () => {
    const box = main([{ type: 'tabs', tabs: [{ label: 'Flat', blocks: [] }] }], {}).querySelector('.b-sec')!;
    box.insertAdjacentHTML('beforeend', '<details class="b-src"><summary>Sources (1)</summary></details>');
    const before = box.innerHTML;
    expect(spokenLines(box)).toEqual(['The price', 'Flat']);
    expect(box.innerHTML).toBe(before);
  });
});

describe('utterances', () => {
  it('keeps a short line whole and splits a long one at its sentences', () => {
    const one = `${'word '.repeat(30)}end.`, two = `More ${'more '.repeat(30)}end.`;
    expect(utterances(['Short. Line.', `${one} ${two}`])).toEqual(['Short. Line.', one, two]);
  });
});
