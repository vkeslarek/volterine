# The interface: a review before 0.1.0

**What this is**: the whole interface looked at as a designer of engineering tools would, after the owner walked
the package of 0.1.0 and said that the functionality is right and the interface needs a complete review. Nothing is
repaired here. `tasks.md` turns every finding of section 2 into work for one pass, on top of `fix/walk-finds`.

**On**: `main` at `1f539c3`, the browser shell driven by a headless Chrome, light and dark, at 1360 x 860, 1100 x 700
and 1920 x 1080. The desktop window was not opened (section 7). Circuits drawn for this: an RC filter with a pulse
source (run in eight analyses, fast, and live), and a sheet of nine unconnected parts (NMOS, PWM, From table,
Counter, Truth table, ROM, State machine, Sum, DC motor) for the properties and for a refused run. The before
pictures are kept outside the repository; a finding names its picture in brackets.

**Not reopened** (decided by the owner): the logo alone at the left of the top bar; no Fast button on the bar; Live
beside Run, becoming Stop, with its scope in the bottom area; a tab for each run; uniform fields and fonts; zoom and
Results that look like buttons; the colours of the palette and of the icons.

**How the findings are sorted** (the owner asked for one pass): section 2 holds everything that enters now, shared
rules first and then surface by surface; section 3 holds what needs the owner's word, each with a recommendation,
and no task waits for it; section 4 names what is left out because it is a new feature or belongs to 0.2.

## 1. What is good and must stay

- **The colours.** Warm paper and ink, one accent, the same in light and dark; dark is not an afterthought: every
  surface read as well dark as light. Wire types have their own inks and the legend of the palette says which.
- **Three faces with three jobs**: Space Grotesk for titles, Plex Sans for words, Plex Mono for values. A value in a
  field, on the sheet and in a readout is in the same face, so a number is recognised as a number everywhere.
- **The sheet.** Quiet dotted grid, symbols in one stroke, name in ink and value in grey, selection in the accent,
  open pins ringed. It reads as a schematic and not as a diagram tool.
- **The layout at three sizes.** Nothing overlaps or is lost at 1100 x 700; at 1920 the side panels keep their width
  and the sheet takes the room. The top bar fits at 1100 with every word.
- **The focus ring** (2 px accent, 1 px off) is the same on every control and is seen in both themes.
- **Properties**: title, kind, name, then fields with the simulator's own short name at the right in grey mono. The
  short names (`r`, `vto`, `kp`) are what an engineer searches a model card for: they stay.
- **The run dialog's shape**: the analyses at the left, the fields of the one in view at the right, what is known
  before the run said in the dialog with the button that mends it ("Use V1 as the stimulus, 1 V").
- **Empty and failed states say what to do**: "Click a wire of the drawing to see it here", the note of an operating
  point at rest with a link to the source, each fault with the way to its part.
- **The status bar**: problems at the left, Results, the pointer and the zoom at the right; quiet until judged.
- **The context menu**: plain rows, the key at the right in grey mono.

## 2. Findings that enter 0.1.0

Each: where, what is wrong, why it matters, the change. Sizes: **S** up to about 150 lines, **M** up to about 500.

### 2.1 Shared rules: scale, controls, colour

