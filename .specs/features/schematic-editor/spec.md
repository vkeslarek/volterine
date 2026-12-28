# Schematic Editor Specification

**Approved**: implementation ordered by the user on 2026-12-27, before this text existed (the request is quoted in Sources); the user has not reviewed the text itself and judges the running app

## Problem Statement

Piperine has a language and a command line, and no way to draw a circuit. Volterine is a desktop schematic editor: it
creates a project, turns the drawing into MSL, and runs the simulation, with the workflow of QUCS-S and a better interface.

## Goals

- [ ] Draw, save, reopen and run a circuit of SPICE components without writing code.
- [ ] Every generated source passes Piperine's own check.
- [ ] 500 components pan and zoom at 30 frames per second or more.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Making a design from code | The user: not allowed yet; `import-from-code` holds it |
| Subcircuits, buses, own symbols, digital parts, several sheets | Not asked for this version |
| Parts whose ports or params a schematic symbol cannot hold: behavioural sources, coupled inductors and lines, self-heating and body-contact variants, noise and random waveforms | They need closures, arrays or thermal nodes |
| Noise, pole-zero, sensitivity, periodic and scattering analyses; parameter sweeps and Monte Carlo | The run dialog is "very simple"; Piperine runs them on the same project from its command line |
| Values drawn on the sheet, cursors and measurements, export of plots | Not asked |
| Reloading a `design.json` changed on disk while open; installers and releases; Windows | Later |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Designs in one project | One; a tab is a project | The user puts one `design.json` in the root and asks for several designs open: several projects open gives both, and `src/` stays one circuit | n |
| "Adição de símbolos" | Placing symbols on the sheet; symbols are data files, so more can be added | A symbol editor is a feature of its own | n |
| Where a current is measured | At a terminal; on a wire a probe measures the voltage | A wire inside a net has no current of its own when the net has a loop | n |
| Code while the drawing has problems | `design.json` is saved, the source becomes a stub that names the count of problems | Old code beside a new drawing would run the wrong circuit | n |

**Open questions:** none.

---

## User Stories

### P1: Project and tabs ⭐ MVP

**User Story**: As a designer, I want projects on disk open in tabs, so that I can work on several designs at once.

**Acceptance Criteria**:

1. WHEN New project is given a folder and a name THEN the system SHALL create `<folder>/<name>/` with `Piperine.toml`, `design.json`, `src/lib.msl` and `.gitignore`, and open it in a tab; the package name is the name in lower case with every other character an underscore (SE-01)
2. IF the folder to create exists, or the name gives no legal package name THEN the system SHALL refuse with the reason and write nothing (SE-01)
3. WHEN a folder that holds `design.json` is opened THEN the system SHALL show its design in a tab, and an open one SHALL be brought forward instead (SE-02)
4. IF `design.json` is not valid, or its version is newer THEN the system SHALL name the fault and leave the file as it is (SE-02)
5. WHILE a design differs from what is on disk, its tab SHALL show a dot, and closing the tab or the window SHALL ask first (SE-03)
6. WHEN Save (Ctrl+S) is used THEN the system SHALL write `design.json` and `src/lib.msl`; two saves of one design SHALL give identical bytes, and `Piperine.toml` SHALL never be rewritten (SE-03)

**Independent Test**: create two projects, edit both, save one, close and reopen it.

---

### P1: Placing and moving ⭐ MVP

**User Story**: As a designer, I want to take parts from a palette to a grid, so that I can draw fast.

**Acceptance Criteria**:

