# p14m.com design doctrine (v3, 2026-12)

The site is Peter Moses's front page and a suite of interactive tools for
digital logic and computer architecture (K-maps, adders, caches, floating
point, order books). Students arrive from search with a lab due; recruiters
arrive from a resume link. Both need the same thing: the tool or the fact,
readable in two seconds, with nothing between them and it.

This doctrine is the sibling of Breadmaxxer's (`DESIGN.md` there). It
borrows the grammar (one loud thing per screen, flat surfaces, roles not
values, sentence case, accent = action).

## The four laws

| law | the rule |
|---|---|
| **uniform** | one value per role. Shape: card 24, well 16, field 12; buttons, chips, segments and nav items are pills. Surfaces are told apart by tone, and borders only separate rows: page `--bg`, cards `--surface`, wells `--well`, selection `--select`. Hairlines only separate rows. Every value in `shared.css` is a token; a page never types a hex. |
| **breathable** | spacing on 4·8·12·16·24·32·48·64; cards pad 32 (20 on phones), page gutters 48 on tools, 24 on personal pages. A type role owns size, weight, leading, tracking, face and ink. A callsite picks a role, never a number. Text scales with the reader's browser font size (`body` is 100%), and no page scrolls sideways at 320px wide or at 200% text. |
| **mature** | the accent is the action colour. Amber fills the single primary button of a surface and the wordmark bit; amber ink draws focus rings, link underlines and accent text. Data (K-map groups, tag/index/offset, bid/ask, sign/exponent/mantissa) uses the six `--d*` hues. State (hit/miss, error, warning) uses the three semantic tokens. Nothing decorative wears the accent. |
| **polished** | sentence case everywhere. No tracked uppercase labels, no numbered section markers, no middle-dot metadata strings, no arrows appended to buttons, no monospace for labels. Mono is for data and code only; the serif is for names and reading, never a control. Nothing moves on load; everything moves only in answer to an action. |

## Colour

Notebook ground, amber action. Warm paper grounds, near-black warm ink,
and one accent: amber, the colour of an indicator LED and of gold pads on a
board. Amber is too light to read as text on paper, so it splits into two
roles: `--accent` is a fill only; `--accent-ink` is the same hue deep enough
for text, underlines and focus rings. Teal lives in the data hues. Light and
dark are both first-class; the page follows the system and the toggle
(`body.dark`, `localStorage.theme`) overrides it.

| role | light | dark | job |
|---|---|---|---|
| `--bg` | #F5F1E9 | #15130F | page ground |
| `--surface` | #FDFBF7 | #1E1B17 | cards, inputs |
| `--well` | #F0EBE1 | #29251F | inner wells, code, table heads |
| `--well-2` | #E6E0D4 | #332E27 | slider tracks, deeper wells |
| `--select` | #F2E7CE | #3A3328 | selected chip, segment, nav item |
| `--hover` | ink at 6% | ink at 7% | state layer |
| `--border` | #E2DBD0 | #36312A | row hairlines |
| `--border-soft` | #ECE6DC | #2A2620 | quieter hairlines |
| `--border-strong` | #8A8070 | #6E6457 | control outlines (3:1 on bg) |
| `--ink` | #1E1B17 | #F1EBDF | headings, values, body |
| `--ink-2` | #474037 | #CFC6B6 | secondary body, labels |
| `--muted` | #6B6358 | #A69D8E | captions, meta (the last legible step) |
| `--accent` | #E2A420 | #F2C14E | fill only: primary button, wordmark bit |
| `--accent-ink` | #7A5300 | #F2C14E | accent as text, link underline, focus ring |
| `--on-accent` | #1E1B17 | #15130F | text on an accent fill |
| `--success` `--error` `--warn` | #1B7038 #A83333 #A14310 | #6FCB8A #EE8C84 #F0A060 | state |
| `--d1`…`--d6` | #2B5CBD #744ABA #1F6E68 #A9395F #356F26 #8E5228 | #8FB0F0 #B39BE8 #6FC2B8 #F088AF #8BCB7A #D6A07C | data identity: blue violet teal rose green clay |

Every text role clears 4.5:1 on `--bg`, `--surface` and `--well` in both
modes, and ink, ink-2, muted and accent-ink also clear it on `--select`
(checked computationally on 2026-12-07; the light data and state hues were
darkened a step from the board values to pass on the well). Re-check when a
value moves. Washes (`--accent-wash`, `--d1-wash`…) are the same hues at
10–18% alpha. Legacy names (`--paper`, `--rule`, `--mant`, …) are aliases on
`body` in `shared.css` so page-level CSS keeps working. New code uses the
role names.

## Type

Three faces, all self-hosted latin subsets in `/fonts`:

