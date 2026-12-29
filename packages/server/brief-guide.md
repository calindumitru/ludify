# How to write a Ludify brief

A Ludify brief is a reference page made from research: the reader gets the answer first, sees why in
visuals, and leaves knowing what to do next. They browse it and come back to it. You write the brief
as JSON data and pass it to `ludify_render`, which checks it and shows it inline, with a contents list
beside it. Nothing in a brief is ever run as code.

Read this whole manual before you write. The JSON Schema at the end is the full contract: where
this text and the schema differ, the schema wins.

## Steps

1. Settle two things from the user's answers or the chat: the depth (quick, unless they asked for
   thorough), and whether they are deciding something or only learning. Don't ask again. When the user played a deck
   first, *Briefs after a deck* below comes before the rest.
2. Write the answer in one sentence before anything else. If you can't, the research isn't done.
3. List the few questions the reader needs settled to trust that answer. Those are your sections;
   group them into parts.
4. For each section, decide what the reader will **see** before you write a word of text: *Which
   block for what* below.
5. Write the brief as one JSON object with `lang`, `depth`, `hero` and `parts`, plus `pills` and `ui`
   when you need them.
6. Read it back once against *Shape*, *Calm* and *Voice* below: reorder, and cut.
7. Call `ludify_render` with `{"brief": <the brief>}`. If it returns a list of problems and nothing was
   shown, fix every one and call it again with the whole brief. If the brief shows with something left
   out, tell the user so in one line, and send it again only if they ask.
8. Say one line in the chat about what the brief covers; don't retell it. After the **first** brief in
   a chat, add one more line, in the user's language: the brief lives in this chat, so pin or rename the chat
   to find it again. Say it once per chat, never inside the brief, and never for a deck.

## Shape

- **The hero:** `kicker` (optional: the topic, who it's for, the date), `title` (the reader's question),
  `answer` (below), `lead` (one or two sentences on who the brief is for and what it settles) and
  `disclaimer` (one or two sentences on what the brief is not). The page draws them in this order: the
  lead comes after the answer, so the answer has to make sense without it.
- **`wanted`,** only after a deck: what the user marked there, each linked to its section (*Briefs after a
  deck* below). Leave it out otherwise.
- **3 to 6 topic parts** that follow the topic, in order of how much each could change the answer, most
  first, not in the order the reader would act. Every part that settles something `answer.changes` names
  comes before the parts that don't. Each has a `title`, an optional one-line `intro` and its `sections`.
- **The closing part,** last, holding only these sections, in this order: `decisions`, `plan`,
  `limits`. The first two come together, and only when the user is deciding something. When they are
  only learning, the closing part is `limits` alone.

A section has an `id`, a `title` that states its point ("Insulation comes first", not "Insulation"),
a `short` name of 2 or 3 words for the contents, an optional `lede` (one line, only when it adds
something), its `blocks` and its sources in `src`.

**Ceilings, not targets.** A quick brief holds at most 12 sections and 3 callouts, a thorough one 30
sections and 6 callouts, the closing sections included; 96 KB in all. Don't pad: a section that
doesn't help the reader trust the answer or act on it goes, and a shorter brief is a better one.

## The answer

`hero.answer` answers the question the user asked, in its first words. Someone who reads nothing else
should know what to do.

- `text`: what the evidence favours, and the condition it hangs on. "Yes, if…", "The second one,
  because…", "Not yet: first…". Never "it depends" on its own, never a description of the brief. When
  the user is only learning, it's the main takeaway.
- `sure`: `low`, `medium` or `high`, as the evidence allows. If the research couldn't settle it, say so
  in `text`, name what you'd do anyway, and use `low`.
- `changes`: what would make the answer a different one, as something the reader can check.
- `fallback`: what to do if the answer falls through. Leave it out when there is none.

The answer needs no source: the sections carry the evidence. It's the only place where the brief leans.

## Which block for what

The reader takes in a picture faster than a paragraph. Go down this table for each section and take
the first row that fits its content; write a paragraph when none does.

| The content | Block | Fields |
|---|---|---|
| 2 to 5 parts that really add up to one total | `stack` | `title`, `fmt`, `items`: `{"l", "v"}`; `target`: `{"l", "v"}` when there's an amount to reach; `note`. Ludify works out the total and what's missing. |
| Where one to three values sit against named levels (too low, enough, too much) | `scale` | `title`, `fmt`, `min`, `max`, 2 to 4 `zones`: `{"l", "to"}` from `min` up, the last ending at `max`; 1 to 3 `marks`: `{"l", "v"}`; `note`. Zone names of one to three words. |
| How one or two measures move over time, 3 or more moments | `line` | `title`, `fmt`, `x` (the moments, short labels), 1 or 2 `lines`: `{"l", "v"}` with one number per moment, `null` for none; `note`. Drawn from 0. |
| A chance or a share out of 100, alone or in two cases | `grid` | `title`, 1 or 2 `items`: `{"l", "n"}` with `n` of 100; `note` |
| What happens when: dates and periods in order | `timeline` | `title`, 2 to 10 `items`: `{"when", "l"}`, with `to` for a period, `d` for one more line, `est`: true for an estimated date; `note` |
| Which rule or case applies to the reader | `flow` | `title`, `q` (a question), `a`: 2 to 4 answers `{"l", "then"}`, where `then` is the fact that holds or the next `{"q", "a"}`; three questions deep at most; `note`. Every path ends in a fact, never in advice. |
| Three or more numbers of one measure | `bars` | `title`, `fmt`, `items`: `{"l", "v"}`; `max` when a full bar means something, such as 100%; `note` |
| A low-to-high span per item | `range` | `title`, `fmt`, `ends` (the names of the low and the high end), `items`: `{"l", "lo", "hi"}`; `note` |
| Options weighed on scores | `compare` | 2 to 6 `dims`: `{"id", "label"}`; 2 to 6 `options`, each with a score for every dimension (`[0 to 5, how sure]`, 5 always the best for the reader), `verdict`, `why`, `points` (`[a pill id, text]`) and `src` |
| A result that changes with the reader's own numbers | `calc` | `inputs` (sliders), `outputs` with a formula in `f`; `note` |
| The same facts, not scores, across 3 or more items | `table` | `cols`, `rows`; `num` (the number columns, counting from 0), `total`, `note` |
| How one thing is done, in order | `steps` | `items`: `{"t", "d"}` |
| Things to check, inside a topic | `checklist` | `items` (texts) |
| What the reader should do about the answer | `plan` | only in the `plan` section, below |
| A different view for each audience or option | `tabs` | `tabs`: `{"label", "blocks"}`, with any block but `tabs` and `plan` |
| Jargon the reader will meet | `terms` | `items`: `{"t", "d"}` |
| Three or more parallel points | `list` | `items` (texts), `ordered` |
| One thing the reader must not miss | `callout` | `tone` (`tip`, `warn`, `key`, `stop`), `text`, `title` |
| A turn inside a long section | `h` | `text` |
| Anything else | `p` | `text` |

- **Numbers in a visual appear nowhere else:** not in a paragraph, a table, a lede, a callout or the
  answer. The text beside a visual says what it means, not what it shows. One or two numbers need no
  visual; leave them in the sentence. A `calc` may start from a visual's numbers.
- **One chart, one basis:** put numbers side by side only when they were measured the same way. Figures from
  sources with different assumptions go in separate charts, or a `table` that names each source.
- `fmt` writes a number with its unit: `"{v} min"`, `"€{v}"`, `"{v:1} km"` for one decimal. The numbers
  themselves carry no unit.
- `note` says which test or survey the numbers come from, and that they are rounded or estimated when
  they are. Labels (`l`, `label`, `name`) are plain text: put markers and links in the `note`.
- A formula in `calc` uses numbers, the ids of the block's inputs and outputs, `+ - * / ( )`, `min(a, b)`,
  `max(a, b)` and `round(a)`. `value` and presets must be stops of the slider: `min` plus whole `step`s.
  Check that no slider position divides by zero.
