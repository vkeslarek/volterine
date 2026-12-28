<div align="center">

# Volterine

### Draw the circuit. Get the code. Run it.

**Volterine** is a schematic editor for [Piperine](https://github.com/vkeslarek/piperine), the<br/>
mixed-signal circuit simulator. You place parts on a grid and wire them;<br/>
it writes the MSL source and runs the simulation.

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/editor-dark.png">
  <img alt="A low-pass filter drawn in Volterine, with a voltage probe and the properties of the resistor" src="assets/editor-light.png">
</picture>

> [!NOTE]
> This is the first version. It has no release, and nothing in it has been reviewed or corrected yet.

## Build and start

You need Rust (`cargo`, `rustc`), a C compiler (`cc`) and Node 22 or newer. The desktop window also needs the
[libraries Tauri asks for](https://tauri.app/start/prerequisites/); on Debian and Ubuntu:

```sh
sudo apt install build-essential libwebkit2gtk-4.1-dev libssl-dev libxdo-dev librsvg2-dev libayatana-appindicator3-dev
```

Then:

```sh
git clone https://github.com/vkeslarek/volterine.git
cd volterine
(cd ui && npm ci && npm run build)    # the front end, which both programs embed
cargo run -p volterine                # the desktop window
cargo run -p volterine-browser        # or a local server: open the address it prints
cargo run --release -p volterine -- measure   # the speed of the results area, in this window system; prints and ends
```

The first build compiles Piperine and takes around ten minutes and a few gigabytes. The first run of a circuit compiles
its models and can take a minute with the large transistor models; later runs come from the cache.

## What it does

- **Parts:** resistors, capacitors, inductors, transformers (also centre-tapped, with a core that does not saturate), numbered ports, DC, pulse, sine and AC sources, diodes (Zener, Schottky, LED, varactor),
  BJTs, MOSFETs, JFETs, MESFETs, an ideal operational amplifier, controlled sources, switches, transmission lines, ground
  and supply symbols. Click a part and click the grid, or drag it. Search by name or SPICE letter.
- **Logic:** clock, constant, buffer, inverter, AND and OR of 2 to 8 inputs, D flip-flop, and the two converters, logic
  input (a voltage to a level) and logic output (a level to a voltage behind its resistance).
- **Wire types:** a wire is electrical (black, round terminals) or digital (blue, square terminals), after the terminal it
  starts at. A wire between the two is refused, with the converter that would join them; a net with no output, or with two,
  is said while drawing, and a constant is offered for the first. A logic sheet needs no ground.
- **Wiring:** click a terminal or a wire to start; `Space` swaps the two legs; a double click ends on a free point. Parts
  keep their connections when moved, turned or flipped, and the path you gave the other wires stays; grounds, labels and
  probes stretch their wire the same way. Dragging a wire tidies it; only deleting disconnects. A filled dot shows what is
  joined, an open ring what is not.
- **Turning:** a bar above Properties, keys and the right-click menu turn and flip, in hand or selected. Ground and the
  supplies are always at hand under it. A double click on a part takes the keys to its value.
- **Properties:** the common parameters first, every other one behind a search, by title and unit; model and waveform are choices.
- **Probes:** on a wire for a voltage, on a terminal for a current, with a preview of which; name them. Drag a current
  probe to another terminal.
- **Run:** operating point, DC sweep, AC and transient; the dialog holds the settings only.
- **Results:** under the sheet, or over the whole window. A probe's curve shows at once; `Ctrl`+click on a net looks without
  a probe. Zoom, pan, two cursors, markers, Bode, and a table of every row. A result stays after the drawing changes,
  marked, and is there when the project is opened again (`target/results/`, kept out of git).
- **Projects:** several open in tabs.

| Key | | Key | |
| --- | --- | --- | --- |
| `W` `G` `L` `P` | wire, ground, label, probe | wheel | zoom at the pointer |
| `R` / `Shift` + `R` | turn right, left | middle button, `Ctrl` + drag | pan |
| `X` / `Y` | flip top to bottom, left to right | `Ctrl` + `D`, `Del` | duplicate, delete |
| `F` | fit | `F5`, `Ctrl` + `Enter` | run; run again |
| `F4` / `Shift` + `F4` | results over the window; close and open | `A` `B` `M` over a plot | cursors, marker |
| `Ctrl` + `C` `X` `V` `A` | copy, cut, paste, all | `Ctrl` + `Z` / `Shift` + `Z` | undo, redo |

![The frequency response of the filter under its schematic](assets/run.png)

## A project is plain files

```
my-amplifier/
├── Piperine.toml     the Piperine project
├── design.json       the schematic, readable and friendly to git
└── src/lib.msl       the MSL that Volterine generates, beside the modules of the parts it carries
```

The generated source is an ordinary Piperine project, so everything Piperine does from the command line works on it
without Volterine. The path goes one way: a schematic becomes code, and code does not become a schematic.

## What is missing

Own symbols, subcircuits, S parameters, export of results, and opening a design from code.

## Tests

```sh
cargo test --workspace                   # the core, the server and the repository's rules
(cd ui && npm run lint && npm test)      # the front end's rules and model
(cd ui && npm run test:browser)          # the application in an installed Chrome
```

## License

[MIT](LICENSE). The catalog's notices are in [catalog/NOTICE](catalog/NOTICE).