- **Source Serif 4** (variable, 400–700, optical size): names and places:
  page and section names, the destinations in the tool drawer and the
  personal menu, and long reading text. Set at 500. It never sets a button,
  a label or a number.
- **DM Sans** (variable, 300–800, optical size): UI and body: controls, labels, rows,
  card titles, group labels and links in the navigation. Text tops out at 600.
- **JetBrains Mono** (variable, 300–700): data and code. Tabular figures on.
  Never a label, never a heading, never a button. A value standing alone
  is mono; a sentence is sans even when it carries numbers.

Preload only what the first screen needs (Source Serif 4 and DM Sans on
personal pages; add JetBrains Mono where code or data is above the fold).

| role | class | spec |
|---|---|---|
| display | `h1`, `.t-display` | Source Serif 4 500, clamp(2.125rem → 3rem), lh 1.05, ls −0.02em |
| headline | `h2`, `.t-headline` | Source Serif 4 500, 1.625rem, lh 1.15, ls −0.01em |
| title | `h3`, `.t-title`, `.result-label`, `.ob-card-title` | DM Sans 600, 1rem, lh 1.3 |
| body | `body`, `.t-body` | DM Sans 400, 1rem, lh 1.55 |
| lede | `.lede`, `.subtitle` | DM Sans 400, 1.125rem, ink-2 |
| label | `.lbl`, `.t-label` | DM Sans 500, 0.875rem, ink-2, sentence case |
| meta | `.t-meta` | DM Sans 400, 0.75rem, muted |
| data | `.t-data`, `.inp`, `pre.code`, tables of values | JetBrains Mono 400/500, tabular |

An `h2` that works as a card title or a rail label (`.result-label`,
`.ob-card-title`, `.learn-rail h2`) stays in DM Sans.

## Two rooms

**Personal pages** (`/`, `/tools/`, `/vokun/`, `/resume/`): `body.room`. A
slim sticky masthead: the name "Peter Moses" in Source Serif 4 with the amber
bit on the left, folding to "PM" once the page scrolls, and a hamburger on
the right at every width. The menu drops from the top like a blind (Projects,
Tools, Learn, Resume, Contact in Source Serif 4; then the sun/moon switch; then
GitHub, LinkedIn, Resume, Email).
Swipe it up, tap outside, press Esc or the X to tuck it away. One editorial column, 720px (`--col`), on the ground. Lists
are hairline rows (`.rows`, `.row-name`, `.row-text`), never a card per
item. Code sits in a well (`pre.code`). The portrait is a 60px circle and
never larger (the file is 180px). Page-specific styles live in
`styles.css`; the resume has a print stylesheet for one letter page.

**Tool workbench** (every tool and `/learn/`): `body.app`. The navigation
drawer on the left (264px) lists every tool grouped by topic (Logic,
Arithmetic, Memory, Markets), then a "Site links" switch (off by default,
remembered) that reveals All tools, Learn and Resume, and the sun/moon theme
switch. Below 1024px the drawer becomes the same top blind as the personal
menu, opened from a bar with PM left and the hamburger right. The
current page is a tonal pill. Below 1024px the drawer hides behind a Menu
button and slides over the page. Page order on a tool: h1 + one-sentence
lede → "How it works" disclosure → the tool layout (controls card left,
results right, one column below 960px) → footer.

**Front page**: the bio is the hero, one Source Serif 4 paragraph with a
smooth slider from "Keep it short" to "Sell me more" (five versions of the
same pitch in `lib/home.js`: the short end adds sentences, the long end
rewrites). A `</>` "Change view" icon in the header, beside the hamburger
(front page only), cycles the page between its normal look, `README.md` and
`peter.sv`. Contact is one line, an underlined Email
link and a copy icon; the address is joined in script only on click, never
in the page source.

**Scrollbars**: anything that scrolls inside a card keeps its scrollbar
inside the card, with the track inset 16px from rounded corners (Chrome and
Safari via `::-webkit-scrollbar`; Firefox gets a thin bar clipped by the
radius).

**Docked view** (`lib/dock.js`): a picture-in-picture copy of a tool's
output; drag by its head, resize by the corner grip (contents scale), arrow
keys move and Shift+arrows resize, double-click resets; remembered per page.

## Layout

- The tool's own output (the K-map grid, the book, the diagram) is the hero:
  it gets the most room and the largest type on the page.
- Cards never nest. Inside a card, a well (`--well` ground, radius 16, no
  border) separates a sub-region. A bordered box inside a card is a defect.
- Rows are hairline-separated, never boxed. Four boxed panels in a stack
  means the hierarchy is gone: merge or flatten.
- Footer: every tool linked once (crawl path), the site links, the copyright.

## Worked math

Anything a reader follows line by line (steps, derivations, long sums,
expressions with several terms, tables of terms) is set so the eye can run
down a column, the way Bits sets its working (`.step-grid`):

