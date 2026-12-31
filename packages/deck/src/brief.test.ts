import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import schema from '../brief.schema.json' with { type: 'json' };
import emptySection from '../fixtures/empty-section-brief.json' with { type: 'json' };
import hostile from '../fixtures/hostile-brief.json' with { type: 'json' };
import interactive from '../fixtures/interactive-brief.json' with { type: 'json' };
import quick from '../fixtures/quick-brief.json' with { type: 'json' };
import ro from '../fixtures/ro-brief.json' with { type: 'json' };
import thorough from '../fixtures/thorough-brief.json' with { type: 'json' };
import { briefHtml, contentsHtml } from './brief.ts';
import { DEFAULT_BRIEF_UI } from './ui.ts';
import { BLOCK_TYPES, validateBrief } from './validate-brief.ts';

type Json = any;

// The brief's HTML, parsed as a browser would.
const page = (brief: Json): HTMLElement => {
  const main = new JSDOM('<!doctype html><main id="m"></main>').window.document.getElementById('m')!;
  main.innerHTML = briefHtml(brief);
  return main;
};
// A one-section brief with the given blocks, drawn.
const drawn = (blocks: Json[], more: Json = {}) =>
  page({ lang: 'en', depth: 'quick', hero: { title: 'T' }, parts: [{ id: 'p', title: 'P', sections: [{ id: 's', title: 'S', short: 'S', blocks }] }], ...more }).querySelector('.b-sec')!;
const texts = (box: Element, sel: string) => [...box.querySelectorAll(sel)].map(e => e.textContent!.trim());

describe('the page', () => {
  it('opens on the hero, with the answer, how sure it is in words, what would change it and the fallback', () => {
    const hero = page(quick).querySelector('header')!;
    expect(hero.querySelector('h1')!.textContent).toBe(quick.hero.title);
    const { text, changes, fallback } = quick.hero.answer;
    expect(texts(hero, '.b-answer > *')).toEqual(['The answer', text, 'medium confidence', `What would change it: ${changes.replace('{{judgment}}', 'judgment')}`, `If it falls through: ${fallback}`]);
    const bare = page({ ...quick, hero: { ...quick.hero, answer: { text: 'x', sure: 'high' } } });
    expect(texts(bare, '.b-answer > *')).toEqual(['The answer', 'x', 'high confidence']);
    expect(hero.textContent).toContain(quick.hero.disclaimer);
  });

  it('draws the answer straight after the title, and the lead after it', () => {
    const order = [...page({ ...quick, hero: { ...quick.hero, kicker: 'K' } }).querySelector('header')!.children].map(e => e.className || e.tagName);
    expect(order).toEqual(['b-kicker', 'H1', 'b-answer', 'lead', 'b-want', 'b-disc']);
  });

  it('lists what the reader wanted more on after the lead, each linking to its section', () => {
    const list = page(quick).querySelector('.lead + .b-want')!;
    expect([texts(list, 'h2'), texts(list, 'li')]).toEqual([['You wanted more on'], quick.wanted.map(w => w.l)]);
    expect([...list.querySelectorAll<HTMLElement>('button')].map(b => b.dataset.to)).toEqual(['sec-install', 'sec-running']);
    expect(page(ro).querySelector('.b-want h2')!.textContent).toBe(ro.ui.wanted);
    expect(page(thorough).querySelector('.b-want')).toBeNull();
  });

  it('goes through the parts in order, their sections under them', () => {
    const main = page(thorough);
    expect(texts(main, '.b-part > h2')).toEqual(thorough.parts.map(p => p.title));
    expect([...main.querySelectorAll('.b-sec')].map(e => e.id)).toEqual(thorough.parts.flatMap(p => p.sections.map(s => `sec-${s.id}`)));
  });

  it("gives the parts the deck's four world colours in order, again from the fifth part", () => {
    const colours = [...page(thorough).querySelectorAll('.b-part')].map(e => e.getAttribute('style'));
    expect(colours).toEqual(['--wc:var(--w1)', '--wc:var(--w2)', '--wc:var(--w3)', '--wc:var(--w4)', '--wc:var(--w1)', '--wc:var(--w2)']);
  });

  it('folds the sources of a section into one closed line, each with its type', () => {
    const [install, , , , , decisions, plan] = page(quick).querySelectorAll('.b-sec');
    const src = install.querySelector('details')!;
    expect(src.open).toBe(false);
    expect(src.querySelector('summary')!.textContent).toBe('Sources (2)');
    expect(texts(src, 'li')).toEqual(['National installer survey 2026 · Official source', 'Your quote from March · From your notes · unverified']);
    expect(src.querySelector('a')!.href).toBe('https://example.org/installer-survey-2026');
    expect([decisions, plan].map(s => s.querySelector('.b-src'))).toEqual([null, null]);
  });
});

