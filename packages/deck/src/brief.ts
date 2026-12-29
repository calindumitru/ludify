// Draws a brief (validated by validateBrief) as HTML. The brief is data: its text reaches the page
// only through renderMarkdown, with the pills and the two estimate markers as `marks`, or through
// escapeHtml; every class and colour is this file's own. A brief that skipped the validator still
// draws safely.
import { formatValue } from './format.ts';
import { calculator } from './formula.ts';
import { escapeHtml as esc, httpsUrl, linkHtml, renderMarkdown, type Marks } from './markdown.ts';
import { fill, mergeBriefUi, type BriefUi } from './ui.ts';
import { VISUALS } from './visuals.ts';
import type { Answer, Block, Brief, LeftOut, Part, Section, Source, Wanted } from './validate-brief.ts';

type Item = { t: string; d: string };
// What a block needs to draw itself: `md` for the brief's text, `ui` for the engine's own words, `id`
// for an element id nothing else on the page has.
type Draw = { md: (s: unknown) => string; ui: BriefUi; id: () => string };

const list = <T>(x: unknown): T[] => (Array.isArray(x) ? x : []);
/** The value under a key the brief chose, only if the map itself has it (never `constructor`). */
const own = <T>(map: Record<string, T> | undefined, key: unknown): T | undefined =>
  (map && typeof key === 'string' && Object.hasOwn(map, key) ? map[key] : undefined);

const TONES = new Set(['good', 'caution', 'bad', 'unknown', 'you']);
const CALLOUTS = new Set(['tip', 'warn', 'key', 'stop']);

// ---------- visuals ----------
// Bars, ranges, stacked bars and the score grid, drawn from plain numbers in the part's colour. Their numbers are
// a real table; "Show numbers" (src/brief-page.ts) puts the class `nums` on the figure, which swaps
// what CSS shows: the marks or the table.
const num = (x: unknown): number => (Number.isFinite(x) ? x as number : 0);
const shown = (fmt: unknown, x: unknown) => esc(formatValue(typeof fmt === 'string' ? fmt : undefined, num(x)));
const percent = (x: number) => `${Math.round(Math.min(1, Math.max(0, x)) * 1e4) / 100}%`;
const numbersButton = (ui: BriefUi) => `<button type="button" class="b-swap" aria-pressed="false">${esc(ui.showNumbers)}</button>`;

// Each row's words and values sit on a line of their own above its mark, so no value can make two
// of them collide. `top` goes above the rows; a row's `swatch` is its place in that key.
function chartHtml(b: Block, { md, ui }: Draw, top: string, rows: { l: unknown; v: string; mark?: string; swatch?: string }[], table: string): string {
  return `<figure class="b-fig"><figcaption>${md(b.title)}</figcaption><div class="b-chart" aria-hidden="true">${top}`
    + rows.map(r => `<div class="b-row">${r.swatch ? `<i class="${r.swatch}"></i> ` : ''}<span>${esc(r.l)}</span> <b>${r.v}</b></div>${r.mark ?? ''}`).join('')
    + `</div><div class="b-table b-nums"><table>${table}</table></div>`
    + `${b.note ? `<p class="b-note">${md(b.note)}</p>` : ''}${numbersButton(ui)}</figure>`;
}
const rowHtml = (l: unknown, cells: string[]) => `<tr><th scope="row">${esc(l)}</th>${cells.map(c => `<td class="num">${c}</td>`).join('')}</tr>`;

/** Decimals in a number as JSON writes it: 2 for 0.25, 7 for 1e-7. */
function decimals(x: number): number {
  const [, frac = '', exp = '0'] = /^-?\d+(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x)) ?? [];
  return Math.min(100, Math.max(0, frac.length - Number(exp)));
}
/** A sum to as many decimals as its numbers have, so 0.1 + 0.2 is 0.3. */
const add = (xs: number[]) => Number(xs.reduce((a, b) => a + b, 0).toFixed(Math.max(0, ...xs.map(decimals))));

type Option = { name: string; scores: Record<string, [number, string]>; verdict: string; why: string; points: [string, string][]; src: string };