| # | Where | What is wrong, and why it matters | The change |
| --- | --- | --- | --- |
| U01 | Every control | **Eight heights for one thing.** Buttons and fields are 29, 27, 25, 24, 22, 21, 20 and 17 px tall: a top-bar button with a word is 29 and one with only an icon is 25; a field is 27 and the button beside it 29 or 30 ("+ Row" beside "From a file"); the results head has 24, its tool row 22, a plot's head 20, the scope 21 and 22. Rows of controls do not line up and the eye reads it as unfinished. | Two heights, as tokens, for buttons, fields and choices alike: `--control: 28px` (top bar, panels, dialogs) and `--control-compact: 22px` (results head, tool rows, plot heads, legends, readings, scope, cells of a grid, status bar). `--field` and `--field-compact` go. A button with only an icon is a square of its height (28 x 28 or 22 x 22; today 41 x 25). The only smaller buttons are the three of an axis (17 px), which stay. |
| U02 | Buttons and fields | **Two corner radii side by side**: a button has 8 px, a field 6 px, and they stand together in every form ("fx" and "Add", a grid and "+ Row", the scope). | `--radius: 6px` for every control (button, field, choice, tab, cell); `--radius-surface: 8px` for what holds controls (dialog, menu, popover, card, note). The lone 3 px and 4 px values become one of the two, the swatches aside. |
| U03 | Type | **Sizes off the scale**: 9.5 and 10.5 px in the palette, 10 px in the legend's side mark, beside 11, 12, 13, 15. The 9.5 px description of a part in a search is under what reads comfortably. | One scale as tokens: `--text-small: 11px` (section headings, ticks, keys, the palette's names and descriptions, the side mark), `--text: 12px` (labels, hints, compact rows, tables), `--text-body: 13px` (body and buttons), `--text-title: 15px`. No other size in `theme.css` but the welcome's 44 px and the sheet's own units. |
| U04 | Spacing | Paddings and gaps written as raw 1, 2, 3, 5 and 6 px in about twenty rules, beside the tokens. | `--s0: 2px` joins `--s1` to `--s4`; every padding, gap and margin of `theme.css` is a token or 0 (a 1 px border is not spacing). The rows of the scope panel and of the readings get `--s1` between controls and `--s2` between rows. |
| U05 | "One of several is chosen" | **Four looks for one meaning.** The values switch and Precise/Fast: soft accent with an accent border. The analyses of the run dialog: a grey pill. `.segmented`: white on grey. A pressed tool: soft accent with accent words and no border. The front result tab: soft accent with border. | One look: background `--accent-soft`, border `--accent`, words `--fg`, weight 600. It applies to `aria-pressed="true"`, `aria-checked="true"` and `aria-selected="true"` of buttons, to the front tab and to the chosen analysis. The grey pill and the white-on-grey segment go. |
| U06 | Pressed tools, "Results" | The words of a pressed tool are accent on soft accent: about 4.3 to 1 in light, under the 4.5 the project holds its wires to. | With U05 the words are `--fg`; the icon may stay accent. |
| U07 | The fast badge | "Fast · 1 µs" in the results head looks exactly like the front tab beside it (same fill, border and shape): a state reads as a second chosen tab [81-fast-panel]. | A badge is not a choice: no fill, border and words `--warn`, an info icon after the words, radius of a control. One class `.badge` for it. |
| U08 | Menus and popovers | **They do not close.** The menu of a result tab (right click) closes only when the pointer leaves it, so one opened and not entered stays over the plot through a change of tab, a run and the whole-window view [72-live-two, 73-live-full]. "Export", the fast panel and "Add plot" stay open after Escape and after a click elsewhere. | One rule, in one hook, for the context menu, the tab menu, Export, the fast panel, the axis editor and the opened "Add plot": Escape closes, a pointer-down outside closes, a second press of its button closes, and choosing an entry closes. `onPointerLeave` is not a way to close. |
| U09 | Menus | "Export" opens a column of four bordered buttons and a tick; the context menu is plain rows. Two looks for a list of commands. | Every menu is the `.menu` of the context menu: rows of `--control` height, no border, soft accent on hover, key or note at the right. Export's entries become rows; "Light colours" is a ticked row at the top. |
| U10 | Popovers | The fast panel asks for `var(--shadow)`, which is defined nowhere, so it lies flat on the plot with only a hairline; menus and the axis editor have a shadow of their own. | `--shadow: 0 6px 20px var(--shade)` as a token; menu, popover, axis editor and fast panel use it; the dialog keeps its larger one as `--shadow-dialog`. |
| U11 | Disclosures | Three looks for "open this": the palette's groups (chevron, bold), "All parameters (13)" (chevron, bold), and "More" of the run dialog (the engine's own black triangle, grey). The triangle is drawn by the engine and differs in WebKitGTK. | One disclosure: a `ChevronRight` of 14 px that turns when open, words in `--text` weight 600; `summary` loses the engine's marker (`list-style: none` and `::-webkit-details-marker { display: none }`). |
| U12 | Ticks | Checkboxes are the engine's: blue in Chrome, the system's look in WebKitGTK, in an interface where nothing else is blue [m-run-a, m-run-e]. | Drawn by the page: `appearance: none`, 14 x 14 px, radius 3 px, border 1 px `--muted`; ticked: fill `--accent` and a mark in `--on-accent`; the focus ring of every control. One rule for every `input[type="checkbox"]`. |
| U13 | Scrollbars | The engine's own: in Chrome 15 px wide with arrows, pushing every field of Properties 15 px to the left when a long part is chosen [06 beside 07]; in WebKitGTK thin overlays. What the tests see is not what the user sees. | Drawn by the page with `::-webkit-scrollbar` (both engines take it; `scrollbar-width` and `scrollbar-color` are not set, for Chrome would then ignore the first): 8 px, thumb `--line` and `--muted` when pointed at, radius 4 px, no arrows, no track. `scrollbar-gutter: stable` on `.properties-body` and `.palette-scroll`, so that nothing shifts. |
| U14 | The progress bar | `<progress>` is the engine's own shape (a thick rounded bar in Chrome, another in WebKitGTK) [30-run-compiling]. | Drawn by the page: 4 px tall, radius 2 px, ground `--line`, value `--accent`; a run with no share yet shows a band that moves. An element of its own with `role="progressbar"` if the pseudo-elements of the two engines cannot be made alike. |
| U15 | The search fields | The cross that empties a search is the engine's (blue in Chrome) [m-search]. | `::-webkit-search-cancel-button` hidden; a button of the page with the `X` icon, `--muted`, shown when the field holds words, for the three searches. |

