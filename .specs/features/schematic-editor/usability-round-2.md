# Schematic Editor: usability, round 2

**For**: whoever implements the corrections. **Scope**: how the editor feels under the hand of an engineer who draws many small
circuits and knows KiCad, LTspice and QUCS-S. No new analysis, plot or part. Sections 1 and 2 design the user's six points of
28 December so that nothing is left to decide; section 3 lists what a reading of the whole front end and runs of the browser
shell in Chrome found. **seen** means reproduced in the running app, **read** means followed in the code only. The native
window (WebKitGTK) was not driven: what may differ there is marked.

The measure is the user's: "a wire is a connection, not an element", "moving a wire is for tidying up", "dragging a ground that
is connected must stretch the wire with it, and probes too".

## 1. Moving: what happens to the wires

Today `Moving` draws every path that ends on a moved terminal again from nothing (`Moving.ts:305`), and slides grounds along
the new path in proportion (`:287`). Seen: a loop tidied by hand, its source dragged one step, collapses to the shortest path
and its ground walks to another wire; dragging back does not restore it.

**Words.** A *mark* is a ground, a label (a supply is one) or a voltage probe. An *anchor* is a point by which something that
moves is connected: each terminal of a moving part and the point of a moving mark. For the time of a move the wires are cut at
every terminal, mark, junction, corner and free end; a *piece* is one straight wire between two of these. Something *stays*
when it is not selected.

**M1. From the press.** Each place of the pointer is worked out from the drawing as it was when the button went down, never
from the preview before. The way the pointer took does not matter, and back at the start the drawing is the same.

**M2. Carried.** Cut the wiring at the anchors. A group of joined pieces that touches an anchor and no terminal or mark that
stays goes with the selection as it is: the wires between two selected parts, a stub that hangs from a moved part. A group that
touches no terminal and no mark at all goes only when one of its pieces is selected.

**M3. Stays.** Every other piece keeps its place, but those M4 and M5 name. No path is searched for.

**M4. Stretch.** At an anchor where exactly one staying piece ends, and nothing else that stays is there: the end of that
piece goes with the anchor. Along the piece, it grows or shrinks, and past its far end comes out on the other side. Across it,
the piece
slides whole, and at its far end: the one wire that meets it at a corner grows or shrinks; if the far end is held by anything
else (a terminal, a mark, a junction, a wire in line), a new piece joins the old far end to the new one, and melts into a wire
in line with it, so a tap slides along its rail; a free end just slides.

**M5. Lead.** At an anchor that sits on something that stays in any other way (on the middle of a wire, at a corner or
junction, on another terminal or on a mark): nothing that stays moves, and a new wire runs from the old place to the new,
straight or with one corner. The leg at the moved end runs along the anchor's axis (for a terminal the axis from the part's
origin to it, level when equal; for a mark upright) when that corner is clean by the router's one-corner test; else the other
corner; when neither is clean the first is used and M7 judges it.

**M6. Marks.** A moving mark is an anchor like a terminal: a ground dragged off its wire grows a wire (M4 or M5), and so do a
supply and a voltage probe. A mark that stays holds its point. A current probe is read at a terminal and goes where its part
goes; a drag of it alone moves nothing, shows the refused cursor and the hint "A current probe stays on its terminal".

**M7. Nets.** After M2 to M5 the wires are put in normal form and the net of every terminal and every mark is compared with
before. One difference is allowed: a join where an anchor now lies on a terminal, mark or wire that stayed, which the preview
shows as a filled dot before release. Any other difference (a stretched piece along a wire of another net, through a terminal)
refuses the place: the drag keeps the last place that was allowed, as the slide of a wire already does, with the refused cursor
and a hint; release drops there. A turn or flip by key that is refused says so in the status line, as today. No drag parts a
net.

**M8. Turn and flip** follow M2 to M7 with the turn in place of the shift. The pivot is the origin of the selected part nearest
the middle of the selection (the name breaks a tie; with no part, the nearest mark): four turns or two flips of an unconnected
selection give the first drawing. Seen today: two parts turned four times end two steps to the right (`Moving.ts:71`).

