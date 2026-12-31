// The visuals a brief can draw beyond bars, a range and a stacked bar: a scale, a timeline, a flow and a
// line chart. Each is drawn from plain data, in the part's one colour, with nothing
// that moves. Where a visual has numbers they are also a real table behind "Show numbers", as for the
// bars; a timeline and a flow are lists already. They join BLOCKS in brief.ts. fit-visuals.ts places a
// scale's zone names and a line chart's labels once they are on the page.
import { formatValue } from './format.ts';
import { escapeHtml as esc } from './markdown.ts';
import type { BriefUi } from './ui.ts';

type Draw = { md: (s: unknown) => string; ui: BriefUi; id: () => string };
type Data = Record<string, any>;

const list = <T>(x: unknown): T[] => (Array.isArray(x) ? x : []);
const num = (x: unknown): number => (Number.isFinite(x) ? x as number : 0);
const shown = (fmt: unknown, x: number) => esc(formatValue(typeof fmt === 'string' ? fmt : undefined, x));
const pct = (x: number) => `${Math.round(Math.min(1, Math.max(0, x)) * 1e4) / 100}%`;

/** A figure with its drawing and its table, laid out as today's charts are (chartHtml in src/brief.ts). */
function fig(b: Data, { md, ui }: Draw, kind: string, chart: string, table: string): string {
  return `<figure class="b-fig v-fig v-${kind}"><figcaption>${md(b.title)}</figcaption><div class="b-chart" aria-hidden="true">${chart}</div>`
    + `<div class="b-table b-nums"><table>${table}</table></div>${b.note ? `<p class="b-note">${md(b.note)}</p>` : ''}`
    + `<button type="button" class="b-swap" aria-pressed="false">${esc(ui.showNumbers)}</button></figure>`;
}
const row = (l: unknown, cells: string[]) => `<tr><th scope="row">${esc(l)}</th>${cells.map(c => `<td class="num">${c}</td>`).join('')}</tr>`;

// ---------- 1. scale: where does this value sit? ----------
// {title, fmt, min, max, zones: [{l, to}], marks: [{l, v}], note}. One line with named zones in shades
// of the part's colour, and one to three marked values, each on a row of its own above the line.
type Pin = { l: string; v: number; x: number; w: number };
type Row = { pin: Pin; left: boolean; room: number };

// Which mark goes on which row, and which side of its stem its words go. A stem runs down through the
// rows under its own, so the words there have the room up to it: `room`, a share of the line. The first
// arrangement where each mark's words fit on one line on the narrowest page (a 320 px phone), else the one
// that wraps the least.
function pinRows(pins: Pin[]): Row[] {
  const WIDTH = 292;
  const orders = (xs: Pin[]): Pin[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => orders(xs.filter((_, j) => j !== i)).map(rest => [x, ...rest])));
  let best: Row[] = [], least = Infinity;
  for (const order of orders(pins)) {
    for (let sides = 0; sides < 1 << order.length; sides++) {
      const rows = order.map((pin, i) => {
        const left = !!(sides >> i & 1), above = order.slice(0, i).map(p => p.x);
        return { pin, left, room: left ? pin.x - Math.max(0, ...above.filter(x => x < pin.x)) : Math.min(1, ...above.filter(x => x > pin.x)) - pin.x };
      });
      const wraps = Math.max(1, ...rows.map(r => (r.pin.w + 8) / (r.room * WIDTH)));
      if (wraps < least) { best = rows; least = wraps; }
      if (least === 1) return best;
    }
  }
  return best;
}