describe('the contents', () => {
  const contents = (brief: Json) => new JSDOM(`<nav>${contentsHtml(brief)}</nav>`).window.document.querySelector('nav')!;

  it("lists every section's short name under its part, in the part's colour", () => {
    const parts = [...contents(thorough).querySelectorAll('.b-toc > li')];
    expect(parts.map(p => [p.querySelector('span')!.textContent, texts(p, 'button')])).toEqual(thorough.parts.map(p => [p.title, p.sections.map(s => s.short)]));
    expect(parts.map(p => p.getAttribute('style'))).toEqual([...page(thorough).querySelectorAll('.b-part')].map(p => p.getAttribute('style')));
  });

  it('points each entry at its section', () => {
    const ids = [...contents(quick).querySelectorAll<HTMLElement>('[data-sec]')].map(b => b.dataset.sec);
    expect(ids).toEqual([...page(quick).querySelectorAll('.b-sec')].map(s => s.id));
  });

  it('shows hostile text as text', () => {
    const nav = contents(hostile);
    expect(new Set([...nav.querySelectorAll('*')].map(e => e.tagName))).toEqual(new Set(['BUTTON', 'SPAN', 'B', 'UL', 'LI']));
    expect(nav.querySelector('.b-open')!.textContent).toContain('<img src=x onerror=window.pwned=1>');
  });
});

describe('the note on what is left out', () => {
  const left = (skipped: Json, ui?: Json) => ({ ...quick, ui, skipped });
  const note = (brief: Json) => page(brief).querySelector('[role="note"]');

  it('comes first, and names each section and what it is missing', () => {
    const brief = left([{ part: 1, section: 1, name: 'The **price**', missing: ['content', 'sources'] }, { part: 2, section: 3, missing: ['section'] }]);
    expect(page(brief).firstElementChild!.className).toBe('left-out');
    expect(note(brief)!.querySelector('p')!.textContent).toBe('Some of this brief had a problem and is left out:');
    expect(texts(note(brief)!, 'li')).toEqual(['The price: some of its content · one or more sources', '2.3: the whole section']);
  });

  it("is in the brief's language", () => {
    const { skippedNote, skipped } = ro.ui;
    expect(note(left([{ part: 1, section: 1, name: 'A', missing: ['section'] }], { skippedNote, skipped }))!.textContent).toBe(`${skippedNote}A: ${skipped.section}`);
  });

  it('is not there when nothing is left out', () => {
    expect(note(quick)).toBeNull();
  });

  it('comes with a contents that has no entry for a section left out', () => {
    const brief = validateBrief(emptySection).brief!;
    const nav = new JSDOM(contentsHtml(brief)).window.document;
    const ids = [...nav.querySelectorAll<HTMLElement>('[data-sec]')].map(b => b.dataset.sec);
    expect(ids).toEqual(['sec-buying', 'sec-size', 'sec-lock', 'sec-limits']);
    expect(ids).toEqual([...page(brief).querySelectorAll('.b-sec')].map(s => s.id));
  });
});