**M9. A piece of wire dragged** is tidied as today (`Sliding`), by the far-end rule of M4 at both ends; grounds, labels and
probes on the piece ride with it. Seen today: a wire slid from under a ground leaves the ground on nothing, and the status
says "No problems" (D2).

**M10. Duplicate, paste, delete.** A copy adds and stretches nothing; where its anchors land, M7's join holds. Delete stays as
it is: a part takes the ends that hung from it up to the next terminal, mark or junction; a piece of wire cuts there.

```
(a) the user's loop                   along: V1 one down           across: V1 one left
  ┌───────R1───┐                      ┌───────R1───┐              ┌────────R1───┐
  │            │                      │            │              │             │
 (V1)          │                      │            │             (V1)           │
  │            │                     (V1)          │              │             │
  └────────────┤                      └────────────┤              └─────────────┤
              GND                                 GND                          GND
  along, one upright piece grew and the other shrank; across, both slid with the terminals and the level
  ones grew by one; the corners at the right and the ground did not move

(b) between two parts that stay       (c) a tap next to the terminal, C1 four right
  R1──────R2──────R3                    ═══●═════════ rail        ═══════●═════ rail
  R2 down:                                 │                             │
  R1┐            ┌R3                       C1                            C1     the new piece melted into the rail
    └─────R2─────┘

(d) a terminal on the middle of a wire, C1 down      (e) a ground at a corner, dragged right and down
  ──────●──────        ──────●──────                       │               │
        C1                   │   a lead                ────┘           ────┴───┐   a lead; the corner
                             C1                           GND                  │   did not move
                                                                              GND
```

| Case | What happens |
| --- | --- |
| along its wire | M4: the piece grows or shrinks; past its far corner it comes out on the other side |
| across its wire | M4: the piece slides, its neighbour stretches, or one new piece appears at a held far end |
| onto another wire | the anchor on it: joined, with a dot (M7); a stretched piece along it or through a terminal: refused place |
| a part between two fixed parts | (b); along the line the two pieces trade length |
| a junction next to the terminal | (c); a terminal *on* the junction gets a lead (d) |
| a part laid in series on a wire, moved off | each terminal has one piece: both slide with it, no gap is left |
| a two-terminal part dropped with both terminals on one staying wire | put in series as when placed, only if both terminals were open |
| back to the start | in one drag always (M1); as a second drag also, unless a piece had shrunk to nothing |

