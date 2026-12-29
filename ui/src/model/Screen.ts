/** Reading events of the page into the numbers the model works with. */

import type { Point } from "./Geometry";
import type { Gesture } from "./Gesture";
import type { Stroke } from "./Keyboard";
import type { Press } from "./Pointing";

/** A place of the pointer as an event gives it. */
export interface Client {
  readonly clientX: number;
  readonly clientY: number;
  readonly currentTarget: Element;
}

/** Translation of events. */
export class Screen {
  /** The point of an event inside the element that hears it. */
  public static point(event: Client): Point {
    const box = event.currentTarget.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }

  /** A button press. */
  public static press(
    event: Client & { button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean },
  ): Press {
    const control = event.ctrlKey || event.metaKey;
    return { screen: Screen.point(event), button: event.button, control, shift: event.shiftKey };
  }

  /** A key press. */
  public static stroke(event: KeyboardEvent): Stroke {
    return { key: event.key, control: event.ctrlKey || event.metaKey, shift: event.shiftKey };
  }

  /** Whether a key press belongs to a field being typed in, or to a control it would press. */
  public static isTyping(event: KeyboardEvent): boolean {
    const { target } = event;
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    const field = target.closest("input, select, textarea") !== null;
    // A bare space or Enter presses a focused control; with Ctrl they are keys of the window.
    const bare = !event.ctrlKey && !event.metaKey && (event.key === " " || event.key === "Enter");
    return field || (bare && target.closest("button, summary") !== null);
  }

  /** Whether an event is on a field of text, where the web view's own menu serves. */
  public static isTextField(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && target.closest("input, textarea") !== null;
  }

  /** Whether a key does the same wherever it is typed: saving and running. */
  public static isGlobal(event: KeyboardEvent): boolean {
    return event.key === "F5" || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s");
  }

  /** The look of the pointer over the sheet, as the name of a class. */
  public static cursor(tool: string, gesture: Gesture | undefined, onConnector: boolean): string {
    if (gesture?.kind === "pan") {
      return "pan";
    }
    if ((gesture?.kind === "move" || gesture?.kind === "slide") && gesture.blocked) {
      return "refused";
    }
    if (gesture?.kind === "slide") {
      return "slide";
    }
    // A part in hand keeps one look: its pins pass under the pointer, and each change of look restyles the whole sheet.
    if (gesture?.kind === "move") {
      return tool;
    }
    return onConnector && tool !== "place" ? "connect" : tool;
  }

  /** The zoom factor of one turn of the wheel. */
  public static zoomFactor(event: WheelEvent): number {
    return Screen.zoomFactorOf(event.deltaY, event.deltaMode);
  }

  /** The zoom factor of a turn of `delta` in the unit `mode` of a wheel event. */
  public static zoomFactorOf(delta: number, mode: number): number {
    // Mode 1 counts lines.
    const pixels = mode === 1 ? delta * 16 : delta;
    return Math.exp(-Math.max(-300, Math.min(300, pixels)) * 0.0015);
  }
}
