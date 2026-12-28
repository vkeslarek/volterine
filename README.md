<div align="center">

# Volterine

### Draw the circuit. Get the code. Run it.

**Volterine** is a schematic editor for [Piperine](https://github.com/vkeslarek/piperine), the<br/>
mixed-signal circuit simulator. You place parts on a grid and wire them;<br/>
it writes the MSL source and runs the simulation.

</div>

> [!NOTE]
> Volterine is at its very beginning. This page describes the first version, which is being
> written now. There is no release yet.

## The first version

- **A palette of SPICE components:** resistors, capacitors, sources, diodes, transistors and the
  other models of Piperine's `std::spice`. Drag a part to the sheet, or click it and click the grid.
- **Wiring that snaps:** start a wire at any terminal. Parts, wires and labels stay on the grid.
- **A properties panel:** select a part and change its parameters.
- **Probes:** drop one on a node or a terminal, name it, and its voltage or current is recorded.
- **A run dialog:** choose the analysis, run it, and read the result in the same place.
- **Several designs open** at the same time.

## A project is plain files

```
my-amplifier/
├── Piperine.toml     the Piperine project
├── design.json       the schematic, readable and friendly to git
└── src/              the MSL that Volterine generates
```

The generated source is an ordinary Piperine project, so everything Piperine does from the command
line works on it without Volterine. The path goes one way for now: a schematic becomes code, and
code does not become a schematic.

## Built with

[React](https://react.dev) for the editor, and Rust with [Tauri](https://tauri.app) for the window,
the files and the simulator. Piperine is inside, as a library: there is nothing else of it to install. It
compiles each circuit to native code, so a run needs a C compiler (`cc`) and `rustc`; without a `rustc`,
Piperine downloads one the first time.

## License

[MIT](LICENSE)
