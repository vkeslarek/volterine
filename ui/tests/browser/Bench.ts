/** A server, a Chrome and a page of Volterine, and the gestures the tests make on it. */

import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Browser, type Locator, type Page } from "playwright-core";

import { DesignReader, type Design } from "../../src/model/Design";
import { Json } from "../../src/model/Json";

/** The repository. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** One page of the application over a folder of its own. */
export class Bench {
  private server: ChildProcess | undefined;
  private browser: Browser | undefined;
  private opened: Page | undefined;
  private address = "";
  private readonly printed: string[] = [];
  public readonly folder = mkdtempSync(join(tmpdir(), "volterine-browser-"));

  public get page(): Page {
    if (this.opened === undefined) {
      throw new Error("no page is open");
    }
    return this.opened;
  }

  /** The server's own process. */
  public get process(): number {
    return this.server?.pid ?? 0;
  }

  /** What the server has printed. */
  public get output(): string {
    return this.printed.join("");
  }

  /** Builds and starts the server, optimised for a measure, with `args`, and a Chrome. */
  public async start(release = false, args: readonly string[] = []): Promise<void> {
    const build = ["build", "-q", "-p", "volterine-browser", ...(release ? ["--release"] : [])];
    execFileSync("cargo", build, { cwd: ROOT, stdio: "inherit" });
    const target = resolve(ROOT, process.env["CARGO_TARGET_DIR"] ?? "target");
    const program = join(target, release ? "release" : "debug", "volterine-browser");
    // The person's own settings are neither read nor written.
    const own = { XDG_CONFIG_HOME: join(this.folder, "config"), XDG_STATE_HOME: join(this.folder, "state") };
    const server = spawn(program, args, { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, ...own } });
    this.server = server;
    this.address = await new Promise<string>((found, failed) => {
      server.stdout.on("data", (chunk: Buffer) => {
        this.printed.push(chunk.toString());
        const address = /http:\S+/.exec(chunk.toString())?.[0];
        if (address !== undefined) {
          found(address);
        }
      });
      server.on("exit", () => {
        failed(new Error("the server ended before it printed its address"));
      });
    });
    this.browser = await chromium.launch({ channel: "chrome" });
  }

  public async stop(): Promise<void> {
    await this.browser?.close();
    this.server?.kill();
    rmSync(this.folder, { recursive: true, force: true });
  }

  /** A fresh page with the catalog read. */
  public async open(colorScheme: "light" | "dark" = "light", width = 1360, height = 820): Promise<Page> {
    await this.opened?.context().close();
    // A fresh page has nothing open from the one before it.
    rmSync(join(this.folder, "config"), { recursive: true, force: true });
    const context = await this.browser?.newContext({ viewport: { width, height }, colorScheme });
    this.opened = await context?.newPage();
    await this.page.goto(this.address);
    await this.part("Resistor").waitFor({ timeout: 120_000 });
    return this.page;
  }

  /** A part of the groups or of a search, the shelf of favourites aside. */
  public part(title: string): Locator {
    return this.page.locator(".palette .browse").getByRole("button", { name: title, exact: true });
  }

  /** The search of the palette. */
  public get search(): Locator {
    return this.page.getByPlaceholder("Search parts");
  }

  /** Takes a part in hand: from the open group, else through the search. */
  public async take(title: string): Promise<void> {
    if ((await this.part(title).count()) > 0) {
      await this.part(title).click();
      return;
    }
    await this.search.fill(title);
    await this.part(title).click();
    await this.search.fill("");
    // The keys go to the sheet again, as after the click of a person.
    await this.search.blur();
  }

  public async newProject(name: string): Promise<void> {
    await this.page.getByRole("button", { name: "New", exact: true }).click();
    await this.page.getByPlaceholder("low_pass").fill(name);
    await this.page.getByRole("textbox", { name: "Folder" }).fill(this.folder);
    await this.page.getByRole("button", { name: "Create" }).click();
    await this.page.getByRole("tab", { name }).waitFor();
  }

  /** The page point of a grid point, in the view the sheet has now. */
  public async at(x: number, y: number): Promise<[number, number]> {
    // A sheet shown moved is painted for another view: at rest the two are one.
    await this.page.waitForFunction(() => !document.querySelector<SVGElement>("svg.canvas")?.style.transform);
    const box = await this.page.locator("svg.canvas").boundingBox();
    const view = (await this.page.locator("svg.canvas > g").first().getAttribute("transform")) ?? "";
    const [across = 0, down = 0, step = 1] = (view.match(/-?[\d.]+/g) ?? []).map(Number);
    return [(box?.x ?? 0) + across + x * step, (box?.y ?? 0) + down + y * step];
  }

  /**
   * Waits until the sheet is the same in three frames: the results opening under it make it lower, and a frame later its
   * drawing moves up into sight.
   */
  public async settled(): Promise<void> {
    await this.page.locator("svg.canvas").evaluate(async (sheet) => {
      let before = "";
      for (let same = 0; same < 3;) {
        await new Promise(requestAnimationFrame);
        const view = sheet.querySelector(":scope > g")?.getAttribute("transform") ?? "";
        const now = `${String(sheet.getBoundingClientRect().height)} ${view}`;
        same = now === before ? same + 1 : 0;
        before = now;
      }
    });
  }

  public async move(x: number, y: number): Promise<void> {
    await this.page.mouse.move(...(await this.at(x, y)));
  }

  public async click(x: number, y: number): Promise<void> {
    await this.page.mouse.click(...(await this.at(x, y)));
  }

  public async drag(from: [number, number], to: [number, number]): Promise<void> {
    await this.move(...from);
    await this.page.mouse.down();
    await this.move(...to);
    await this.page.mouse.up();
  }

  /** Lays one part with its middle at a grid point. */
  public async place(title: string, x: number, y: number, turns = 0): Promise<void> {
    await this.take(title);
    await this.move(x, y);
    for (let turn = 0; turn < turns; turn += 1) {
      await this.page.keyboard.press("r");
    }
    await this.click(x, y);
    await this.page.keyboard.press("Escape");
  }

  public field(name: string): Locator {
    return this.page.locator(".properties").getByLabel(name, { exact: true });
  }

  public async enter(field: Locator, value: string): Promise<void> {
    await field.fill(value);
    await field.press("Enter");
  }

  /** Opens the fields of the run dialog that are seldom used, when they are closed. */
  public async more(): Promise<void> {
    // Looked at and pressed at one instant: they open by themselves for a fault, and a press after that closes them.
    const summary = this.page.getByRole("dialog").getByText("More", { exact: true });
    await summary.evaluate((element) => {
      if (element instanceof HTMLElement && element.closest("details")?.open !== true) {
        element.click();
      }
    });
  }

  /** Saves and reads `design.json` of a project. */
  public async saved(name: string): Promise<Design> {
    // Waited for by its answer: with nothing to save there is no dot, and the file would be read or written under it.
    await Promise.all([
      this.page.waitForResponse((response) => (response.request().postData() ?? "").includes('"save_project"')),
      this.page.keyboard.press("Control+s"),
    ]);
    await this.page.getByRole("tab", { name }).locator(".dot").waitFor({ state: "detached" });
    return DesignReader.read(new Json(JSON.parse(readFileSync(join(this.folder, name, "design.json"), "utf8"))));
  }

  /** Writes a design over a project's. */
  public write(name: string, design: Design): void {
    writeFileSync(join(this.folder, name, "design.json"), JSON.stringify(design));
  }

  /** The low-pass of the design document, drawn with the pointer. */
  public async lowPass(source = "DC voltage"): Promise<void> {
    await this.place(source, 0, 6);
    await this.place("Resistor", 8, 0);
    await this.place("Capacitor", 15, 6, 1);
    await this.page.keyboard.press("g");
    await this.click(0, 12);
    await this.click(15, 12);
    await this.page.keyboard.press("Escape");
    await this.page.keyboard.press("w");
    for (const [from, to] of [
      [
        [0, 3],
        [5, 0],
      ],
      [
        [11, 0],
        [15, 3],
      ],
      [
        [0, 9],
        [0, 12],
      ],
      [
        [15, 9],
        [15, 12],
      ],
    ] as const) {
      await this.click(from[0], from[1]);
      await this.click(to[0], to[1]);
    }
    await this.page.keyboard.press("Escape");
  }

  /** The results area. */
  public get results(): Locator {
    return this.page.locator(".results");
  }

  /** Chooses an analysis in the dialog, opened if it is not, runs it and waits for its end. */
  public async run(analysis: string): Promise<string> {
    if ((await this.page.getByRole("dialog").count()) === 0) {
      await this.page.keyboard.press("F5");
    }
    await this.page.getByRole("radio", { name: analysis }).click();
    await this.page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
    await this.page.getByRole("dialog").waitFor({ state: "detached" });
    return this.ended();
  }

  /** Waits for the run under way to end, and answers its state. */
  public async ended(): Promise<string> {
    const state = this.results.locator(".run-state.done, .run-state.failed");
    // A run builds its devices first, which on a loaded machine takes minutes: no default of a page is meant for it.
    await state.waitFor({ timeout: 200_000 });
    return state.innerText();
  }
}