### 2.2 Words

| # | Where | What is wrong | The change |
| --- | --- | --- | --- |
| U16 | Labels of fields | **Two cases.** Properties and half of the run dialog write "Input source", "From (Hz)", "Points per decade"; the other half and three more forms write "sweep", "from", "to", "step", "temperature (°C)", "from (Hz)", "points / decade", "largest step (s)", "smallest detail (s)", "name" (New project), "from", "to", "logarithmic" (axis), "wrap phase" (legend). One dialog shows both at once [m-run-c]. | Every label starts with a capital and is otherwise lower case. The same thing has one name: "Points per decade" (not "points / decade"). "simulate for: stop time (s)" becomes "Stop time (s)". The tests that find a field by its label change with it. |
| U17 | Table heads | "signal", "value" (operating point) in lower case; "Kind", "Quantity" elsewhere; "Param" and "per unit of the param" where every other place says "parameter". | Capital first; "Parameter", "Derivative (per unit of the parameter)". |
| U18 | Messages | **Backticks are shown as written**: "terminal \`u[0]\` is not connected", "(\`acmag\`)", "\`R1.p\` is a net: write \`v(R1.p)\`" in the status bar, the problems list, the faults of a run, the notes of the run dialog and the fault of an expression. They are marks of a markup nobody renders. | One component writes a sentence: a stretch between backticks is set in `--font-mono` with no ticks; where only text can stand (a `title`, the status bar's one line) the ticks are dropped. Every sentence that comes from the core passes through it. |
| U19 | A choice with a default | "Between points: default TimeBetween::Linear", "After the end: default TimeAfter::Hold": the language's own name of a type [12-prop-table-2]. | The entry of the default is the title of the choice it stands for, then "(default)": "Linear (default)", "Hold (default)". A `Type::Variant` is never shown. One rule in `ParamField`, for every choice. |
| U20 | An empty field | Some empty fields say their default as a placeholder ("0.0", "chosen by the simulator"), some say it in a line under the field ("Default: 10 µs, a hundredth of the run"), most say nothing (NMOS: "Body effect", "Surface potential"; "Parallel copies"). | An empty field always has a placeholder: its default written as a quantity when the reflection gives one, the run dialog's computed default ("10 µs, a hundredth of the run"), else "model default". The lines "Default: …" under the field go. |
| U21 | First run | "Preparing the simulator, once (about 20 s)… 1.8 s" and beside it "The first run of a new set of parts compiles them; this can take a minute.": two estimates in one line. | "Compiling these parts, the first time only… 1.8 s". The second sentence becomes the `title` of the first: "Later runs with the same parts start at once." |
| U22 | Results head | "1 result · 7.9 kB" stands in every head: nobody reads a size on disk while reading a curve, and it is already in the tab's `title`. "t = 1 ms" stands on results that have no time (noise, poles, sensitivity) [m-tabs-b]. | The count and size leave the line (they stay in the title of the tab and in Settings). The clock shows for a transient or live result and while a run goes, not otherwise. |
| U23 | Small words | "No part answers this." · "1 rows" in a tab's title · "V I" in the values switch · "Export CSV" in three tables | "No part found." · "1 row" (one rule for every count) · "V + I" · "Export" (U37) |
| U24 | The fast panel | Five bullets of long sentences, two of them lists inside a sentence ("What holds: …; …; …") [81-fast-panel]. | A title "What this fast run did not check"; the three counts as lines; then two short lists under "Holds" and "May be off", one item a line, the same words. The run dialog's sentence under "Smallest detail" is cut to the second list's first two items and "see the result's Fast mark for the rest". |

### 2.3 Start page, top bar, status bar, dialogs

| # | Where | What is wrong | The change |
| --- | --- | --- | --- |
| U25 | Start page | With no project, an empty strip of tabs (34 px and a line) lies over the welcome, the palette and the five supplies look ready and the six quick buttons too [01-start]. | No tab strip without a tab. The palette's entries and the supply row are off as the top bar's tools are (`disabled`, 0.4), the search aside. |
| U26 | Context menu of a part | Delete stands between Duplicate and Copy [10-context-menu]. | Order: Copy, Duplicate; a rule; Turn left, Turn right, Flip left to right, Flip top to bottom; a rule; Delete. `.menu` gets a 1 px `--line` rule with `--s1` above and under. |
| U27 | Run dialog | **It changes size and shape with every analysis**: about 410 px tall for an operating point, 570 for noise, and Run and "Check only" move with it; choosing "Periodic steady state" makes the list bolder and wider and shifts every field 5 px [m-run-a to m-run-e]. | The list has a fixed width (184 px); the fields' column a least height that holds the tallest analysis with "More" shut (320 px) and scrolls beyond; the row of Run stays at the foot. |
| U28 | Run dialog | Four analyses open with a sentence that says what they give; operating point, DC sweep, AC and transient have none. | Each of the ten has one. Operating point: "The DC voltages and currents, every source at its value at t = 0." DC sweep: "The DC values while one source is stepped." AC: "The small-signal response over frequency." Transient: "The circuit over time." |
| U29 | Run dialog | **The order of the column differs**: temperature is the only field (operating point), after the warning (AC), under "More" (transient), after "More" (noise); a warning stands between two fields; "Place a port" touches "More" [m-run-b, m-run-c]. | One order for every analysis: the sentence; the notes and their mending button; the fields of the analysis; "More", which holds the seldom used fields, temperature the last of them, then "Records". Children of the column are `--s3` apart. |
| U30 | Run dialog | Precise/Fast floats at the height of a label, beside "Stop time" [m-run-b]. Each row is a tick and a name, and nothing says that the tick chooses what runs and the name what is shown. | It is a field: the label "Accuracy" over the two buttons, in the grid. Over the list, in `--text` `--muted`: "Tick what runs. Click a name for its settings." |
| U31 | Faults of a run | **Twenty-five faults in a box of 120 px over 300 px of nothing**, two lines for each: the sentence, then "Show" and a button [92-refused-run]. | With no result to show, the faults take the whole area. One line a fault: the sentence, with the name of its part as the link that shows it (no "Show" line). The same row as the problems list of Properties (U34). |
| U32 | Flag of a fault on the sheet | The broken red frame is drawn through the names and values of the parts it marks ("U1", "20 kHz", "4 bits") and is 2 px thick [92-refused-run]. | The frame goes around the body and its lettering (the union of both, 0.4 step clear), 1.5 px. |
| U33 | Axis editor | Opened on a plot of the default height, its "Set" and "Cancel" are cut off by the bottom of the area [m-res-b]. | Placed by the page where the window holds it whole, as the fast panel is. |

### 2.4 Palette and Properties

| # | Where | What is wrong | The change |
| --- | --- | --- | --- |
| U34 | Problems list | Every sentence in red and every offer ("Place Constant on B2.u[0]") in the accent, which in light is nearly the same hue: the mend does not stand apart from the fault, and a column of twenty red sentences shouts [90-problems-list]. | The sentence in `--fg` with a `CircleAlert` in `--error` before it; the offer a compact button under it ("Place Constant"), the terminal already being in the sentence. |
| U35 | Properties | "Properties", the kind and the name scroll away with the fields: deep in a MOSFET nothing says what is being edited [12-prop-fsm]. The help of a part is up to nine lines before the first field [12-prop-table]. | The title, the kind and the name stay at the top; the rest scrolls. The help shows three lines and a "More" that opens it, shut again for each part chosen. |

### 2.5 Results: head, tabs, plots, tables

| # | Where | What is wrong | The change |
| --- | --- | --- | --- |
| U36 | Result tabs | **With eight results the row gets the engine's scrollbar under it**, the head grows by its height over the palette, and the front tab can be out of sight: a live run's own tab was not to be seen while its scope showed [62-many-done, 72-live-two]. | The head is always one row. Tabs shrink to no less than 9 characters with an ellipsis before the row scrolls; the row scrolls by the wheel and shows no bar; the tab in front is brought into sight whenever it changes. |
| U37 | Tables of an analysis | **A table is stretched over the whole area**: "Output resistance", then "1 k" 700 px away, then "Ω" 600 px further; three columns of a transient over 1 180 px [m-tabs-b, 49-table]. "Export CSV" is words with no border at the table's corner, where a plot has "Export" with its icon at the right of the tool row. | A table is as wide as its content (`width: max-content`, columns `--s4` apart, at most the area), at the left. A number and its unit are one cell. Export is one button, "Export" with the `Download` icon, at the right end of the row above the content, for plots and tables alike. |
| U38 | Time and frequency axis | Ticks are "0.2m", "1.0m", "100k" with no unit, while the readings say "226.2 µs" and the scope "200 µs" [31, 62]. | The ticks of the horizontal axis are written by the writer of quantities, as the scope's are: "200 µs", "1 ms", "100 kHz"; no trailing ".0". The vertical axis keeps its numbers and its unit at the top. |
| U39 | Expression | "+ Expression" opens its field inside the plot's head, which pushes the legend to a second line and the fault to a third, and takes that height from the curves [m-res-a]. | The field opens as a popover under the button (U08, U10), with its fault inside it. The head stays one line. |
| U40 | Whole window | F4 with "AC 1" in front shows the transient's plot first and the AC plot third, below the fold [64-ac-full]. | The plots of the tab in front come into sight when the area goes over the whole window, as they do when a tab is pressed. (Whether the others should show at all is C1.) |

### 2.6 Live and the scope

| # | Where | What is wrong | The change |
| --- | --- | --- | --- |
| U41 | The screen | **The scope and the plot look like two programs**: the screen has a frame in full ink and its trigger level is a dotted band 6 px thick across the curve; the plot has light grid lines and no frame [72-live-two]. | The screen takes the plot's look: grid `--grid` at 1 px, frame `--line`, time ticks in `--text-small` mono `--muted`. The level is a 1 px broken line in `--muted` with an unseen band of 7 px to take it by. Channel values at the left stay in the channel's colour. |
| U42 | The panel | Controls with no word saying what they set, wrapped where the line ends: "- 200 µs/div + Auto-set Hold / Single ‹ › / rising triggered". The minus and plus are typed characters where the zoom has icons. | Rows with a label each, in a grid of two columns (label 64 px, `--muted`): **Time** [− 200 µs/div +] [Auto-set]; **Screen** [Hold] [Single] [‹] [›]; **Trigger** [rising] and its state; **Channels** one row each; [+ Channel]. `Minus` and `Plus` icons as the zoom has. Panel 260 px wide. |

## 3. For the owner to decide

No task waits for these.

| # | Question | Recommendation |
| --- | --- | --- |
| C1 | Over the whole window the area shows the plots of every result, one under another, whatever tab is in front. Should it show only the plots of the tab in front? | **Yes.** A tab for each run was decided; a second arrangement that ignores the tabs contradicts it. Small: the same rule that chooses what the docked area shows. |
| C2 | "Potentiometer" breaks as "Potentiomet / er", second entry of the first group; three more break inside a word (Demultiplexer, Trigonometric, Temperature). Widen the palette from 236 to 264 px (with U13's thin bar), keeping three columns? | **Yes, 264 px**, which holds the longest word at U03's 11 px. The sheet keeps 564 px at a window of 1100. The other way, shortening names in the catalog, changes what the search and Properties say. |
| C3 | In light, the red of an error (`#b3261e`) and the accent (`#b04f1c`) are about 17° of hue apart; a selected part and a flagged part are told by shape alone. Move the red away from the accent (about `#a8123e` light, `#ff7a9c` dark)? | **Yes.** It is one token and it is the only place where the palette fails its own rule of colour with meaning. The palette was decided, so it is asked and not done. |

## 4. Left out, and why

- One undo for sheet and plots, stacked plots with the board as a choice: `polish` G7, decided "after the release".
- Side panels that fold or resize, a workspace that docks: 0.2.
- Values and wire colours on the sheet while running, touching the circuit during Live: later releases.
- Tooltips drawn by the page in place of the engine's `title`: a new component; the titles read well as they are.
- Drawing by keyboard alone; a part chosen from the keyboard put down with a key: a feature (`polish` section 5).
- A logo, a licence line and a link to the notice in About: new content.

## 5. Where the system's window may differ from Chrome

The page is only ever tested in a headless Chrome; the user sees WebKitGTK. `fix/walk-finds` already draws every
choice (`select`) and search field itself. What is left:

| Control | Where | In WebKitGTK | Answer |
| --- | --- | --- | --- |
| Checkbox | run dialog (ten analyses, sensitivity's values), axis editor, "wrap phase", "Light colours" | the system's look and colour | U12 |
| The list a choice opens | every `select` (eight components) | a GTK menu in the system's font and colours; cannot be styled | accepted; the face is ours |
| Disclosure triangle | "More" of the run dialog, crash report, the faults' detail | another shape and place | U11 |
| Progress bar | the run slot | another shape | U14 |
| Scrollbars | palette, Properties, result tabs, tables, readings, faults, folder list, dialogs | thin overlays that take no width; Chrome's take 15 px | U13 |
| Cancel cross of a search | palette, signals, measures | another glyph or none | U15 |
| Tooltips (`title`) | every button with only an icon; long ones on the plot tools | the system's tooltip, its own delay and width | accepted (section 4) |
| File and folder dialogs, the question on closing the window | Export, "From a file", close with changes | GTK dialogs of `tauri-plugin-dialog`, never seen in Chrome | accepted; to be looked at once by hand |
| Dragging a legend entry (`draggable`) | plot legends | the drag picture and when `dragover` fires differ | to be tried once by hand |
| Text under one unit of size | everything lettered on the sheet (0.7 to 0.95 px in the sheet's units, scaled) | an engine with a least font size would draw it large; the walk showed it right | no change; named so that a change of engine setting is suspected first |
| Dates | titles of result tabs (`toLocaleString`) | the system's order of day and month | accepted |

A browser test cannot see WebKitGTK. What it can hold is that no control is left to the engine: U12 to U15 are
checked by reading `appearance` and the scrollbar's width in Chrome, and the release walk looks at the same list in
the real window once.

## 6. Seen beside the interface

**A live run of the RC filter fails after a few seconds, every time**, precise or fast: "the transient ended with
the last step at 9.066000000000413e0, before its stop at 9.066000000000415e0" (default "Pulse voltage", 1 kΩ, 1 µF,
one channel). The two instants are one unit of the last place apart. It is not a matter of looks and is not in
`tasks.md`; it wants its own repair before 0.1.0. The sentence itself shows what U18 does not reach: numbers of the
simulator written as `9.066000000000413e0` where the page writes "9.066 s".

## 7. What was not looked at

- The desktop window: it was not to be opened. Everything of section 5 is from reading the code and from what the
  two engines are known to do.
- The recovery question, the crash line and the question on closing a changed project: read in the source, not seen
  (the run saves the project, so the question did not come).
- Plots with a current beside a voltage, the histogram, scatter, Smith and reflection charts; a marker (the press
  left none in my drive).
- A live run while it goes: it failed within three seconds each time (section 6); the scope was seen stopped.
- Tooltips: read as text, not seen drawn.
- The microcontroller parts and what is not in 0.1.0.