- **One item per row, aligned.** A multi-term result (an SOP, a sum of
  partial products, a chain of rewrites) puts each term on its own row in a
  grid: the operator (`+`, `=`, `⊕`, `→`) sits in its own narrow column at
  the left, terms are left-aligned in mono, numbers right-aligned with
  tabular figures. A term never splits across lines, and an operator never
  dangles at the end of a line.
- **Like goes under like.** Repeated rows (prime implicants, partial
  products, steps of a rewrite) share columns: the name, the bit pattern,
  any tag ("essential", "prime") and the values each get a column, so a tag
  lines up down the table instead of floating after text of varying width.
- **Read in the reader's order.** Variables and terms appear A to Z and in
  the order the reader wrote them; a nested result (`(B ⊕ C) ⊕ A`) is
  written flat when the operator allows it (`A ⊕ B ⊕ C`).
- **Narrow screens scroll the grid sideways** inside its own scroller; they
  never reflow it into a paragraph. Long labels in a tight control get a
  short form on phones (`Quine-McCluskey` → `QM`), with the full name kept
  in `aria-label`.
- A sentence that merely mentions a value stays a sentence. The rule is for
  working the reader has to follow, not for every formula.

## Explanations

Prose explains *why*; anything with a shape gets that shape instead:

- **Things compared on the same attributes** (RCA vs CLA vs carry select,
  write-through vs write-back, one-hot vs binary) are a table: one row per
  thing, one column per attribute. Not a paragraph per thing.
- **A sequence the reader performs** is a numbered list, one action per item.
- **A set of parallel items** (cases, rules, special values) is a list or a
  two-column definition list, with the key term first and bold once.
- **A paragraph carries one idea.** Past about four lines, split it or find
  the table hiding in it.
- **Draw only when a picture is the explanation** (a timeline, a bit field, a
  waveform). A chart that restates a sentence is noise.
- Keep it plain: no table for two items, no list for one, no nested lists,
  no decoration. The site's tables (`.how-table`, hairline rows) and lists
  are the only shapes needed.

## Controls

- Primary (`.btn-go`): accent pill, 44px tall, `--on-accent` text, 600,
  verb + object copy ("Generate map", "Compute sum"). One per surface.
- Toggles (`.btn-t`) are filter chips: hairline pill; on (`.on`) is a
  `--select` fill with a check mark. Segmented controls (`.mode-selector`)
  are a hairline pill split by dividers; the selected segment is a
  `--select` fill in 600 weight. Selected is never accent.
- Checkboxes and radios: 20px, 2px ink-2 outline, ink fill with a check when
  on. Sliders: 8px track filled in ink up to the value, a 6px bar handle.
- Inputs (`.inp`): surface fill, hairline, radius 12, 48px tall; focus turns
  the border accent-ink with no glow.
- New features may carry a "New" pill through a date (`data-new-until`,
  filled in by `lib/site.js`), used sparingly and removed once a feature is
  settled. Never turn a "New" badge into a dot inside a segmented control:
  the amber indicator dot belongs exclusively to the wordmark (`PM ▪`).
- Hover = a state layer (`--hover`); press = scale 0.97.
- Focus visible on keyboard: 2px accent-ink ring, 2px offset.

## Tool interaction and flow

A classmate should be able to open any tool and use it end to end without
wondering what to type or what just happened:

- **Keep the user in their flow.** Put editing and creation right where the
  reader is already looking: click a state or transition on a diagram to
  configure or reroute it in a contextual popover; add states or variables
  inline with the same `+` icon button (`.var-icon-btn`) used in Bits; dock
  the output (`lib/dock.js`) while reading long steps; hide unrelated cards
  during practice (`data-quiz-hide`). Never force a trip to another panel
  just to rename one item or change one wire.
- **Placeholders, not mystery pre-fills.** Tools open ready for the reader's
  own input with descriptive `placeholder` examples and one-click example
  chips rather than pre-filled arbitrary numbers in blank fields. Pre-fill
  only when the reader picked an example, clicked a preset, or arrived via
  URL parameters. Never add phantom state on creation (adding a blank state
  adds a state, not an unasked-for self-loop).
- **Show how, never just the answer.** Every converter, minimizer or
  calculator pairs its result with aligned, scannable working (`.step-grid`
  or numbered derivation steps) so the reader can reproduce the answer by
  hand.
- **Visual continuity in step-based simulators.** Every claim in a step's
  explanation must be visible on screen in the same frame. Show incoming
  orders crossing the book, keep consumed price levels visible on their fill
  frame before removing them, show evicted tags and LRU/FIFO order directly
  in cache rows, keep step highlights pinned until the next step (never
  erase them on a short timer while the reader is still reading), and drop
  zero-change filler frames.