function scoreHtml(score: unknown, label: unknown, ui: BriefUi): string {
  const [n, sure] = list<unknown>(score);
  const on = Math.min(5, Math.max(0, num(n)));
  return `<td role="cell"><span class="cmp-l" aria-hidden="true">${esc(label)}</span>`
    + `<span class="pips${sure === 'low' ? ' low' : ''}" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => (i <= on ? '<i class="on"></i>' : '<i></i>')).join('')}</span>`
    + `<span class="cmp-n">${on}/5 <span>${esc(own(ui.confidence as Record<string, string>, sure) ?? '')}</span></span></td>`;
}

function sourceHtml(src: unknown, ui: BriefUi): string {
  const url = httpsUrl(src);
  return url ? `<p class="b-from">${esc(ui.source)}: ${linkHtml(url, esc(new URL(url).hostname))}</p>` : '';
}

// An option's verdict is always on show; a tap opens the rest under it.
function optionHtml(o: Option, { md, ui }: Draw): string {
  return `<div class="cmp-o"><p class="cmp-v"><b>${esc(o.name)}:</b> ${md(o.verdict)}</p><div class="cmp-more" hidden><p>${md(o.why)}</p>`
    + `<ul class="b-list">${list<unknown>(o.points).map(p => `<li>${md(`{{${list(p)[0]}}}`)} ${md(list(p)[1])}</li>`).join('')}</ul>`
    + `${sourceHtml(o.src, ui)}</div></div>`;
}

// ---------- the calculator ----------
// The page works the results out again from the attributes written here (src/brief-page.ts): each
// slider's data-id and data-fmt, and each result's data-id, data-f (its formula, as text) and data-fmt.
type Input = { id: string; label: string; help?: string; min: number; max: number; step: number; value: number; fmt: string; presets?: [string, number][] };
type Output = { id: string; label: string; f: string; fmt: string; note?: string; src: string };

/** A result in its template, or a dash when it has no value, as after a division by zero. */
export const resultText = (fmt: string, x: number) => (Number.isFinite(x) ? formatValue(fmt, x) : '–');

function inputHtml(i: Input, { md, id }: Draw): string {
  const slider = id(), help = id(), value = shown(i.fmt, i.value), presets = list<unknown>(i.presets);
  return `<div class="calc-in"><p><label for="${slider}">${esc(i.label)}</label> <b>${value}</b></p>`
    + `<input type="range" id="${slider}" min="${num(i.min)}" max="${num(i.max)}" step="${num(i.step) || 1}" value="${num(i.value)}" aria-valuetext="${value}"`
    + `${i.help ? ` aria-describedby="${help}"` : ''} data-id="${esc(i.id)}" data-fmt="${esc(i.fmt)}">${i.help ? `<p class="b-note" id="${help}">${md(i.help)}</p>` : ''}`
    + `${presets.length ? `<div class="calc-pre" role="group" aria-label="${esc(i.label)}">${presets.map(p => `<button type="button" data-v="${num(list(p)[1])}">${esc(list(p)[0])}</button>`).join('')}</div>` : ''}</div>`;
}

const outputHtml = (o: Output, x: number, { md, ui }: Draw) => `<div class="calc-out"><p><span>${esc(o.label)}</span> `
  + `<output data-id="${esc(o.id)}" data-f="${esc(o.f)}" data-fmt="${esc(o.fmt)}">${esc(resultText(String(o.fmt), x))}</output></p>`
  + `${o.note ? `<p class="b-note">${md(o.note)}</p>` : ''}${sourceHtml(o.src, ui)}</div>`;

// ---------- the action plan ----------
// Every step starts closed. The page (src/brief-page.ts) keeps the ticks and the count, and copies.
type Step = { t: string; why: string; when?: string | { after: number }; where?: string; bring?: string[]; watch?: string; copy?: { l: string; text: string }[]; src?: string };

/** "2 of 6 done". */
export const doneText = (ui: BriefUi, n: number, total: number) => fill(ui.plan.done, { n, total });

function copyHtml(c: { l: string; text: string }, { ui, id }: Draw): string {
  const label = id(), button = id();
  return `<div class="plan-copy"><p><b id="${label}">${esc(c?.l)}</b> <button type="button" id="${button}" aria-labelledby="${button} ${label}">${esc(ui.plan.copy)}</button></p>`
    + `<p class="b-note" role="status"></p><p class="copy-t">${esc(c?.text)}</p></div>`;
}

