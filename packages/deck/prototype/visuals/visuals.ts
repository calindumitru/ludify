// PROTOTYPE for #136, never merged: the five shortlisted visuals (docs/research/visuals.md on the
// branch research/visuals) as brief blocks, and as a deck card's `visual`. Each is drawn from plain
// data, in the part's one colour, with nothing that moves. Where a visual has numbers they are also
// a real table behind "Show numbers", as for today's bars; a timeline and a flow are lists already.
import { formatValue } from '../../src/format.ts';
import { escapeHtml as esc, renderMarkdown } from '../../src/markdown.ts';

type Draw = { md: (s: unknown) => string; ui: { showNumbers: string }; id: () => string };
type Data = Record<string, any>;

// The engine's own words for these visuals. In a build they would join DEFAULT_BRIEF_UI.
const WORDS = { estimate: 'estimate', of100: 'of 100', guess: 'Your guess', zone: 'Zone' };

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

// Which mark goes on which row, and which side of its stem its words go, so that no stem runs through
// another mark's words. Measured for the narrowest page (a 375 px phone); null when nothing fits.
function pinRows(pins: Pin[]): { pin: Pin; left: boolean }[] | null {
  const WIDTH = 340;
  const orders = (xs: Pin[]): Pin[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => orders(xs.filter((_, j) => j !== i)).map(rest => [x, ...rest])));
  for (const order of orders(pins)) {
    for (let sides = 0; sides < 1 << order.length; sides++) {
      const rows = order.map((pin, i) => ({ pin, left: !!(sides >> i & 1) }));
      const span = (r: typeof rows[number]) => (r.left ? [r.pin.x * WIDTH - r.pin.w, r.pin.x * WIDTH] : [r.pin.x * WIDTH, r.pin.x * WIDTH + r.pin.w]);
      const fits = rows.every((r, i) => {
        const [from, to] = span(r);
        return from >= 0 && to <= WIDTH && rows.slice(0, i).every(above => above.pin.x * WIDTH < from - 4 || above.pin.x * WIDTH > to + 4);
      });
      if (fits) return rows;
    }
  }
  return null;
}

function scale(b: Data, draw: Draw): string {
  const min = num(b.min), max = num(b.max), span = max - min || 1, at = (x: number) => (x - min) / span;
  const zones = list<{ l: string; to: number }>(b.zones).map((z, i, all) => ({ l: z.l, from: i ? num(all[i - 1].to) : min, to: num(z.to) }));
  const zoneOf = (v: number) => zones.find(z => v <= z.to) ?? zones.at(-1)!;
  const pins = list<{ l: string; v: number }>(b.marks).slice(0, 3).map(m => {
    const text = `${m.l} ${formatValue(b.fmt, num(m.v))}`;
    return { l: m.l, v: num(m.v), x: at(num(m.v)), w: text.length * 7.6 + 10 };
  });
  const rows = pinRows(pins) ?? pins.map(pin => ({ pin, left: pin.x > 0.5 }));
  const chart = `<div class="s-plot">`
    + rows.map(r => `<p class="s-pin ${r.left ? 's-left' : 's-right'}" style="--x:${pct(r.pin.x)}"><span>${esc(r.pin.l)} <b>${shown(b.fmt, r.pin.v)}</b></span></p>`).join('')
    + `<div class="s-band">${zones.map((z, i) => `<i class="z-${i + 1}" style="width:${pct((z.to - z.from) / span)}"></i>`).join('')}</div>`
    + rows.map((r, i) => `<i class="s-stem" style="--x:${pct(r.pin.x)};--row:${i}"></i>`).join('')
    + `</div><div class="s-ticks">${[min, ...zones.map(z => z.to)].map((t, i, all) =>
      `<span style="--x:${pct(at(t))}"${i === 0 ? ' class="first"' : i === all.length - 1 ? ' class="last"' : ''}>${i === all.length - 1 ? shown(b.fmt, t) : esc(t)}</span>`).join('')}</div>`
    + `<div class="s-names">${zones.map(z => `<span style="width:${pct((z.to - z.from) / span)}">${esc(z.l)}</span>`).join('')}</div>`;
  const table = `<tbody>${pins.map(p => row(p.l, [`${shown(b.fmt, p.v)}, ${esc(zoneOf(p.v).l)}`])).join('')}</tbody>`
    + `<tbody>${zones.map(z => row(`${WORDS.zone}: ${z.l}`, [`${shown(b.fmt, z.from)} – ${shown(b.fmt, z.to)}`])).join('')}</tbody>`;
  return fig(b, draw, 'scale', chart, table);
}