1. The palette on the left SHALL list the parts in groups with their symbols, and its search SHALL match name, group and SPICE letter; ground and the supplies SHALL be always at hand at the top right, under the quick bar (SE-04)
2. WHEN a part is clicked in the palette THEN the pointer SHALL carry its symbol, snapped to the grid, and each click on the sheet SHALL place one, until Escape or the right button; no two alike SHALL lie on one spot (SE-05)
3. WHEN a part is dragged from the palette and released over the sheet THEN the system SHALL place exactly one there; released elsewhere, none (SE-05)
4. WHEN R, Shift+R, X or Y (or M) is pressed, or the button of the bar above Properties or the entry of the right-click menu is used, while placing or with a selection THEN the symbols SHALL turn a quarter clockwise or counterclockwise, flip top to bottom or left to right; a part in hand stays in hand; with neither, the buttons are off. A line at the foot of the sheet SHALL say what the keys do now. Sources and batteries SHALL be placed upright, plus at the top (SE-06)
5. The system SHALL name a new component with its letter and the lowest free number (`R1`, `R2`) (SE-06)
6. Every terminal, wire end, label and probe SHALL have whole-number grid coordinates, whatever the zoom (SE-07)
7. WHEN the wheel turns THEN the sheet SHALL zoom from 0.2 to 5 with the point under the cursor fixed; WHEN the middle button, or Ctrl and the left button, drags THEN it SHALL pan; F SHALL fit the drawing (SE-08)
8. WHEN a click falls on an element, or a drag on empty sheet encloses some THEN they SHALL be selected; Shift adds (SE-09)
9. WHEN a selection is moved, turned or flipped THEN the path of the wires SHALL stay the person's (design.md section 2): only the pieces next to the terminals and marks that move change, each stretching or sliding with its terminal; a terminal or mark that sat on something that stays (the middle of a wire, a corner, a junction, another terminal or mark) SHALL leave a new wire behind; wiring that hangs only from what moves goes with it. A ground and a label move by the same rule. A voltage probe only looks: dragged over nothing its lead grows by that rule, and dropped on another net it reads that one, its own lead goes and nothing is joined; a current probe dragged alone goes from terminal to terminal and grows no wire. No move SHALL part a net, and it joins nets only where something that moved now lies on a terminal, mark or wire that stayed, shown by a filled dot before release; any other place SHALL be refused, the drag keeping the last place allowed, and a turn or flip by key saying so in the status line. No wire SHALL be run through a part or back along a lead where another path avoids it: the pieces next to what moved are then drawn again, leaving each terminal outwards. A turn or flip may draw a path again from its first junction or mark. A drag SHALL start only after 4 pixels (SE-10)
10. WHEN Delete, Ctrl+C, Ctrl+X, Ctrl+V or Ctrl+D is used THEN the selection SHALL be deleted, copied, cut, pasted or duplicated, between tabs too, pasted parts with new names and the pointer carrying them; deleting a part removes the ends of wire that hung from it, and deleting a piece of wire cuts the connection there (SE-11)
11. WHEN Ctrl+Z or Ctrl+Shift+Z is used THEN the last of at least 100 changes SHALL be undone or redone, a drag counting as one (SE-12)

**Independent Test**: draw the low-pass of the design with the pointer alone, undo all, redo all.

---

### P1: Wiring ⭐ MVP

**User Story**: As a designer, I want wires that start at terminals and stay on the grid, so that connections are certain.

**Acceptance Criteria**:

1. WHEN the pointer is within half a grid step of a terminal or a wire end THEN the cursor SHALL be a crosshair and a click SHALL start a wire (SE-13)
2. WHILE a wire is drawn, it SHALL show one horizontal and one vertical leg, a click SHALL fix the corner, Space SHALL swap the legs, and Escape SHALL drop the part not yet fixed (SE-14)
3. WHEN a click falls on a terminal or a wire THEN the wire SHALL end there; a double click SHALL end it on a free point. A wire has no properties of its own: a click on it SHALL select its net, highlighted whole, with its name to edit, a second click SHALL start a wire there, and a drag SHALL slide that piece with both ends staying connected, the grounds, labels and probes on it riding with it, never joining or parting a net; a place that would is shown as refused. A wire drawn in several clicks is one step to undo (SE-14)
4. The nets of a drawing SHALL follow this one rule, the same in the editor and in the simulation: a wire joins every wire end, terminal, ground and label on it, at its ends or between them; labels of one name are one net, and so are all grounds; two wires that only cross are two nets; nothing else joins, and a probe, its leader or whatever else only looks at the drawing never does. A voltage probe reads the net of the wire it is on, on a crossing that of the upright wire, which runs straight while the level one hops over it; off every wire, that of the terminal, ground or label at its point. A dot SHALL mark every point where three or more ends meet, and every crossing that something on it joins (SE-15)
5. WHEN a two-terminal part is placed on a straight wire that both its terminals touch THEN the piece of wire between them SHALL be removed (SE-15)
6. A filled dot SHALL mark every terminal and mark that is joined, an open ring every one that is joined to nothing and every free wire end; WHEN a ground is placed on a net THEN that net SHALL be `gnd`, drawn in its own colour and named ground on hover, and a voltage probe on it SHALL read "0 V"; nets with one label name SHALL be one net with that name; a label laid takes its name from the keys at once (SE-16)

**Independent Test**: wire a bridge of four resistors with one crossing that joins and one that does not.

---

### P1: Properties ⭐ MVP

**User Story**: As a designer, I want to select a part and change its params, so that the circuit has my values.

**Acceptance Criteria**:

