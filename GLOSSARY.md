# Ludify

Ludify turns a research question into a short, playable deck, researched on the user's own Claude
or ChatGPT usage.

## Language

**User**:
The person who asks Ludify for a deck and plays it; in v1 always the same person.
_Avoid_: Reader, player, asker

**Research**:
What the host model found on one topic: the findings, their sources and the limits of the
evidence. Ludify never shows it raw; it becomes a deck (and, after v1, a brief).
_Avoid_: Brief (for the findings themselves), notes (unless it existed before Ludify was called)

**Deck**:
The decision game made from research: you play it once, in about ten minutes, one idea per card,
and it ends on your picks. Made of worlds of cards. The only output in v1.
_Avoid_: Game, quiz, brief

**Brief**:
The reference document made from research: a long page you browse and come back to, with a
contents index, dense evidence and things to explore (scores, calculators). After v1. The model
example is the Owner's funvenio audience brief (`funvenio-audience-brief.html`, 28 Oct).
_Avoid_: Report, full brief, deck

**Go deeper mark**:
The quiet mark a player puts on a deck card to say "I want more on this". The marked cards travel
to the chat with the picks and steer the brief written after the deck. After v1.
_Avoid_: Bookmark, favourite, like

**Wanted list**:
"You wanted more on" near the top of a brief written after a deck: each topic the user marked in the
deck, linking to the section that goes deepest on it.
_Avoid_: Contents, favourites

**World**:
One of a deck's few themed sections, each a run of cards.
_Avoid_: Level, chapter

**Card**:
One screen of a deck holding a single idea or play (an explanation, a quiz, a guess, a decision).
_Avoid_: Slide, page

**Part**:
One of a brief's few colour-coded groups of sections, with a title and a short intro. The brief's
counterpart of a deck's world, and drawn in the world colours, in order.
_Avoid_: World (that's a deck's), chapter