**Code.** `Moving` keeps its constructor, `apply`, `component`, `contacts` and `keys`; `Redraw`, `Sorted`, `sort`, `rigid`,
`place`, `crosses`, `carry`, `draw`, `obstacles` and `markAt` go, and with them `WireGraph.ts` and `Path.offset`, `at` and
`length`. In their place: `anchors()`, `carried()` (groups by `Joins`), `stretched()` and `led()`. A new `Stretching`
(`model/Stretching.ts`, the body of today's `Sliding.end`) slides one piece across and treats each far end; `Moving` and
`Sliding` both use it, and `Sliding.rider` takes grounds too. `Sheet.normal` cuts stored wires at terminals only (labels no
longer cut them); `Moving` calls `WireSet.normal` with terminals and marks for its own cut. `Router` gains a public
`corner(from, to, uprightFirst)`, the clean-corner half of `route`; `Router.search`, `Obstacles` and `Frontier` stay for the
wire tool alone. `Contacts.areAll` compares marks as well as terminals. The `move` gesture gets `blocked` and keeps the last
allowed step in the method that `slide` uses (`Pointing.ts:252`). `Transforms.pivot` as M8. About half of `Moving.ts` goes.
`design.md` section 2 and the sentence of SE-10 on routing are rewritten to these rules.

**Tests.** `ui/tests/model`: one test for each drawing (a) to (e) and each row of the table, against the whole list of wires;
for (a), V1 at `[0,6]` moved one left gives `-1,-2,-1,3`, `-1,-2,11,-2`, `-1,9,-1,15`, `-1,15,26,15`, `17,-2,26,-2`,
`26,-2,26,15` and the ground still at `26,15`. Over random sheets, selections, shifts and turns: the nets are those before
but for anchor joins; every piece that neither ends at an anchor nor meets a slid piece is unchanged; four turns are the
identity. One browser test drags the source of picture (a).

## 2. The other five points

**Probe tool (point 2).** `Sheet.probeTarget(world, reach)` answers the nearest terminal within `reach` (a current), else the
nearest grid point of the nearest wire or mark (a voltage), else nothing. With the tool in hand `Overlay` rings every terminal
in the current colour; the target under the pointer is drawn as the probe it would be, with its A or V, in place of today's
bare circle at the pointer (`Ghost.tsx:41`); with no target only the hint speaks. `Pointing.probe` lays on the target, and the
new probe's name takes the keys as a new label's does (`naming`). Seen today: nine pixels off a terminal the click does
nothing and nothing says why. Test: model test of `probeTarget`; browser test clicks eight pixels off a terminal.

**Dots (point 4) and marks that lag (point 5).** One sign: a small filled dot (r 0.16) where an end is joined, an open ring
where it is joined to nothing; junctions keep the large dot. `Sheet.connections()` gives it for every terminal, free wire end
and mark point, in place of `WireSet.open` and `Sheet.openTerminals`; `Wiring` draws it from the sheet in view, so it moves
with a drag. The fault circle of `Overlay.tsx:24`, placed where the last check saw the element, goes: seen, it stays at the old
place during a drag and until the next check answers. The check keeps giving the messages. Test: `connections()` in the
model; browser test reads the ring of a dragged label during the drag.

**Ground and supplies (point 6).** A row under the quick bar in `Properties`: ground and the four supplies, as small
`PartEntry` buttons that show which is in hand; the group leaves `PartList`. Seen today: a search for "ground" finds nothing
(`PartList.tsx:18`). Test: browser test takes VCC from the row with a search typed.

## 3. Findings

Defects first, then frictions by how often a person meets them.

| # | A person sees | It should be | How | Test |
| --- | --- | --- | --- | --- |
| D1 | **seen** A part moved or turned redraws its wires and moves a ground elsewhere on the net | Section 1 | Section 1 | Section 1 |
| D2 | **seen** A wire slid from under a ground leaves it on nothing; "No problems"; the net is no longer `gnd` | The ground rides (M9); a ground on nothing is a fault | `Sliding.rider`; `Contacts.areAll` over marks; Rust `Netlist::find_loose_marks` adds "Ground is on no wire or terminal", and "no ground" counts only grounds on a net | model; `netlist.rs` |
| D3 | **seen** A voltage probe dragged comes off ("reads nothing"); a ground on the middle of a wire answers "Not moved" | M6 | Section 1 | Section 1 |
| D4 | **seen** A click near the edge of a grid cell with one pixel of tremor moves the part a step | A drag starts after 4 px on the screen; the step is the pointer's travel, snapped | `Gesture` move and slide hold `press` in screen and world; `Pointing.move` gives `by = snap(world - pressWorld)` once `Gestures.started`; `Pointing.ts:120`, `:224` | model: 3 px moves nothing |
| D5 | **seen** Two parts on one spot, joined in parallel and looking like one: a palette press released outside the sheet, then one click; or a double click while placing | One click lays one part; never two alike on one spot | `dragging` ends on every `pointerup` and `pointercancel` of the window (`useOutside`), which also drops a gesture left by a lost capture; `Sheet.place` refuses a part where the same part lies with the same origin and turn, with a notice | model; browser: both sequences give one part |
| D6 | **seen** After a choice in Model or Shape the keys stay in the list: `R` does not turn, and a letter picks another model (`H`: HiSIM), dropping params | A choice hands the keys back, as Enter does in a text field | `SelectField` blurs after `commit` (`SelectField.tsx:18`) | browser: choose, press `r`, the part turned |
| D7 | **seen** VEE and VSS cannot be taken by their bar or name, only by the empty spot above; a long label not by the end of its text | What is drawn is what is hit | `Sheet.extent(key): Box` from the symbol or the length of the text, used by `elementAt`, `enclosed` and `bounds` (`Sheet.ts:313`) | model: each mark hit at its drawing |
| D8 | **seen** New project with a name that exists: Create seems dead; the reason is in the status line under the dialog's shade | The dialog says it | `Modal` shows `notice` (the run dialog's own line goes) | browser |
| D9 | **seen** Undo of a wire also takes the analysis chosen in the run dialog back | Undo touches the drawing alone | `History` steps carry no `run`; `Editing.restore` keeps the present one | model |
| D10 | **seen** Esc in a field of the run dialog closes the dialog | Esc gives the field its value back; a second Esc closes | `TextField` stops the key when it had text typed (`TextField.tsx:48`) | browser |
| D11 | **seen** A name that is illegal or taken is put back without a word | The field says why | `Fields.renamed*` and `namedNet` answer a reason; `TextField` shows it as `fault` | model; browser |
| D12 | **read** A run goes on unseen when its dialog or its tab is closed, and a second run does not end the first | One run; the status line shows it and opens it | `Runner.start` and `Projects.close` cancel the job in `run`; `StatusBar` shows "Running" while `run` is busy | model with a fake backend |
| F1 | **seen** The probe tool gives no sign of where it can go | Section 2 | | |
| F2 | No sign of what is joined; a free wire end shows nothing | Section 2 | | |
| F3 | Ground and supplies scroll away in the palette | Section 2 | | |
| F4 | **seen** One wire of three clicks is three undos | One wire, one step | `Editing.change` takes `sameStep`; `Pointing.route` sets it once the wire in hand has laid a piece (`Pointing.ts:275`) | model |
| F5 | **seen** A double click on a wire puts the wire tool in hand; on a part it does nothing | On a part the keys go to its value (the first common param, else the name), on a label or probe to its name; on a wire the second click starts a wire only after 400 ms | `Pointing.grab` notes the time of the press; `again` asks for the pause (`Pointing.ts:154`); a double press sets `naming` | model with a clock |
| F6 | **read** A press on the top of a ground or the dot of a label starts a wire: the mark cannot be taken there | With the select tool a mark is taken; a wire starts from it with the wire tool, or by dragging it (M6) | `Sheet.connectorAt` leaves marks out unless the tool is the wire's (`Sheet.ts:268`) | model |
| F7 | **seen** Far out, a wire must be hit to the pixel and a terminal cannot be; wires are a quarter pixel wide | Reach and line width have a least size on the screen | `Viewport.reach(pixels)` gives steps; `elementAt`, `connectorAt` and `probeTarget` take it (6 px, 8 px, 12 px); the group sets `--scale` and strokes are `max(…, 1px / scale)` | model at zoom 0.2 |
| F8 | **seen** In the smallest window the hint is two lines over the drawing | One line | Shorter hints (`R turn · X Y flip · Esc stop`), `nowrap` with an ellipsis | browser at 960 px |
| F9 | **read** Native window: Open asks for the folder in the system's chooser and then for Open again; New starts at home every time | The chosen folder opens; the last parent is remembered | `FolderBrowser` chooser calls `pick` (`FolderBrowser.tsx:51`); the parent is kept beside the theme | browser for the parent |
| F10 | **read, check in the native window** A right click outside the sheet shows the web view's own menu; if it offers Reload, work is lost unasked, for the guard hears only the window's close (`Shells.ts:29`) | No menu of the web view but in a text field | one `contextmenu` listener in `useOutside` | by hand, native |

## 4. With one hour

D4 (a few lines, met on every click), D6 (one line, changes a model silently), D5 (no more stacked parts), D2 without M9's
`Stretching` (grounds ride, the fault in `Netlist`), D8, and the pivot of M8. Section 1 is the heart but is a day with its
tests, not an hour; nothing above is lost when it lands.

## 5. Questions for the user

1. **May a drag connect?** Today, and in SE-10, a terminal dropped on a terminal or wire is joined. M7 keeps that for anchors
   alone and shows the dot before release. The stricter rule, no join by any drag, would refuse to lay a part against another.
   Recommended: keep M7.
2. **A current probe** cannot follow a drag by growing a wire, since the current is that of the terminal. M6 leaves it on
   its part. Recommended: as M6; to move it, delete and probe again, which the probe tool of section 2 makes two clicks.
3. **Labels no longer cut stored wires** (section 1, Code): files stay version 1 and old ones read as before; a wire under a
   label becomes one piece at the next edit. Recommended: accept.