describe('marks in the text', () => {
  const pills = { ok: { label: 'holds up', tone: 'good' }, me: { label: 'your call', tone: 'you' } };

  it('draws a pill as its label in its tone', () => {
    const p = drawn([{ type: 'p', text: 'A {{ok}} and {{me}}' }], { pills }).querySelector('p')!;
    expect([...p.children].map(e => [e.className, e.textContent])).toEqual([['pill t-good', 'holds up'], ['pill t-you', 'your call']]);
  });

  it('draws the two estimate markers as their own small label, in the brief\'s language', () => {
    const text = [{ type: 'p', text: 'A {{judgment}} {{scenario}}' }];
    expect(texts(drawn(text), '.mark')).toEqual(['judgment', 'scenario']);
    expect(texts(drawn(text, { ui: { judgment: 'apreciere', scenario: 'ipoteză' } }), '.mark')).toEqual(['apreciere', 'ipoteză']);
  });

  it('leaves an id that is no pill as text', () => {
    expect(drawn([{ type: 'p', text: '{{nope}} {{constructor}}' }], { pills }).querySelector('p')!.textContent).toBe('{{nope}} {{constructor}}');
  });
});

describe('the blocks', () => {
  it('has a renderer for every type the schema has', () => {
    const b: Json = { text: 'words', title: 'words', tone: 'tip', items: [{ t: 'words', d: 'words' }], cols: ['words'], rows: [['words']], outputs: [{ id: 'a', f: '1' }], tabs: [{ label: 'words', blocks: [] }], steps: [{ t: 'words' }] };
    for (const type of BLOCK_TYPES) expect(drawn([{ ...b, type }]).children.length, type).toBeGreaterThan(1); // more than the section's title
  });

  it('p, h and list', () => {
    const box = drawn([{ type: 'p', text: 'a **b**' }, { type: 'h', text: 'c' }, { type: 'list', items: ['d', 'e'] }, { type: 'list', ordered: true, items: ['f'] }]);
    expect(box.querySelector('p')!.innerHTML).toBe('a <strong>b</strong>');
    expect(texts(box, 'h4')).toEqual(['c']);
    expect(texts(box, 'ul > li')).toEqual(['d', 'e']);
    expect(texts(box, 'ol > li')).toEqual(['f']);
  });

  it('steps and terms', () => {
    const items = [{ t: 'First', d: 'how' }, { t: 'Then', d: 'what' }];
    expect([...drawn([{ type: 'steps', items }]).querySelectorAll('ol > li')].map(li => [...li.children].map(e => e.textContent))).toEqual([['First', 'how'], ['Then', 'what']]);
    const terms = drawn([{ type: 'terms', items }]);
    expect([texts(terms, 'dt'), texts(terms, 'dd')]).toEqual([['First', 'Then'], ['how', 'what']]);
  });

  it('a table with number columns, a total and a note', () => {
    const box = drawn([{ type: 'table', cols: ['Item', 'Cost'], num: [1], rows: [['Pump', '€7'], ['', '€1']], total: ['Both', '€8'], note: 'A note' }]);
    expect(texts(box, 'thead th')).toEqual(['Item', 'Cost']);
    expect([...box.querySelectorAll('tbody tr')].map(r => texts(r, 'td'))).toEqual([['Pump', '€7'], ['', '€1']]);
    expect(texts(box, 'tfoot td')).toEqual(['Both', '€8']);
    expect([...box.querySelectorAll('.num')].map(e => e.textContent)).toEqual(['Cost', '€7', '€1', '€8']);
    expect(box.querySelector('.b-note')!.textContent).toBe('A note');
  });

  it('a callout that always says its lead in words: its title, or its tone', () => {
    const say = (b: Json, more?: Json) => drawn([{ type: 'callout', tone: 'warn', text: 'the text', ...b }], more).querySelector('.b-callout')!.textContent!.trim();
    expect(say({ title: 'Radiators' })).toBe('Radiators. the text');
    expect(say({ title: 'Ready?' })).toBe('Ready? the text');
    expect(say({})).toBe('Watch out. the text');
    expect(say({}, { ui: { callouts: { warn: 'Atenție' } } })).toBe('Atenție. the text');
  });
});

