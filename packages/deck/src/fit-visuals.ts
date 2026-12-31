// Places the labels of a brief's scale and line chart by their measured size, so that none overlaps
// another or is cut off at any width. visuals.ts draws both so that they are readable unplaced; this
// moves labels beside what they name where there is room.
type Box = { left: number; right: number; top: number; bottom: number };
type Point = { x: number; y: number };

const touch = (a: Box, b: Box, gap = 0) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
const kids = (e: Element) => [...e.children] as HTMLElement[];
const wide = (e: HTMLElement) => e.scrollWidth > e.clientWidth; // a word is wider than its box

/** Fits every scale and line chart in `root` that is on show. */
export function fitVisuals(root: Element): void {
  for (const chart of root.querySelectorAll<HTMLElement>('.v-scale .b-chart')) if (chart.clientWidth) fitScale(chart);
  for (const box of root.querySelectorAll<HTMLElement>('.l-box')) if (box.clientWidth) fitLine(box);
}

// The zones' names and ends stand under the band when every one has room there; else they are the rows of a key.
function fitScale(chart: HTMLElement): void {
  chart.classList.add('under');
  const names = chart.querySelector<HTMLElement>('.s-names')!, page = chart.getBoundingClientRect();
  const ticks = kids(chart.querySelector('.s-ticks')!).map(t => t.getBoundingClientRect());
  const fits = !kids(names).some(wide) && names.offsetHeight < 80
    && ticks.every((t, i) => t.left >= page.left - 1 && t.right <= page.right + 1 && (!i || t.left >= ticks[i - 1].right + 4));
  chart.classList.toggle('under', fits);
}

function fitLine(box: HTMLElement): void {
  const plot = box.querySelector<HTMLElement>('.l-plot')!;
  fitNames(box, plot.clientHeight);
  fitMoments(box);
  fitValues(box, plot);
}

// Each line's name and last value stand at its end, two close ones moved apart; where they don't fit, they are a key under the chart.
function fitNames(box: HTMLElement, height: number): void {
  const names = kids(box.querySelector('.l-names')!), GAP = 4, OVER = 24, UNDER = 6; // how far a name may stand out of the plot
  for (const n of names) n.style.top = ''; // from a wider page
  box.classList.add('ends');
  const tall = names.map(n => n.offsetHeight), all = tall.reduce((a, b) => a + b, 0) + GAP * (names.length - 1);
  if (names.some(wide) || tall.some(t => t > 76) || all > height) return void box.classList.remove('ends'); // 76: more than four lines
  const tops = names.map((n, i) => Number(n.dataset.y) / 100 * height - tall[i] / 2);
  if (names.length === 2) {
    const up = Number(names[0].dataset.y) <= Number(names[1].dataset.y) ? 0 : 1, low = 1 - up;
    const short = tops[up] + tall[up] + GAP - tops[low];
    if (short > 0) { tops[up] -= short / 2; tops[low] += short / 2; }
    tops[up] = clamp(tops[up], -OVER, height + UNDER - all);
    tops[low] = clamp(tops[low], tops[up] + tall[up] + GAP, height + UNDER - tall[low]);
  } else tops[0] = clamp(tops[0], -OVER, height + UNDER - tall[0]);
  names.forEach((n, i) => { n.style.top = `${tops[i]}px`; });
}

// As many of the moments' names as have room, evenly spaced, always with the first and the last.
function fitMoments(box: HTMLElement): void {
  const row = box.querySelector<HTMLElement>('.l-xs')!, all = kids(row), last = all.length - 1;
  for (const x of all) x.hidden = false;
  const edge = box.getBoundingClientRect(), from = row.getBoundingClientRect().left;
  const spans = all.map((x, i) => {
    const w = x.offsetWidth, left = clamp(i / last * row.clientWidth - w / 2, edge.left - from, edge.right - from - w);
    x.style.left = `${left}px`;
    return { left, right: left + w };
  });
  let shown: number[], step = box.clientWidth < 480 ? Math.ceil(all.length / 4) : 1;
  do {
    shown = all.flatMap((_, i) => (i === last || (i % step === 0 && last - i >= step / 2) ? [i] : []));
    step++;
  } while (step <= all.length && shown.some((i, n) => n && spans[i].left < spans[shown[n - 1]].right + 6));
  all.forEach((x, i) => { x.hidden = !shown.includes(i); });
}