- **Opt-in quizzes, never gates.** Prediction games ("Call the race",
  "Predict each fill", "Call hit or miss") are opt-in rather than blocking
  normal runs by default; when turned on, playback pauses cleanly at each
  decision point instead of running past it.
- **Complete Reset.** Pressing Reset returns a tool to its clean opening
  state: stopping playback, clearing active scenarios/presets/quizzes,
  resetting alternate input modes (such as truth-table mode), and clearing
  saved session or query state. `watchReset` watches every user-changeable
  control, not just text fields.
- **Compose complementary overlays.** Modes that share the same model
  (such as CircuitGen's unit-delay Simulate and Longest path) should toggle
  independently and compose rather than forcing mutually exclusive tabs.
- **Equal input modes, equal capabilities.** When a tool presents peer input
  modes in a segmented control (such as Expression vs. Truth table in
  CircuitGen or Expression / Truth table / Minterms / Maxterms in K-Map),
  analysis and drawing controls that depend on the underlying function (like
  XOR/SOP gate switching or "View circuit") must work across every peer mode,
  and switching modes should carry the current function over rather than
  dropping the reader onto a blank form.
- **One source of truth.** Logic, parsers, editors or UI widgets shared by
  two or more pages live in `/lib/` and `shared.css` rather than being
  copied into inline `<script>` or `<style>` blocks.

## Motion

Material easing: `--ease-out: cubic-bezier(0.2, 0, 0, 1)` for state changes,
`--ease-emph-decel: cubic-bezier(0.05, 0.7, 0.1, 1)` for things entering;
quick 160ms, smooth 280ms. Nothing moves on page load. Motion answers an
action: the drawer slides, a disclosure unfolds, a pressed control dips. No
staggered reveals, no fade-ups per section, no hover transforms on cards.
`prefers-reduced-motion` gets the settled state instantly.

## Copy

Sentence case. Plain verbs. Labels name the user's job ("Boolean
expression", "Don't-care terms"), not the system's. No em dashes in
user-facing copy; use a colon, comma or full stop. Errors say what happened
and what to do. Empty states say the next move ("Load a pattern to fill the
queue").

## SEO contract (every page)

`<title>` under 60 characters, name first; `meta description` 120–155
characters that says what the tool does; `link rel=canonical`; Open Graph
and Twitter card with `/og/<page>.png`; `theme-color` for both schemes
(#F5F1E9 / #15130F);
JSON-LD (`WebApplication` for tools, `Person` + `WebSite` on the front page,
`CollectionPage` on `/tools/`, `SoftwareApplication` on project pages,
`ProfilePage` on the resume, `LearningResource` on learn topics); one `h1`; landmarks (`header`, `nav`,
`main`, `footer`); a skip link. Learn topics are static pages under
`/learn/<id>/` so each is indexable; the hash router keeps working for
in-app navigation.

## No build step, and the math is tested

The site is plain HTML, CSS and JavaScript served as written: no framework,
no bundler, no npm dependencies. GitHub Pages could publish a build, so this
is a choice, kept because nothing can rot (a page written today runs
untouched in years), pages load with nothing extra to fetch, and anyone can
view source and read the real code behind a tool on a learning site. The
only generators are small Node scripts whose output is committed
(`scripts/build-learn.mjs` after editing `learn/app.js`).

What a build would buy, tests, does not need one: `node tests/run.mjs` loads
each tool's live code into Node and checks it against an independent
reference (`--full` runs the exhaustive versions). Run it before pushing a
change to a tool's logic, and add a case for every bug fixed.

Simulators show what the hardware does, the way mainstream textbooks teach
it (Patterson & Hennessy, Harris & Harris, Weste & Harris, Hamacher,
Parhami): each lane computes its own values through its datapath, and a
value appears when it would settle under the page's stated delay model.
Where a niche source disagrees with the mainstream, the mainstream wins.

## Review-only rules (no grep can hold these)

- **Hierarchy**: read the page top to bottom and name each element's rung.
  Two adjacent elements on the same rung means one is wrong.
- **One focal point**: squint. If nothing wins, the surface has no hero.
- **Nothing moving** on first paint.
- **Re-art-direct at 400px**: a layout that merely wrapped is not designed.
- **Preserve character**: "too faint" means tune, never swap.
- **Say the label aloud** to someone doing the task.

## Do / don't

Do pull every value from a token. Do lead a tool with its controls and give its output the most room. Do
make the primary button say what will happen. Do check both themes and both
widths before calling a page done.

Don't frame a surface with a heavy border; use tone. Don't put a border on
a box inside a card. Don't use uppercase tracking, numbered eyebrows, middle dots, arrows
in buttons, gradient text, side-stripe borders, or a card grid of identical
boxes. Don't animate on scroll. Don't use the accent for data, and don't set amber (`--accent`) as text on a light ground; use `--accent-ink`.