function stepHtml(s: Step, i: number, draw: Draw): string {
  const { md, ui, id } = draw, title = id();
  const when = typeof s.when === 'string' ? md(s.when) : s.when ? esc(fill(ui.plan.after, { n: num(s.when.after) })) : '';
  const line = (label: string, html: string) => `<dt>${esc(label)}</dt><dd>${html}</dd>`;
  const bring = list<string>(s.bring);
  return `<li><label><input type="checkbox" aria-labelledby="${title}"></label><details><summary><span><b id="${title}">${i + 1}. ${esc(s.t)}</b>${when && ` <span class="plan-when">${when}</span>`}</span></summary>`
    + `<dl>${line(ui.plan.why, md(s.why))}${s.where ? line(ui.plan.where, md(s.where)) : ''}`
    + `${bring.length ? line(ui.plan.bring, `<ul>${bring.map(x => `<li>${md(x)}</li>`).join('')}</ul>`) : ''}${s.watch ? line(ui.plan.watch, md(s.watch)) : ''}</dl>`
    + `${list<{ l: string; text: string }>(s.copy).map(c => copyHtml(c, draw)).join('')}${sourceHtml(s.src, ui)}</details></li>`;
}

// ---------- blocks ----------
// One renderer per block type. A new type is one entry here, one in brief.schema.json, and one in
// BLOCK_RULES (validate-brief.ts) if its schema entry can't say everything.
const BLOCKS: Record<string, (b: Block, draw: Draw) => string> = {
  ...VISUALS,
  p: (b, { md }) => `<p>${md(b.text)}</p>`,
  h: (b, { md }) => `<h4>${md(b.text)}</h4>`,
  list(b, { md }) {
    const tag = b.ordered === true ? 'ol' : 'ul';
    return `<${tag} class="b-list">${list(b.items).map(x => `<li>${md(x)}</li>`).join('')}</${tag}>`;
  },
  steps: (b, { md }) => `<ol class="b-steps">${list<Item>(b.items).map(s => `<li><b>${md(s.t)}</b><span>${md(s.d)}</span></li>`).join('')}</ol>`,
  terms: (b, { md }) => `<dl class="b-terms">${list<Item>(b.items).map(x => `<dt>${md(x.t)}</dt><dd>${md(x.d)}</dd>`).join('')}</dl>`,
  table(b, { md }) {
    const num = list(b.num);
    const cls = (i: number) => (num.includes(i) ? ' class="num"' : '');
    const row = (cells: unknown) => `<tr>${list(cells).map((c, i) => `<td${cls(i)}>${md(c)}</td>`).join('')}</tr>`;
    return `<div class="b-table"><table><thead><tr>${list(b.cols).map((c, i) => `<th scope="col"${cls(i)}>${md(c)}</th>`).join('')}</tr></thead>`
      + `<tbody>${list(b.rows).map(row).join('')}</tbody>${b.total ? `<tfoot>${row(b.total)}</tfoot>` : ''}</table></div>`
      + (b.note ? `<p class="b-note">${md(b.note)}</p>` : '');
  },
  // The side rule's colour is never the only sign of the tone: without a title the tone's word leads.
  callout(b, { md, ui }) {
    const tone = CALLOUTS.has(b.tone as string) ? b.tone as string : '';
    const lead = b.title ? md(b.title) : esc(own(ui.callouts, tone) ?? '');
    const stop = /[.!?:…。！？]\s*$/.test(String(b.title ?? '')) ? '' : '.';
    return `<div class="b-callout${tone && ` c-${tone}`}"><p>${lead && `<b>${lead}${stop}</b> `}${md(b.text)}</p></div>`;
  },
  bars(b, draw) {
    const items = list<{ l: string; v: number }>(b.items);
    const max = num(b.max) || Math.max(0, ...items.map(x => num(x.v))) || 1;
    return chartHtml(b, draw, '',
      items.map(x => ({ l: x.l, v: shown(b.fmt, x.v), mark: `<div class="b-bar"><i style="width:${percent(num(x.v) / max)}"></i></div>` })),
      `<tbody>${items.map(x => rowHtml(x.l, [shown(b.fmt, x.v)])).join('')}</tbody>`);
  },
  // One scale for the block, from the lowest `lo` to the highest `hi`.
  range(b, draw) {
    const items = list<{ l: string; lo: number; hi: number }>(b.items), [low, high] = list(b.ends);
    const min = Math.min(...items.map(x => num(x.lo))), max = Math.max(...items.map(x => num(x.hi)));
    const inset = (x: number) => percent(max > min ? x / (max - min) : 0.5);
    return chartHtml(b, draw, `<p class="b-key"><span class="k-lo">${esc(low)}</span> <span class="k-hi">${esc(high)}</span></p>`,
      items.map(x => ({ l: x.l, v: `${shown(b.fmt, x.lo)} – ${shown(b.fmt, x.hi)}`,
        mark: `<div class="b-span"><i style="inset-inline:${inset(num(x.lo) - min)} ${inset(max - num(x.hi))}"></i></div>` })),
      `<thead><tr><td></td>${[low, high].map(e => `<th scope="col" class="num">${esc(e)}</th>`).join('')}</tr></thead>`
      + `<tbody>${items.map(x => rowHtml(x.l, [shown(b.fmt, x.lo), shown(b.fmt, x.hi)])).join('')}</tbody>`);
  },
  // The bar is as long as the total or the target, whichever is more. The line marks the target; what's
  // short of it is an empty stretch.
  stack(b, draw) {
    const { ui } = draw, items = list<{ l: string; v: number }>(b.items), target = b.target as { l: string; v: number } | undefined;
    const parts = items.map(x => num(x?.v)), total = add(parts), goal = num(target?.v), missing = target ? Math.max(0, add([goal, -total])) : 0;
    const full = Math.max(total, goal) || 1, width = (x: number) => `style="width:${percent(x)}"`;
    const bar = `<div class="b-stack"><div class="st-all" ${width(total / full)}>${parts.map((v, i) => `<i class="st-${i + 1}" ${width(v / (total || 1))}></i>`).join('')}</div>`
      + `${missing ? `<i class="st-miss" ${width(missing / full)}></i>` : ''}${target ? `<i class="st-goal" style="inset-inline-start:${percent(goal / full)}"></i>` : ''}</div>`;
    const sums = [
      { l: ui.stack.total, v: shown(b.fmt, total), swatch: 'st-sum' },
      ...(target ? [{ l: target.l, v: shown(b.fmt, goal), swatch: 'st-goal' }, { l: ui.stack.missing, v: shown(b.fmt, missing), swatch: 'st-miss' }] : []),
    ];
    const rows = (of: { l: string; v: string }[]) => of.map(r => rowHtml(r.l, [r.v])).join('');
    const each = items.map((x, i) => ({ l: x?.l, v: shown(b.fmt, x?.v), swatch: `st-${i + 1}` }));
    return chartHtml(b, draw, bar, [...each, ...sums], `<tbody>${rows(each)}</tbody><tfoot>${rows(sums)}</tfoot>`);
  },
  // One table for the pips and the numbers. CSS lays it out as a grid, which can cost a table its
  // meaning in a screen reader, so the roles are written out.
  compare(b, draw) {
    const dims = list<{ id: string; label: string }>(b.dims), options = list<Option>(b.options), { ui } = draw;
    const row = (o: Option) => `<tr role="row"><th role="rowheader" scope="row"><button type="button" aria-expanded="false">${esc(o.name)}</button></th>`
      + `${dims.map(d => scoreHtml(own(o.scores, d.id), d.label, ui)).join('')}</tr>`;
    const low = options.some(o => dims.some(d => own(o.scores, d.id)?.[1] === 'low'));
    return `<div class="b-fig b-cmp" style="--n:${dims.length}"><table role="table"><thead role="rowgroup"><tr role="row"><td role="cell"></td>`
      + `${dims.map(d => `<th role="columnheader" scope="col">${esc(d.label)}</th>`).join('')}</tr></thead><tbody role="rowgroup">${options.map(row).join('')}</tbody></table>`
      + `<p class="b-key">${esc(ui.scoreNote)} <span class="mark">${esc(ui.judgment)}</span>${low ? ` <span class="k-low" aria-hidden="true">${esc(own(ui.confidence as Record<string, string>, 'low'))}</span>` : ''}</p>`
      + `<div aria-live="polite">${options.map(o => optionHtml(o, draw)).join('')}</div>${numbersButton(ui)}</div>`;
  },
  calc(b, draw) {
    const inputs = list<Input>(b.inputs), outputs = list<Output>(b.outputs);
    const results = calculator(outputs)(new Map(inputs.map(i => [i.id, num(i.value)])));
    return `<div class="b-calc">${inputs.map(i => inputHtml(i, draw)).join('')}<div class="calc-outs">${outputs.map((o, i) => outputHtml(o, results[i], draw)).join('')}</div>`
      + `${b.note ? `<p class="b-note">${draw.md(b.note)}</p>` : ''}</div>`;
  },
  checklist: (b, { md }) => `<ul class="b-checks">${list(b.items).map(x => `<li><label><input type="checkbox"> <span>${md(x)}</span></label></li>`).join('')}</ul>`,
  // The first tab starts open. A tab holds any block but tabs, so this can't go round.
  tabs(b, draw) {
    const tabs = list<{ label: string; blocks: Block[] }>(b.tabs).map(t => ({ ...t, tab: draw.id(), panel: draw.id() }));
    const button = (t: typeof tabs[number], i: number) => `<button type="button" role="tab" id="${t.tab}" aria-controls="${t.panel}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}">${esc(t.label)}</button>`;
    const panel = (t: typeof tabs[number], i: number) => `<div role="tabpanel" id="${t.panel}" aria-labelledby="${t.tab}" tabindex="0"${i ? ' hidden' : ''}>`
      + `${list<Block>(t.blocks).map(x => (x?.type === 'tabs' ? '' : blockHtml(x, draw))).join('')}</div>`;
    return `<div class="b-tabs"><div role="tablist">${tabs.map(button).join('')}</div>${tabs.map(panel).join('')}</div>`;
  },
  plan(b, draw) {
    const steps = list<Step>(b.steps);
    return `<div class="b-plan"><p class="plan-n" role="status">${esc(doneText(draw.ui, 0, steps.length))}</p><ol>${steps.map((s, i) => stepHtml({ ...s }, i, draw)).join('')}</ol></div>`;
  },
};