describe('the visual blocks', () => {
  const widths = (box: Element, sel: string) => [...box.querySelectorAll(sel)].map(e => e.getAttribute('style'));
  const rows = (box: Element) => [...box.querySelectorAll('table tr')].map(r => texts(r, 'th, td'));

  it('a scale and a line chart give their numbers as a table too; a timeline and a flow are lists', () => {
    const box = drawn([
      { type: 'scale', title: 'Weight', fmt: '{v} kg', min: 0, max: 40, zones: [{ l: 'low', to: 20 }, { l: 'enough', to: 40 }], marks: [{ l: 'This hive', v: 22 }] },
      { type: 'line', title: 'Bees', fmt: '{v}k', x: ['Jan', 'Feb', 'Mar'], lines: [{ l: 'Hive', v: [10, null, 30] }] },
      { type: 'timeline', title: 'The year', items: [{ when: 'March', l: 'Order' }, { when: 'May', to: 'July', l: 'Build up' }, { when: 'August', l: 'Harvest', est: true }] },
      { type: 'flow', title: 'Which rule', q: 'How many hives?', a: [{ l: 'Three', then: 'A permit.' }, { l: 'One', then: { q: 'Is it far?', a: [{ l: 'Yes', then: 'No permit.' }, { l: 'No', then: 'A permit.' }] } }] },
    ]);
    expect(texts(box, '.v-scale tbody th')).toEqual(['This hive', 'Zone: low', 'Zone: enough']);
    expect(texts(box, '.v-scale tbody td')).toEqual(['22 kg, enough', '0 kg – 20 kg', '20 kg – 40 kg']);
    expect(texts(box, '.v-line tbody td')).toEqual(['10k', '–', '30k']);
    expect(box.querySelectorAll('.b-swap').length).toBe(2);
    expect(texts(box, '.v-time .t-when')).toEqual(['March', 'May – July', 'August']);
    expect(texts(box, '.v-time .mark')).toEqual(['estimate']);
    expect(texts(box, '.v-flow .f-q')).toEqual(['How many hives?', 'Is it far?']);
    expect(texts(box, '.v-flow .f-end')).toEqual(['A permit.', 'No permit.', 'A permit.']);
  });

  it('no stem of a scale runs through the words of another mark', () => {
    const at = (...vs: number[]) => {
      const box = drawn([{ type: 'scale', title: 'Noise', fmt: '{v} dB', min: 0, max: 100, zones: [{ l: 'quiet', to: 50 }, { l: 'loud', to: 100 }], marks: vs.map(v => ({ l: 'A name long enough to need two lines', v })), note: 'A note' }]);
      return [...box.querySelectorAll('.s-pin')].map(p => {
        const [x, room] = ['--x', '--room'].map(n => parseFloat((p as HTMLElement).style.getPropertyValue(n)));
        return { x, from: p.matches('.s-left') ? x - room : x, to: p.matches('.s-left') ? x : x + room };
      });
    };
    for (const vs of [[58, 60, 62], [1, 2, 3], [97, 98, 99], [0, 50, 100], [33, 50, 67], [40, 40, 40], [30, 70]]) {
      const pins = at(...vs), on = JSON.stringify(vs);
      expect(pins.length, on).toBe(vs.length);
      pins.forEach((p, i) => {
        expect(p.to - p.from, on).toBeGreaterThan(32);
        for (const above of pins.slice(0, i)) expect(above.x > p.from + 0.01 && above.x < p.to - 0.01, on).toBe(false);
      });
    }
  });

  it('a scale also has its zones as a key, and a line chart keeps a long unit off its grid', () => {
    const box = drawn([
      { type: 'scale', title: 'Weight', fmt: '{v} kg', min: 0, max: 40, zones: [{ l: 'low', to: 1 }, { l: 'enough', to: 40 }], marks: [{ l: 'This hive', v: 22 }], note: 'A note' },
      { type: 'line', title: 'Hours', fmt: '{v} hours with the travel counted', x: ['1', '2'], lines: [{ l: 'Work', v: [10, 20] }] },
    ]);
    expect(texts(box, '.s-key .b-row')).toEqual(['low 0 kg – 1 kg', 'enough 1 kg – 40 kg']);
    expect(texts(box, '.l-ys span')).toEqual(['20', '10', '0']);
    expect(texts(box, '.l-names b')).toEqual(['20 hours with the travel counted']);
  });

  it('bars are drawn from 0 against the largest value or `max`, with their numbers as a table', () => {
    const b = { type: 'bars', title: 'Hair', fmt: '{v}%', items: [{ l: 'A', v: 0 }, { l: 'B', v: 20 }, { l: 'C', v: 40 }], note: 'One test' };
    const box = drawn([b]);
    expect(widths(box, '.b-bar i')).toEqual(['width:0%', 'width:50%', 'width:100%']);
    expect(widths(drawn([{ ...b, max: 80 }]), '.b-bar i')).toEqual(['width:0%', 'width:25%', 'width:50%']);
    expect(rows(box)).toEqual([['A', '0%'], ['B', '20%'], ['C', '40%']]);
    expect([box.querySelector('figcaption')!.textContent, box.querySelector('.b-note')!.textContent]).toEqual(['Hair', 'One test']);
    expect(box.querySelector('.b-chart')!.getAttribute('aria-hidden')).toBe('true');
    expect(box.querySelector('button')!.textContent).toBe('Show numbers');
  });

  it('a range shares one scale across its items, its ends named once', () => {
    const b = { type: 'range', title: 'Price', fmt: '€{v}', ends: ['sale', 'list'], items: [{ l: 'A', lo: 100, hi: 200 }, { l: 'B', lo: 150, hi: 300 }] };
    const box = drawn([b]);
    expect(widths(box, '.b-span i')).toEqual(['inset-inline:0% 50%', 'inset-inline:25% 0%']);
    expect(rows(box)).toEqual([['', 'sale', 'list'], ['A', '€100', '€200'], ['B', '€150', '€300']]);
    expect(texts(box, '.b-key span')).toEqual(['sale', 'list']);
    expect(widths(drawn([{ ...b, items: [{ l: 'A', lo: 7, hi: 7 }] }]), '.b-span i')).toEqual(['inset-inline:50% 50%']);
  });

  const stack = (values: Json[], target?: number, fmt = '€{v}') => drawn([{ type: 'stack', title: 'Deposit', fmt, items: values.map((v, i) => ({ l: 'ABCDE'[i], v })), ...(target && { target: { l: 'Goal', v: target } }) }]);

  it('a stacked bar fills to its total against the target, with the missing part worked out', () => {
    const box = stack([30, 10], 80);
    expect(widths(box, '.b-stack > *')).toEqual(['width:50%', 'width:50%', 'inset-inline-start:100%']);
    expect(widths(box, '.st-all i')).toEqual(['width:75%', 'width:25%']);
    expect([...box.querySelectorAll('.st-all i')].map(e => e.className)).toEqual(['st-1', 'st-2']);
    const table = [['A', '€30'], ['B', '€10'], ['Total', '€40'], ['Goal', '€80'], ['Still missing', '€40']];
    expect(rows(box)).toEqual(table);
    expect([...box.querySelectorAll('.b-row')].map(r => texts(r, 'span, b'))).toEqual(table);
    expect(box.querySelector('.b-chart')!.getAttribute('aria-hidden')).toBe('true');
    expect(box.querySelector('button')!.textContent).toBe('Show numbers');
  });

  it('a stacked bar without a target is all parts, and one on or above its target misses nothing', () => {
    expect(widths(stack([1, 3]), '.b-stack > *')).toEqual(['width:100%']);
    expect(rows(stack([1, 3])).map(r => r[0])).toEqual(['A', 'B', 'Total']);
    expect(widths(stack([1, 3], 4), '.b-stack > *')).toEqual(['width:100%', 'inset-inline-start:100%']);
    expect(rows(stack([1, 3], 4)).at(-1)).toEqual(['Still missing', '€0']);
    expect(widths(stack([10, 30], 20), '.b-stack > *')).toEqual(['width:100%', 'inset-inline-start:50%']);
    expect(rows(stack([10, 30], 20)).at(-1)).toEqual(['Still missing', '€0']);
  });

  it('a stacked bar adds up as written, without the noise of binary fractions', () => {
    expect(rows(stack([0.1, 0.2], 0.3)).map(r => r[1])).toEqual(['€0.1', '€0.2', '€0.3', '€0.3', '€0']);
    expect(rows(stack([1000000.05, 0.06], 1000000.3)).slice(2).map(r => r[1])).toEqual(['€1000000.11', '€1000000.3', '€0.19']);
    expect(rows(stack([1e-7, 2e-7], 1e-6, '{v:7}')).at(-1)![1]).toBe('0.0000007');
  });

  const compare = { type: 'compare', dims: [{ id: 'cost', label: 'Cost' }, { id: 'noise', label: 'Noise' }], options: [
    { id: 'a', name: 'Air', scores: { cost: [4, 'low'], noise: [0, 'high'] }, verdict: 'Cheap', why: 'Because', points: [['ok', 'Fits']], src: 'https://example.org/a' },
    { id: 'b', name: 'Ground', scores: { cost: [1, 'medium'], noise: [5, 'high'] }, verdict: 'Dear', why: 'Digging', points: [['ok', 'Quiet']], src: 'https://example.org/b' },
  ] };

  it('compare opens on every score as pips and numbers, low confidence hatched', () => {
    const box = drawn([compare], { pills: { ok: { label: 'holds up', tone: 'good' } } });
    expect(texts(box, 'th[role=columnheader]')).toEqual(['Cost', 'Noise']);
    expect(texts(box, 'th button')).toEqual(['Air', 'Ground']);
    expect([...box.querySelectorAll('.pips')].map(p => [p.querySelectorAll('i').length, p.querySelectorAll('.on').length, p.classList.contains('low')]))
      .toEqual([[5, 4, true], [5, 0, false], [5, 1, false], [5, 5, false]]);
    expect(texts(box, '.cmp-n')).toEqual(['4/5 low confidence', '0/5 high confidence', '1/5 medium confidence', '5/5 high confidence']);
  });

  it("compare shows each option's verdict, and keeps its why, points and source closed", () => {
    const box = drawn([compare], { pills: { ok: { label: 'holds up', tone: 'good' } } });
    const verdicts = [...box.querySelectorAll('.cmp-v')], more = [...box.querySelectorAll<HTMLElement>('.cmp-more')];
    expect(verdicts.map(v => [v.textContent, v.closest('[hidden]')])).toEqual([['Air: Cheap', null], ['Ground: Dear', null]]);
    expect(more.map(m => m.hidden)).toEqual([true, true]);
    expect(texts(more[0], 'p, li')).toEqual(['Because', 'holds up Fits', 'Source: example.org']);
    expect(more[1].querySelector('a')!.href).toBe('https://example.org/b');
  });
});