// ---------- 2. timeline: what happens when? ----------
// {title, items: [{when, to?, l, d?, est?}], note}. A vertical list on a line: a dot is a date, a bar a
// period, a ring an estimate, which is also said in words. It is an ordered list, so it is its own text.
function timeline(b: Data, { md }: Draw): string {
  const items = list<{ when: string; to?: string; l: string; d?: string; est?: boolean }>(b.items);
  return `<figure class="b-fig v-fig v-time"><figcaption>${md(b.title)}</figcaption><ol>`
    + items.map(x => `<li class="${x.to ? 't-span' : x.est ? 't-est' : 't-dot'}"><span class="t-when">${esc(x.when)}${x.to ? `<span> – ${esc(x.to)}</span>` : ''}</span><i aria-hidden="true"></i>`
      + `<span class="t-what"><b>${md(x.l)}</b>${x.est ? ` <span class="mark">${WORDS.estimate}</span>` : ''}${x.d ? `<span class="t-d">${md(x.d)}</span>` : ''}</span></li>`).join('')
    + `</ol>${b.note ? `<p class="b-note">${md(b.note)}</p>` : ''}</figure>`;
}

// ---------- 3. flow: what applies to me? ----------
// {title, q, a: [{l, then: "a fact" | {q, a}}], note}. A tree of questions, three levels at most, each
// path ending in a fact. Nested data, so no answer can point at a step that isn't there. Drawn as a
// nested list, which is also its text version.
type Step = { q: string; a: { l: string; then: string | Step }[] };
function stepHtml(s: Step, md: Draw['md'], depth: number): string {
  return `<p class="f-q">${md(s.q)}</p><ul>${list<Step['a'][number]>(s.a).map(a => `<li><span class="f-l">${esc(a.l)}</span> `
    + (typeof a.then === 'string' || depth >= 3 ? `<span class="f-end">${md(typeof a.then === 'string' ? a.then : a.then.q)}</span>` : `<div class="f-next">${stepHtml(a.then, md, depth + 1)}</div>`)
    + '</li>').join('')}</ul>`;
}
function flow(b: Data, { md }: Draw): string {
  return `<figure class="b-fig v-fig v-flow"><figcaption>${md(b.title)}</figcaption><div class="f-tree">${stepHtml(b as Step, md, 1)}</div>`
    + `${b.note ? `<p class="b-note">${md(b.note)}</p>` : ''}</figure>`;
}