const blockHtml = (b: Block, draw: Draw) => own(BLOCKS, b?.type)?.(b, draw) ?? '';

// ---------- the page ----------

function sourcesHtml(src: Source[], ui: BriefUi): string {
  if (!src.length) return '';
  const rows = src.map(s => {
    const type = own(ui.sources as Record<string, string>, s.type);
    return `<li>${linkHtml(httpsUrl(s.url), esc(s.label))}${type ? ` · ${esc(type)}` : ''}</li>`;
  });
  return `<details class="b-src"><summary>${esc(fill(ui.sourcesTitle, { n: src.length }))}</summary><ul>${rows.join('')}</ul></details>`;
}

const sectionHtml = (s: Section, draw: Draw) => `<article class="b-sec" id="sec-${esc(s.id)}"><h3>${draw.md(s.title)}</h3>`
  + (s.lede ? `<p class="b-lede">${draw.md(s.lede)}</p>` : '')
  + list<Block>(s.blocks).map(b => blockHtml(b, draw)).join('')
  + `${sourcesHtml(list(s.src), draw.ui)}</article>`;

// A part's colour is its place in the brief: the deck's four world colours in order, then again.
const partColour = (i: number) => `--wc:var(--w${i % 4 + 1})`;
const partHtml = (p: Part, i: number, draw: Draw) => `<section class="b-part" style="${partColour(i)}"><h2>${draw.md(p.title)}</h2>`
  + (p.intro ? `<p class="b-intro">${draw.md(p.intro)}</p>` : '')
  + `${list<Section>(p.sections).map(s => sectionHtml(s, draw)).join('')}</section>`;