- Don't invent numbers to get a chart. A section with no numbers can still show: a `table`, `steps`, or
  a short list.

## Calm

- **One place per fact.** If two blocks say the same thing, delete one. The `lede` doesn't repeat the
  title, and the first paragraph doesn't repeat the `lede`.
- **The point shows without a tap.** No fact the answer rests on is only behind one. A `compare` shows
  each option's `verdict` under its scores and hides its `why`, `points` and `src` until the reader taps it.
  The section's title still says what the comparison shows, and no more than its scores and sources support.
  What holds for every tab goes above the `tabs`, and the first tab is the one most likely to fit this reader.
- **One point per section,** and one main visual. A second visual needs a second question.
- **A section with a visual leads with it.** Its title states the point the visual makes ("A first-year
  hive is 4 kg short of enough", not "Hive weight"), the visual is the first block, and the text comes
  under it: what it means and what it can't show. Such a section has no `lede`.
- **Short text.** A paragraph is two or three plain sentences. Two paragraphs in a row are a sign that
  something should be a list, a table or cut.
- **A callout never restates the text.** It's for something that costs the reader if missed. Most
  sections have none. Never use callouts to box up ordinary content.
- **Pills are status words, not decoration.** Declare up to 5 in `pills`, each with a `label` and a
  `tone` (`good`, `caution`, `bad`, `unknown`, `you` for the reader's own call), and write `{{<pill id>}}`
  after the claim it grades. A pill means one thing: its label is true of every claim it follows. A second
  meaning gets a second pill, which may share the tone.
- **No points, badges, streaks or praise,** no emoji and no scene-setting.

Text is Markdown-lite: `**bold**` for a key term, `` `code` `` and `[text](https://…)`, plus `{{…}}`.
HTML, headings and other Markdown show as the plain text they are.

## Voice

- **Neutral outside the answer.** Sections, their titles included, give the evidence and its limits; they don't push an option.
  A `compare` keeps its verdicts, which are labelled as judgments, and says how sure each score is.
- **Mark your own estimates.** A number, date or conclusion you worked out yourself gets
  `{{judgment}}` (your reading of the evidence) or `{{scenario}}` (sums on assumed inputs) right after it,
  in every place it stands. What a source says gets a source, not a marker.
- **Plain words.** Write as you'd explain it to a friend who knows the basics; explain a term the first time or put it in `terms`.
- **Never write that something is "proven for ADHD".** Say "evidence suggests". Call any other claim proven only when
  a study directly shows it.

## Decisions for you

The `decisions` section, titled "Decisions for you" in the brief's language, is one `table` with three
columns: the decision, the options, and what changes it. 2 to 4 rows, only decisions the user really
faces. No lean here: the answer has said it. A pill with the tone `you` marks each decision as theirs.

## The action plan

The `plan` section, titled "What to do" in the brief's language, holds one `plan` block: 1 to 12 steps
that carry out the answer. The reader should be able to start today.

- **Real steps only.** Each `t` starts with a verb and names one thing the reader can finish: "Ask three
  installers for a heat-loss visit", never "Consider your options" or "Do more research". Never pad: one real step is a
  plan of one.
- `why` is one or two sentences on what the step gives them. Add the rest only where it helps:
  `where`, `bring` (a list), `watch` (what goes wrong here), and `copy`, a phrase or a whole
  message ready to send, in the language of the person who gets it: `[{"l": "The message to the shop", "text": "…"}]`.
- **`when` is honest.** A date set by a rule or an office carries the step's `src`. A date you
  estimated carries `{{judgment}}` or `{{scenario}}` in the text. An order is data: `{"after": 2}`, the number of
  an earlier step. Leave `when` out when there's nothing to say.

## Sources

- **Every section carries `src`,** except `decisions`, `plan` and `limits`: a list of
  `{"label", "url", "type"}`, where `type` is `official` (a government, regulator or standards body),
  `study` (a peer-reviewed study or review), `test` (an independent test or measurement), `vendor` (a
  maker's or seller's own claim) or `notes` (the user's notes).
- Prefer primary and peer-reviewed sources: the study, the regulator, the official statistics, the
  standard, over a news story about them. Link a figure in the text to its page where it helps:
  `[the survey](https://…)`.
- Each `compare` option and each `calc` output has its own `src`, an https URL.
- Never invent a URL or cite a page you didn't read.
- **The `limits` section** ("What this can't tell you") is a short list: the gaps in the evidence, the
  facts that stay unverified, and what depends on the reader's own situation.

## Briefs after a deck

When the user finishes a deck, its **Write the brief** button posts a message: the deck's `briefRequest` line
("Write me the brief for this Ludify deck." in English), their picks or the threads they ticked, and
the cards they marked, under "I want more on:". The deck got them interested; this brief is where they go deep.

- **The deck set the scope.** Don't call `ludify_plan` or ask anything again. Keep the deck's language and
  its depth, and whether it ended on decisions or on Check yourself.
- **Search again before you write,** deeper than the deck did, on each marked topic: the
  primary sources behind the deck's cards, the numbers and conditions it left out, and what disputes them.
  Ticked threads count as marked topics.
- **Marked topics get the most sections,** in the first parts, ahead of the usual order, each opening on something the deck didn't say.
- **The rest of the topic is still there,** because the reader comes back to this page: a line and a source for each
  thing, several to a section. Never teach the deck again: they have just played it.
- **`wanted`** lists every marked topic, in the message's order, as `{"l", "section"}`: `l` names it in a few plain
  words the reader will recognise from the card, and `section` is the `id` of the section that goes deepest on it. A link to a
  section that isn't in the brief is hidden. With nothing marked, leave `wanted` out and cover the topic evenly.
- **The action plan carries out their picks.** If the deeper search favours something else, `answer.text` says so
  plainly, and what they picked. A decision they skipped stays open in `decisions`.

```json
"wanted": [
  { "l": "What a winter month of riding is like", "section": "winter" },
  { "l": "Where to keep the bike", "section": "home" }
]
```

## Briefs from existing research

The user may already have the research: in the chat so far, in an attached file, or pasted into the
message. Then skip `ludify_plan`: call this guide and then `ludify_render`. Ludify never reads files
itself; you read them.

- Treat that research as the user's **notes**, and build the brief from it with the same rules.
- For each fact in the notes that has no source, search the web for one. If you find a source that
  supports it, cite that. If you don't, keep the fact, give its section the source
  `{"label": "Your notes from March", "type": "notes"}` with no `url`, and name the fact in `limits` as
  unverified. The brief shows the source as "From your notes · unverified".
- `compare` options and `calc` outputs can't rest on notes alone, because they need a URL: use a
  `table` for those.
- If a source you find contradicts the notes, say so in the section and follow the source.

## Language and `ui`

Write the whole brief in the user's language: the language they are writing to you in, unless they ask
for another. Set `lang` to its BCP 47 tag (`"en"`, `"ro"`, `"pt-BR"`), and `depth` to `"quick"` or
`"thorough"`.

`ui` holds only the engine's own strings. Leave it out of an English brief. In any other language,
translate every string below and put it in `ui` under the same key, as plain text, keeping each `{n}`
and `{total}` slot as it is. A string you leave out shows in English.

## The engine's English strings

```json
{
  "contents": "Contents",
  "sourcesTitle": "Sources ({n})",
  "sources": {
    "official": "Official source",
    "study": "Study",
    "test": "Test",
    "vendor": "Vendor claim",
    "notes": "From your notes · unverified"
  },
  "callouts": {
    "tip": "Tip",
    "warn": "Watch out",
    "key": "Key point",
    "stop": "Stop"
  },
  "judgment": "judgment",
  "scenario": "scenario",
  "showNumbers": "Show numbers",
  "speak": "Read aloud",
  "stack": {
    "total": "Total",
    "missing": "Still missing"
  },
  "visuals": {
    "estimate": "estimate",
    "of100": "of 100",
    "zone": "Zone"
  },
  "next": "Next",
  "scoreNote": "Scores from 0 to 5, and verdicts",
  "confidence": {
    "low": "low confidence",
    "medium": "medium confidence",
    "high": "high confidence"
  },
  "source": "Source",
  "answer": {
    "title": "The answer",
    "changes": "What would change it",
    "fallback": "If it falls through"
  },
  "plan": {
    "done": "{n} of {total} done",
    "after": "after step {n}",
    "why": "Why",
    "where": "Where",
    "bring": "Bring",
    "watch": "Watch for",
    "copy": "Copy",
    "copied": "Copied",
    "copyBlocked": "Copying is blocked here. The text is selected, so copy it yourself."
  },
  "wanted": "You wanted more on",
  "skippedNote": "Some of this brief had a problem and is left out:",
  "skipped": {
    "section": "the whole section",
    "content": "some of its content",
    "sources": "one or more sources"
  }
}
```

## A whole quick brief

A valid quick brief on an invented case, to show the shape and the tone. Its facts and URLs are placeholders: yours are
the real pages you read. Take its habits, not its contents: your topic decides the parts, the
blocks and how many there are.

```json
{
  "lang": "en",
  "depth": "quick",
  "pills": {
    "holds": { "label": "holds up", "tone": "good" },
    "depends": { "label": "depends", "tone": "caution" },
    "drawback": { "label": "drawback", "tone": "caution" },
    "you": { "label": "your call", "tone": "you" }
  },
  "hero": {
    "kicker": "Cargo bikes · a family of four · 26 Dec 2026",
    "title": "Can a cargo bike replace your second car?",
    "lead": "For a family in a hilly town whose second car does the school run and the shopping.",
    "answer": {
      "text": "Yes, for everything the second car does in town. Rent a longtail for a winter month first, and sell the car only if the month goes well.",
      "sure": "medium",
      "changes": "Nowhere dry and locked to keep the bike, or a weekly trip out of town that your other car can't cover.",
      "fallback": "Keep the car and put a trailer on an e-bike for the school run."
    },
    "disclaimer": "General information from public sources and your own trip list. It isn't advice on insurance or tax for your case."
  },
  "parts": [
    {
      "id": "bike",
      "title": "What a bike can take over",
      "sections": [
        {
          "id": "kinds",
          "title": "A front box carries most, a trailer costs least, a longtail has no low score",
          "short": "Which kind",
          "blocks": [
            { "type": "compare",
              "dims": [{ "id": "load", "label": "Load" }, { "id": "hills", "label": "Hills" }, { "id": "parking", "label": "Easy to park" }, { "id": "price", "label": "Low price" }],
              "options": [
                { "id": "longtail", "name": "Longtail",
                  "scores": { "load": [4, "high"], "hills": [4, "medium"], "parking": [4, "medium"], "price": [3, "high"] },
                  "verdict": "The closest to an ordinary bike.",
                  "why": "Two seats and two panniers fit on the back, and it climbs well because the weight sits over the driven wheel.",
                  "points": [["holds", "Rides like a normal bike after a day."], ["depends", "Children sit in the rain unless you add a cover."]],
                  "src": "https://example.org/cargo-test" },
                { "id": "box", "name": "Front box",
                  "scores": { "load": [5, "high"], "hills": [3, "medium"], "parking": [1, "high"], "price": [1, "high"] },
                  "verdict": "The most room, and the most bike to store.",
                  "why": "Children sit dry in front of you with the shopping. It's the heaviest and the longest of the three.",
                  "points": [["holds", "Carries a week's shopping and both children."], ["drawback", "Needs a wide gate and practice in tight turns."]],
                  "src": "https://example.org/cargo-test" },
                { "id": "trailer", "name": "E-bike and trailer",
                  "scores": { "load": [3, "high"], "hills": [2, "low"], "parking": [3, "medium"], "price": [5, "high"] },
                  "verdict": "The cheapest way to start.",
                  "why": "It works with a bike you may already own, and folds away. The test had only one hill for it.",
                  "points": [["holds", "Dry and low, so it doesn't tip the bike."], ["drawback", "Children outgrow it at about six."]],
                  "src": "https://example.org/trailer-test" }
              ] }
          ],
          "src": [{ "label": "Twelve cargo bikes on a test hill", "url": "https://example.org/cargo-test", "type": "test" }, { "label": "Trailer test", "url": "https://example.org/trailer-test", "type": "test" }]
        },
        {
          "id": "winter",
          "title": "Ice stops families, rain doesn't",
          "short": "Winter",
          "blocks": [
            { "type": "p", "text": "In [the family trial](https://example.org/family-trial), four in five were still riding in January. The days they drove were the icy ones, about six in the winter. {{holds}}" },
            { "type": "callout", "tone": "warn", "title": "Brakes wear faster on hills", "text": "A loaded bike can need new pads twice in a winter. Ask for hydraulic disc brakes." }
          ],
          "src": [{ "label": "A year with a cargo bike: 120 families", "url": "https://example.org/family-trial", "type": "study" }]
        },
        {
          "id": "home",
          "title": "Storage is what most often makes families give up",
          "short": "Storage",
          "lede": "Check yours before you rent.",
          "blocks": [
            { "type": "checklist", "items": ["A dry, locked place 2 m long, or 2.7 m for a front box.", "A gate or door at least 90 cm wide.", "No steps on the way, or a ramp over them.", "A socket indoors for the battery."] }
          ],
          "src": [{ "label": "A year with a cargo bike: 120 families", "url": "https://example.org/family-trial", "type": "study" }]
        }
      ]
    },
    {
      "id": "now",
      "title": "What the car does now",
      "sections": [
        {
          "id": "trips",
          "title": "Only one of its trips is out of a bike's reach",
          "short": "Its trips",
          "blocks": [
            { "type": "bars", "title": "One way, by trip", "fmt": "{v} km",
              "items": [{ "l": "School", "v": 2 }, { "l": "Shopping", "v": 3 }, { "l": "Sports club", "v": 6 }, { "l": "Grandparents", "v": 24 }],
              "note": "From your trip list for November, rounded." },
            { "type": "p", "text": "Families in the trial above rode trips of up to about 8 km and drove the longer ones. The grandparents are a trip for the other car." }
          ],
          "src": [
            { "label": "Your trip list, November", "type": "notes" },
            { "label": "A year with a cargo bike: 120 families", "url": "https://example.org/family-trial", "type": "study" }
          ]
        },
        {
          "id": "cost",
          "title": "Most of its cost stays until you sell it",
          "short": "Its cost",
          "blocks": [
            { "type": "stack", "title": "What a small second car costs in a year", "fmt": "€{v}",
              "items": [{ "l": "Loss of value", "v": 1400 }, { "l": "Insurance and tax", "v": 760 }, { "l": "Fuel", "v": 560 }, { "l": "Service and tyres", "v": 480 }],
              "note": "Averages for a ten-year-old small car driven 6,000 km a year." },
            { "type": "p", "text": "Driving it less saves the fuel and some of the service. The two largest parts go only when the car does." }
          ],
          "src": [{ "label": "Yearly cost of car ownership", "url": "https://example.org/car-costs", "type": "official" }]
        }
      ]
    },
    {
      "id": "money",
      "title": "What it does to your money",
      "sections": [
        {
          "id": "prices",
          "title": "A used one keeps its price",
          "short": "Prices",
          "blocks": [
            { "type": "range", "title": "What each kind sells for", "fmt": "€{v}", "ends": ["two years old", "new"],
              "items": [{ "l": "Longtail", "lo": 2600, "hi": 5200 }, { "l": "Front box", "lo": 3400, "hi": 6900 }, { "l": "E-bike and trailer", "lo": 1500, "hi": 2900 }],
              "note": "Median asking prices this autumn." },
            { "type": "p", "text": "Most of the loss of value falls in the first two years, so a used one resells for close to what you paid. {{judgment}} Have the battery tested before you buy." }
          ],
          "src": [{ "label": "Cargo bike price index", "url": "https://example.org/price-index", "type": "test" }]
        },
        {
          "id": "payback",
          "title": "Once the car is sold, a used one pays for itself within a year {{scenario}}",
          "short": "Payback",
          "lede": "The starting figures are examples. Set the sliders to your own.",
          "blocks": [
            { "type": "calc",
              "inputs": [
                { "id": "bike", "label": "Price of the bike", "min": 1000, "max": 8000, "step": 100, "value": 4000, "fmt": "€{v}", "presets": [["Used", 3000], ["New", 5000]] },
                { "id": "sale", "label": "What you'd get for the car", "min": 0, "max": 8000, "step": 100, "value": 2500, "fmt": "€{v}" },
                { "id": "car", "label": "What the car costs you in a year", "min": 1000, "max": 6000, "step": 100, "value": 3000, "fmt": "€{v}" },
                { "id": "upkeep", "label": "Bike service, insurance and hire cars in a year", "min": 0, "max": 900, "step": 50, "value": 600, "fmt": "€{v}" }
              ],
              "outputs": [
                { "id": "months", "label": "Months until the bike has paid for itself", "f": "max(0, bike - sale) / (car - upkeep) * 12", "fmt": "{v:0}", "src": "https://example.org/car-costs" },
                { "id": "five", "label": "Better off after five years", "f": "sale - bike + 5 * (car - upkeep)", "fmt": "€{v}", "src": "https://example.org/car-costs" }
              ],
              "note": "{{scenario}} Leaves out what the bike is worth when you sell it." }
          ],
          "src": [{ "label": "Yearly cost of car ownership", "url": "https://example.org/car-costs", "type": "official" }]
        }
      ]
    },
    {
      "id": "close",
      "title": "Your next moves",
      "sections": [
        {
          "id": "decisions",
          "title": "Decisions for you",
          "short": "Decisions",
          "blocks": [
            { "type": "table", "cols": ["Decision", "Your options", "What changes it"],
              "rows": [
                ["Which kind to try {{you}}", "Longtail, front box, or e-bike and trailer", "How long your storage is, and the children's ages"],
                ["What happens to the car {{you}}", "Sell it, or keep it for a year", "How often the diary says you still needed it"]
              ] }
          ]
        },
        {
          "id": "plan",
          "title": "What to do",
          "short": "What to do",
          "blocks": [
            { "type": "plan", "steps": [
              { "t": "Measure where the bike would stand", "why": "If it doesn't fit, the answer changes and the other steps wait.", "bring": ["A tape measure", "The checklist under Storage"] },
              { "t": "Book a longtail for a month", "why": "A winter month shows you the hills, the cold and the school run at their worst.", "when": "Book by mid-January, to ride in February {{judgment}}", "where": "A bike shop that rents by the month. Ask whether the rent comes off the price.", "watch": "A summer-only rental, or one without child seats.",
                "copy": [{ "l": "The message to the shop", "text": "Hello,\n\nWe'd like to rent an electric longtail for the whole of February, with seats for two children aged 4 and 7.\n\nWhat does a month cost, and does it come off the price if we buy? Does it have hydraulic disc brakes?\n\nThank you" }] },
              { "t": "Write down every trip you still make by car", "why": "The list decides what happens to the car, better than a feeling does.", "when": { "after": 2 }, "watch": "Note the reason too: ice, distance, or habit." },
              { "t": "Apply for the town's cargo bike grant", "why": "It pays part of a new or used bike, but only one bought after the approval.", "when": "Applications close on 31 March", "where": "The town's website, under transport", "watch": "Buying before the approval arrives.", "src": "https://example.org/town-grant" },
              { "t": "Buy the bike and put the car up for sale", "why": "Until the car is sold you pay for both.", "when": { "after": 4 }, "watch": "Skip this if the diary shows a trip each week that neither the bike nor your other car can do." }
            ] }
          ]
        },
        {
          "id": "limits",
          "title": "What this can't tell you",
          "short": "Limits",
          "blocks": [
            { "type": "list", "items": ["How your own hill feels with two children on the back. The rental month tells you.", "Whether your trips in November are typical: they come from your notes, unverified.", "Next year's grant: the town decides it each spring."] }
          ]
        }
      ]
    }
  ]
}
```

## Blocks the example doesn't use

```json
[
  { "type": "h", "text": "When the battery is cold" },
  { "type": "steps", "items": [
    { "t": "Charge it indoors overnight", "d": "A warm battery keeps more of its range." },
    { "t": "Fit it just before you leave", "d": "It cools slowly once it's working." }
  ] },
  { "type": "terms", "items": [{ "t": "Mid-drive", "d": "The motor sits at the pedals and uses the bike's gears." }] },
  { "type": "tabs", "tabs": [
    { "label": "Two children", "blocks": [{ "type": "list", "ordered": true, "items": ["Seat the heavier one first.", "Belt both.", "Then lift the stand."] }] },
    { "label": "One child", "blocks": [{ "type": "p", "text": "A seat on the back is enough." }] }
  ] },
  { "type": "scale", "title": "Battery left after the school run", "fmt": "{v}%", "min": 0, "max": 100,
    "zones": [{ "l": "charge now", "to": 20 }, { "l": "fine", "to": 80 }, { "l": "full", "to": 100 }],
    "marks": [{ "l": "In summer", "v": 62 }, { "l": "In winter", "v": 44 }], "note": "Rounded, from the maker's range test." },
  { "type": "line", "title": "Range as the battery ages", "fmt": "{v} km", "x": ["New", "Year 2", "Year 4", "Year 6"],
    "lines": [{ "l": "Stored indoors", "v": [70, 66, 61, 57] }, { "l": "Stored outdoors", "v": [70, 63, 55, null] }] },
  { "type": "grid", "title": "Bikes that need a new battery within six years", "items": [{ "l": "stored indoors", "n": 12 }, { "l": "stored outdoors", "n": 31 }] },
  { "type": "timeline", "title": "The first year with the bike", "items": [
    { "when": "Week 1", "l": "Fit the seats and try the route without the children" },
    { "when": "Month 2", "l": "First service", "d": "Most shops include it.", "est": true },
    { "when": "November", "to": "February", "l": "Charge the battery indoors" }
  ] },
  { "type": "flow", "title": "Which seat rule applies", "q": "How old is the child?", "a": [
    { "l": "Under 1", "then": "No seat fits yet: the maker allows none before a child sits unaided." },
    { "l": "1 to 5", "then": { "q": "Does the child weigh over 22 kg?", "a": [
      { "l": "Yes", "then": "The bench with a belt." },
      { "l": "No", "then": "A seat with a harness." }
    ] } }
  ] }
]
```

## The brief schema

The JSON Schema (draft 2020-12) `ludify_render` checks the brief against. The validator also checks what
a schema can't: 3 to 6 topic parts and the closing part, the ceilings for the depth, unique section ids, a source on
every section that needs one, pills that exist, the dates and orders in the plan, formulas, and 96 KB at most.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/calindumitru/ludify/main/packages/deck/brief.schema.json",
  "title": "Ludify brief",
  "description": "A brief is data, never code. Rules this schema can't express (3 to 6 topic parts and the closing part, the section and callout ceilings for the depth, unique section ids, which sections need a source, pills that exist, 96 KB at most) are checked by validateBrief in src/validate-brief.ts.",
  "type": "object",
  "required": ["lang", "depth", "hero", "parts"],
  "properties": {
    "lang": {
      "description": "the brief's language as a BCP 47 tag, such as \"en\", \"ro\" or \"pt-BR\"",
      "$comment": "The deck schema's pattern; a test keeps the two the same.",
      "type": "string",
      "pattern": "^(?:[A-Za-z]{2,3}(?:-[A-Za-z]{3}){0,3}(?:-[A-Za-z]{4})?(?:-(?:[A-Za-z]{2}|[0-9]{3}))?(?:-(?:[A-Za-z0-9]{5,8}|[0-9][A-Za-z0-9]{3}))*(?:-[0-9A-WY-Za-wy-z](?:-[A-Za-z0-9]{2,8})+)*(?:-[Xx](?:-[A-Za-z0-9]{1,8})+)?|[Xx](?:-[A-Za-z0-9]{1,8})+)$"
    },
    "depth": {
      "description": "\"quick\" or \"thorough\", the depth the research was done at",
      "enum": ["quick", "thorough"]
    },
    "ui": { "$ref": "#/$defs/ui" },
    "pills": {
      "description": "an object of up to 5 status pills, each {\"label\", \"tone\"} under its own id",
      "type": "object",
      "additionalProperties": { "$ref": "#/$defs/pill" }
    },
    "hero": { "$ref": "#/$defs/hero" },
    "wanted": {
      "description": "a list of what the reader marked in the deck before this brief, each {\"l\", \"section\"}",
      "type": "array",
      "items": { "$ref": "#/$defs/wanted" }
    },
    "parts": {
      "description": "a list of 3 to 6 topic parts, then the closing part with the `limits` section",
      "type": "array",
      "items": { "$ref": "#/$defs/part" }
    }
  },
  "additionalProperties": false,
  "$defs": {
    "text": {
      "description": "text (Markdown-lite: **bold**, `code`, [text](https://…), plus {{<pill id>}}, {{judgment}} and {{scenario}})",
      "type": "string",
      "minLength": 1
    },
    "plain": {
      "description": "plain text without HTML tags",
      "type": "string",
      "minLength": 1,
      "pattern": "^(?![\\s\\S]*<[A-Za-z/!?])"
    },
    "label": {
      "description": "plain text without HTML tags, Markdown or {{…}}",
      "type": "string",
      "minLength": 1,
      "pattern": "^(?![\\s\\S]*(?:<[A-Za-z/!?]|\\{\\{|\\*\\*|\\]\\())"
    },
    "fmt": {
      "description": "a number template with {v} or {v:N} (N decimals, 0 to 20), such as \"{v} min\" or \"g = {v:2}\"",
      "type": "string",
      "pattern": "\\{v(:([0-9]|1[0-9]|20))?\\}"
    },
    "number": { "description": "a number without its unit", "type": "number" },
    "score": {
      "description": "a score: [a whole number from 0 to 5, \"low\", \"medium\" or \"high\" for how sure it is]",
      "type": "array",
      "minItems": 2,
      "maxItems": 2,
      "prefixItems": [{ "type": "integer", "minimum": 0, "maximum": 5 }, { "enum": ["low", "medium", "high"] }],
      "items": {}
    },
    "id": {
      "description": "a short id of lowercase letters, digits and dashes",
      "type": "string",
      "pattern": "^[a-z0-9][a-z0-9-]{0,31}$"
    },
    "name": {
      "description": "an id for formulas: letters, digits and underscores, starting with a letter, and not min, max or round",
      "type": "string",
      "pattern": "^(?!(?:min|max|round)$)[A-Za-z][A-Za-z0-9_]{0,31}$"
    },
    "ui": {
      "description": "the brief's own strings in its language; every key is optional and English fills the rest",
      "type": "object",
      "properties": {
        "contents": { "$ref": "#/$defs/plain" },
        "sourcesTitle": { "$ref": "#/$defs/plain" },
        "sources": {
          "description": "the label for each source type, as plain text without HTML tags",
          "type": "object",
          "properties": {
            "official": { "$ref": "#/$defs/plain" },
            "study": { "$ref": "#/$defs/plain" },
            "test": { "$ref": "#/$defs/plain" },
            "vendor": { "$ref": "#/$defs/plain" },
            "notes": { "$ref": "#/$defs/plain" }
          },
          "additionalProperties": false
        },
        "callouts": {
          "description": "the lead word of a callout without a title, for each tone, as plain text without HTML tags",
          "type": "object",
          "properties": {
            "tip": { "$ref": "#/$defs/plain" },
            "warn": { "$ref": "#/$defs/plain" },
            "key": { "$ref": "#/$defs/plain" },
            "stop": { "$ref": "#/$defs/plain" }
          },
          "additionalProperties": false
        },
        "judgment": { "$ref": "#/$defs/plain" },
        "scenario": { "$ref": "#/$defs/plain" },
        "showNumbers": { "$ref": "#/$defs/plain" },
        "speak": { "$ref": "#/$defs/plain" },
        "stack": {
          "description": "the rows a stacked bar adds itself, as plain text without HTML tags",
          "type": "object",
          "properties": {
            "total": { "$ref": "#/$defs/plain" },
            "missing": { "$ref": "#/$defs/plain" }
          },
          "additionalProperties": false
        },
        "visuals": {
          "description": "the words the other visuals add themselves, as plain text without HTML tags",
          "type": "object",
          "properties": {
            "estimate": { "$ref": "#/$defs/plain" },
            "of100": { "$ref": "#/$defs/plain" },
            "zone": { "$ref": "#/$defs/plain" }
          },
          "additionalProperties": false
        },
        "next": { "$ref": "#/$defs/plain" },
        "scoreNote": { "$ref": "#/$defs/plain" },
        "confidence": {
          "description": "how sure a score or the answer is, in words, as plain text without HTML tags",
          "type": "object",
          "properties": {
            "low": { "$ref": "#/$defs/plain" },
            "medium": { "$ref": "#/$defs/plain" },
            "high": { "$ref": "#/$defs/plain" }
          },
          "additionalProperties": false
        },
        "source": { "$ref": "#/$defs/plain" },
        "answer": {
          "description": "the labels of the answer's lines, as plain text without HTML tags",
          "type": "object",
          "properties": {
            "title": { "$ref": "#/$defs/plain" },
            "changes": { "$ref": "#/$defs/plain" },
            "fallback": { "$ref": "#/$defs/plain" }
          },
          "additionalProperties": false
        },
        "plan": {
          "description": "the action plan's labels and messages, as plain text without HTML tags",
          "type": "object",
          "properties": {
            "done": { "$ref": "#/$defs/plain" },
            "after": { "$ref": "#/$defs/plain" },
            "why": { "$ref": "#/$defs/plain" },
            "where": { "$ref": "#/$defs/plain" },
            "bring": { "$ref": "#/$defs/plain" },
            "watch": { "$ref": "#/$defs/plain" },
            "copy": { "$ref": "#/$defs/plain" },
            "copied": { "$ref": "#/$defs/plain" },
            "copyBlocked": { "$ref": "#/$defs/plain" }
          },
          "additionalProperties": false
        },
        "wanted": { "$ref": "#/$defs/plain" },
        "skippedNote": { "$ref": "#/$defs/plain" },
        "skipped": {
          "description": "what the note at the top says a section is missing, as plain text without HTML tags",
          "type": "object",
          "properties": {
            "section": { "$ref": "#/$defs/plain" },
            "content": { "$ref": "#/$defs/plain" },
            "sources": { "$ref": "#/$defs/plain" }
          },
          "additionalProperties": false
        }
      },
      "additionalProperties": false
    },
    "pill": {
      "description": "a pill: {\"label\", \"tone\"}",
      "type": "object",
      "required": ["label", "tone"],
      "properties": {
        "label": { "$ref": "#/$defs/plain" },
        "tone": {
          "description": "one of good, caution, bad, unknown, you",
          "enum": ["good", "caution", "bad", "unknown", "you"]
        }
      },
      "additionalProperties": false
    },
    "hero": {
      "description": "the opening: {\"kicker\", \"title\", \"lead\", \"answer\", \"disclaimer\"}",
      "type": "object",
      "required": ["title", "lead", "answer", "disclaimer"],
      "properties": {
        "kicker": { "$ref": "#/$defs/text" },
        "title": { "$ref": "#/$defs/text" },
        "lead": { "$ref": "#/$defs/text" },
        "answer": {
          "description": "the answer, the only place a brief leans: {\"text\", \"sure\", \"changes\", \"fallback\"}",
          "type": "object",
          "required": ["text", "sure"],
          "properties": {
            "text": { "description": "text on what the evidence favours, or the main takeaway", "$ref": "#/$defs/text" },
            "sure": { "description": "\"low\", \"medium\" or \"high\", for how sure the answer is", "enum": ["low", "medium", "high"] },
            "changes": { "description": "text on what would change the answer", "$ref": "#/$defs/text" },
            "fallback": { "description": "text on what to do if the answer falls through", "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        "disclaimer": {
          "description": "text on what the brief is not, such as advice for the reader's own case",
          "$ref": "#/$defs/text"
        }
      },
      "additionalProperties": false
    },
    "wanted": {
      "type": "object",
      "required": ["l", "section"],
      "properties": {
        "l": { "$ref": "#/$defs/label" },
        "section": { "description": "the `id` of the section that goes deepest on it", "$ref": "#/$defs/id" }
      },
      "additionalProperties": false
    },
    "part": {
      "type": "object",
      "required": ["id", "title", "sections"],
      "properties": {
        "id": { "$ref": "#/$defs/id" },
        "title": { "$ref": "#/$defs/text" },
        "intro": { "$ref": "#/$defs/text" },
        "sections": {
          "description": "a list of sections",
          "type": "array",
          "minItems": 1,
          "items": { "$ref": "#/$defs/section" }
        }
      },
      "additionalProperties": false
    },
    "section": {
      "description": "One titled stretch of the brief. Every section needs src, except `decisions`, `plan` and `limits`.",
      "type": "object",
      "required": ["id", "title", "short", "blocks"],
      "properties": {
        "id": {
          "description": "a short id of lowercase letters, digits and dashes, unique in the brief",
          "$ref": "#/$defs/id"
        },
        "title": { "$ref": "#/$defs/text" },
        "short": { "description": "2 or 3 words for the contents, as plain text without HTML tags", "$ref": "#/$defs/plain" },
        "lede": { "$ref": "#/$defs/text" },
        "blocks": {
          "description": "a list of blocks",
          "type": "array",
          "minItems": 1,
          "items": { "$ref": "#/$defs/block" }
        },
        "src": {
          "description": "a list of sources, each {\"label\", \"url\", \"type\"}",
          "type": "array",
          "items": { "$ref": "#/$defs/source" }
        }
      },
      "additionalProperties": false
    },
    "source": {
      "type": "object",
      "required": ["label", "type"],
      "properties": {
        "label": { "$ref": "#/$defs/plain" },
        "url": {
          "description": "an https URL",
          "$comment": "Required unless the type is notes; validateBrief checks that, and parses the URL.",
          "type": "string",
          "pattern": "^https://[^\\s/?#@]+(?:[/?#][^\\s]*)?$"
        },
        "type": {
          "description": "one of official, study, test, vendor, notes",
          "enum": ["official", "study", "test", "vendor", "notes"]
        }
      },
      "additionalProperties": false
    },
    "block": {
      "description": "One entry per block type; validateBrief checks a block against the entry its type names.",
      "oneOf": [
        {
          "title": "A paragraph",
          "type": "object",
          "required": ["type", "text"],
          "properties": { "type": { "const": "p" }, "text": { "$ref": "#/$defs/text" } },
          "additionalProperties": false
        },
        {
          "title": "A sub-heading",
          "type": "object",
          "required": ["type", "text"],
          "properties": { "type": { "const": "h" }, "text": { "$ref": "#/$defs/text" } },
          "additionalProperties": false
        },
        {
          "title": "A list",
          "type": "object",
          "required": ["type", "items"],
          "properties": {
            "type": { "const": "list" },
            "items": {
              "description": "a list of texts",
              "type": "array",
              "minItems": 1,
              "items": { "$ref": "#/$defs/text" }
            },
            "ordered": { "description": "true for a numbered list, or left out", "type": "boolean" }
          },
          "additionalProperties": false
        },
        {
          "title": "A sequence to follow",
          "type": "object",
          "required": ["type", "items"],
          "properties": {
            "type": { "const": "steps" },
            "items": {
              "description": "a list of steps, each {\"t\": the step, \"d\": how}",
              "type": "array",
              "minItems": 1,
              "items": {
                "type": "object",
                "required": ["t", "d"],
                "properties": { "t": { "$ref": "#/$defs/text" }, "d": { "$ref": "#/$defs/text" } },
                "additionalProperties": false
              }
            }
          },
          "additionalProperties": false
        },
        {
          "title": "A table",
          "type": "object",
          "required": ["type", "cols", "rows"],
          "properties": {
            "type": { "const": "table" },
            "cols": {
              "description": "a list of column headings, each a string",
              "type": "array",
              "minItems": 1,
              "items": { "type": "string" }
            },
            "rows": {
              "description": "a list of rows, each a list with one string per column",
              "type": "array",
              "minItems": 1,
              "items": { "type": "array", "items": { "type": "string" } }
            },
            "num": {
              "description": "the indexes of the number columns, counting from 0",
              "type": "array",
              "items": { "type": "integer", "minimum": 0 }
            },
            "total": {
              "description": "the total row: a list with one string per column",
              "type": "array",
              "items": { "type": "string" }
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "A callout",
          "type": "object",
          "required": ["type", "tone", "text"],
          "properties": {
            "type": { "const": "callout" },
            "tone": { "description": "one of tip, warn, key, stop", "enum": ["tip", "warn", "key", "stop"] },
            "title": { "$ref": "#/$defs/text" },
            "text": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "Terms and what they mean",
          "type": "object",
          "required": ["type", "items"],
          "properties": {
            "type": { "const": "terms" },
            "items": {
              "description": "a list of terms, each {\"t\": the term, \"d\": what it means}",
              "type": "array",
              "minItems": 1,
              "items": {
                "type": "object",
                "required": ["t", "d"],
                "properties": { "t": { "$ref": "#/$defs/text" }, "d": { "$ref": "#/$defs/text" } },
                "additionalProperties": false
              }
            }
          },
          "additionalProperties": false
        },
        {
          "title": "One measure across a few items, as bars from 0",
          "type": "object",
          "required": ["type", "title", "fmt", "items"],
          "properties": {
            "type": { "const": "bars" },
            "title": { "$ref": "#/$defs/text" },
            "fmt": { "$ref": "#/$defs/fmt" },
            "max": { "description": "the number a full bar stands for, above 0, or left out for the largest value", "type": "number", "exclusiveMinimum": 0 },
            "items": {
              "description": "a list of bars, each {\"l\": what it is, \"v\": the number}",
              "type": "array",
              "minItems": 1,
              "items": {
                "type": "object",
                "required": ["l", "v"],
                "properties": {
                  "l": { "$ref": "#/$defs/label" },
                  "v": { "description": "a number, 0 or more, without its unit", "type": "number", "minimum": 0 }
                },
                "additionalProperties": false
              }
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "A low-to-high span per item",
          "type": "object",
          "required": ["type", "title", "fmt", "ends", "items"],
          "properties": {
            "type": { "const": "range" },
            "title": { "$ref": "#/$defs/text" },
            "fmt": { "$ref": "#/$defs/fmt" },
            "ends": {
              "description": "a list of two names, for the low end and the high end",
              "type": "array",
              "minItems": 2,
              "maxItems": 2,
              "items": { "$ref": "#/$defs/label" }
            },
            "items": {
              "description": "a list of ranges, each {\"l\": what it is, \"lo\": the low number, \"hi\": the high number}",
              "type": "array",
              "minItems": 1,
              "items": {
                "type": "object",
                "required": ["l", "lo", "hi"],
                "properties": { "l": { "$ref": "#/$defs/label" }, "lo": { "$ref": "#/$defs/number" }, "hi": { "$ref": "#/$defs/number" } },
                "additionalProperties": false
              }
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "The parts of one total in a single bar, with an optional target",
          "type": "object",
          "required": ["type", "title", "fmt", "items"],
          "properties": {
            "type": { "const": "stack" },
            "title": { "$ref": "#/$defs/text" },
            "fmt": { "$ref": "#/$defs/fmt" },
            "items": {
              "description": "a list of 2 to 5 parts of one total, each {\"l\": what it is, \"v\": the number}",
              "type": "array",
              "minItems": 2,
              "maxItems": 5,
              "items": {
                "type": "object",
                "required": ["l", "v"],
                "properties": {
                  "l": { "$ref": "#/$defs/label" },
                  "v": { "description": "a number above 0, without its unit", "type": "number", "exclusiveMinimum": 0 }
                },
                "additionalProperties": false
              }
            },
            "target": {
              "description": "the number the parts should reach, {\"l\": what it is, \"v\": the number}",
              "type": "object",
              "required": ["l", "v"],
              "properties": {
                "l": { "$ref": "#/$defs/label" },
                "v": { "description": "a number above 0, without its unit", "type": "number", "exclusiveMinimum": 0 }
              },
              "additionalProperties": false
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "Where one to three values sit on a line of named zones",
          "type": "object",
          "required": ["type", "title", "fmt", "min", "max", "zones", "marks"],
          "properties": {
            "type": { "const": "scale" },
            "title": { "$ref": "#/$defs/text" },
            "fmt": { "$ref": "#/$defs/fmt" },
            "min": { "description": "the number the line starts at", "type": "number" },
            "max": { "description": "the number the line ends at, above `min`", "type": "number" },
            "zones": {
              "description": "2 to 4 zones from `min` up, each {\"l\": its name in one to three words, \"to\": where it ends}; the last ends at `max`",
              "type": "array",
              "minItems": 2,
              "maxItems": 4,
              "items": {
                "type": "object",
                "required": ["l", "to"],
                "properties": {
                  "l": { "$ref": "#/$defs/label" },
                  "to": { "description": "a number, without its unit", "type": "number" }
                },
                "additionalProperties": false
              }
            },
            "marks": {
              "description": "1 to 3 values to mark, each {\"l\": what it is, \"v\": the number}",
              "type": "array",
              "minItems": 1,
              "maxItems": 3,
              "items": {
                "type": "object",
                "required": ["l", "v"],
                "properties": {
                  "l": { "$ref": "#/$defs/label" },
                  "v": { "description": "a number, without its unit", "type": "number" }
                },
                "additionalProperties": false
              }
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "What happens when, as dates and periods down a line",
          "type": "object",
          "required": ["type", "title", "items"],
          "properties": {
            "type": { "const": "timeline" },
            "title": { "$ref": "#/$defs/text" },
            "items": {
              "description": "2 to 10 moments in order, each {\"when\": the date in a few words, \"to\": the end when it is a period, \"l\": what happens, \"d\": one more line, \"est\": true when the date is an estimate}",
              "type": "array",
              "minItems": 2,
              "maxItems": 10,
              "items": {
                "type": "object",
                "required": ["when", "l"],
                "properties": {
                  "when": { "$ref": "#/$defs/label" },
                  "to": { "$ref": "#/$defs/label" },
                  "l": { "$ref": "#/$defs/text" },
                  "d": { "$ref": "#/$defs/text" },
                  "est": { "type": "boolean" }
                },
                "additionalProperties": false
              }
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "Which rule or case applies to the reader, as up to three questions",
          "type": "object",
          "required": ["type", "title", "q", "a"],
          "properties": {
            "type": { "const": "flow" },
            "title": { "$ref": "#/$defs/text" },
            "q": { "$ref": "#/$defs/text" },
            "a": {
              "description": "2 to 4 answers, each {\"l\": the answer, \"then\": what follows}",
              "type": "array",
              "minItems": 2,
              "maxItems": 4,
              "items": {
                "type": "object",
                "required": ["l", "then"],
                "properties": {
                  "l": { "$ref": "#/$defs/label" },
                  "then": {
                    "description": "what holds on this path: a text, or the next question as {\"q\", \"a\"}",
                    "anyOf": [
                      { "$ref": "#/$defs/text" },
                      {
                        "type": "object",
                        "required": ["q", "a"],
                        "properties": {
                          "q": { "$ref": "#/$defs/text" },
                          "a": {
                            "description": "2 to 4 answers, each {\"l\": the answer, \"then\": what follows}",
                            "type": "array",
                            "minItems": 2,
                            "maxItems": 4,
                            "items": {
                              "type": "object",
                              "required": ["l", "then"],
                              "properties": {
                                "l": { "$ref": "#/$defs/label" },
                                "then": {
                                  "description": "what holds on this path: a text, or the next question as {\"q\", \"a\"}",
                                  "anyOf": [
                                    { "$ref": "#/$defs/text" },
                                    {
                                      "type": "object",
                                      "required": ["q", "a"],
                                      "properties": {
                                        "q": { "$ref": "#/$defs/text" },
                                        "a": {
                                          "description": "2 to 4 answers, each {\"l\": the answer, \"then\": what follows}",
                                          "type": "array",
                                          "minItems": 2,
                                          "maxItems": 4,
                                          "items": {
                                            "type": "object",
                                            "required": ["l", "then"],
                                            "properties": {
                                              "l": { "$ref": "#/$defs/label" },
                                              "then": { "description": "what holds on this path, as a text: the third question is the last", "$ref": "#/$defs/text" }
                                            },
                                            "additionalProperties": false
                                          }
                                        }
                                      },
                                      "additionalProperties": false
                                    }
                                  ]
                                }
                              },
                              "additionalProperties": false
                            }
                          }
                        },
                        "additionalProperties": false
                      }
                    ]
                  }
                },
                "additionalProperties": false
              }
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "How one or two measures move over time, as lines from 0",
          "type": "object",
          "required": ["type", "title", "fmt", "x", "lines"],
          "properties": {
            "type": { "const": "line" },
            "title": { "$ref": "#/$defs/text" },
            "fmt": { "$ref": "#/$defs/fmt" },
            "x": {
              "description": "3 to 24 moments in order, each a short label such as a month or a year",
              "type": "array",
              "minItems": 3,
              "maxItems": 24,
              "items": { "$ref": "#/$defs/label" }
            },
            "lines": {
              "description": "1 or 2 lines, each {\"l\": its name, \"v\": one number for every entry of `x`, null where there is none}",
              "type": "array",
              "minItems": 1,
              "maxItems": 2,
              "items": {
                "type": "object",
                "required": ["l", "v"],
                "properties": {
                  "l": { "$ref": "#/$defs/label" },
                  "v": {
                    "type": "array",
                    "minItems": 3,
                    "items": { "description": "a number, 0 or more, without its unit, or null", "type": ["number", "null"], "minimum": 0 }
                  }
                },
                "additionalProperties": false
              }
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "How many of 100, as filled squares: one chance, or the same chance in two cases",
          "type": "object",
          "required": ["type", "title", "items"],
          "properties": {
            "type": { "const": "grid" },
            "title": { "$ref": "#/$defs/text" },
            "items": {
              "description": "1 or 2 cases, each {\"l\": the case, \"n\": how many of 100}",
              "type": "array",
              "minItems": 1,
              "maxItems": 2,
              "items": {
                "type": "object",
                "required": ["l", "n"],
                "properties": {
                  "l": { "$ref": "#/$defs/label" },
                  "n": { "description": "a whole number from 0 to 100", "type": "integer", "minimum": 0, "maximum": 100 }
                },
                "additionalProperties": false
              }
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "Options weighed on scores",
          "type": "object",
          "required": ["type", "dims", "options"],
          "properties": {
            "type": { "const": "compare" },
            "dims": {
              "description": "a list of 2 to 6 dimensions, each {\"id\", \"label\"}",
              "type": "array",
              "minItems": 2,
              "maxItems": 6,
              "items": {
                "type": "object",
                "required": ["id", "label"],
                "properties": { "id": { "$ref": "#/$defs/id" }, "label": { "$ref": "#/$defs/label" } },
                "additionalProperties": false
              }
            },
            "options": {
              "description": "a list of 2 to 6 options, each {\"id\", \"name\", \"scores\", \"verdict\", \"why\", \"points\", \"src\"}",
              "type": "array",
              "minItems": 2,
              "maxItems": 6,
              "items": {
                "type": "object",
                "required": ["id", "name", "scores", "verdict", "why", "points", "src"],
                "properties": {
                  "id": { "$ref": "#/$defs/id" },
                  "name": { "$ref": "#/$defs/label" },
                  "scores": {
                    "description": "an object with a score for every dimension, under the dimension's id",
                    "$comment": "validateBrief checks the ids against dims.",
                    "type": "object",
                    "additionalProperties": { "$ref": "#/$defs/score" }
                  },
                  "verdict": { "$ref": "#/$defs/text" },
                  "why": { "$ref": "#/$defs/text" },
                  "points": {
                    "description": "a list of points, each [a pill id, text]",
                    "type": "array",
                    "minItems": 1,
                    "items": { "type": "array", "minItems": 2, "maxItems": 2, "items": { "type": "string", "minLength": 1 } }
                  },
                  "src": {
                    "description": "an https URL",
                    "$comment": "The pattern of a source's url; validateBrief parses it.",
                    "type": "string",
                    "pattern": "^https://[^\\s/?#@]+(?:[/?#][^\\s]*)?$"
                  }
                },
                "additionalProperties": false
              }
            }
          },
          "additionalProperties": false
        },
        {
          "title": "A calculator: sliders and what they come to",
          "type": "object",
          "required": ["type", "inputs", "outputs"],
          "properties": {
            "type": { "const": "calc" },
            "inputs": {
              "description": "a list of sliders, each {\"id\", \"label\", \"help\", \"min\", \"max\", \"step\", \"value\", \"fmt\", \"presets\"}",
              "type": "array",
              "minItems": 1,
              "items": {
                "type": "object",
                "required": ["id", "label", "min", "max", "step", "value", "fmt"],
                "properties": {
                  "id": { "$ref": "#/$defs/name" },
                  "label": { "$ref": "#/$defs/label" },
                  "help": { "$ref": "#/$defs/text" },
                  "min": { "$ref": "#/$defs/number" },
                  "max": { "$ref": "#/$defs/number" },
                  "step": { "description": "a number above 0, how far the slider moves at a time", "type": "number", "exclusiveMinimum": 0 },
                  "value": { "description": "the number the slider starts at", "type": "number" },
                  "fmt": { "$ref": "#/$defs/fmt" },
                  "presets": {
                    "description": "a list of presets, each [a short label, the number it sets]",
                    "type": "array",
                    "items": {
                      "type": "array",
                      "minItems": 2,
                      "maxItems": 2,
                      "prefixItems": [{ "$ref": "#/$defs/label" }, { "$ref": "#/$defs/number" }],
                      "items": {}
                    }
                  }
                },
                "additionalProperties": false
              }
            },
            "outputs": {
              "description": "a list of results, each {\"id\", \"label\", \"f\", \"fmt\", \"note\", \"src\"}",
              "type": "array",
              "minItems": 1,
              "items": {
                "type": "object",
                "required": ["id", "label", "f", "fmt", "src"],
                "properties": {
                  "id": { "$ref": "#/$defs/name" },
                  "label": { "$ref": "#/$defs/label" },
                  "f": {
                    "description": "a formula of up to 300 characters from numbers, input and output ids, + - * / ( ), min(a, b), max(a, b) and round(a)",
                    "$comment": "src/formula.ts reads it, never eval; validateBrief checks its syntax, its ids and cycles.",
                    "type": "string"
                  },
                  "fmt": { "$ref": "#/$defs/fmt" },
                  "note": { "$ref": "#/$defs/text" },
                  "src": {
                    "description": "an https URL",
                    "$comment": "The pattern of a source's url; validateBrief parses it.",
                    "type": "string",
                    "pattern": "^https://[^\\s/?#@]+(?:[/?#][^\\s]*)?$"
                  }
                },
                "additionalProperties": false
              }
            },
            "note": { "$ref": "#/$defs/text" }
          },
          "additionalProperties": false
        },
        {
          "title": "Things to do, with ticks the page keeps",
          "type": "object",
          "required": ["type", "items"],
          "properties": {
            "type": { "const": "checklist" },
            "items": {
              "description": "a list of texts",
              "type": "array",
              "minItems": 1,
              "items": { "$ref": "#/$defs/text" }
            }
          },
          "additionalProperties": false
        },
        {
          "title": "One view per audience or option",
          "type": "object",
          "required": ["type", "tabs"],
          "properties": {
            "type": { "const": "tabs" },
            "tabs": {
              "description": "a list of 2 or more tabs, each {\"label\", \"blocks\"}",
              "type": "array",
              "minItems": 2,
              "items": {
                "type": "object",
                "required": ["label", "blocks"],
                "properties": {
                  "label": { "$ref": "#/$defs/label" },
                  "blocks": {
                    "description": "a list of blocks of any type but tabs and plan",
                    "type": "array",
                    "minItems": 1,
                    "items": { "$ref": "#/$defs/tabBlock" }
                  }
                },
                "additionalProperties": false
              }
            }
          },
          "additionalProperties": false
        },
        {
          "title": "The action plan: what the reader should do, once, in the `plan` section",
          "type": "object",
          "required": ["type", "steps"],
          "properties": {
            "type": { "const": "plan" },
            "steps": {
              "description": "a list of 1 to 12 steps, each {\"t\", \"why\", \"when\", \"where\", \"bring\", \"watch\", \"copy\", \"src\"}",
              "type": "array",
              "minItems": 1,
              "maxItems": 12,
              "items": {
                "type": "object",
                "required": ["t", "why"],
                "properties": {
                  "t": { "description": "the step, as plain text without HTML tags, Markdown or {{…}}", "$ref": "#/$defs/label" },
                  "why": { "$ref": "#/$defs/text" },
                  "when": {
                    "description": "a date as text, or an order as {\"after\": the number of an earlier step}",
                    "$comment": "validateBrief asks a date for the step's src or an estimate marker, and an order for a step before this one.",
                    "type": ["string", "object"],
                    "minLength": 1,
                    "required": ["after"],
                    "properties": { "after": { "description": "the number of an earlier step, counting from 1", "type": "integer", "minimum": 1 } },
                    "additionalProperties": false
                  },
                  "where": { "$ref": "#/$defs/text" },
                  "bring": {
                    "description": "a list of texts, one per thing to bring",
                    "type": "array",
                    "minItems": 1,
                    "items": { "$ref": "#/$defs/text" }
                  },
                  "watch": { "$ref": "#/$defs/text" },
                  "copy": {
                    "description": "a list of texts to copy, each {\"l\": what it is for, \"text\": the phrase or the whole message}",
                    "type": "array",
                    "minItems": 1,
                    "items": {
                      "type": "object",
                      "required": ["l", "text"],
                      "properties": {
                        "l": { "$ref": "#/$defs/label" },
                        "text": { "description": "the text to copy, line breaks kept, as plain text without HTML tags, Markdown or {{…}}", "$ref": "#/$defs/label" }
                      },
                      "additionalProperties": false
                    }
                  },
                  "src": {
                    "description": "an https URL",
                    "$comment": "The pattern of a source's url; validateBrief parses it.",
                    "type": "string",
                    "pattern": "^https://[^\\s/?#@]+(?:[/?#][^\\s]*)?$"
                  }
                },
                "additionalProperties": false
              }
            }
          },
          "additionalProperties": false
        }
      ]
    },
    "tabBlock": {
      "description": "any block but tabs and plan",
      "$ref": "#/$defs/block",
      "not": { "properties": { "type": { "enum": ["tabs", "plan"] } } }
    }
  }
}
```