function scale(b: Data, draw: Draw): string {
  const { ui } = draw;
  const min = num(b.min), max = num(b.max), span = max - min || 1, at = (x: number) => (x - min) / span;
  const zones = list<{ l: string; to: number }>(b.zones).map((z, i, all) => ({ l: z.l, from: i ? num(all[i - 1].to) : min, to: num(z.to) }));
  const zoneOf = (v: number) => zones.find(z => v <= z.to) ?? zones.at(-1);
  const pins = list<{ l: string; v: number }>(b.marks).slice(0, 3).map(m => {
    const text = `${m.l} ${formatValue(b.fmt, num(m.v))}`;
    return { l: m.l, v: num(m.v), x: at(num(m.v)), w: text.length * 7.6 + 10 };
  });
  const rows = pinRows(pins), ends = (z: { from: number; to: number }) => `${shown(b.fmt, z.from)} – ${shown(b.fmt, z.to)}`;
  const chart = `<div class="s-plot">`
    + rows.map((r, i) => `<div class="s-pin ${r.left ? 's-left' : 's-right'}" style="grid-row:${i + 1};--x:${pct(r.pin.x)};--room:${pct(r.room)}">${esc(r.pin.l)} <b>${shown(b.fmt, r.pin.v)}</b></div>`).join('')
    + `<div class="s-band" style="grid-row:${rows.length + 1}">${zones.map((z, i) => `<i class="z-${i + 1}" style="width:${pct((z.to - z.from) / span)}"></i>`).join('')}</div>`
    + rows.map((r, i) => `<i class="s-stem" style="--x:${pct(r.pin.x)};grid-row:${i + 1}/${rows.length + 2}"></i>`).join('')
    + `</div><div class="s-ticks">${[min, ...zones.map(z => z.to)].map((t, i, all) =>
      `<span style="--x:${pct(at(t))}"${i === 0 ? ' class="first"' : i === all.length - 1 ? ' class="last"' : ''}>${i === all.length - 1 ? shown(b.fmt, t) : esc(t)}</span>`).join('')}</div>`
    + `<div class="s-names">${zones.map(z => `<span style="width:${pct((z.to - z.from) / span)}">${esc(z.l)}</span>`).join('')}</div>`
    + `<div class="s-key">${zones.map((z, i) => `<div class="b-row"><i class="z-${i + 1}"></i><span>${esc(z.l)}</span> <b>${ends(z)}</b></div>`).join('')}</div>`;
  const table = `<tbody>${pins.map(p => row(p.l, [`${shown(b.fmt, p.v)}, ${esc(zoneOf(p.v)?.l ?? '')}`])).join('')}</tbody>`
    + `<tbody>${zones.map(z => row(`${ui.visuals.zone}: ${z.l}`, [ends(z)])).join('')}</tbody>`;
  return fig(b, draw, 'scale', chart, table);
}

// ---------- 2. timeline: what happens when? ----------
// {title, items: [{when, to?, l, d?, est?}], note}. A vertical list on a line: a dot is a date, a bar a
// period, a ring an estimate, which is also said in words. It is an ordered list, so it is its own text.
function timeline(b: Data, { md, ui }: Draw): string {
  const items = list<{ when: string; to?: string; l: string; d?: string; est?: boolean }>(b.items);
  return `<figure class="b-fig v-fig v-time"><figcaption>${md(b.title)}</figcaption><ol>`
    + items.map(x => `<li class="${x.to ? 't-span' : x.est ? 't-est' : 't-dot'}"><span class="t-when">${esc(x.when)}${x.to ? ` <span>– ${esc(x.to)}</span>` : ''}</span><i aria-hidden="true"></i>`
      + `<span class="t-what"><b>${md(x.l)}</b>${x.est ? ` <span class="mark">${esc(ui.visuals.estimate)}</span>` : ''}${x.d ? `<span class="t-d">${md(x.d)}</span>` : ''}</span></li>`).join('')
    + `</ol>${b.note ? `<p class="b-note">${md(b.note)}</p>` : ''}</figure>`;
}

// ---------- 3. flow: what applies to me? ----------
// {title, q, a: [{l, then: "a fact" | {q, a}}], note}. A tree of questions, three levels at most, each
// path ending in a fact. Nested data, so no answer can point at a step that isn't there. Drawn as a
// nested list, which is also its text version.
type Step = { q: string; a: { l: string; then: string | Step }[] };
function stepHtml(s: Step, md: Draw['md'], depth: number): string {
  return `<p class="f-q">${md(s.q)}</p><ul>${list<Step['a'][number]>(s.a).map(a => `<li><span class="f-l">${esc(a.l)}</span> `
    + (typeof a.then === 'string' || depth >= 3 ? `<span class="f-end">${md(typeof a.then === 'string' ? a.then : a.then?.q)}</span>` : `<div class="f-next">${stepHtml(a.then, md, depth + 1)}</div>`)
    + '</li>').join('')}</ul>`;
}
function flow(b: Data, { md }: Draw): string {
  return `<figure class="b-fig v-fig v-flow"><figcaption>${md(b.title)}</figcaption><div class="f-tree">${stepHtml(b as Step, md, 1)}</div>`
    + `${b.note ? `<p class="b-note">${md(b.note)}</p>` : ''}</figure>`;
}