// Each line's highest value, then its first, goes by its dot where it touches no dot and no other words,
// and crosses no line if it can. One with no such place is left out: it is in "Show numbers".
function fitValues(box: HTMLElement, plot: HTMLElement): void {
  const page = box.getBoundingClientRect(), field = plot.getBoundingClientRect();
  const dots = [...plot.querySelectorAll<HTMLElement>('.l-dot')], centre = (e: Element): Point => {
    const r = e.getBoundingClientRect();
    return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
  };
  const strokes = dots.flatMap((d, n) => {
    const next = dots[n + 1];
    return next && next.dataset.line === d.dataset.line && Number(next.dataset.i) === Number(d.dataset.i) + 1 ? [[centre(d), centre(next)]] : [];
  });
  const words: Box[] = [...kids(box.querySelector('.l-ys')!), ...(box.classList.contains('ends') ? kids(box.querySelector('.l-names')!) : [])].map(e => e.getBoundingClientRect());
  const marks = dots.map(d => d.getBoundingClientRect()), placed = new Set<string>();
  const values = [...plot.querySelectorAll<HTMLElement>('.l-val')].sort((a, b) => Number(b.dataset.peak) - Number(a.dataset.peak));
  for (const v of values) {
    v.hidden = false;
    const dot = dots.find(d => d.dataset.line === v.dataset.line && d.dataset.i === v.dataset.i)!, at = centre(dot);
    const other = dots.find(d => d.dataset.line !== v.dataset.line && d.dataset.i === v.dataset.i);
    const same = `${v.dataset.i} ${dot.style.top} ${v.textContent}`, w = v.offsetWidth, h = v.offsetHeight;
    const above = !other || centre(other).y >= at.y || centre(other).y < at.y - h - 16; // below its dot when the other line is close above
    const lefts = [at.x - w / 2, at.x - 4, at.x + 4 - w];
    if (v.dataset.i === '0') lefts.reverse().unshift(lefts.splice(1, 1)[0]);
    const places = [0, 8, 16].flatMap(away => [above, !above].flatMap(up => lefts.map(left => {
      const x = clamp(left, field.left - 4, page.right - w), y = up ? at.y - 5 - away - h : at.y + 5 + away;
      return { left: x, right: x + w, top: y, bottom: y + h };
    }))).filter(p => p.left >= field.left - 5 && p.top >= field.top - 28 && p.bottom <= field.bottom + 4 && !marks.some(m => touch(p, m)) && !words.some(o => touch(p, o, 2)));
    const place = places.find(p => !strokes.some(([a, b]) => crosses(p, a, b))) ?? places[0];
    v.hidden = !place || placed.has(same); // two lines that share a point and its value share the label
    if (v.hidden) continue;
    placed.add(same);
    words.push(place);
    v.style.left = `${place.left - field.left}px`;
    v.style.top = `${place.top - field.top}px`;
  }
}

/** Whether the stroke from a to b runs through the box: what is left of it after each side cuts it. */
function crosses(box: Box, a: Point, b: Point): boolean {
  let from = 0, to = 1;
  for (const [start, by, low, high] of [[a.x, b.x - a.x, box.left - 1, box.right + 1], [a.y, b.y - a.y, box.top - 1, box.bottom + 1]]) {
    if (!by) { if (start < low || start > high) return false; continue; }
    const cuts = [(low - start) / by, (high - start) / by];
    from = Math.max(from, Math.min(...cuts));
    to = Math.min(to, Math.max(...cuts));
  }
  return from <= to;
}
