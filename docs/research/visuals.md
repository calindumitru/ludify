# Which visuals would show research better than words?

Research for [#134](https://github.com/calindumitru/ludify/issues/134), on the map
[#133](https://github.com/calindumitru/ludify/issues/133). Done 2026-12-29. Nothing here is decided.

**Short answer:** five visuals earn a place, in this order: a **scale**, a **timeline**, a **flow**, a
**line chart** and a **grid of 100**. The sixth place stays empty: nothing else combined evidence, a
real use and safe data.

How far each source was read is marked: **[full]** the paper itself, in the parts used here;
**[abstract]** its abstract only; **[second-hand]** another source's account of it.

## What today's blocks can't show

A brief has `bars`, `range`, `stack` and the score grid; a deck has no visuals.

| The reader needs to see | Today | Gap |
|---|---|---|
| Where something sits on a scale | a number in a sentence, or a `terms` entry explaining it | **yes** |
| Dates, deadlines, overlapping periods | `table`, `list`, or `when` in the plan | **yes** |
| Steps with branches | an ordered `list` that hides the "if" | **yes** |
| Change over time | `bars`, which read as separate amounts | **yes** |
| How likely something is | `bars` with `max: 100`, or "four in five" | partly |
| How things connect | paragraphs | yes, but see *Left out* |
| How two measures relate | `table` | yes, but see *Left out* |
| What is part of what | `stack` when it adds up; `list` when it doesn't | small |

Two general findings set the bar:

- Graphics beside a text help understanding, by a moderate amount: g = 0.39 over 39 experiments with
  students, with no clear difference between pictures, pictorial diagrams and flow diagrams
  ([Guo et al. 2020](https://doi.org/10.1177/2332858420901696)) [abstract].
- A graphic isn't clearer by default. Many health-risk studies found that understanding one took expertise or
  instruction, and that people often prefer features that don't make them more accurate
  ([Ancker et al. 2006](https://doi.org/10.1197/jamia.m2115)) [abstract]. So "the reader likes it"
  isn't evidence that it's understood.

None of these studies tested adults with ADHD, and none tested a Ludify brief or deck.

## The shortlist

Ranked on four things: evidence against words or a table, how often our own material needs it, whether
today's blocks already do the job, and how hard the data is to get wrong. The order is a judgment.

| # | Visual | Evidence against words or a table | Our material | Data risk | Where |
|---|---|---|---|---|---|
| 1 | **Scale** | moderate (large trial against tables, lab results only) | most often | low | both |
| 2 | **Timeline** | moderate (small trials, old) | sometimes | low | both |
| 3 | **Flow** | moderate to good against prose | sometimes | highest | brief; short ones in a deck |
| 4 | **Line chart** | good against bars for trends; mixed against text | never in our examples, likely in real topics | medium | both |
| 5 | **Grid of 100** | good against numbers alone; none against bars | sometimes | low | both, deck first |

### 1. Scale: where does this value sit?

One horizontal line with named zones and one to three marked values.

```text
          This one: 64
               v
|  quiet  | like talking |  loud  |
40        56             68      80 dB
```

**For**
- 1,620 adults saw lab results in a table with the standard range, or on a number line. The line kept
  near-normal results from looking urgent and didn't change how extreme ones were seen; a version with
  a colour gradient made people most sensitive to real differences
  ([Zikmund-Fisher et al. 2017](https://doi.org/10.1093/jamia/ocw169)) [abstract].
- A mark for "many doctors are not concerned until here" lowered false alarm further, in 1,618 adults
  ([Zikmund-Fisher et al. 2018](https://doi.org/10.2196/jmir.8889)) [abstract].
- In 40 hospital patients, 70% understood text plus a number line, 63% text alone and 60% text plus a
  line graph ([Reading Turchioe et al. 2020](https://doi.org/10.1093/jamia/ocz217)) [abstract]. The
  abstract doesn't report the 70 against 63 as a significant difference.

**Against:** the evidence is about health results. That it carries over to noise, prices or effect sizes is our inference.

**Mistakes, and how to draw against them**
- *Which end is good?* Name the zones in words. A cancer-care panel made direction and the meaning of a
  score core issues for displays like this ([Snyder et al. 2019](https://doi.org/10.1007/s11136-018-2020-3)) [abstract].
- *Zones taken as fact.* The zones need a source, named in the note. No sourced zones, no scale.
- *Colour as the only signal.* Use shades of the part's one colour plus labels, as our rules already ask.

**Data:** `title`, `fmt`, `min`, `max`, `zones: [{l, to}]`, `marks: [{l, v}]`, `note`. The engine can check
that zones rise, end at `max`, and hold every mark. **As text:** "This one: 64 dB, in 'like talking' (56 to 68)."

### 2. Timeline: what happens when?

A vertical list on a line. A dot is a date, a bar is a period, a hollow dot is an estimate.

```text
    1 Feb  *  Last day to give notice
Feb to Apr |  Viewings are allowed
about May  o  Rent letter arrives (estimate)
    1 Jul  *  New lease starts
```

**For**
- 36 people answered questions about a person's history from a timeline (LifeLines) or a table. The timeline was
  much faster, mostly for comparing intervals and linking categories, and was remembered better (p < 0.004)
  ([Alonso et al. 1998](https://doi.org/10.1080/014492998119328)) [abstract].
- A small timeline beside medication instructions made questions on dose and time faster and more accurate, most
  of all for what the text only implied. A version that left readers to combine dose and time themselves
  didn't help ([Morrow et al. 1998](https://doi.org/10.1093/geronb/53b.4.p240)) [abstract].
- Straight timelines read faster than circles and spirals (192 people), with no clear difference in accuracy.
  The authors recommend a **vertical** one for quick lookup
  ([Di Bartolomeo et al. 2020](https://doi.org/10.1145/3313831.3376237)) [full].

**Against:** the LifeLines authors themselves note trouble with exact dates and overlaps. No study was found that
sets a dated timeline against a plain list of dates, which is the closest rival in a brief.

**Mistakes, and how to draw against them**
- *Reading distance as time.* On a phone, even spacing is the only thing that fits; write the date on every
  row and let a gap say its length ("5 months later") when it matters.
- *An estimate read as a deadline.* Draw it differently and say so. The plan's rule for dates applies.
- *Doubling the plan.* The plan holds what the reader does; a timeline holds what happens to them or happened before.

**Data:** `title`, `items: [{when, to?, l, d?, est?}]`, 3 to 8 items. Order is checkable only if dates are also given as
data (`2027-02-01`), not just text. **As text:** it already is an ordered list.

### 3. Flow: what applies to me?

Two to five yes/no or short questions, each ending in a fact or another question.

```text
Is it larger than 10 m2?
|- No  -> No permit
`- Yes -> Is it 3 m or more from the border?
          |- Yes -> Tell the town
          `- No  -> Ask for a permit
```

**For**
- Two kinds of flowchart beat standard paragraphs on accuracy and speed, and this held in a field trial
  ([Kammann 1975](https://doi.org/10.1177/001872087501700209)) [abstract].
- Medical students and young doctors learned decisions better, and in less time, from an algorithm than from prose,
  across five centres. The authors recommend it most for decisions that hang on each other
  ([Margolis et al. 1989](https://pubmed.ncbi.nlm.nih.gov/2725087/)) [abstract].
- Civil servants using a guide with diagrams of contract terms scored 4.17 against 3.63 with text only, and
  took 819 against 991 seconds ([Passera 2018, manuscript](https://acris.aalto.fi/ws/portalfiles/portal/9920876/JBTC_submission.pdf))
  [full]. 72 people took part, a convenience sample, and the guide mixed several kinds of diagram.

**Against:** an older report found the gain can reverse when the first instruction readers meet is a hard one
([ERIC ED213027](https://eric.ed.gov/?id=ED213027)) [second-hand, a search summary].

**Mistakes, and how to draw against them**
- *Losing the way.* A tree only: no loops, no paths that meet again, at most three levels. That's a design
  choice to fit 320 px, not a tested limit.
- *Boxes for a plain sequence.* No branch means `steps`.
- *Endings that push an option.* [#79](https://github.com/calindumitru/ludify/issues/79) kept flows out of the brief
  for this reason. A flow about **rules** ("which permit applies") ends in facts and stays neutral. A flow
  about **choices** ("which bike should you buy") doesn't, and stays out.

**Data:** the riskiest of the five. Nested data can't point at a step that doesn't exist:
`{q, a: [{l, then: "text" | {q, a}}]}`. A flat list with ids can. **As text:** a nested list, or one line per path.
W3C counts flow charts as complex images that need a full text version
([WAI](https://www.w3.org/WAI/tutorials/images/complex/)) [full]; drawn as an indented list, the picture is that version.

### 4. Line chart: which way is it going?

One or two lines, each labelled at its end.

```text
2000 |*
     |   \
1000 |     `--.____ E-bike
     |- - - - - - - Bike
   0 +----------------
     2021         2025
```

**For**
- Readers tie lines to trends and bars to separate comparisons, in three experiments
  ([Zacks & Tversky 1999](https://doi.org/10.3758/bf03201236)) [abstract]. So bars for years send the wrong signal.
- Over 85% of US adults say they've seen one, in a national sample of 1,168
  ([Rice et al., preprint](https://arxiv.org/abs/2609.38185)) [full]. Having seen it isn't the same as reading it well.

**Against**
- It isn't reliably clearer than words: in the 40-patient trial above, 60% understood it, 63% the text alone, and
  83% a visual analogy.
- For risk over time, skill with numbers mattered more on line graphs than on other formats
  ([Hamstra et al. 2015](https://doi.org/10.1177/0272989x14551639)) [second-hand for this detail].
- A review of trends in probability found only 6 studies, too few for general advice
  ([Sharma et al. 2025](https://doi.org/10.1177/23814683241301702)) [abstract].

**Mistakes, and how to draw against them**
- *A cut axis makes a change look bigger*, for lines as for bars, even when the cut is marked
  ([Correll et al. 2020](https://arxiv.org/abs/1907.02035)) [full]. A later trial of one line chart found no such effect
  ([Driessen et al. 2022](https://doi.org/10.1371/journal.pone.0265823)) [abstract]. Start at 0 by default; let the
  engine cut only when 0 has no meaning (temperature), and show the first and last values.
- *Matching lines to a legend* costs time ([Huestegge & Philipp 2011](https://doi.org/10.3758/s13414-011-0155-1))
  [abstract]. Label at the line's end, two lines at most.
- *Two scales on one chart.* Never. Use two charts.
- *A line between things that aren't in order.* Only for time or another true sequence; two points stay in the sentence.
- *Invented points.* A study that says "the gap barely grows" gives no curve. Without real points, no line.

**Data:** `title`, `fmt`, `x: ["2021", …]`, `lines: [{l, v: [number or null]}]`, 4 to 12 points. The engine checks that
the counts match and draws a gap for `null`. Uneven dates need real dates, or the slope lies. **As text:** a table,
which reads well at this size. In a study of phones only, straight layouts were quicker than round ones
([Brehmer et al. 2019](https://doi.org/10.1109/tvcg.2018.2865234)) [abstract].

### 5. Grid of 100: how likely is it?

A hundred squares, some filled. For one chance, or the same chance with and without something.

```text
##########
##........   12 in 100 fail within five years
..........   (ten rows in all)
```

**For**
- Icon grids and bar graphs improved understanding in a review of 91 studies
  ([Zipkin et al. 2014](https://doi.org/10.7326/m14-0295)) [abstract].
- Grids raised accuracy for people both good and weak with numbers, in two small experiments, and also made risks feel
  less serious ([Galesic et al. 2009](https://doi.org/10.1037/a0014474)) [abstract].
- Showing the whole group matters: graphics of only the affected people push feelings and intentions more than
  graphics of part and whole ([Benda et al. 2025](https://doi.org/10.1177/23814683241310242)) [abstract].

**Against:** no better than a bar graph in a trial with 407 people, most of whom preferred the bar
([Scalia et al. 2021](https://doi.org/10.1371/journal.pone.0253644)) [abstract]. We already have `bars` with `max: 100`, so
this adds least. That's why it's last despite the most research.

**Mistakes, and how to draw against them**
- *Different totals side by side.* Always out of 100. Below 1 in 100 the grid can't show it; keep the sentence. With 1,000 icons
  the same risk felt more serious (Galesic).
- *Scattered squares are hard to count.* Fill from the top left. [Common advice; not checked at a source.]
- *Squares or people?* Person-shaped icons were remembered better, but were no better at conveying the size of
  the risk to people weaker with numbers ([Zikmund-Fisher et al. 2014](https://doi.org/10.1177/0272989x13511706)) [abstract].
  Our no-decoration rule favours squares; for risks to people this is a real choice.

**Data:** `title`, `of: 100`, `items: [{l, n}]` with 1 or 2 items, `note`. **As text:** "12 in 100."

## Does it fit 320 px?

All five were sketched in HTML with invented data and looked at 320 px wide: each fits with no sideways scrolling and 12 px text or larger. The
timeline and the flow fit because they are lists. The line chart fits with two lines and short end labels. Not
tried: long labels, other languages, large text settings, or real phones.

That a model writes the data without error is **not tested**. The data-risk column is a judgment from the shape of the data.

## Against our own material

From the brief fixtures (`packages/deck/fixtures`), the example brief in `packages/server/brief-guide.md` and
the decks. These are invented or test content, so this shows fit, not how often real users need it.

| Where | Now | Would become | Gain |
|---|---|---|---|
| ADHD deck: "d = 0.43", "r = 0.40", "g = 0.28", "g = 0.65" cards | a bare number, or one with "0.2 is small, 0.5 medium, 0.8 large" beside it | **scale** | large: the number alone means little |
| Thorough brief: "Effect size" under the terms | a definition | **scale** | large |
| Quick brief: "€12,000, half of the quotes between €9,000 and €16,000" | a sentence | **scale**, with "the middle half" as a zone | medium; one `range` row nearly does it |
| Quick brief: check for a rig, *then* the permit, *only then* a quote | an ordered list | **flow** | medium: it says what happens on a "no" |
| Learning deck: stages of a sleep cycle | an order card | **timeline** on the card after the play | small |
| Thorough brief: a day's reading sessions | a table with a total | keep the **table** | none |
| ADHD deck: "the gap barely grows over time" | a sentence | not a **line**: there are no points to plot | would be invented |
| Example brief: "four in five were still riding in January" | a sentence | **grid**, on a deck card | small |
| Example brief: prices new and two years old | a range | keep the **range** | none: a line needs four points |

No fixture has a real series over time or a set of outside deadlines. Topics such as prices, rates,
leases and applications would, but that's expectation, not evidence.

## Left out, and why

- **Links between things (concept maps, cause diagrams).** Good evidence for learning: studying a ready-made map
  g = 0.43 overall, but 0.32 for university students, and smaller gains against texts, outlines and lists than against lectures
  ([Schroeder et al. 2018](https://doi.org/10.1007/s10648-017-9403-9)) [second-hand, a
  [summary by TU Munich](https://www.clearinghouse.edu.tum.de/wp-content/uploads/2023/10/CHU_KR-19_ENG_Schroeder-2_2017.pdf)].
  But a network doesn't fit 320 px, a wrong arrow is a false claim no validator can catch, and it has no natural table. **The
  first runner-up**, as a short chain of causes.
- **Scatter plot.** 63% of US adults picked the right reading, and about half of those with high school or less
  ([Pew 2015](https://www.pewresearch.org/short-reads/2015/09/16/the-art-and-science-of-the-scatterplot/)) [full]. It needs
  many points, which research summaries rarely give. Any chart of two measures also invites "this causes that": people
  read cause into text and bars most, scatter plots less; with the
  data grouped the same way, lines and dots read as more causal than bars, so no chart type is safe
  ([Xiong et al. 2019](https://arxiv.org/abs/1908.00215)) [full]. Say in words how two measures relate.
- **Tree of parts, treemap, sunburst.** An indented list does it. In a 12-person study treemaps were slower and
  less accurate than the alternatives ([Woodburn et al. 2019](https://arxiv.org/abs/1908.01277)) [full]; the sunburst was least liked in its pilot.
- **Uncertainty shapes (dot plots, curves, error bars).** The best design for estimating wasn't the best for deciding
  ([Kale et al. 2020](https://arxiv.org/abs/2007.14516)) [abstract]. Under half of US adults have seen error bars on a dot plot (Rice). `range` covers a plain span.
- **Pie and donut.** Familiar, but `stack` already shows parts of a whole. Not researched further.
- **Heat map, box plot, bubble chart.** Under half of US adults have seen each (Rice).
- **Visual analogy** (a drawing that stands for a state). The best result in the 40-patient trial (83%), but each one must be
  designed for its subject, and generated drawings are out of scope.
- **Maps.** Out of the question's list; not researched.

## What wasn't verified

- Most papers were read as abstracts, through Europe PMC, Crossref or OpenAlex. Effect sizes, samples and exceptions in their full
  texts weren't checked.
- [McCrudden et al. 2007](https://doi.org/10.1016/j.cedpsych.2005.11.002) on cause diagrams: its publisher and university
  pages wouldn't open, so nothing above rests on it. A search summary says a diagram added to a text helped with cause and effect, and
  a diagram alone did as well as text alone.
- A search summary also described 92 students remembering a trend better later from a graph than from text. The paper wasn't found, so it isn't counted for
  the line chart.
- Rice et al. is a preprint.
- No study was found on visuals in chat apps, on read-aloud of visuals, or on drawing a guess on a chart.

## Questions this leaves for the Owner

1. **Does a flow that ends in facts belong in the brief?** It would reopen part of #79.
2. **Is the grid worth it beside `bars`?** The evidence says they're equal; the case is a deck card, where one chance is the whole point.
3. **Where do a scale's zones come from** when no source names them: no scale, or zones marked as Ludify's own judgment?