// ---------- 4. line chart: which way is it going? ----------
// {title, fmt, x: [labels], lines: [{l, v: [number or null]}], note}. One or two lines from 0, each named
// with its last value; the second is dashed, so colour is never the only sign. A null is a gap.
function niceTop(max: number): number {
  const unit = 10 ** Math.floor(Math.log10(max || 1));
  return [1, 2, 2.5, 5, 10].map(m => m * unit).find(t => t >= max)!;
}
function line(b: Data, draw: Draw): string {
  const xs = list<string>(b.x), lines = list<{ l: string; v: (number | null)[] }>(b.lines).slice(0, 2);
  const has = (v: unknown): v is number => Number.isFinite(v);
  const top = niceTop(Math.max(0, ...lines.flatMap(l => list<number | null>(l.v).filter(has))));
  const X = (i: number) => (xs.length > 1 ? i / (xs.length - 1) * 100 : 50), Y = (v: number) => 100 - v / top * 100;
  const place = (i: number, v: number) => `left:${X(i).toFixed(2)}%;top:${Y(v).toFixed(2)}%`;
  const drawn = lines.map((l, k) => {
    const points = list<number | null>(l.v).map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => has(p.v));
    let d = '';
    const vs = list<number | null>(l.v);
    vs.forEach((v, i) => { if (has(v)) d += `${d && has(vs[i - 1]) ? 'L' : 'M'}${X(i).toFixed(2)} ${Y(v).toFixed(2)}`; });
    const first = points[0], last = points.at(-1), peak = points.reduce((a, p) => (p.v > a.v ? p : a), first);
    const said = [first, peak].filter((p, n, all) => p && p !== last && all.indexOf(p) === n);
    return {
      l, last,
      path: `<path class="l-${k + 1}" d="${d}"/>`,
      dots: points.map(p => `<i class="l-dot l-${k + 1}" data-line="${k}" data-i="${p.i}" style="${place(p.i, p.v)}"></i>`).join(''),
      vals: said.map(p => `<span class="l-val" data-line="${k}" data-i="${p.i}" data-peak="${+(p === peak)}">${shown(b.fmt, p.v)}</span>`).join(''),
    };
  });
  // A number with many words round it goes bare beside the grid: the values carry the words.
  const level = (v: number) => (formatValue(b.fmt, v).length > 16 ? esc(v) : shown(b.fmt, v));
  const chart = `<div class="l-box"><div class="l-ys">${[top, top / 2, 0].map(t => `<span style="top:${Y(t)}%">${level(t)}</span>`).join('')}</div>`
    + `<div class="l-plot">${[top, top / 2, 0].map(t => `<i class="l-grid${t ? '' : ' zero'}" style="top:${Y(t)}%"></i>`).join('')}`
    + `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${drawn.map(d => d.path).join('')}</svg>${drawn.map(d => d.dots + d.vals).join('')}</div>`
    + `<div class="l-names">${drawn.map((d, k) => `<span data-y="${d.last ? Y(d.last.v) : 50}"><i class="l-${k + 1}"></i>${esc(d.l.l)} <b>${d.last ? shown(b.fmt, d.last.v) : ''}</b></span>`).join('')}</div>`
    + `<div class="l-xs">${xs.map(x => `<span>${esc(x)}</span>`).join('')}</div></div>`;
  const table = `<thead><tr><td></td>${lines.map(l => `<th scope="col" class="num">${esc(l.l)}</th>`).join('')}</tr></thead>`
    + `<tbody>${xs.map((x, i) => row(x, lines.map(l => (has(list(l.v)[i]) ? shown(b.fmt, list<number>(l.v)[i]) : '–')))).join('')}</tbody>`;
  return fig(b, draw, 'line', chart, table);
}

/** The block types these are, for BLOCKS in brief.ts. */
export const VISUALS: Record<string, (b: Data, draw: Draw) => string> = { scale, timeline, flow, line };
