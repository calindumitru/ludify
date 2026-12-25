// Draws a brief (validated by validateBrief) as HTML. The brief is data: its text reaches the page
// only through renderMarkdown, with the pills and the two estimate markers as `marks`, or through
// escapeHtml; every class and colour is this file's own. A brief that skipped the validator still
// draws safely.
import { escapeHtml as esc, httpsUrl, linkHtml, renderMarkdown, type Marks } from './markdown.ts';
import { fill, mergeBriefUi, type BriefUi } from './ui.ts';
import type { Block, Brief, LeftOut, Part, Section, Source } from './validate-brief.ts';

type Item = { t: string; d: string };
// What a block needs to draw itself: `md` for the brief's text, `ui` for the engine's own words.
type Draw = { md: (s: unknown) => string; ui: BriefUi };

const list = <T>(x: unknown): T[] => (Array.isArray(x) ? x : []);
/** The value under a key the brief chose, only if the map itself has it (never `constructor`). */
const own = <T>(map: Record<string, T> | undefined, key: unknown): T | undefined =>
  (map && typeof key === 'string' && Object.hasOwn(map, key) ? map[key] : undefined);

const TONES = new Set(['good', 'caution', 'bad', 'unknown', 'you']);
const CALLOUTS = new Set(['tip', 'warn', 'key', 'stop']);

// ---------- blocks ----------
// One renderer per block type. A new type is one entry here, one in brief.schema.json, and one in
// BLOCK_RULES (validate-brief.ts) if its schema entry can't say everything.
const BLOCKS: Record<string, (b: Block, draw: Draw) => string> = {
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

function heroHtml({ hero: h }: Brief, { md }: Draw): string {
  const facts = list<{ v: string; l: string }>(h.facts);
  return `<header class="b-hero">${h.kicker ? `<p class="b-kicker">${md(h.kicker)}</p>` : ''}<h1>${md(h.title)}</h1><p class="lead">${md(h.lead)}</p>`
    + (facts.length ? `<ul class="b-facts">${facts.map(f => `<li><b>${md(f.v)}</b> ${md(f.l)}</li>`).join('')}</ul>` : '')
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
  return { ui, md: s => renderMarkdown(s, marks) };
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