1. WHEN one element is selected THEN the Properties panel on the right SHALL show its name, its model where the part has several, and its params by a title and unit with the simulator's name small beside, their default and description; no text is cut in a field; a battery offers no waveform (SE-17)
2. The panel SHALL show the common params first and the others closed under "All parameters", with a search over title, name and description (SE-17)
3. WHEN a value is entered THEN the system SHALL accept a number with an optional suffix of `T G M k m u n p f a`, and `µ` as `u`; IF it is not one, or a required param is empty THEN the field SHALL say so (SE-18)
4. WHEN a source is selected THEN its waveform SHALL be chosen from none, pulse, sine, exponential, piecewise linear, FM and AM, each with its own params (SE-19)
5. WHEN the model of a part is changed THEN params the new model also has SHALL be kept and the others dropped, as one change to undo (SE-19)

**Independent Test**: set a resistor to `4.7k`, turn a source into a pulse, change an NMOS from level 1 to BSIM4.

---

### P1: Code ⭐ MVP

**User Story**: As a designer, I want the drawing turned into MSL, so that Piperine can run it with or without Volterine.

**Acceptance Criteria**:

1. WHEN a design without problems is saved THEN `src/lib.msl` SHALL hold a module `Top` with its nets, components and probes, and Piperine's check SHALL accept it (SE-20)
2. The generated source of the three designs of design.md SHALL equal the text given there (SE-20)
3. IF a design has a terminal joined to nothing, no ground, two elements of one name, an illegal name, two labels on one net, a label or probe on nothing, a missing or malformed value THEN the system SHALL name each on the element at fault, and generate the stub (SE-21)
4. WHEN Piperine reports a diagnostic in the generated source or a failure that names an instance or net THEN the system SHALL show it on the element that wrote that line or bears that name (SE-22)
5. The parts, params, types, defaults and descriptions SHALL come from Piperine's reflection of `std::spice` (SE-23)

**Independent Test**: save the inverter; run `piperine check` in its folder.

---

### P1: Probes ⭐ MVP

**User Story**: As a designer, I want named probes, so that I see the quantities I care about.

**Acceptance Criteria**:

1. WHILE the Probe tool of the top bar is in hand every terminal SHALL be ringed and the wires lit, and what the pointer aims at previewed: within 12 pixels of a terminal its current, else the voltage of the nearest point of a wire or mark; a click places that probe and hands its name the keys. Properties can turn a current probe into the voltage there (SE-24)
2. WHEN a probe is selected THEN Properties SHALL let it be named (SE-24)
3. The generated module SHALL write every probe as a field of one `emit("probe", …)` in `on settle()`, and the emitted values SHALL equal the ones the app shows (SE-25)

**Independent Test**: probe the output and the charging current of the low-pass.

---

### P1: Run ⭐ MVP

**User Story**: As a designer, I want to run and read the result in one dialog, so that I can iterate.

**Acceptance Criteria**:

1. WHEN Run (F5) is used THEN a dialog SHALL offer operating point, DC sweep, AC and transient, with their settings and the temperature, kept in `design.json` (SE-26)
2. WHEN the run starts THEN the design SHALL be saved, and the dialog SHALL show the stage, the elapsed time and, in a transient, the share done (SE-27)
3. WHEN Cancel is used THEN the run and the compiler it started SHALL be gone within one second (SE-27)
4. IF the simulator crashes or fails THEN the drawing SHALL stay as it is and the dialog SHALL show the failure (SE-28)
5. WHEN a run ends THEN the same dialog SHALL show a table of values for an operating point, a plot for a sweep or a transient, and decibels and degrees over a logarithmic frequency for AC; the values at the pointer are written beside it, and a constant curve is scaled around its value, zero from -1 to 1 (SE-29)
6. The transient of the low-pass SHALL be within 1 % of `1 - exp(-t/RC)`, and its AC at `1/(2πRC)` SHALL be -3.01 dB within 0.01 (SE-30)
7. IF there is no `rustc` or no `cc` THEN the dialog SHALL say which, what Piperine will do about it and what to install, before the run (SE-31)

**Independent Test**: run all four analyses of the low-pass and cancel a BSIM4 run while it compiles.

---

### P2: The look

**User Story**: As a Piperine user, I want Volterine to look like it.

**Acceptance Criteria**:

1. The system SHALL use the colours and type of the Piperine Book, follow the system's light or dark theme, and let the user change it (SE-32)
2. The system SHALL open as a native window, and the same app in a browser with one command (SE-33)

## Edge Cases