// ---------- 4. line chart: which way is it going? ----------
// {title, fmt, x: [labels], lines: [{l, v: [number or null]}], note}. One or two lines from 0, each named
// at its end; the second is dashed, so colour is never the only sign. A null is a gap.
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
    list<number | null>(l.v).forEach((v, i) => { if (has(v)) d += `${d && has(l.v[i - 1]) ? 'L' : 'M'}${X(i).toFixed(2)} ${Y(v).toFixed(2)}`; });
    const first = points[0], last = points.at(-1), peak = points.reduce((a, p) => (p.v > a.v ? p : a), first);
    const said = [first, peak].filter((p, n, all) => p && p !== last && all.indexOf(p) === n);
    return {
      l, last,
      path: `<path class="l-${k + 1}" d="${d}"/>`,
      dots: points.map(p => `<i class="l-dot l-${k + 1}" style="${place(p.i, p.v)}"></i>`).join(''),
      vals: said.map(p => `<span class="l-val${p.i === 0 ? ' first' : ''}" style="${place(p.i, p.v)}">${shown(b.fmt, p.v)}</span>`).join(''),
    };
  });
  // Each line's name sits at its end; two ends close together are moved apart.
  const ends = drawn.map(d => (d.last ? Y(d.last.v) : 50));
  if (ends.length === 2 && Math.abs(ends[0] - ends[1]) < 26) {
    const mid = Math.min(87, Math.max(13, (ends[0] + ends[1]) / 2)), up = ends[0] <= ends[1] ? 0 : 1;
    ends[up] = mid - 13;
    ends[1 - up] = mid + 13;
  }
  const keep = Math.ceil(xs.length / 4);
  const chart = `<div class="l-box"><div class="l-ys">${[top, top / 2, 0].map(t => `<span style="top:${Y(t)}%">${shown(b.fmt, t)}</span>`).join('')}</div>`
    + `<div class="l-plot">${[top, top / 2, 0].map(t => `<i class="l-grid${t ? '' : ' zero'}" style="top:${Y(t)}%"></i>`).join('')}`
    + `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${drawn.map(d => d.path).join('')}</svg>${drawn.map(d => d.dots + d.vals).join('')}</div>`
    + `<div class="l-names">${drawn.map((d, k) => `<span style="top:${ends[k].toFixed(2)}%"><i class="l-${k + 1}"></i>${esc(d.l.l)} <b>${d.last ? shown(b.fmt, d.last.v) : ''}</b></span>`).join('')}</div>`
    + `<div class="l-xs">${xs.map((x, i) => `<span${i % keep === 0 && xs.length - 1 - i >= keep / 2 || i === xs.length - 1 ? '' : ' class="minor"'} style="left:${X(i).toFixed(2)}%">${esc(x)}</span>`).join('')}</div></div>`;
  const table = `<thead><tr><td></td>${lines.map(l => `<th scope="col" class="num">${esc(l.l)}</th>`).join('')}</tr></thead>`
    + `<tbody>${xs.map((x, i) => row(x, lines.map(l => (has(l.v[i]) ? shown(b.fmt, l.v[i] as number) : '–')))).join('')}</tbody>`;
  return fig(b, draw, 'line', chart, table);
}

// ---------- 5. grid of 100: how likely is it? ----------
// {title, items: [{l, n}], note}. A hundred squares, n filled: one chance, or the same chance with and
// without something. The whole hundred always shows.
function grid(b: Data, draw: Draw): string {
  const items = list<{ l: string; n: number; guess?: boolean }>(b.items).slice(0, 2).map(x => ({ ...x, n: Math.round(Math.min(100, Math.max(0, num(x.n)))) }));
  const chart = `<div class="g-all">${items.map(x => `<div class="g-one${x.guess ? ' g-guess' : ''}"><p><b>${x.n}</b> ${WORDS.of100}<span>${esc(x.l)}</span></p>`
    + `<div class="g-cells">${Array.from({ length: 100 }, (_, i) => (i < x.n ? '<i class="on"></i>' : '<i></i>')).join('')}</div></div>`).join('')}</div>`;
  return fig(b, draw, 'grid', chart, `<tbody>${items.map(x => row(x.l, [`${x.n} ${WORDS.of100}`])).join('')}</tbody>`);
}

/** The new block types, for BLOCKS in src/brief.ts. */
export const VISUALS: Record<string, (b: Data, draw: Draw) => string> = { scale, timeline, flow, line, grid };

/** A deck card's `visual`. After a guess on a grid of 100, the reader's own number is drawn beside the real one. */
export function cardVisual(visual: Data, guess?: number): string {
  let ids = 0;
  const draw: Draw = { md: s => renderMarkdown(s), ui: { showNumbers: 'Show numbers' }, id: () => `v-${++ids}` };
  const data = visual?.type === 'grid' && guess != null ? { ...visual, items: [{ l: WORDS.guess, n: guess, guess: true }, ...list(visual.items)] } : visual;
  return Object.hasOwn(VISUALS, data?.type) ? VISUALS[data.type](data, draw) : '';
}