**Closing part**:
The end of a brief, after its 3 to 6 topic parts: "Decisions for you" and the action plan when the
user is deciding something, then Limits (what the research can't tell the reader). None needs a
source of its own.
_Avoid_: Tail, conclusion, summary

**Answer**:
What a brief opens with: what the evidence favours, how sure that is, what would change it, and a
fallback. On a learning-only topic, the main takeaway. The only place a brief leans.
_Avoid_: Verdict (that's a score grid's), key facts, summary

**Action plan**:
A brief's "What to do" section: the steps the reader takes, each with why and, where it helps, when,
where, what to bring, what to watch for and text to copy. Ticks are saved.
_Avoid_: Checklist (that's a block inside a topic), to-do list, timeline

**Section**:
One titled stretch of a brief inside a part, listed in its contents index; it can hold a whole
assessment, where a card holds one idea.
_Avoid_: Card (that's a deck's), page, chapter

**Side contents**:
The list of a brief's sections under their parts that stays in view while you read, with the section
being read marked: a column beside the text on a wide screen, a slim bar that opens on a phone.
_Avoid_: Menu, sidebar, table of contents

**Block**:
One piece of a section, of a fixed type: a paragraph, a sub-heading, a list, steps, a table, a
callout, terms, bars, a range, a stacked bar, a scale, a timeline, a flow, a line chart, a score grid,
a calculator, a checklist, tabs or an action plan. The model picks the type and writes the words; the engine draws it.
_Avoid_: Widget, component, element

**Score grid**:
How a brief's `compare` block opens: every option scored 0 to 5 on every dimension at once, as pips,
the low-confidence ones hatched. Each option's verdict shows under the grid; a tap on an option opens its why,
points and source.
_Avoid_: Explorer, matrix, scorecard

**Stacked bar**:
A brief's `stack` block: the 2 to 5 parts of one total in a single bar, with an optional target and
what's still missing.
_Avoid_: Parts bar (a part is a group of sections), progress bar

**Scale**:
A brief's `scale` block: one to three values marked on a line of named zones. A source names the
zones; without one there is no scale.
_Avoid_: Gauge, meter, number line

**Timeline**:
A brief's `timeline` block: 3 to 8 dates and periods that happen to the reader, or happened before,
down a line. What the reader does is the action plan.
_Avoid_: Schedule, roadmap, history

**Flow**:
A brief's `flow` block: two to five questions that show which rule or case applies. Every path ends
in a fact, never in a recommendation.
_Avoid_: Flow chart, decision tree, decision path

**Line chart**:
A brief's `line` block: one or two measures over 4 to 12 moments, as lines from 0.
_Avoid_: Graph, trend, curve

**Calculator**:
A brief's `calc` block: sliders the reader sets to their own numbers, with named presets, and the
results worked out from them.
_Avoid_: Simulator, tool, widget

**Formula**:
What a calculator's result is worked out from, as text: numbers, the ids of its sliders and results,
`+ - * / ( )`, `min`, `max` and `round`. Ludify reads it itself; it's never run as code.
_Avoid_: Expression, script

**Pill**:
A short status word in a brief's text, with a dot in one of five tones (good, caution, bad, unknown,
your call). Each brief declares up to five of its own.
_Avoid_: Badge, tag, chip

**Estimate marker**:
The small grey label, "judgment" or "scenario", after an estimate the model made itself, so it
doesn't read as a sourced fact. The same two in every brief; not a pill.
_Avoid_: Pill, disclaimer

**Narrowing form**:
The short form shown before research that fixes the research's scope: what the user is deciding or
wants to understand, what to make, how deep to go, what they already know, and up to three
topic-specific questions.
_Avoid_: Questionnaire, intake

**Depth**:
How much research goes into the output: quick (a lighter search, a two-world deck) or thorough (a
wider search, a four-world deck). Independent of the format.
_Avoid_: Length, level

**Format**:
What the user asks Ludify to make, chosen in the narrowing form: a deck, a brief, or both from
the same research. After v1; v1 makes decks only.
_Avoid_: Type, mode, output

**Guide**:
The writing manual the host model fetches right before writing a deck or a brief: card types (or
brief blocks), rules, source rules and the schema. It returns only the manuals the format needs.
_Avoid_: Prompt, instructions

**Limits card**:
The card before the decision world that says what the research can't tell the user: gaps in the
evidence, unverified facts, what depends on their situation.
_Avoid_: Disclaimer, caveat card

**Decision world**:
A deck's last world when the user is deciding something: only decision cards, then the summary card
that sends the picks to the chat.
_Avoid_: Final level, boss level

**Check-yourself world**:
A deck's last world when the user is only learning, in place of the decision world: recall cards,
then the summary card that sends the threads the user wants to dig into to the chat.
_Avoid_: Test, exam, final quiz

**Deck player**:
The page Ludify's server gives the host to show a deck inline: the deck engine plus a small bridge
that takes the deck from `ludify_render`'s result. One page for every deck; it also shows a brief on
its own, in the deck's look, or a deck and its brief under two tabs.
_Avoid_: Widget, viewer

**Return bar**:
The bar above a brief opened from a deck's card: it names the card and leads back to it, answers kept.
Only when a deck and a brief come in one message.
_Avoid_: Back button, breadcrumb

**Partial deck**:
What `ludify_render` plays when the model's second try at a deck still has broken cards: the valid
cards, under a note at the top naming each card left out, with one reason in the deck's language.
_Avoid_: Broken deck, fallback deck

**Partial brief**:
What `ludify_render` shows on the first try when parts of a brief are broken: the valid blocks, under
a note at the top naming each section that is left out or missing something, in the brief's language.
_Avoid_: Broken brief, fallback brief

**Source tag**:
The label on an info card naming where its fact comes from (official, study, test, vendor, notes),
plus an evidence grade when the card claims an effect.
_Avoid_: Badge, label

**Picks**:
The options the user chose on a deck's decision cards, sent to the chat at the end of the deck.
_Avoid_: Answers, results, choices

**Notes**:
Research that existed before Ludify was called (the chat so far, an attached file, pasted
findings). Facts from notes without a found source are shown as unverified.
_Avoid_: Upload, document