- WHEN the design has 500 components THEN pan and zoom SHALL stay at 30 frames per second or more (SE-34)
- IF a request to the local server lacks its token or names another host THEN the system SHALL answer 403 and do nothing (SE-35)

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| SE-01 | Project and tabs | Tasks | In Tasks |
| SE-02 | Project and tabs | Tasks | In Tasks |
| SE-03 | Project and tabs | Tasks | In Tasks |
| SE-04 | Placing and moving | Tasks | In Tasks |
| SE-05 | Placing and moving | Tasks | In Tasks |
| SE-06 | Placing and moving | Tasks | In Tasks |
| SE-07 | Placing and moving | Tasks | In Tasks |
| SE-08 | Placing and moving | Tasks | In Tasks |
| SE-09 | Placing and moving | Tasks | In Tasks |
| SE-10 | Placing and moving | Tasks | In Tasks |
| SE-11 | Placing and moving | Tasks | In Tasks |
| SE-12 | Placing and moving | Tasks | In Tasks |
| SE-13 | Wiring | Tasks | In Tasks |
| SE-14 | Wiring | Tasks | In Tasks |
| SE-15 | Wiring | Tasks | In Tasks |
| SE-16 | Wiring | Tasks | In Tasks |
| SE-17 | Properties | Tasks | In Tasks |
| SE-18 | Properties | Tasks | In Tasks |
| SE-19 | Properties | Tasks | In Tasks |
| SE-20 | Code | Tasks | In Tasks |
| SE-21 | Code | Tasks | In Tasks |
| SE-22 | Code | Tasks | In Tasks |
| SE-23 | Code | Tasks | In Tasks |
| SE-24 | Probes | Tasks | In Tasks |
| SE-25 | Probes | Tasks | In Tasks |
| SE-26 | Run | Tasks | In Tasks |
| SE-27 | Run | Tasks | In Tasks |
| SE-28 | Run | Tasks | In Tasks |
| SE-29 | Run | Tasks | In Tasks |
| SE-30 | Run | Tasks | In Tasks |
| SE-31 | Run | Tasks | In Tasks |
| SE-32 | The look | Tasks | In Tasks |
| SE-33 | The look | Tasks | In Tasks |
| SE-34 | Edge cases | Tasks | In Tasks |
| SE-35 | Edge cases | Tasks | In Tasks |

**Coverage:** 35 total, 35 mapped to tasks, 0 unmapped

## Sources

- The user's request, 2026-12-27: "ele simplesmente cria um projeto e gera código dos componentes spice. Apenas isso por enquanto. Eu quero que ele seja mais ou menos que nem o QUCS-S mas com uma boa interface, drag and drop, adição de simbolos, etc... e com um menuzinho de run. [...] quero que tenha a barra esquerda com os componentes, arrastar ou clicar em cima faz o placement que é quando o cursor vira o logo e e tu clica no grid. Pode ser feito zoom e pan sendo o zoom com scroll e pan com middle mouse ou ctrl + arrastar. Hover na ponta dos terminais muda o cursor para crosshair e clicando começa o routing. Tudo tem que ter snap perfeito no grid. Clicar em um elemento já no design faz com que a barra lateram direita "Properties" com os params que temos disponível para fazer alteração. Podem ter vários designs abertos ao mesmo tempo. Salvar faz com que um json [...] seja salvo [...]. Não é permitido ainda criar designs a partir de código. Na barra superior tem um botão de run de simulação que abre o dialog com as opções de run e assim que roda, ele aparece o resultado no mesmo dialog, bem simples... Na barra superior é possível colocar um "probe" em qualquer parte do circuito e dar nome ao probe no properties panel, onde por baixo dos panos nosso amigo só gera um emit no settle para aquela corrente ou tensão. [...] recomendo ter o mesmo conceito de project onde tu coloca o design.json no root e Piperine.toml também no root e código no src... [...] Quanto a identidade visual, use uma igual a do piperine"

- The user after the second try, 2026-12-28 (approving the change of SE-10 and of design.md section 2): "1. Quando arrasto um componente cujo wires eu já fiz tidying, ele volta para a mesma posição anterior. 2. O A probe fica difícil de fazer placement pois quando clica no probe ele não faz o highlight dos terminais. 3. Arrastar um V/A probe + arrastar um ground faz com que ele desconecte e esse comportamento dá a impressão que eles já não estão conectados. O que eu penso é que arrastar um ground que já está conectado teria que estender o fio junto com ele, assim como os probes. 4. Recomendo colocar uma pequena bolinha nos pontos de conexão para mostrar o que está conectado e o que não está. 5. Quando arrasta um componente não conectado, o indicador do terminal fica para trás. 6. Recomendo que a sessão ground & supplies fique sempre a mostra no painel direito superior, sempre disponível. 7. Recomendo dar uma passada com o Fable no código todo para pegar mais melhorias de usabilidade e bugs específicos (focado 100% em usabilidade)"

## Success Criteria

- [ ] The browser test draws, saves, reopens, runs and reads the low-pass without help.
- [ ] The user draws and runs the amplifier in the native window.