// How sure the answer is shows as one to three bars and in words.
const SURE = ['low', 'medium', 'high'];
function answerHtml(a: Answer | undefined, { md, ui }: Draw): string {
  if (!a) return '';
  const level = SURE.indexOf(a.sure);
  const more = (label: string, text?: string) => (text ? `<p><b>${esc(label)}:</b> ${md(text)}</p>` : '');
  return `<div class="b-answer"><h2>${esc(ui.answer.title)}</h2><p class="ans-t">${md(a.text)}</p>`
    + `${level < 0 ? '' : `<p class="ans-sure"><span class="pips" aria-hidden="true">${SURE.map((_, i) => (i <= level ? '<i class="on"></i>' : '<i></i>')).join('')}</span> ${esc(own(ui.confidence as Record<string, string>, a.sure))}</p>`}`
    + `${more(ui.answer.changes, a.changes)}${more(ui.answer.fallback, a.fallback)}</div>`;
}

// What the reader marked in the deck before this brief, each going to its section (brief-page.ts).
function wantedHtml(wanted: Wanted[], ui: BriefUi): string {
  if (!wanted.length) return '';
  return `<div class="b-want"><h2>${esc(ui.wanted)}</h2><ul>${wanted.map(w => `<li><button type="button" data-to="sec-${esc(w.section)}">${esc(w.l)}</button></li>`).join('')}</ul></div>`;
}

