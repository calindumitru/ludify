# @ludify/deck

The deck engine: it plays a deck (JSON) as one self-contained HTML page. The format is in
[deck.md](deck.md).

## Source

Moved from [`calindumitru/skills`](https://github.com/calindumitru/skills) at commit `f308ebc`,
folder `skills/fun-briefs/`:

| There | Here |
|---|---|
| `assets/deck/index.html` | `src/shell.html` (markup and CSS) and `src/engine.js` (the script) |
| `references/deck.md` | `deck.md` |
| `scripts/autoplay.mjs` | `scripts/autoplay.ts` |
| `assets/deck/build.py`, `assets/deck/c-deck.js` | `scripts/build.ts`, `src/build.ts` (decks are JSON now) |

What changed on the way in: the engine reads its deck from
`<script type="application/json" id="deck">` instead of a `c-deck.js` script, and a `guess` card's
`fmt` is a template (`src/format.ts`) instead of a function. Until Ludify's full flow works
(SPEC.md milestone 3), engine fixes go into both copies.

Changed since, for model-written decks:

- Deck text reaches the page only through the Markdown-lite renderer (`src/markdown.ts`: `**bold**`,
  `` `code` ``, `[text](https://…)`) or as escaped plain text; numbers are checked before they go
  into markup.
- The engine's English strings are in `src/ui.ts`; a deck's `ui` block overrides them key by key.
  The page takes the deck's `lang`, and read-aloud picks a voice for it (`src/voice.ts`).
- `info` cards show a source tag; "Start over" asks with a second tap instead of `confirm()`.
- `challenge` cards and `decide.ticket` are gone.
- The `summary` card sends the picks to the chat (`src/picks.ts`) through the host's
  `ludifyHost.sendMessage` instead of copying them (the clipboard is blocked in Claude); outside a
  host it shows them as text only. After a Check-yourself world it sends the threads the user ticked.

## The brief

The same page shows a brief on its own (SPEC.md §7): `src/page.js` draws the brief when the page's
`<script type="application/json" id="brief">` block has one, and plays the deck otherwise. With both,
`src/both.ts` puts them under a Deck and a Brief tab: a card's `brief` opens that section, a bar leads back to
the card, and the brief's decisions open the deck's decision world.

- `brief.schema.json` is the format, with one `oneOf` entry per block type (`p`, `h`, `list`,
  `steps`, `table`, `callout`, `terms`, `bars`, `range`, `stack`, `scale`, `timeline`, `flow`, `line`, `grid`, `compare`, `calc`, `checklist`, `tabs`, `plan`).
- `src/validate-brief.ts` checks a brief against it and against the rules a schema can't express
  (parts, the closing part, ceilings for the depth, ids, sources, pills, the plan's dates and orders, 96 KB at most). Each error
  names the place ("part 2, section 1, block 3") and the fix. It also returns what can still be shown:
  a broken block goes (inside a tab, only that block; then a tab left empty, and tabs with none left; in a plan, only the broken steps), a section left empty or without a usable id, title or short name goes, and so
  does a broken lede or source, with `skipped` naming the sections; a cap that's exceeded, `ui`, `pills`,
  `lang` and `depth` cost nothing. A broken hero (its answer too), part or limits section gives no brief, and neither does
  `decisions` without `plan` or the other way round.
- `src/brief.ts` draws it, `src/brief.css` styles it, and its English strings are
  `DEFAULT_BRIEF_UI` in `src/ui.ts`.
- `src/formula.ts` reads and works out a calculator's formulas; it has the language's limits (300
  characters, 32 brackets deep) and shows a division by zero as no value.
- `src/brief-page.ts` puts the side contents beside it. The brief scrolls inside a fixed height
  (600 px, or 520 px under 640 px wide), because a chat grows a message to fit and nothing would stay
  in view. `src/contents.ts` decides which entry is marked and keeps the reader's place,
  ticks (checklist items and plan steps) and slider numbers in `localStorage`, as one object under `ludify:brief:<hash of the parts>`.
- `src/aloud.ts` puts the read-aloud button beside the answer's title and every section's, where the browser has
  speech. It reads the page as it stands: tables and visuals row by row, a comparison option by option, and
  what's behind a press (closed steps, verdicts, every tab), but not the sources. A new block type with
  words outside `p`, `li`, `table` and the like needs a look at `PIECES` there.
- A plan's Copy button uses the clipboard. Where the host blocks it, the page selects the text and says so.

The model reads the format in [packages/server/brief-guide.md](../server/brief-guide.md), which embeds
the schema and the English strings and is tested against both: a change to either means pasting it in there.

A new block type is one entry in the schema's `block`, one renderer in `BLOCKS` (`src/brief.ts`) and,
when its schema entry can't say everything, one check in `BLOCK_RULES` (`src/validate-brief.ts`).
`fixtures/` has a quick, a thorough, a Romanian and a hostile brief, one that pushes the visual blocks to their limits, one with everything you can operate, three partly broken ones and one with a broken frame; `packages/server`'s
`scripts/brief-check.ts` shows them in a browser.

## Inside a host

Links open in a new tab (`src/links.ts`). A page that embeds the deck or a brief in an MCP Apps host sets
`window.ludifyHost = { openLink(url) }` before the engine runs, and the engine then sends every link
click there instead (only `https:` links exist).

## Commands

From the repo root:

- `npm run typecheck`, `npm test`: types and unit tests.
- `npm run build:example -w @ludify/deck`: builds the example deck into
  `packages/deck/dist/adhd-learning-deck.html`; open that file in a browser to play it.
- `npm run autoplay`: builds the example deck and four fixture decks in `fixtures/` (Romanian,
  with a full `ui` block; one that ends on a Check-yourself world; hostile, with markup and `javascript:` links in every string; and the
  partial deck built from `partial-deck.json`, a Romanian deck with two broken cards) and plays
  every card in headless Chromium, light and dark. It fails on a page error, a stuck card, markup
  the engine doesn't write, a request to anywhere but the fonts, a `confirm()` call, English showing
  in a translated deck, a partial deck without its note at the top, or a page wider than 400 px. It also taps "Start over", follows a link
  through a stand-in host, and presses Send to chat on the summary card there, checking the
  message it posts (no button in a plain browser). Screenshots land in `packages/deck/dist/shots/<deck>/`. Needs
  `npx playwright install chromium` once.
- `node packages/deck/scripts/build.ts <deck.json> <out.html>`: builds any deck. With `--partial`
  first, builds what `ludify_render` plays after a failed retry: the valid cards and the note.
- `node packages/deck/scripts/validate.ts <deck.json>`: validates a deck against `deck.schema.json`
  and the deck rules, prints each error, and exits 1 if there are any.

## Validation

`deck.schema.json` (JSON Schema draft 2020-12) is the deck format; `validateDeck` in
`src/validate.ts` checks a deck against it and against the rules a schema can't express. See
[deck.md](deck.md#validation).