describe('the blocks you operate', () => {
  const out = (id: string, f: string, fmt: string) => ({ id, label: id, f, fmt, src: 'https://example.org/a' });

  it('a calculator opens with its results worked out from where the sliders start', () => {
    const inputs = [{ id: 'n', label: 'Hours', help: '**all** of them', min: 0, max: 10, step: 0.5, value: 2, fmt: '{v} h', presets: [['A lot', 8]] }];
    const box = drawn([{ type: 'calc', inputs, outputs: [out('net', 'year - 4', '€{v:2}'), out('year', 'n * 12', '{v}'), out('none', '1 / (n - 2)', '{v}%')], note: 'Made up' }]);
    expect(texts(box, 'output')).toEqual(['€20.00', '24', '–']);
    const slider = box.querySelector('input')!;
    expect([slider.min, slider.max, slider.step, slider.value, slider.getAttribute('aria-valuetext')]).toEqual(['0', '10', '0.5', '2', '2 h']);
    expect([slider.labels![0].textContent, box.querySelector(`#${slider.getAttribute('aria-describedby')}`)!.textContent]).toEqual(['Hours', 'all of them']);
    expect(texts(box, '.calc-pre button')).toEqual(['A lot']);
    expect(box.querySelectorAll('a')).toHaveLength(3);
  });

  it('a checklist is a box to tick per item', () => {
    const box = drawn([{ type: 'checklist', items: ['**One**', 'Two'] }]);
    expect(texts(box, 'li label:has(input[type=checkbox])').map(s => s.trim())).toEqual(['One', 'Two']);
  });

  it('tabs open on the first, and draw every block but more tabs', () => {
    const inner = { type: 'tabs', tabs: [{ label: 'deep', blocks: [{ type: 'p', text: 'deep' }] }] };
    const box = drawn([{ type: 'tabs', tabs: [{ label: 'A', blocks: [{ type: 'p', text: 'one' }, inner] }, { label: 'B', blocks: [{ type: 'h', text: 'two' }] }] }]);
    const tabs = [...box.querySelectorAll('[role=tab]')], panels = [...box.querySelectorAll<HTMLElement>('[role=tabpanel]')];
    expect(tabs.map(t => [t.textContent, t.getAttribute('aria-selected'), t.getAttribute('aria-controls')])).toEqual([['A', 'true', panels[0].id], ['B', 'false', panels[1].id]]);
    expect(panels.map(p => [p.textContent, p.hidden])).toEqual([['one', false], ['two', true]]);
  });

  it('gives no two elements the same id', () => {
    for (const brief of [interactive, quick]) {
      const ids = [...page(brief).querySelectorAll('[id]')].map(e => e.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('the action plan', () => {
  const steps = [
    { t: 'Ask', why: 'It is **free**' },
    { t: 'Go', why: 'w', when: 'May {{judgment}}', where: 'There', bring: ['One', 'Two'], watch: 'Out', copy: [{ l: 'By phone', text: 'Hi\n\n**there** <b>' }], src: 'https://example.org/a' },
    { t: 'Sign', why: 'w', when: { after: 2 } },
  ];
  const plan = (more?: Json) => drawn([{ type: 'plan', steps }], more);

  it('starts with every step closed and nothing done', () => {
    const box = plan();
    expect(box.querySelector('.plan-n')!.textContent).toBe('0 of 3 done');
    expect([...box.querySelectorAll('details')].map(d => d.open)).toEqual([false, false, false]);
    expect(texts(box, 'summary')).toEqual(['1. Ask', '2. Go May judgment', '3. Sign after step 2']);
    expect([...box.querySelectorAll('input')].map(i => box.querySelector(`#${i.getAttribute('aria-labelledby')}`)!.textContent)).toEqual(['1. Ask', '2. Go', '3. Sign']);
  });

  it('opens a step on what it has, and nothing for what it lacks', () => {
    const [bare, full] = [...plan().querySelectorAll('details')];
    expect(texts(bare, 'dt, dd')).toEqual(['Why', 'It is free']);
    expect(bare.children).toHaveLength(2);
    expect(texts(full, 'dt')).toEqual(['Why', 'Where', 'Bring', 'Watch for']);
    expect(texts(full, 'dd li')).toEqual(['One', 'Two']);
    expect(full.querySelector('a')!.href).toBe('https://example.org/a');
    expect(full.querySelector('.copy-t')!.textContent).toBe('Hi\n\n**there** <b>');
    const named = full.querySelector('button')!.getAttribute('aria-labelledby')!.split(' ').map(id => full.querySelector(`#${id}`)!.textContent);
    expect(named).toEqual(['Copy', 'By phone']);
  });

  it("words the order and the count in the brief's language", () => {
    const box = plan({ ui: ro.ui });
    expect([box.querySelector('.plan-n')!.textContent, texts(box, '.plan-when')[1]]).toEqual(['0 din 3 făcute', 'după pasul 2']);
  });
});

describe('a hostile brief', () => {
  it('comes out as text: no markup, no attribute and no link the renderer does not write itself', () => {
    const main = page(hostile);
    const tags = new Set(['HEADER', 'SECTION', 'ARTICLE', 'H1', 'H2', 'H3', 'H4', 'P', 'UL', 'OL', 'LI', 'B', 'SPAN', 'DIV', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD',
      'DL', 'DT', 'DD', 'DETAILS', 'SUMMARY', 'STRONG', 'CODE', 'A',
      'FIGURE', 'FIGCAPTION', 'BUTTON', 'I', 'INPUT', 'LABEL', 'OUTPUT']);
    for (const e of main.querySelectorAll('*')) {
      expect(tags, e.outerHTML).toContain(e.tagName);
      for (const a of e.attributes) expect(['class', 'id', 'style', 'scope', 'href', 'target', 'rel', 'type', 'role', 'hidden', 'aria-hidden', 'aria-pressed', 'aria-expanded', 'aria-live',
        'for', 'min', 'max', 'step', 'value', 'tabindex', 'aria-valuetext', 'aria-describedby', 'aria-label', 'aria-labelledby', 'aria-controls', 'aria-selected', 'data-id', 'data-f', 'data-fmt', 'data-v', 'data-to'], `${a.name} on ${e.outerHTML}`).toContain(a.name);
      if (e.tagName === 'A') expect(e.getAttribute('href')).toMatch(/^https:\/\//);
    }
    expect(main.querySelector('.b-part > h2')!.textContent).toBe('<img src=x onerror=window.pwned=1>');
    expect(main.querySelector('.lead')!.textContent).toBe(hostile.hero.lead);
  });

  it('cannot take over a marker, a tone or a block type', () => {
    const main = page(hostile);
    expect(main.querySelector('header .mark')!.textContent).toBe('<svg onload=window.pwned=1>');
    expect(main.querySelector('h1 .pill')!.className).toBe('pill');
    expect(main.textContent).not.toContain('an unknown block draws nothing');
    expect(main.textContent).not.toContain('a tab in a tab draws nothing');
  });
});

describe('the strings', () => {
  type Props = { properties: Record<string, Props | object> };
  const keys = (o: object, prefix = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
  const schemaKeys = (p: Props['properties'], prefix = ''): string[] => Object.entries(p).flatMap(([k, v]) => ('properties' in v ? schemaKeys((v as Props).properties, `${prefix}${k}.`) : [`${prefix}${k}`]));

  it('are the ones the schema takes, no more and no fewer', () => {
    expect(schemaKeys((schema.$defs.ui as unknown as Props).properties).sort()).toEqual(keys(DEFAULT_BRIEF_UI).sort());
  });

  it('are all translated in the Romanian fixture, which shows every one that can show', () => {
    expect(keys(ro.ui).sort()).toEqual(keys(DEFAULT_BRIEF_UI).sort());
    const text = page(ro).textContent! + contentsHtml(ro as Json);
    for (const s of ['Cuprins', 'Surse (1)', ...Object.values(ro.ui.sources), 'De reținut.', 'Oprește-te.', 'apreciere', 'ipoteză', ro.ui.showNumbers, ro.ui.scoreNote, `${ro.ui.source}: `, ...Object.values(ro.ui.answer), '0 din 3 făcute', 'după pasul 2', ...['why', 'where', 'bring', 'watch', 'copy'].map(k => ro.ui.plan[k as 'why']), ...Object.values(ro.ui.confidence)]) expect(text).toContain(s);
  });
});