// The answer comes straight after the title, so a phone's first screen holds it.
function heroHtml({ hero: h, wanted }: Brief, draw: Draw): string {
  const { md } = draw;
  return `<header class="b-hero">${h.kicker ? `<p class="b-kicker">${md(h.kicker)}</p>` : ''}<h1>${md(h.title)}</h1>`
    + answerHtml(h.answer, draw)
    + `<p class="lead">${md(h.lead)}</p>`
    + wantedHtml(list(wanted), draw.ui)
    + `<p class="b-disc">${md(h.disclaimer)}</p></header>`;
}

// The note on a partly broken brief: each section that is missing or missing something, in the
// brief's language. The exact errors went to the model.
function leftOutHtml(skipped: LeftOut[], { md, ui }: Draw): string {
  if (!skipped.length) return '';
  const words = (s: LeftOut) => list<string>(s.missing).map(m => esc(own(ui.skipped as Record<string, string>, m))).join(' · ');
  return `<div class="left-out" role="note"><p>${esc(ui.skippedNote)}</p><ul>`
    + `${skipped.map(s => `<li><strong>${s.name ? md(s.name) : `${Number(s.part)}.${Number(s.section)}`}</strong>: ${words(s)}</li>`).join('')}</ul></div>`;
}

function drawing(brief: Brief): Draw {
  const ui = mergeBriefUi(brief.ui);
  const marks: Marks = id => {
    if (id === 'judgment' || id === 'scenario') return `<span class="mark">${esc(ui[id])}</span>`;
    const pill = own(brief.pills, id);
    return pill ? `<span class="pill${TONES.has(pill.tone) ? ` t-${pill.tone}` : ''}">${esc(pill.label)}</span>` : null;
  };
  let ids = 0;
  return { ui, md: s => renderMarkdown(s, marks), id: () => `b-${++ids}` };
}

/** The side contents: the slim bar's button (phone), then every section's short name under its part. */
export function contentsHtml(brief: Brief): string {
  const { ui, md } = drawing(brief);
  const part = (p: Part, i: number) => `<li style="${partColour(i)}"><span>${md(p.title)}</span><ul>`
    + `${list<Section>(p.sections).map(s => `<li><button type="button" data-sec="sec-${esc(s.id)}">${esc(s.short)}</button></li>`).join('')}</ul></li>`;
  return `<button type="button" class="b-open" aria-expanded="false" aria-controls="b-list"><span>${esc(ui.contents)}</span> <b></b></button>`
    + `<ul class="b-toc" id="b-list">${list<Part>(brief.parts).map(part).join('')}</ul>`;
}

/** The whole brief as HTML for the page's main element. */
export function briefHtml(brief: Brief): string {
  const draw = drawing(brief);
  return leftOutHtml(list(brief.skipped), draw) + heroHtml(brief, draw) + list<Part>(brief.parts).map((p, i) => partHtml(p, i, draw)).join('');
}
